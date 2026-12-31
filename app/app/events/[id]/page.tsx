import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { Sheet } from "@/components/Sheet";
import { Bar } from "@/components/ui";
import { currentUser } from "@/lib/auth";
import { getSheet, UserError } from "@/lib/events";
import { origin } from "@/lib/http";

export const metadata = { title: "Run sheet" };

export default async function EventPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) redirect("/login");
  const sheet = await getSheet(user.id, (await params).id).catch((e) => {
    if (e instanceof UserError) notFound();
    throw e;
  });
  return <div className="wrap"><Bar user={user.name} /><Sheet initial={JSON.parse(JSON.stringify(sheet))} serverNow={Date.now()} origin={origin(await headers())} /></div>;
}
