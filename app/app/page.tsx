import Link from "next/link";
import { redirect } from "next/navigation";
import { NewSheet } from "@/components/forms";
import { Bar } from "@/components/ui";
import { currentUser } from "@/lib/auth";
import { listSheets } from "@/lib/events";
import { prettyDate } from "@/lib/time";

export const metadata = { title: "Run sheets" };

export default async function Sheets() {
  const user = await currentUser();
  if (!user) redirect("/login");
  const sheets = await listSheets(user.id);
  return (
    <div className="wrap">
      <Bar user={user.name} />
      <main className="stack" style={{ gap: 24 }}>
        <h1>Run sheets</h1>
        {sheets.length === 0 ? (
          <div className="panel stack">
            <h2>Make your first run sheet from Claude</h2>
            <p>Connect Claude once, then type something like: &ldquo;Make a run sheet for the Mehta wedding on 14 February at Leela Palace. Baraat at 5, dinner at 8, Sharma Caterers and DJ Rohan.&rdquo;</p>
            <div><Link className="btn main" href="/connect">Connect Claude</Link></div>
          </div>
        ) : (
          <ul className="sheets">{sheets.map((s) => (
            <li key={s.id}><Link href={`/app/events/${s.id}`}>
              <strong>{s.name}</strong><span className="soft">{prettyDate(s.date)}{s.venue && `, ${s.venue}`}</span>
              <span className="end row"><span className="sm soft">{s.done} of {s.tasks} done</span>
                <span className={`tag ${s.published ? "live" : "draft"}`}>{s.published ? "Live" : "Draft"}</span></span>
            </Link></li>))}</ul>
        )}
        <div><NewSheet /></div>
      </main>
    </div>
  );
}
