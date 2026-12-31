// Runs against a live server: BASE_URL=http://localhost:3000 npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";

async function signup(name) {
  const r = await fetch(`${BASE}/api/auth`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ mode: "signup", name, email: `${name}-${Date.now()}@example.com`, password: "test-password" }),
  });
  assert.equal(r.status, 200);
  const cookie = r.headers.get("set-cookie").split(";")[0];
  const page = await (await fetch(`${BASE}/connect`, { headers: { cookie } })).text();
  return {
    mcp: /\/api\/mcp\/[\w-]+/.exec(page)[0],
    async call(path, body) {
      const res = await fetch(BASE + path, {
        method: body ? "POST" : "GET", headers: { cookie, "content-type": "application/json" }, body: body && JSON.stringify(body),
      });
      return { status: res.status, data: await res.json() };
    },
  };
}

async function claude(user) {
  const c = new Client({ name: "test", version: "1" });
  await c.connect(new StreamableHTTPClientTransport(new URL(BASE + user.mcp)));
  return {
    client: c,
    async tool(name, args = {}) {
      const r = await c.callTool({ name, arguments: args });
      return { error: r.isError, text: r.content[0].text, data: r.isError ? null : JSON.parse(r.content[0].text) };
    },
  };
}

const sheet = {
  name: "Mehta wedding", date: "2027-02-14", venue: "Leela Palace",
  vendors: [{ name: "Sharma Caterers", role: "Catering" }],
  tasks: [
    { title: "Set up buffet", start_time: "16:00", duration_minutes: 90, vendor: "sharma caterers" },
    { title: "Baraat", start_time: "17:30", vendor: "DJ Rohan" },
    { title: "Vidaai", start_time: "00:30", day_offset: 1 },
  ],
};
const tick = (token, task_id, done) => fetch(`${BASE}/api/v/${token}`, {
  method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ task_id, done }),
});
const view = async (token) => (await fetch(`${BASE}/api/v/${token}`)).json();

test("Claude creates a sheet, the planner publishes, vendors tick, delays move open tasks", async () => {
  const planner = await signup("planner");
  const c = await claude(planner);
  assert.equal((await c.client.listTools()).tools.length, 7);
  const made = (await c.tool("create_run_sheet", sheet)).data;
  assert.equal(made.tasks[2].start, "00:30 (+1 day)");
  const path = `/api/events/${made.id}`;
  let e = (await planner.call(path)).data;
  assert.equal(e.vendors.length, 2, "vendor names match without regard to case, and new ones are added");
  const [caterer, dj] = e.vendors;
  const [buffet, baraat, vidaai] = e.tasks;

  // Drafts stay hidden and can't be ticked.
  assert.deepEqual((await view(caterer.token)).tasks, []);
  assert.equal((await tick(caterer.token, buffet.id, true)).status, 404);

  await planner.call(path, { type: "publish", published: true });
  const mine = await view(caterer.token);
  assert.deepEqual(mine.tasks.map((t) => t.title), ["Set up buffet"]);
  assert.equal((await tick(dj.token, buffet.id, true)).status, 404, "a vendor can't tick someone else's task");
  assert.equal((await tick(caterer.token, buffet.id, true)).status, 200);

  await planner.call(path, { type: "delay", minutes: 20 });
  e = (await planner.call(path)).data;
  assert.deepEqual(e.tasks.map((t) => t.start_min - t.planned_min), [0, 20, 20], "finished tasks stay put");
  await c.tool("delay_tasks", { run_sheet_id: made.id, minutes: 10, from_task_id: vidaai.id });
  e = (await planner.call(path)).data;
  assert.deepEqual(e.tasks.map((t) => t.start_min - t.planned_min), [0, 20, 30]);

  // Editing a title must not reset a delayed time.
  await planner.call(path, { type: "edit_task", id: baraat.id, patch: { title: "Baraat arrives", start_time: "17:50", day_offset: 0 } });
  assert.equal((await view(dj.token)).tasks[0].planned_min, 1050);
  const seen = (await c.tool("get_run_sheet", { run_sheet_id: made.id })).data;
  assert.equal(seen.tasks[0].state, "done");
  assert.equal(seen.tasks[1].originally, "17:30");
  await c.client.close();
});

test("one planner can't reach another's sheet", async () => {
  const [a, b] = [await signup("a"), await signup("b")];
  const [ca, cb] = [await claude(a), await claude(b)];
  const { id } = (await ca.tool("create_run_sheet", sheet)).data;
  assert.equal((await b.call(`/api/events/${id}`)).status, 404);
  assert.equal((await b.call(`/api/events/${id}`, { type: "delete" })).status, 404);
  assert.ok((await cb.tool("delay_tasks", { run_sheet_id: id, minutes: 5 })).error);
  assert.deepEqual((await cb.tool("list_run_sheets")).data, []);
  assert.equal((await fetch(`${BASE}/api/events/${id}`)).status, 401);
  assert.equal((await fetch(`${BASE}/api/mcp/wrong`, { method: "POST" })).status, 404);

  // Replacing the connector link cuts off the old one.
  await a.call("/api/key", {});
  await assert.rejects(claude(a));
});

test("bad input is refused with a clear message", async () => {
  const u = await signup("c");
  const c = await claude(u);
  assert.ok((await c.tool("create_run_sheet", { ...sheet, date: "2027-02-30" })).error);
  assert.ok((await c.tool("create_run_sheet", { ...sheet, tasks: [{ title: "x", start_time: "25:00" }] })).error);
  assert.deepEqual((await c.tool("list_run_sheets")).data, []);
  const r = await u.call("/api/events", { name: "", date: "2027-02-14" });
  assert.equal(r.status, 400);
  assert.ok(r.data.error);
});
