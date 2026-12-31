import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { userByKey } from "@/lib/auth";
import { BRAND } from "@/lib/brand";
import { handle, origin, problem } from "@/lib/http";
import { mcpServer } from "@/lib/mcp";

type Ctx = { params: Promise<{ key: string }> };

// Each request stands alone, so this works on serverless hosting.
export const POST = (req: Request, { params }: Ctx) => handle(async () => {
  const user = await userByKey((await params).key);
  if (!user) return problem("This connector link is not valid. Copy the current one from the app", 404);
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await mcpServer(user, origin(req.headers)).connect(transport);
  return transport.handleRequest(req);
});

const notAllowed = () => new Response(null, { status: 405, headers: { Allow: "POST" } });
export const DELETE = notAllowed;

const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<meta name="robots" content="noindex"><meta name="referrer" content="no-referrer"><title>${BRAND} connector for Claude</title>
<style>body{font:17px/1.6 system-ui,sans-serif;color:#241a33;max-width:600px;margin:12vh auto;padding:0 20px}h1{line-height:1.2}</style></head>
<body><h1>This link is for Claude</h1>
<p>It is the ${BRAND} MCP server link, so there is nothing to see in a browser. Add it to Claude instead:</p>
<ol><li>Copy this page's address.</li>
<li>Open <a href="https://claude.ai/customize/connectors">Claude's connectors page</a>, choose Add, then Add custom connector.</li>
<li>Paste the address and name it ${BRAND}. If Claude asks how to sign in, choose No sign-in.</li>
<li>Start a new chat and ask Claude to make a run sheet for an event.</li></ol>
<p><a href="/">Go to the ${BRAND} app</a></p></body></html>`;

// MCP clients get the standard refusal. A person who opens the link in a browser gets directions.
export const GET = (req: Request) => req.headers.get("accept")?.includes("text/html")
  ? new Response(PAGE, { headers: { "content-type": "text/html; charset=utf-8" } }) : notAllowed();
