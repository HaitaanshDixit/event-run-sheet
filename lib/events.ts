import type { PoolClient } from "pg";
import { z } from "zod";
import { secret } from "./auth";
import { q, tx } from "./db";
import { dayOf, label, toClock, toMinutes } from "./time";
import type { Activity, EventInfo, FullEvent, Task, Vendor, VendorView } from "./types";

/** A problem the person or Claude can fix. Its message is safe to show. */
export class UserError extends Error {}

const text = (max: number) => z.string().trim().max(max);
const title = text(200).min(1);
const date = z.string().refine((s) => {
  const d = new Date(s + "T00:00:00Z");
  return /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(+d) && d.toISOString().startsWith(s);
}, "Use a real date like 2027-02-14");
const timezone = z.string().refine((s) => {
  try { new Intl.DateTimeFormat("en", { timeZone: s }); return true; } catch { return false; }
}, "Use a time zone name like Asia/Kolkata");
const time = z.string().regex(/^([01]?\d|2[0-3]):[0-5]\d$/, "Use a 24-hour time like 18:30");
const dayOffset = z.number().int().min(-7).max(7);
const duration = z.number().int().min(1).max(1440);

export const vendorInput = z.object({
  name: title.describe("Vendor or crew name, e.g. 'Sharma Caterers'"),
  role: text(100).default("").describe("What they do, e.g. 'Catering'"),
  phone: text(30).default("").describe("Phone with country code, only if the notes give one"),
});
export const taskInput = z.object({
  title: title.describe("Short instruction, e.g. 'Open the dinner buffet'"),
  start_time: time.describe("24-hour local start time, e.g. '18:30'"),
  day_offset: dayOffset.default(0).describe("0 for the event date, 1 for after midnight, -1 for the day before"),
  duration_minutes: duration.default(30),
  location: text(200).default("").describe("Where at the venue"),
  notes: text(1000).default(""),
  vendor: text(200).nullish().describe("Name of the vendor who does it. Leave out for the planner's own tasks"),
});
export const sheetInput = z.object({
  name: title.describe("Event name, e.g. 'Mehta wedding'"),
  date: date.describe("Event date as YYYY-MM-DD"),
  venue: text(200).default(""),
  timezone: timezone.default("Asia/Kolkata").describe("IANA time zone of the venue"),
  vendors: z.array(vendorInput).max(60).default([]),
  tasks: z.array(taskInput).max(300).default([]),
});
export const taskPatch = z.object({
  title: title.optional(), start_time: time.optional(), day_offset: dayOffset.optional(),
  duration_minutes: duration.optional(), location: text(200).optional(), notes: text(1000).optional(),
  vendor: text(200).nullish().describe("Vendor name, or null to give the task back to the planner"),
  done: z.boolean().optional(),
});
export const delayMinutes = z.number().int().min(-240).max(240).refine((n) => n !== 0, "Choose at least one minute");

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const isId = (s: string) => z.uuid().safeParse(s).success;
const log = (c: PoolClient, eventId: string, t: string) =>
  c.query("insert into activity (event_id, text) values ($1, $2)", [eventId, t]);

/** Checks ownership and locks the event, so two changes can't overlap. */
async function own(c: PoolClient, userId: string, eventId: string): Promise<EventInfo> {
  const r = isId(eventId)
    ? await c.query("select * from events where id = $1 and user_id = $2 for update", [eventId, userId]) : null;
  if (!r?.rows[0]) throw new UserError("Run sheet not found");
  return r.rows[0];
}

async function addVendorRow(c: PoolClient, eventId: string, v: z.output<typeof vendorInput>): Promise<string> {
  const { rows } = await c.query(
    "insert into vendors (event_id, name, role, phone, token) values ($1,$2,$3,$4,$5) returning id",
    [eventId, v.name, v.role, v.phone, secret(18)]);
  return rows[0].id;
}

/** Finds a vendor by name, adding them if they are new to this event. */
async function vendorId(c: PoolClient, eventId: string, name: string | null | undefined): Promise<string | null> {
  if (!name?.trim()) return null;
  const { rows } = await c.query("select id, name from vendors where event_id = $1", [eventId]);
  return rows.find((v) => same(v.name, name))?.id ?? addVendorRow(c, eventId, { name: name.trim(), role: "", phone: "" });
}

async function uniqueVendor(c: PoolClient, eventId: string, name: string, except?: string) {
  const { rows } = await c.query("select id, name from vendors where event_id = $1", [eventId]);
  if (rows.some((v) => v.id !== except && same(v.name, name))) throw new UserError(`${name} is already on this run sheet`);
}

