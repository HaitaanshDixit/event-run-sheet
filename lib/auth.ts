import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { q } from "./db";

const kdf = promisify(scrypt) as (p: string, s: string, n: number) => Promise<Buffer>;
export const secret = (bytes = 24) => randomBytes(bytes).toString("base64url");
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const COOKIE = "session";
const DAYS = 30;

export type User = { id: string; email: string; name: string; mcp_key: string };

export async function hashPassword(p: string) {
  const salt = secret(16);
  return `${salt}.${(await kdf(p, salt, 64)).toString("base64url")}`;
}

export async function checkPassword(p: string, stored: string) {
  const [salt, hash] = stored.split(".");
  return timingSafeEqual(await kdf(p, salt, 64), Buffer.from(hash, "base64url"));
}

export async function startSession(userId: string) {
  const token = secret(32);
  await q("insert into sessions values ($1, $2, now() + make_interval(days => $3))", [sha(token), userId, DAYS]);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, sameSite: "lax", secure: !!process.env.VERCEL, path: "/", maxAge: DAYS * 86400,
  });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await q("delete from sessions where token_hash = $1", [sha(token)]);
  jar.delete(COOKIE);
}

export async function currentUser(): Promise<User | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const [u] = await q<User>(
    `select u.id, u.email, u.name, u.mcp_key from sessions s join users u on u.id = s.user_id
     where s.token_hash = $1 and s.expires_at > now()`, [sha(token)]);
  return u ?? null;
}

export async function userByKey(key: string): Promise<User | null> {
  const [u] = await q<User>("select id, email, name, mcp_key from users where mcp_key = $1", [key]);
  return u ?? null;
}
