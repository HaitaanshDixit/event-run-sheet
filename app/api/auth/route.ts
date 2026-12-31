import { z } from "zod";
import { checkPassword, hashPassword, secret, startSession } from "@/lib/auth";
import { q } from "@/lib/db";
import { handle, json, problem } from "@/lib/http";

const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email"));
const body = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("login"), email, password: z.string().max(200) }),
  z.object({
    mode: z.literal("signup"), email, name: z.string().trim().min(1, "Enter your name").max(100),
    password: z.string().min(8, "Use a password of at least 8 characters").max(200),
  }),
]);

export const POST = (req: Request) => handle(async () => {
  const b = body.parse(await json(req));
  if (b.mode === "signup") {
    const [u] = await q(
      "insert into users (email, name, pass, mcp_key) values ($1,$2,$3,$4) on conflict (email) do nothing returning id",
      [b.email, b.name, await hashPassword(b.password), secret()]);
    if (!u) return problem("That email already has an account. Log in instead", 409);
    await startSession(u.id);
  } else {
    const [u] = await q("select id, pass from users where email = $1", [b.email]);
    if (!u || !(await checkPassword(b.password, u.pass))) return problem("Wrong email or password", 401);
    await startSession(u.id);
  }
  return Response.json({ ok: true });
});
