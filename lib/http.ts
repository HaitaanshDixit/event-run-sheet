import { ZodError } from "zod";
import { UserError } from "./events";

export const problem = (error: string, status = 400) => Response.json({ error }, { status });

/** The message to show for a known problem, or null for a bug. */
export function explain(e: unknown): string | null {
  if (e instanceof UserError) return e.message;
  if (e instanceof ZodError) return e.issues.map((i) => i.message).join(". ");
  return null;
}

/** Runs a handler and turns known problems into readable replies. */
export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (e) {
    const known = explain(e);
    if (known) return problem(known, known.endsWith("not found") ? 404 : 400);
    if (e instanceof SyntaxError) return problem("Send JSON");
    console.error(e);
    return problem("Something went wrong. Try again", 500);
  }
}

// Another site can't make a browser send JSON here without permission, so this blocks forged posts.
export async function json(req: Request): Promise<unknown> {
  if (!req.headers.get("content-type")?.startsWith("application/json")) throw new UserError("Send JSON");
  return req.json();
}

export function origin(h: Headers): string {
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  return `${h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https")}://${host}`;
}
