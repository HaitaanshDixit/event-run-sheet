import { currentUser } from "@/lib/auth";
import { action, change, getSheet } from "@/lib/events";
import { handle, json, problem } from "@/lib/http";

type Ctx = { params: Promise<{ id: string }> };

export const GET = (_: Request, { params }: Ctx) => handle(async () => {
  const user = await currentUser();
  if (!user) return problem("Log in first", 401);
  return Response.json(await getSheet(user.id, (await params).id));
});

export const POST = (req: Request, { params }: Ctx) => handle(async () => {
  const user = await currentUser();
  if (!user) return problem("Log in first", 401);
  const { id } = await params;
  const a = action.parse(await json(req));
  await change(user.id, id, a, user.name);
  return Response.json(a.type === "delete" ? { deleted: true } : await getSheet(user.id, id));
});
