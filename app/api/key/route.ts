import { currentUser, secret } from "@/lib/auth";
import { q } from "@/lib/db";
import { handle, json, problem } from "@/lib/http";

export const POST = (req: Request) => handle(async () => {
  await json(req);
  const user = await currentUser();
  if (!user) return problem("Log in first", 401);
  await q("update users set mcp_key = $2 where id = $1", [user.id, secret()]);
  return Response.json({ ok: true });
});
