# MercAI Customer Care

A customer support portal, team inbox and training laboratory for Brittney’s Marketplace. This standalone distribution runs the support module against fictional identities, local SQLite and an in-memory object store. It includes the support service and its tests. The storefront, hosted authentication, deployment history, credentials and customer data remain outside this distribution.

[Customer portal](https://shop.mercsearch.com/care) · [Try the interactive demo](https://shop.mercsearch.com/care?view=demo)

![MercAI Customer Care home](docs/MercAI-Portal.jpg)

![Owner overview using synthetic data](docs/MercAI-Overview.jpg)

## Run locally

Install Node.js 24 or later with npm. From this directory run

```sh
npm install
npm test
npm run dev
```

Use [127.0.0.1:5173](http://127.0.0.1:5173/) on the same machine. The server requires that exact loopback address and port. Stop it with Ctrl+C.

| View | What to try |
| --- | --- |
| [Workspace demo](http://127.0.0.1:5173/care?view=demo) | Explore simulated conversations, inspect trends, then run a training batch. |
| [Customer portal](http://127.0.0.1:5173/care) | Search public help, chat with MercAI and submit a guest request. Use the same browser to read replies. |
| [Staff desk](http://127.0.0.1:5173/care?view=desk) | Start with the owner identity to inspect local tickets and administration. |

The default identity is a guest. Guest conversations can be accessed on this browser for up to 30 days using a secure cookie. Clearing cookies removes access. Guest chat stays in the tab unless the visitor sends a request. Account orders, uploads and staff functions remain protected. To test authenticated workflows, restart with a process-level identity. Choose `customer` or `owner`.

**macOS or Linux**

```sh
CARE_LOCAL_ID=owner npm run dev
```

**PowerShell**

```powershell
$env:CARE_LOCAL_ID = 'owner'
npm run dev
Remove-Item Env:CARE_LOCAL_ID
```

Every browser connected to this local process shares the selected identity. A restart clears local database records, files and snapshots. Never use real credentials, tickets or personal information. Do not expose the development process through a tunnel, forwarding rule or public interface.

## Try a complete support case

1. Start the process with the owner identity. Open the customer portal, select the fictional DEMO1001 order and report a damaged item.
2. Open the staff desk in another tab. Locate that ticket, read its summary and add an internal note. Reply to the customer and request approval before discussing compensation.
3. Reload the customer tab. Check that the public reply appears and the internal note stays private. Resolve the case and leave a rating.
4. Review the desk and compare those local results with the separate simulated dashboard. In the Training Lab, compare classification errors or score a two-turn practice conversation.

## Architecture

```mermaid
flowchart TD
  UI["React interface"] --> Portal["Customer portal"]
  UI --> Desk["Staff desk"]
  UI --> Demo["Simulated workspace"]
  Demo --> Lab["Training lab"]
  Portal --> API["Support API"]
  Desk --> API
  API --> Guard["Identity and tenant checks"]
  Guard --> Rules["Triage and case workflows"]
  Rules --> SQL["SQLite records"]
  Rules --> Files["Private in-memory files"]
  Lab --> Engine["Local classification model"]
  Rules --> Engine
```

| Area | Included behavior | Boundaries |
| --- | --- | --- |
| Customer assistance | English, Spanish and French intent routing, case summaries, sentiment cues and templated responses | The local model can misclassify messages. Verify recommendations. |
| Portal | Help, order-linked cases, requests for a human, attachments and feedback | Voice controls depend on browser support and permissions. Local identity is synthetic. |
| Inbox | Assignment, priority, deadlines, escalation, notes and follow-up dates | Overdue state is calculated on read. No scheduled outbound reminders run in the local process. |
| Channels | Live chat and provider adapters for email, SMS, social messages and callback requests | Local external delivery and webhook ingestion are disabled. A phone adapter can request a spoken callback with authorized configuration. |
| Reports | Ticket and response metrics, feedback, activity and reporting ledger | Results reflect loaded records. Approval and ledger entries never transfer funds. |
| Automation | Duplicate hints, routing, risk flags, draft responses and help articles | People review sensitive actions, suspected abuse and published guidance. |
| Team | Per-workspace members, shifts, availability, chat and supervisor scoring | Local role selection is for tests. Hosted integrations must authenticate users separately. |
| Commerce | Linked order reads and ten provider lookup adapters | No production credentials, continuous synchronization or payment execution. |
| Controls | Role checks, optional authenticator setup, revision checks, events and selective recovery | Local file storage is temporary. Hosted deployments need transport and storage protection, retention controls and tested backups. |
| Interface | Responsive views, themes and navigation | Marketplace navigation leads to a local guide. No ChatGPT sign-in button is shown in Customer Care. |
| Engineering | Node tests, development API adapter, Vite build and technical notes | The development server is only for local use. |
| Training | Synthetic batches up to 10,000 cases, error inspection, CSV, guided practice | Synthetic scores and self-assessments cannot establish real customer satisfaction. |

## Run checks

```sh
node --test care/*.test.mjs
node --test local.test.mjs
npm run build
```

The build produces browser assets in `dist/`. It excludes the development API. Static hosting alone cannot provide sign-in, case storage, attachments or staff operations. For a separate deployment, implement the trusted identity and storage contracts in [API.md](API.md). Keep all credentials server-side and run independent production security, concurrency, accessibility and recovery checks.

See the [triage and lab notes](care/ENGINE.md), [provider guide](care/PROVIDERS.md) and [API reference](API.md).
