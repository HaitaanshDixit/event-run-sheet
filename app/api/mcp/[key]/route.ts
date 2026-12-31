import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { userByKey } from "@/lib/auth";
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
export const GET = notAllowed;
export const DELETE = notAllowed;
