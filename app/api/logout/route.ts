import { endSession } from "@/lib/auth";
import { handle, json } from "@/lib/http";

export const POST = (req: Request) => handle(async () => {
  await json(req);
  await endSession();
  return Response.json({ ok: true });
});
