import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { User } from "./auth";
import { BRAND } from "./brand";
import { type Action, change, createSheet, delayMinutes, getSheet, listSheets, sheetInput, taskInput, taskPatch } from "./events";
import { explain } from "./http";
import { label, nowMinutes, stateOf } from "./time";

const sheetId = z.uuid().describe("Run sheet id, from create_run_sheet or list_run_sheets");
const taskId = z.uuid().describe("Task id, from get_run_sheet");
const STATES = { done: "done", late: "late", now: "in progress", next: "upcoming" };

/** The actions Claude can take, limited to one planner's own run sheets. */
export function mcpServer(user: User, origin: string): McpServer {
  const server = new McpServer({ name: BRAND, version: "0.1.0" }, {
    instructions:
      `${BRAND} holds live run sheets for events. Turn the planner's notes into short tasks with realistic start times and ` +
      "durations, each given to one vendor. If the event date is missing, ask for it. Say which times you assumed. " +
      "Tasks after midnight use day_offset 1. New run sheets are drafts: vendors see nothing until the planner " +
      "publishes in the app, so always give the planner the app link.",
  });
  const link = (id: string) => `${origin}/app/events/${id}`;

  async function show(id: string) {
    const e = await getSheet(user.id, id);
    const now = nowMinutes(e.date, e.timezone);
    const names = new Map(e.vendors.map((v) => [v.id, v.name]));
    return {
      id: e.id, name: e.name, date: e.date, venue: e.venue, timezone: e.timezone,
      status: e.published ? "published" : "draft, not visible to vendors yet",
      open_in_app: link(e.id),
      vendors: e.vendors.map((v) => ({ name: v.name, role: v.role })),
      tasks: e.tasks.map((t) => ({
        id: t.id, title: t.title, start: label(t.start_min),
        ...(t.start_min !== t.planned_min && { originally: label(t.planned_min) }),
        duration_minutes: t.duration_min, vendor: t.vendor_id ? names.get(t.vendor_id) : null,
        location: t.location, notes: t.notes, state: STATES[stateOf(t, now)],
      })),
    };
  }

  async function reply(fn: () => Promise<unknown>) {
    try {
      return { content: [{ type: "text" as const, text: JSON.stringify(await fn(), null, 1) }] };
    } catch (e) {
      const known = explain(e);
      if (!known) console.error(e);
      return { isError: true, content: [{ type: "text" as const, text: known ?? "The app had a problem. Try again." }] };
    }
  }
  const edit = (id: string, a: Action) => reply(async () => {
    await change(user.id, id, a, "Claude");
    return show(id);
  });

  const read = { readOnlyHint: true, openWorldHint: false };
  const write = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };

  server.registerTool("create_run_sheet", {
    title: "Create run sheet",
    description: "Create a draft run sheet for one event, with its vendors and timed tasks. Returns the link where the planner checks, edits and publishes it.",
    inputSchema: sheetInput.shape, annotations: write,
  }, (s) => reply(async () => show(await createSheet(user.id, s, "claude"))));

  server.registerTool("list_run_sheets", {
    title: "List run sheets", description: "List the planner's run sheets with their progress.", annotations: read,
  }, () => reply(async () => (await listSheets(user.id)).map((e) => ({
    id: e.id, name: e.name, date: e.date, venue: e.venue, published: e.published,
    tasks: e.tasks, done: e.done, vendors: e.vendors, open_in_app: link(e.id),
  }))));

  server.registerTool("get_run_sheet", {
    title: "Get run sheet",
    description: "Read one run sheet with the current state of every task: done, in progress, late or upcoming.",
    inputSchema: { run_sheet_id: sheetId }, annotations: read,
  }, ({ run_sheet_id }) => reply(() => show(run_sheet_id)));

  server.registerTool("add_tasks", {
    title: "Add tasks", description: "Add tasks to a run sheet. A vendor who isn't on the sheet yet is added to it.",
    inputSchema: { run_sheet_id: sheetId, tasks: z.array(taskInput).min(1).max(100) }, annotations: write,
  }, ({ run_sheet_id, tasks }) => edit(run_sheet_id, { type: "add_tasks", tasks }));

  server.registerTool("update_task", {
    title: "Update task",
    description: "Change one task. Send only the fields that change. On a published sheet the vendor sees it right away.",
    inputSchema: { run_sheet_id: sheetId, task_id: taskId, changes: taskPatch }, annotations: write,
  }, ({ run_sheet_id, task_id, changes }) => edit(run_sheet_id, { type: "edit_task", id: task_id, patch: changes }));

  server.registerTool("remove_task", {
    title: "Remove task", description: "Delete one task from a run sheet.",
    inputSchema: { run_sheet_id: sheetId, task_id: taskId }, annotations: { ...write, destructiveHint: true },
  }, ({ run_sheet_id, task_id }) => edit(run_sheet_id, { type: "remove_task", id: task_id }));

  server.registerTool("delay_tasks", {
    title: "Move open tasks",
    description: "When the event runs late, move every unfinished task by some minutes, or only those from one task on. Negative minutes move them earlier. Vendors see the new times right away.",
    inputSchema: {
      run_sheet_id: sheetId, minutes: delayMinutes,
      from_task_id: z.uuid().optional().describe("Move this task and those that start at or after it"),
    },
    annotations: write,
  }, ({ run_sheet_id, minutes, from_task_id }) => edit(run_sheet_id, { type: "delay", minutes, from_task_id }));

  return server;
}
