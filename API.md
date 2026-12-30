# Support service API

The React client requests `/api/care`. The server exports `serve(request, env, user)` from [care/server.mjs](care/server.mjs). It accepts a Web Request and returns a Web Response. The Vite middleware adapts Node HTTP requests for development only.

## Trust boundary

Obtain the user from a trusted server-side identity provider. Supply `null` for guests or a verified `{userId, email, displayName}` object with a stable user ID. Reject unverified identity and strip client-provided identity headers at the boundary. Set `MARKET_OWNER` to the verified owner email only on the server. The owner can administer all workspaces. Tenant memberships grant agent or supervisor privileges within their assigned workspace. The `tenant` selector and `mode=desk` request a scope and view. The service checks authorization separately.

| Binding | Contract |
| --- | --- |
| DB | D1-compatible prepared statements, bound parameters, first, all, run and transactional batch. The local harness uses Node SQLite and [schema.sql](care/schema.sql). |
| BUCKET | Private object storage with put and get. Object reads support body and JSON retrieval. |
| MARKET_OWNER | Verified owner email, supplied server-side. The local harness uses a fictional owner. |
| CARE_PROVIDERS | Optional server-side JSON mapping workspace IDs to provider configurations. Omitted credentials keep adapters inactive. Local settings force an empty mapping. |

The default tenant is `marketplace`. The marketplace order reader limits results to linked orders for the customer in that tenant. Support data is keyed by tenant, record kind and ID. Team and owner-only operations have additional checks.

## Requests

| Method and path | Result |
| --- | --- |
| GET /api/care | Viewer, tenant, published articles and any authorized orders and tickets. Guests see published help and the tickets associated with their browser cookie. |
| GET /api/care?tenant=marketplace&mode=desk | Authorized desk view, including team and provider status. An enrolled account may receive a locked response before MFA verification. |
| GET /api/care?tenant=marketplace&file=ID | Authorized attachment download. The referenced ticket and message must permit access. |
| POST /api/care | Same-origin JSON action or multipart upload. |
| POST /api/care?tenant=marketplace&mode=desk | Same-origin staff actions, subject to role and factor checks. |
| POST /api/care?tenant=marketplace&inbound | Signed gateway event for a configured host only. The local wrapper rejects this route. |

Use `Content-Type: application/json` and a matching Origin on browser writes. For an upload, submit multipart form fields `data` containing JSON and `file` containing a JPEG, PNG, WebP or PDF up to 4 MiB. The service checks signatures and size. Add malware scanning and storage lifecycle controls before handling real uploads.

### Guest requests

The guest request form sends a same-origin JSON POST. On the first accepted request the server sets a Secure, HttpOnly, SameSite=Lax cookie named `__Host-care_guest`. Its proof expires after 30 days. Access is scoped by workspace and browser. No account is created. A guest can send text, see public replies, mark a request solved and leave a rating. Guests cannot attach files or retrieve account orders. Private notes and the live staff workspace stay protected. Use HTTPS for the cookie in deployment. The local in-memory store resets on restart.

### Example case

With the development process started as a customer or owner, use the browser console on the loopback portal to create a fictional ticket.

```js
const res = await fetch('/api/care', {
  method: 'POST',
  headers: {'Content-Type':'application/json'},
  body: JSON.stringify({
    action: 'create',
    subject: 'Damaged bag',
    text: 'My tote arrived torn. Can someone review it?',
    order: 'DEMO1001',
    human: true
  })
})
const data = await res.json()
if (!res.ok) throw Error(data.error)
console.log(data.id)
```

### Action reference

For ticket edits include the latest `id` and `rev` from the GET response. Refresh and review changes on a conflict. The server checks the stored revision on write.

