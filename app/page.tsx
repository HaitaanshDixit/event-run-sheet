import Link from "next/link";
import { Bar } from "@/components/ui";

export default function Home() {
  return (
    <div className="wrap">
      <Bar />
      <main>
        <section className="hero">
          <h1>Your event plan, live on every vendor&apos;s phone</h1>
          <p>Paste your planning notes into Claude and get a timed run sheet. Each vendor gets a link to their own tasks. When something runs late, move everyone&apos;s times with one press.</p>
          <div className="row"><Link className="btn main" href="/login">Get started</Link></div>
        </section>
        <section className="three">
          <div><h2>Claude writes the plan</h2><p className="soft">Connect your own Claude account and describe the event in your own words.</p></div>
          <div><h2>You stay in charge</h2><p className="soft">Check every time and task, change what you like, then publish to vendors.</p></div>
          <div><h2>Everyone sees the same day</h2><p className="soft">Vendors tick off tasks without a login, and you see what is done, due and late.</p></div>
        </section>
      </main>
    </div>
  );
}
