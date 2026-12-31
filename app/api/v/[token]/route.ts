import { z } from "zod";
import { vendorTick, vendorView } from "@/lib/events";
import { handle, json, problem } from "@/lib/http";

type Ctx = { params: Promise<{ token: string }> };
const tick = z.object({ task_id: z.uuid(), done: z.boolean() });

async function view(token: string) {
  const v = await vendorView(token);
  return v ? Response.json(v) : problem("This link no longer works", 404);
}

export const GET = (_: Request, { params }: Ctx) => handle(async () => view((await params).token));

export const POST = (req: Request, { params }: Ctx) => handle(async () => {
  const { token } = await params;
  const t = tick.parse(await json(req));
  await vendorTick(token, t.task_id, t.done);
  return view(token);
});
