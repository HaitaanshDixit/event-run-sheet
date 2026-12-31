"use client";
import { useState } from "react";
import type { Action } from "@/lib/events";
import { dayOf, label, nowMinutes, prettyDate, stateOf, toClock } from "@/lib/time";
import type { FullEvent, Task, Vendor } from "@/lib/types";
import { useLive } from "./send";
import { Copy, formData, Sure } from "./ui";

type Act = (a: Action) => Promise<boolean>;
const STATE = { done: "Done", late: "Late", now: "Now", next: "" };

function TaskForm({ task, vendors, act, close }: { task?: Task; vendors: Vendor[]; act: Act; close: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <form className="editing stack" onSubmit={async (e) => {
      const f = formData(e);
      const t = {
        title: f.title, start_time: f.start_time, day_offset: Number(f.day_offset), duration_minutes: Number(f.duration_minutes),
        location: f.location, notes: f.notes, vendor: f.vendor || null,
      };
      setBusy(true);
      const ok = await act(task ? { type: "edit_task", id: task.id, patch: t } : { type: "add_tasks", tasks: [t] });
      setBusy(false);
      if (ok) close();
    }}>
      <div className="fields">
        <label className="wide">Task<input name="title" defaultValue={task?.title} required maxLength={200} autoFocus /></label>
        <label>Starts<input name="start_time" type="time" defaultValue={task ? toClock(task.start_min) : "18:00"} required /></label>
        <label>Day<select name="day_offset" defaultValue={task ? dayOf(task.start_min) : 0}>
          {[...new Set([-1, 0, 1, task ? dayOf(task.start_min) : 0])].sort((a, b) => a - b).map((d) =>
            <option key={d} value={d}>{d === 0 ? "Event day" : d === 1 ? "Day after" : d === -1 ? "Day before" : `${d > 0 ? "+" : ""}${d} days`}</option>)}
        </select></label>
        <label>Minutes<input name="duration_minutes" type="number" min={1} max={1440} defaultValue={task?.duration_min ?? 30} required /></label>
        <label>Who<select name="vendor" defaultValue={vendors.find((v) => v.id === task?.vendor_id)?.name ?? ""}>
          <option value="">You (planner)</option>
          {vendors.map((v) => <option key={v.id}>{v.name}</option>)}
        </select></label>
        <label>Where<input name="location" defaultValue={task?.location} maxLength={200} /></label>
        <label className="wide">Notes<textarea name="notes" rows={2} defaultValue={task?.notes} maxLength={1000} /></label>
      </div>
      <div className="row">
        <button className="btn main small" disabled={busy}>{task ? "Save task" : "Add task"}</button>
        <button type="button" className="btn small" onClick={close}>Cancel</button>
        {task && <Sure label="Remove task" onYes={async () => { if (await act({ type: "remove_task", id: task.id })) close(); }} />}
      </div>
    </form>
  );
}

function VendorForm({ vendor, act, close }: { vendor?: Vendor; act: Act; close: () => void }) {
  return (
    <form className="stack" onSubmit={async (e) => {
      const f = formData(e);
      const v = { name: f.name, role: f.role, phone: f.phone };
      if (await act(vendor ? { type: "edit_vendor", id: vendor.id, vendor: v } : { type: "add_vendor", vendor: v })) close();
    }}>
      <label>Name<input name="name" defaultValue={vendor?.name} required maxLength={200} autoFocus /></label>
      <label>Role<input name="role" defaultValue={vendor?.role} maxLength={100} /></label>
      <label>Phone with country code<input name="phone" type="tel" defaultValue={vendor?.phone} maxLength={30} /></label>
      <div className="row">
        <button className="btn main small">Save</button>
        <button type="button" className="btn small" onClick={close}>Cancel</button>
        {vendor && <Sure label="Replace link" onYes={() => act({ type: "new_link", id: vendor.id })} />}
        {vendor && <Sure label="Remove" onYes={async () => { if (await act({ type: "remove_vendor", id: vendor.id })) close(); }} />}
      </div>
    </form>
  );
}

