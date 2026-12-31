// Task times are whole minutes from midnight on the event date.
// A value of 1440 or more falls on the following day (a 00:30 send-off is 1470).
export function toMinutes(hhmm: string, dayOffset = 0): number {
  const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(hhmm.trim());
  if (!m) throw new Error(`"${hhmm}" is not a 24-hour time like 18:30`);
  return dayOffset * 1440 + Number(m[1]) * 60 + Number(m[2]);
}

export function toClock(min: number): string {
  const t = ((min % 1440) + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

export const dayOf = (min: number) => Math.floor(min / 1440);

/** "18:30", or "00:30 (+1 day)" when it falls on another day. */
export function label(min: number): string {
  const d = dayOf(min);
  return toClock(min) + (d === 0 ? "" : ` (${d > 0 ? "+" : ""}${d} day${Math.abs(d) === 1 ? "" : "s"})`);
}

/** Minutes from midnight on the event date to `now`, on the event's own clock. */
export function nowMinutes(date: string, timeZone: string, now = new Date()): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    }).formatToParts(now).map((x) => [x.type, x.value]),
  );
  const [y, m, d] = date.split("-").map(Number);
  const days = (Date.UTC(+p.year, +p.month - 1, +p.day) - Date.UTC(y, m - 1, d)) / 86400000;
  return days * 1440 + +p.hour * 60 + +p.minute;
}

export type TaskState = "done" | "late" | "now" | "next";
export function stateOf(t: { done_at: string | null; start_min: number; duration_min: number }, now: number): TaskState {
  if (t.done_at) return "done";
  if (now >= t.start_min + t.duration_min) return "late";
  return now >= t.start_min ? "now" : "next";
}

export function prettyDate(date: string): string {
  return new Date(date + "T00:00:00Z").toLocaleDateString("en-IN", {
    weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
  });
}