async function addTaskRow(c: PoolClient, eventId: string, t: z.output<typeof taskInput>) {
  await c.query(
    `insert into tasks (event_id, vendor_id, title, notes, location, planned_min, start_min, duration_min)
     values ($1,$2,$3,$4,$5,$6,$6,$7)`,
    [eventId, await vendorId(c, eventId, t.vendor), t.title, t.notes, t.location,
      toMinutes(t.start_time, t.day_offset), t.duration_minutes]);
}

export async function createSheet(userId: string, raw: z.input<typeof sheetInput>, via: "claude" | "app"): Promise<string> {
  const s = sheetInput.parse(raw);
  return tx(async (c) => {
    const { rows } = await c.query(
      "insert into events (user_id, name, date, timezone, venue, created_via) values ($1,$2,$3,$4,$5,$6) returning id",
      [userId, s.name, s.date, s.timezone, s.venue, via]);
    const id = rows[0].id as string;
    for (const v of s.vendors) {
      await uniqueVendor(c, id, v.name);
      await addVendorRow(c, id, v);
    }
    for (const t of s.tasks) await addTaskRow(c, id, t);
    await log(c, id, via === "claude" ? `Claude created this run sheet with ${s.tasks.length} tasks` : "Run sheet created");
    return id;
  });
}

export async function listSheets(userId: string) {
  return q<EventInfo & { tasks: number; done: number; vendors: number }>(
    `select e.id, e.name, e.date, e.timezone, e.venue, e.published, e.created_via,
       (select count(*) from tasks t where t.event_id = e.id) as tasks,
       (select count(*) from tasks t where t.event_id = e.id and t.done_at is not null) as done,
       (select count(*) from vendors v where v.event_id = e.id) as vendors
     from events e where e.user_id = $1 order by e.date desc, e.created_at desc`, [userId]);
}

const TASK_COLS = "id, vendor_id, title, notes, location, planned_min, start_min, duration_min, done_at";

export async function getSheet(userId: string, id: string): Promise<FullEvent> {
  const [e] = isId(id) ? await q<EventInfo>(
    "select id, name, date, timezone, venue, published, created_via from events where id = $1 and user_id = $2", [id, userId]) : [];
  if (!e) throw new UserError("Run sheet not found");
  const [vendors, tasks, activity] = await Promise.all([
    q<Vendor>("select id, name, role, phone, token from vendors where event_id = $1 order by created_at", [id]),
    q<Task>(`select ${TASK_COLS} from tasks where event_id = $1 order by start_min, created_at`, [id]),
    q<Activity>("select id, at, text from activity where event_id = $1 order by at desc limit 30", [id]),
  ]);
  return { ...e, vendors, tasks, activity };
}

export const action = z.discriminatedUnion("type", [
  z.object({ type: z.literal("details"), name: title, date, venue: text(200), timezone }),
  z.object({ type: z.literal("publish"), published: z.boolean() }),
  z.object({ type: z.literal("delete") }),
  z.object({ type: z.literal("add_tasks"), tasks: z.array(taskInput).min(1).max(100) }),
  z.object({ type: z.literal("edit_task"), id: z.uuid(), patch: taskPatch }),
  z.object({ type: z.literal("remove_task"), id: z.uuid() }),
  z.object({ type: z.literal("add_vendor"), vendor: vendorInput }),
  z.object({ type: z.literal("edit_vendor"), id: z.uuid(), vendor: vendorInput }),
  z.object({ type: z.literal("remove_vendor"), id: z.uuid() }),
  z.object({ type: z.literal("new_link"), id: z.uuid() }),
  z.object({ type: z.literal("delay"), minutes: delayMinutes, from_task_id: z.uuid().optional() }),
]);
export type Action = z.input<typeof action>;

