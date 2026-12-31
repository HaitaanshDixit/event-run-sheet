import { currentUser } from "@/lib/auth";
import { createSheet, sheetInput } from "@/lib/events";
import { handle, json, problem } from "@/lib/http";

export const POST = (req: Request) => handle(async () => {
  const user = await currentUser();
  if (!user) return problem("Log in first", 401);
  return Response.json({ id: await createSheet(user.id, sheetInput.parse(await json(req)), "app") });
});