| Action | Fields and meaning | Access |
| --- | --- | --- |
| create | Guests submit subject, text and human=true. Account users may also link an order or upload a file. | Customer or guest |
| message | id, rev, text or file. An agent may add note=true. Confirmed external sends require confirm=true and verified consent. | Customer on own ticket or desk staff |
| solved, rate | id, rev and rating from 1 to 5 for rate | Ticket owner |
| update | id, rev, status, priority, assignee, followup in epoch milliseconds, or request for approval | Staff |
| update | qa from 1 to 5 or decision of Approved or Declined | Supervisor or owner for QA, owner for decisions |
| investigate | id of a ticket linked to a verified order | Staff |
| article | title, text, optional id and publish | Staff drafts, manager publication |
| availability, chat | available boolean for a member or text for team chat | Staff |
| member | name, email, shift, role of Agent, Supervisor or Disabled | Owner |
| tenant | name for a new workspace | Owner |
| ledger | type of Expense, Refund or Recovered, positive amount and text | Owner, reporting only |
| backup, recover | No fields for backup. Snapshot id and ticket reference for recover. | Owner |
| legacy | id and text on an existing open store request | Manager in the marketplace tenant |
| lookup | provider and reference | Manager, requires configured service |
| factor, unlock | Generate an enrollment key or verify a six-digit code | Staff |

Manager means supervisor or owner. The service uses an HttpOnly, Secure, SameSite=Strict cookie for successful factor verification. Test the complete enrollment flow on an HTTPS host with a trusted identity layer. Browsers may reject secure cookies on plain HTTP.

## Case lifecycle

```mermaid
flowchart TD
  New["New customer request"] --> Triage["Classify and check duplicates"]
  Triage --> Open["Open"]
  Triage --> Escalated["Escalated"]
  Open --> Reply["Agent reply"]
  Escalated --> Reply
  Reply --> Waiting["Waiting"]
  Waiting --> Follow["Follow-up due or customer reply"]
  Follow --> Escalated
  Open --> Closed["Resolved"]
  Waiting --> Closed
  Closed --> Feedback["Rating"]
  Closed --> Reopen["Customer reopens"]
  Reopen --> Escalated
```

This diagram shows common paths. Staff can also set In progress and manually update status. Unanswered tickets use first-reply thresholds of 1, 4, 24 or 48 hours for Urgent, High, Normal or Low priority. A public agent reply sets a 48-hour follow-up. The server calculates overdue status on read.

## Responses and operations

Most writes return JSON containing an ID, an acknowledgment or the requested data. Duplicate cases can return the existing ID and a duplicate flag. Errors use an HTTP failure status with an error message. Authenticate again on 401, check access on 403, refresh stale cases on 409 and back off on 429. A failed upstream send can return 502. Check provider delivery status before any retry. The loopback middleware can reject malformed requests before service processing.

The desk lists up to 500 recent tickets. Interactive snapshots cover up to 1,000 ticket, article, attachment metadata, ledger and team-chat records. Recovery creates a private copy of one ticket for inspection. It does not restore attachment bytes, member records, audit history or an entire database. Use dedicated database and object backups for disaster recovery.

Provider integrations need authorized server secrets, an independently verified event gateway and controlled test accounts. See [PROVIDERS.md](care/PROVIDERS.md). The development adapter supplies no external capabilities.

## Gateway contract for hosted deployments

An authorized gateway must validate provider events, normalize verified sender IDs and consent, remove sensitive content and submit the exact JSON bytes over HTTPS. The tenant configuration selects the private `INBOUND_SECRET`. Send the Unix timestamp in seconds as `x-care-timestamp` and a lowercase hex HMAC-SHA256 over the timestamp, a dot and the raw UTF-8 JSON as `x-care-signature`. The service checks a five-minute clock window and deduplicates the event within its tenant and channel. Keep gateway keys out of the browser. The local wrapper disables this path.

The body uses `channel`, `recipient`, `event` and `text`. Allowed channels are Email, SMS, Instagram, Messenger, WhatsApp and Phone. Optional fields include `ticket`, `name`, `subject` and a boolean `consent`. The gateway must only assert consent when it has verified the applicable opt-in. A ticket update must match its stored sender identity. An outbound message requires an agent action, stored consent and the original destination. An accepted provider request still needs downstream delivery monitoring.