/** Every change to a run sheet, from the app or from Claude, goes through here. */
export async function change(userId: string, eventId: string, raw: Action, by: string): Promise<void> {
  const a = action.parse(raw);
  await tx(async (c) => {
    const ev = await own(c, userId, eventId);
    const found = (n: number | null, what: string) => { if (!n) throw new UserError(`${what} not found`); };
    switch (a.type) {
      case "details":
        await c.query("update events set name=$2, date=$3, venue=$4, timezone=$5 where id=$1",
          [eventId, a.name, a.date, a.venue, a.timezone]);
        break;
      case "publish":
        if (ev.published === a.published) break;
        await c.query("update events set published=$2 where id=$1", [eventId, a.published]);
        await log(c, eventId, a.published ? "Published. Vendor links are live" : "Unpublished. Vendor links are paused");
        break;
      case "delete":
        await c.query("delete from events where id=$1", [eventId]);
        break;
      case "add_tasks":
        for (const t of a.tasks) await addTaskRow(c, eventId, t);
        await log(c, eventId, `${by} added ${a.tasks.length === 1 ? `"${a.tasks[0].title}"` : `${a.tasks.length} tasks`}`);
        break;
      case "edit_task": {
        const t: Task | undefined =
          (await c.query("select * from tasks where id=$1 and event_id=$2 for update", [a.id, eventId])).rows[0];
        if (!t) throw new UserError("Task not found");
        const p = a.patch;
        const start = toMinutes(p.start_time ?? toClock(t.start_min), p.day_offset ?? dayOf(t.start_min));
        const retimed = start !== t.start_min;
        await c.query(
          `update tasks set title=$2, notes=$3, location=$4, duration_min=$5, start_min=$6, planned_min=$7, vendor_id=$8,
             done_at = case when $9::boolean is null then done_at when $9 then coalesce(done_at, now()) end where id=$1`,
          [a.id, p.title ?? t.title, p.notes ?? t.notes, p.location ?? t.location, p.duration_minutes ?? t.duration_min,
            start, retimed ? start : t.planned_min,
            p.vendor === undefined ? t.vendor_id : await vendorId(c, eventId, p.vendor), p.done ?? null]);
        if (p.done !== undefined && p.done !== !!t.done_at) {
          await log(c, eventId, `${by} ${p.done ? "ticked off" : "reopened"} "${t.title}"`);
        }
        if (retimed) await log(c, eventId, `${by} moved "${p.title ?? t.title}" to ${label(start)}`);
        break;
      }
      case "remove_task": {
        const r = await c.query("delete from tasks where id=$1 and event_id=$2 returning title", [a.id, eventId]);
        found(r.rowCount, "Task");
        await log(c, eventId, `${by} removed "${r.rows[0].title}"`);
        break;
      }
      case "add_vendor":
        await uniqueVendor(c, eventId, a.vendor.name);
        await addVendorRow(c, eventId, a.vendor);
        break;
      case "edit_vendor":
        await uniqueVendor(c, eventId, a.vendor.name, a.id);
        found((await c.query("update vendors set name=$3, role=$4, phone=$5 where id=$1 and event_id=$2",
          [a.id, eventId, a.vendor.name, a.vendor.role, a.vendor.phone])).rowCount, "Vendor");
        break;
      case "remove_vendor":
        found((await c.query("delete from vendors where id=$1 and event_id=$2", [a.id, eventId])).rowCount, "Vendor");
        break;
      case "new_link":
        found((await c.query("update vendors set token=$3 where id=$1 and event_id=$2",
          [a.id, eventId, secret(18)])).rowCount, "Vendor");
        break;
      case "delay": {
        let from = -1_000_000;
        let what = "All open tasks";
        if (a.from_task_id) {
          const { rows } = await c.query("select title, start_min from tasks where id=$1 and event_id=$2", [a.from_task_id, eventId]);
          if (!rows[0]) throw new UserError("Task not found");
          from = rows[0].start_min;
          what = `Open tasks from "${rows[0].title}" on`;
        }
        const r = await c.query(
          "update tasks set start_min = start_min + $2 where event_id=$1 and done_at is null and start_min >= $3",
          [eventId, a.minutes, from]);
        if (!r.rowCount) throw new UserError("There are no open tasks to move");
        await log(c, eventId, `${what} moved ${Math.abs(a.minutes)} min ${a.minutes > 0 ? "later" : "earlier"}`);
      }
    }
  });
}

export async function vendorView(token: string): Promise<VendorView | null> {
  const [v] = await q(
    `select v.id as vid, v.name as vname, v.role, e.id, e.name, e.date, e.timezone, e.venue, e.published
     from vendors v join events e on e.id = v.event_id where v.token = $1`, [token]);
  if (!v) return null;
  const { vid, vname, role, ...event } = v;
  const tasks = event.published
    ? await q<Task>(`select ${TASK_COLS} from tasks where vendor_id = $1 order by start_min, created_at`, [vid]) : [];
  return { event, vendor: { name: vname, role }, tasks };
}

export async function vendorTick(token: string, taskId: string, done: boolean): Promise<void> {
  await tx(async (c) => {
    const { rows } = await c.query(
      `select t.title, t.done_at, e.id as event_id, v.name from vendors v join events e on e.id = v.event_id
       join tasks t on t.vendor_id = v.id where v.token = $1 and t.id = $2 and e.published for update of t`, [token, taskId]);
    const t = rows[0];
    if (!t) throw new UserError("Task not found");
    if (!!t.done_at === done) return;
    await c.query("update tasks set done_at = case when $2::boolean then now() end where id = $1", [taskId, done]);
    await log(c, t.event_id, `${t.name} ${done ? "ticked off" : "reopened"} "${t.title}"`);
  });
}
