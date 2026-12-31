import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { NewKey } from "@/components/forms";
import { Bar, Copy } from "@/components/ui";
import { currentUser } from "@/lib/auth";
import { BRAND } from "@/lib/brand";
import { origin } from "@/lib/http";

export const metadata = { title: "Connect Claude" };

const EXAMPLE = "Make a run sheet for the Mehta wedding on 14 February 2027 at Leela Palace, Bengaluru. Decor by Bloom Studio from 10 am, Sharma Caterers set up at 4, baraat at 5:30 with DJ Rohan, pheras at 7, dinner at 8:30, photos by Lens & Light all evening, vidaai at half past midnight.";

export default async function Connect() {
  const user = await currentUser();
  if (!user) redirect("/login");
  const url = `${origin(await headers())}/api/mcp/${user.mcp_key}`;
  return (
    <div className="wrap">
      <Bar user={user.name} />
      <main className="mid stack" style={{ gap: 24 }}>
        <h1>Connect Claude</h1>
        <section className="panel stack">
          <h2>Your private connector link</h2>
          <p className="code">{url}</p>
          <div className="row"><Copy text={url} label="Copy link" className="btn main small" /><NewKey /></div>
          <p className="sm soft">Anyone with this link can see and change your run sheets. Replace it if it gets out.</p>
        </section>
        <section className="stack">
          <h2>Add it to Claude</h2>
          <ol style={{ margin: 0, paddingLeft: 22 }}>
            <li>Open the <a href="https://claude.ai/customize/connectors" target="_blank" rel="noreferrer">connectors page in Claude</a>.</li>
            <li>Choose Add, then Add custom connector.</li>
            <li>Paste the link above and name it {BRAND}.</li>
            <li>Choose No sign-in if Claude asks how to sign in, then add it.</li>
            <li>Start a new chat, check that {BRAND} is on, and ask for a run sheet.</li>
          </ol>
        </section>
        <section className="stack"><h2>Try this request</h2><p className="code">{EXAMPLE}</p><div><Copy text={EXAMPLE} label="Copy request" /></div></section>
      </main>
    </div>
  );
}
