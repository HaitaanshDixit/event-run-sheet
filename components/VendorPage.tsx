"use client";
import { dayOf, label, nowMinutes, prettyDate, stateOf, toClock } from "@/lib/time";
import type { VendorView } from "@/lib/types";
import { useLive } from "./send";

const STATE = { done: "Done", late: "Late", now: "Now", next: "" };

export function VendorPage({ token, initial, serverNow }: { token: string; initial: VendorView; serverNow: number }) {
  const { data, now, error, offline, busy, act } = useLive(`/api/v/${token}`, initial, serverNow, 10);
  const { event: e, vendor, tasks } = data;
  const min = nowMinutes(e.date, e.timezone, now);
  return (
    <main className="wrap mid phone" style={{ paddingTop: 28 }}>
      <p className="soft">{e.name}</p>
      <h1>{vendor.name}</h1>
      <p className="soft">{prettyDate(e.date)}{e.venue && `, ${e.venue}`}</p>
      {error && <p className="error" role="alert">{error}</p>}
      {offline && <p className="error" role="status">Can&apos;t refresh right now. These times may be old.</p>}
      {!e.published ? <p className="panel" style={{ marginTop: 24 }}>The planner is still working on this schedule. Your tasks will show here once it is published.</p>
        : tasks.length === 0 ? <p className="panel" style={{ marginTop: 24 }}>You have no tasks right now.</p>
        : <ol className="tasks" style={{ marginTop: 16 }}>{tasks.map((t) => {
          const s = stateOf(t, min);
          return <li key={t.id} className={`task ${s}`}>
            <div className="time">{toClock(t.start_min)}
              {dayOf(t.start_min) !== 0 && <small>{label(t.start_min).slice(6)}</small>}
              {t.start_min !== t.planned_min && <small>was <s>{toClock(t.planned_min)}</s></small>}</div>
            <div><h3>{t.title}</h3>
              <p className="sm soft">{t.duration_min} min{t.location && `, ${t.location}`}</p>
              {t.notes && <p>{t.notes}</p>}
              {STATE[s] && <span className={`tag ${s}`}>{STATE[s]}</span>}
              <button className={`btn tick ${t.done_at ? "" : "main"}`} disabled={busy}
                onClick={() => act({ task_id: t.id, done: !t.done_at })}>{t.done_at ? "Undo" : "Mark as done"}</button></div>
          </li>;
        })}</ol>}
      <p className="sm soft" style={{ marginTop: 24 }}>Times update by themselves. Keep this page open on the day.</p>
    </main>
  );
}