export function Sheet({ initial, serverNow, origin }: { initial: FullEvent; serverNow: number; origin: string }) {
  const { data: e, now, error, offline, busy, act: post } = useLive(`/api/events/${initial.id}`, initial, serverNow, 5);
  const act: Act = post;
  const [open, setOpen] = useState(""); // which form is open: a task id, a vendor id, or a name below
  const [from, setFrom] = useState("");
  const close = () => setOpen("");
  const min = nowMinutes(e.date, e.timezone, now);
  const by = new Map(e.vendors.map((v) => [v.id, v.name]));
  const states = e.tasks.map((t) => stateOf(t, min));
  const count = (s: string) => states.filter((x) => x === s).length;
  const openTasks = e.tasks.filter((t) => !t.done_at);
  const fromId = openTasks.some((t) => t.id === from) ? from : "";
  const clock = new Intl.DateTimeFormat("en-GB", { timeZone: e.timezone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

  return <>
    <header className="top">
      <div>
        <div className="row" style={{ marginBottom: 6 }}>
          <span className={`tag ${e.published ? "live" : "draft"}`}>{e.published ? "Live" : "Draft"}</span>
          {e.created_via === "claude" && <span className="tag">Created from Claude</span>}
        </div>
        <h1>{e.name}</h1>
        <p className="soft">{prettyDate(e.date)}{e.venue && `, ${e.venue}`}</p>
      </div>
      <div className="row">
        <button className="btn" onClick={() => setOpen("details")}>Edit details</button>
        {e.published
          ? <Sure className="btn" label="Unpublish" onYes={() => act({ type: "publish", published: false })} />
          : <button className="btn main" disabled={busy} onClick={() => act({ type: "publish", published: true })}>Publish to vendors</button>}
      </div>
    </header>

    {open === "details" && (
      <form className="panel stack" style={{ marginBottom: 20 }} onSubmit={async (x) => {
        const f = formData(x);
        if (await act({ type: "details", name: f.name, date: f.date, venue: f.venue, timezone: f.timezone })) close();
      }}>
        <div className="fields">
          <label>Event name<input name="name" defaultValue={e.name} required maxLength={200} /></label>
          <label>Date<input name="date" type="date" defaultValue={e.date} required /></label>
          <label>Venue<input name="venue" defaultValue={e.venue} maxLength={200} /></label>
          <label>Time zone<input name="timezone" defaultValue={e.timezone} required /></label>
        </div>
        <div className="row"><button className="btn main small">Save details</button>
          <button type="button" className="btn small" onClick={close}>Cancel</button>
          <Sure label="Delete run sheet" onYes={async () => { if (await act({ type: "delete" })) location.href = "/app"; }} /></div>
      </form>)}
    {error && <p className="error" role="alert" style={{ marginBottom: 16 }}>{error}</p>}
    {offline && <p className="error" role="status" style={{ marginBottom: 16 }}>Can&apos;t refresh right now. Trying again.</p>}

    <div className="cols">
      <main>
        <section className="panel stack" style={{ marginBottom: 12 }}>
          <div className="row"><strong>{count("done")} of {e.tasks.length} done</strong>
            {count("now") > 0 && <span className="tag now">{count("now")} happening now</span>}
            {count("late") > 0 && <span className="tag late">{count("late")} late</span>}</div>
          <div className="meter"><i style={{ width: `${e.tasks.length ? (count("done") / e.tasks.length) * 100 : 0}%` }} /></div>
          {openTasks.length > 0 && <div className="row">
            <label style={{ flex: "1 1 220px" }}>Running late? Move
              <select value={fromId} onChange={(x) => setFrom(x.target.value)}>
                <option value="">every open task</option>
                {openTasks.map((t) => <option key={t.id} value={t.id}>from {toClock(t.start_min)} {t.title}</option>)}
              </select></label>
            <div className="row" style={{ alignSelf: "end" }}>{[-10, 5, 10, 20, 30].map((m) =>
              <button key={m} className="btn small" style={{ minHeight: 42 }} disabled={busy}
                aria-label={`Move ${Math.abs(m)} minutes ${m > 0 ? "later" : "earlier"}`}
                onClick={() => act({ type: "delay", minutes: m, ...(fromId && { from_task_id: fromId }) })}>{m > 0 ? `+${m}` : `−${-m}`} min</button>)}</div>
          </div>}
        </section>

        <ol className="tasks">{e.tasks.map((t, i) => open === t.id
          ? <li key={t.id}><TaskForm task={t} vendors={e.vendors} act={act} close={close} /></li>
          : <li key={t.id} className={`task ${states[i]}`}>
            <div className="time">{toClock(t.start_min)}
              {dayOf(t.start_min) !== 0 && <small>{label(t.start_min).slice(6)}</small>}
              {t.start_min !== t.planned_min && <small>was <s>{toClock(t.planned_min)}</s></small>}</div>
            <div><h3>{t.title}</h3>
              <p className="sm soft">{(t.vendor_id && by.get(t.vendor_id)) || "You"}, {t.duration_min} min{t.location && `, ${t.location}`}</p>
              {t.notes && <p className="sm">{t.notes}</p>}
              {STATE[states[i]] && <span className={`tag ${states[i]}`}>{STATE[states[i]]}{t.done_at && ` at ${clock.format(new Date(t.done_at))}`}</span>}</div>
            <div className="acts">
              <button className="btn small" disabled={busy} onClick={() => act({ type: "edit_task", id: t.id, patch: { done: !t.done_at } })}>{t.done_at ? "Reopen" : "Tick off"}</button>
              <button className="btn small" aria-label={`Edit ${t.title}`} onClick={() => setOpen(t.id)}>Edit</button></div>
          </li>)}</ol>
        {open === "task" ? <TaskForm vendors={e.vendors} act={act} close={close} />
          : <button className="btn" style={{ marginTop: 16 }} onClick={() => setOpen("task")}>Add a task</button>}
      </main>

      <aside className="stack" style={{ gap: 32 }}>
        <section><h2>Vendors</h2>
          <p className="sm soft">{e.published ? "Send each vendor their own link. No login needed." : "Links start working when you publish."}</p>
          <ul className="vendors">{e.vendors.map((v) => {
            const url = `${origin}/v/${v.token}`;
            const mine = e.tasks.filter((t) => t.vendor_id === v.id);
            const msg = `Hi ${v.name}, here is your live schedule for ${e.name}: ${url}`;
            return <li key={v.id}>{open === v.id ? <VendorForm vendor={v} act={act} close={close} /> : <>
              <strong>{v.name}</strong>
              <p className="sm soft">{v.role && `${v.role}, `}{mine.filter((t) => t.done_at).length} of {mine.length} done</p>
              <div className="row" style={{ gap: 6, marginTop: 6 }}>
                <Copy text={url} label="Copy link" />
                <a className="btn small" target="_blank" rel="noreferrer" href={`https://wa.me/${v.phone.replace(/\D/g, "")}?text=${encodeURIComponent(msg)}`}>WhatsApp</a>
                <a className="btn small" target="_blank" rel="noreferrer" href={url}>Open</a>
                <button className="btn small" aria-label={`Edit ${v.name}`} onClick={() => setOpen(v.id)}>Edit</button></div></>}</li>;
          })}</ul>
          {open === "vendor" ? <VendorForm act={act} close={close} />
            : <button className="btn small" style={{ marginTop: 12 }} onClick={() => setOpen("vendor")}>Add a vendor</button>}
        </section>
        <section><h2>Activity</h2>
          <ul className="log">{e.activity.map((a) => <li key={a.id}><time>{clock.format(new Date(a.at))}</time><span>{a.text}</span></li>)}</ul></section>
      </aside>
    </div>
  </>;
}
