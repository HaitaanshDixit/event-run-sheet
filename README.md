# Daycue

Live run sheets for event planners. The planner's own Claude turns notes into a timed schedule, the planner edits and publishes it, and each vendor ticks off their tasks from a private link.

There is no AI in this app and no AI key. Claude connects to it through MCP and does all the thinking.

## Run it locally

Needs Node 22 and Postgres. Tables are created on first use.

```
npm install
DATABASE_URL=postgres://user:password@localhost:5432/runsheet npm run dev
```

With the app running, `npm test` checks the whole flow, including the MCP connection. Set `BASE_URL` to test another address. The tests create accounts, so don't point them at the live app.

## Put it live

1. Import this repository in Vercel.
2. Add a Neon Postgres database to the project from Vercel's Storage tab, in Singapore to match `vercel.json`. It sets `DATABASE_URL`.
3. Redeploy.

## Connect Claude

Log in, open **Connect Claude**, and follow the steps there. Each account has its own private connector link.

## Where things are

- `lib/events.ts`: every rule about run sheets, used by both the app and Claude
- `lib/mcp.ts`: the actions Claude can take
- `app/v/[token]`: the vendor's phone page
