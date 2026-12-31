# Daycue

Live run sheets for event planners. The planner describes an event to Claude, Claude turns it into a timed schedule inside Daycue, and every vendor follows and ticks off their own tasks from a private link.

**Live app: https://event-run-sheet.vercel.app**

No AI in this app and no AI key. Claude connects to it through MCP and does all the thinking.

## The problem

A wedding can have twenty vendors working from one plan. The plan usually lives in a document or a chat message, so it is out of date as soon as something runs late. Claude can write a good schedule, but it can't give twenty people a page that stays current, collect their progress, or move everyone's times during the event. Daycue does that part.

## System design

```mermaid
flowchart LR
  P[Planner] -->|types a request| C[Planner's own Claude]
  C -->|MCP actions| A[Daycue on Vercel]
  P -->|checks, edits, publishes| A
  V[Vendors' phones] -->|private link, tick off tasks| A
  A <-->|saves and reads| D[(Neon Postgres)]
```

| Part | What it does |
|---|---|
| Claude | Reads the planner's notes, works out tasks and times, and decides which action to call |
| MCP connector | Passes Claude's actions to Daycue and sends the results back |
| Planner's pages | Edit tasks and vendors, publish, follow progress, move times when the event runs late |
| Vendor page | Shows one vendor only their own tasks, with no login |
| Shared rules | Check and save every change, whether it came from Claude, the planner or a vendor |
| Database | Keeps accounts, events, vendors, tasks and the activity log |

The main design choices:

- **One set of rules.** Claude and the website change run sheets through the same code, so Claude can't skip a check that the website makes.
- **A person approves.** Everything Claude creates starts as a draft. Vendors see nothing until the planner publishes, and Claude has no action for publishing.
- **Private by link.** Each planner has their own connector link and each vendor has their own page link. Both are long random codes and can be replaced if they get out.
- **Simple live updates.** Open pages ask for changes every few seconds: 5 for the planner, 10 for vendors. This needs no extra service and suits schedules measured in minutes.
- **Original times are kept.** When tasks move, the app remembers the planned time, so everyone sees both the new time and the old one.

## How the workflow runs

1. **Connect.** The planner signs up and adds their private connector link to Claude, once.
2. **Ask.** They type something like "Make a run sheet for the Mehta wedding on 14 February, baraat at 5:30, dinner at 8:30".
3. **Create.** Claude works out the tasks, times and vendors and sends them to Daycue, which checks and saves them as a draft. Claude replies with a link to it.
4. **Edit.** The planner opens the draft in the app and changes anything that is wrong.
5. **Publish.** Vendor links go live, and the planner sends each vendor theirs by WhatsApp or any other way.
6. **Run the day.** Vendors tick off tasks on their phones. The planner sees what is done, happening now and late.
7. **Handle delays.** The planner presses "+20 min", or tells Claude "we're running 20 minutes late". Unfinished tasks move, and vendors see the new times.

## The role of MCP

MCP (Model Context Protocol) is the standard way to connect an app to Claude. Daycue offers Claude a short list of actions, and Claude picks the right one from what the planner types.

| Action | What Claude can do with it |
|---|---|
| `create_run_sheet` | Create a draft event with its vendors and tasks |
| `list_run_sheets` | Find the planner's events |
| `get_run_sheet` | Read an event, including what is done or late |
| `add_tasks` | Add tasks, and any new vendors they name |
| `update_task` | Change a task's time, vendor, place, notes or status |
| `remove_task` | Delete a task |
| `delay_tasks` | Move unfinished tasks later or earlier |

For example, "give the family portraits to DJ Rohan" becomes a `get_run_sheet` call to find the task, then an `update_task` call to change its vendor.

This is why the app needs no AI of its own. Claude understands the words, MCP carries the instruction, and Daycue carries it out. The AI use is covered by the planner's own Claude plan.

## What Vercel and Neon do

**Vercel runs the app.** It hosts the website, the vendor pages and the MCP connector at one public address. It is linked to this GitHub repository, so each push to `main` is built and put live. Code runs only when a request comes in, so there is no server to look after.

**Neon stores the data.** It is a hosted Postgres database, added to the project through Vercel, which gives the app its connection details. That is why events are still there after the Claude chat ends. The app creates its own tables on first use.

Both have a free plan, and this first version runs on them.

## Conclusion

The assignment asked for a business that runs on Claude with no AI inside it. Daycue meets each requirement:

| The assignment asked for | How Daycue does it |
|---|---|
| Work from Claude | A typed request creates a real run sheet in the app |
| Let a person change it | The planner edits every task, vendor and detail, then publishes |
| Be live on the internet | It runs at https://event-run-sheet.vercel.app |
| Have no AI inside | It has no AI service, library or key |
| Not be a website builder or online shop | It runs the live schedule of an event |

Claude writes the plan once. Daycue keeps it live, shares it with everyone who needs it, and keeps working after the chat ends. The planner's Claude plan covers the AI, so Daycue only pays for hosting.

## Run it locally

Needs Node 22 and Postgres.

```
npm install
DATABASE_URL=postgres://user:password@localhost:5432/runsheet npm run dev
```

With the app running, `npm test` checks the whole flow, including the MCP connection. The tests create accounts, so don't point them at the live app.
