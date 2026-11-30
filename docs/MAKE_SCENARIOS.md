# Make.com Scenarios — HelpDesk Lite

Five scenarios, all usable on Make's free tier (1,000 ops/month is plenty for
testing).

## Prerequisites

1. Backend reachable on a **public HTTPS URL** (Render / Railway / ngrok).
2. An **API key** from **Admin → API Keys**. Shown once at creation — store it
   somewhere safe. (Only needed for the legacy survey callback.)
3. The `WEBHOOK_SECRET` value from `backend/.env`.
4. If the Make **Webhooks** module has an API key configured, the same value in
   `MAKE_WEBHOOK_API_KEY` in `backend/.env`. It is sent as `x-make-apikey`; a
   missing or rotated key returns **HTTP 401**.
5. The five `WEBHOOK_URL_*` values set in `backend/.env` — including
   `WEBHOOK_URL_SURVEY_REQUESTED` for CSAT invitations. A blank value means
   that event is **not** queued, and the backend logs an explicit warning
   naming the missing variable. A deleted/recreated Make hook returns **HTTP
   410**; copy the new URL into `.env` and restart — queued/failed events pick
   up the new URL automatically.

```bash
# local development
ngrok http 5000
# then set, in backend/.env:
#   WEBHOOK_URL_TICKET_CREATED=https://<ngrok-id>.ngrok-free.app/hooks/ack
#   WEBHOOK_URL_STATUS_CHANGED=https://<ngrok-id>.ngrok-free.app/hooks/status
#   WEBHOOK_URL_TICKET_RESOLVED=https://<ngrok-id>.ngrok-free.app/hooks/resolved
#   WEBHOOK_URL_SURVEY_REQUESTED=https://<ngrok-id>.ngrok-free.app/hooks/survey
#   WEBHOOK_URL_SLA_BREACH=https://<ngrok-id>.ngrok-free.app/hooks/breach
```

Restart the backend after changing `.env`.

> **Endpoints used below — all of these exist.** Anything else is just Make's
> own modules (Gmail, HTTP, Webhooks).
>
> | Direction | Endpoint |
> |---|---|
> | Out (backend → Make) | `POST <your Make webhook URL>` — a *Custom webhook* trigger |
> | In (Make → backend) | `POST /api/public/survey` (legacy), or the customer's browser calls `GET`/`POST /api/surveys/:token` directly |

---

## Verifying webhook signatures (do this in every scenario)

Every outbound request carries:

```
X-Signature: sha256=<hex HMAC-SHA256 of the raw body, keyed with WEBHOOK_SECRET>
X-Event-Type: ticket.status_changed
X-Event-Id: <idempotency key>
X-Attempt: 1
x-make-apikey: <MAKE_WEBHOOK_API_KEY, when configured>
```

Duplicate/no-op events generated within `WEBHOOK_IDEMPOTENCY_WINDOW_MS`
(default 60 s) share one `X-Event-Id` and are queued only once. Use that header
in Make as a deduplication key if your scenario can be replayed.

### In Make

1. Add a **Webhooks → Custom webhook** trigger and copy its URL into the
   matching `WEBHOOK_URL_*` variable.
2. Immediately after the trigger, add **Tools → Parse JSON** (or a *Router*
   filter on `event`) so you can branch per event type.
3. Add **Crypto → Generate HMAC**:
   - Algorithm: `SHA256`
   - Secret: `WEBHOOK_SECRET` (store it in a Make **Data store**, not in the
     scenario inline)
   - Value: the **raw body string** Make received.
4. Compare the result with the incoming `X-Signature` header using **Tools →
   Compare** (`sha256=` + HMAC must equal the header) and **filter** the route
   so unsigned requests are dropped.

> Sign the raw bytes as received. Re-serialising parsed JSON changes key order
> and whitespace, and the signature will no longer match.

### Reference implementations

```js
// Node.js
const expected = 'sha256=' + crypto
  .createHmac('sha256', process.env.WEBHOOK_SECRET)
  .update(rawRequestBody)          // Buffer or string, not re-stringified JSON
  .digest('hex');
const ok = crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(received));
```

```python
# Python
import hmac, hashlib
expected = "sha256=" + hmac.new(SECRET.encode(), raw_body, hashlib.sha256).hexdigest()
ok = hmac.compare_digest(expected, received_header)
```

---

## Scenario 1 — New ticket acknowledgement email

**Trigger**: Custom webhook · **Event**: `ticket.created`

1. In Make, create **Webhooks > Custom webhook** and copy its URL.
2. Set it in backend env and restart backend:
   ```env
   WEBHOOK_URL_TICKET_CREATED=https://hook.<region>.make.com/<id>
   ```
3. Add **Webhooks > Webhook response** with status `200` (the backend has a 10s delivery timeout).
4. (Recommended) Verify `X-Signature` as shown above.
5. Send email with **Gmail / Email / Microsoft 365 Email**:
   - **To**: `{{1.ticket.created_by_email}}`
   - **Subject**: `[#{{1.ticket.ticket_number}}] We received your request`
   - **Body**:
      ```text
      Hi {{1.ticket.created_by_name}},

      We've received your support request: "{{1.ticket.subject}}".
      Ticket: #{{1.ticket.ticket_number}}
      Priority: {{1.ticket.priority}}
      Category: {{1.ticket.category_name}}

      Our team will get back to you shortly.
      ```

Payload fields available: `ticket.created_by_email`, `ticket.created_by_name`, `ticket.ticket_number`, `ticket.subject`, `ticket.priority`, `ticket.category_name`, `ticket.description`, `ticket.status`.

---

## Scenario 2 — Post new tickets to Slack / Discord / Telegram (urgent handled differently)

**Trigger**: Custom webhook · **Event**: `ticket.created`

You can reuse the same Make webhook URL as Scenario 1 or create a separate one. The same `ticket.created` event can drive multiple Make scenarios.

1. Add **Webhooks > Custom webhook** (or reuse the Scenario 1 webhook).
2. Add **Webhooks > Webhook response** `200`.
3. Add a **Router** with filters on `{{1.ticket.priority}}`:
   - **Urgent path**: filter `ticket.priority` Equal to `urgent`
   - **Normal path**: all other priorities
4. **Urgent path** (handle differently): send a high-visibility alert.
   - **Slack**: post to an urgent/on-call channel, e.g. `:rotating_light: URGENT ticket #{{1.ticket.ticket_number}} — {{1.ticket.subject}} ({{1.ticket.category_name}}) from {{1.ticket.created_by_name}}`
   - **Discord**: post to an urgent channel with `@here`/role mention as your policy allows.
   - **Telegram**: send message to an ops chat/group.
5. **Normal path**: post a standard new-ticket notification.
   - **Slack**: `:ticket: New ticket #{{1.ticket.ticket_number}} — {{1.ticket.subject}} ({{1.ticket.priority}})`
   - **Discord**: normal channel message.
   - **Telegram**: normal chat message.

Suggested message fields: `ticket.ticket_number`, `ticket.subject`, `ticket.priority`, `ticket.status`, `ticket.category_name`, `ticket.created_by_name`, `ticket.created_by_email`.

---

## Scenario 3 — SLA breach alert

**Trigger**: Custom webhook · **Event**: `ticket.sla_breach`

1. Create a Make webhook → `WEBHOOK_URL_SLA_BREACH` in `backend/.env`.
2. Add **Webhooks > Webhook response** `200`.
3. **Filter**: `event` = `ticket.sla_breach`.
4. **Slack / Discord / Telegram / Email** alert:
   - Text: `:rotating_light: SLA breached on #{{1.ticket.ticket_number}} — {{1.ticket.subject}} ({{1.ticket.priority}})`
   - Include `{{1.reason}}`, `{{1.sla_response_due_at}}`, `{{1.sla_resolve_due_at}}`.

The backend fires this once per ticket: it flips `sla_breach_notified` before
queueing, so a breach is never announced twice.

---

## Scenario 4 — CSAT survey email when a ticket is resolved

**Trigger**: Custom webhook · **Event**: `ticket.survey_requested`  
**Survey page**: the customer opens the emailed link and submits from the
browser — no callback module is required in Make.

On the **first** transition to `resolved` the backend creates exactly one
survey (64-hex token, 256 bits), queues this event once per ticket, and records
`email_sent_at` after Make.com accepts delivery. Re-saving an already resolved
ticket does **not** send another invitation. `ticket.resolved` is still emitted
for older scenarios and carries the same stored token.

### Step A — Configure Make.com

1. Create a **Webhooks > Custom webhook** trigger and copy its URL.
2. Set it in the backend env and restart:
   ```env
   WEBHOOK_URL_SURVEY_REQUESTED=https://hook.us2.make.com/vwfftu7b4tnctcbjja2pxe9r98cbg2rl
   ```
   (This is the URL currently used by the deployment; the other
   `WEBHOOK_URL_*` values point at the same hook, so use a **Router** filter on
   `{{1.event}}` = `ticket.survey_requested`.)
3. Add **Webhooks > Webhook response** with status `200` (backend timeout is 10s).
4. Verify `X-Signature` as described above.
5. Send the email with **Gmail / Email / Microsoft 365 Email** using the mapping
   below.

### Payload → email field mapping

| Payload field | Mail field | Example |
|---|---|---|
| `{{1.customer.email}}` (or `{{1.ticket.created_by_email}}`) | To | `jane@example.com` |
| `{{1.customer.name}}` (or `{{1.ticket.created_by_name}}`) | Greeting | `Jane Customer` |
| `{{1.ticket.ticket_number}}` | Ticket reference / subject | `42` |
| `{{1.ticket.subject}}` | Subject detail | `Printer broken` |
| `{{1.survey_url}}` | Survey link — use as-is | `https://helpdesk-lite-ticket-management-sys.vercel.app/survey?token=<64-hex-token>` |
| `{{1.survey_token}}` | Only if building a custom URL yourself | `<64-hex-token>` |
| `{{1.event_id}}` | Deduplication key | `ticket.survey_requested:<uuid>:<digest>` |

Subject: `How did we do? Ticket #{{1.ticket.ticket_number}}`

```text
Hi {{1.customer.name}},

Your ticket #{{1.ticket.ticket_number}} ("{{1.ticket.subject}}") has been resolved.
Could you spare a minute to tell us how we did?

{{1.survey_url}}

Thanks — the support team
```

**Exact survey URL format:** `<SURVEY_BASE_URL>/survey?token=<64-hex-token>`.
With the deployed backend (`CLIENT_ORIGIN` =
`https://helpdesk-lite-ticket-management-sys.vercel.app`, `SURVEY_BASE_URL`
unset) the link is:

```
https://helpdesk-lite-ticket-management-sys.vercel.app/survey?token=<64-hex-token>
```

The public page needs no login, shows all five rating descriptions, saves the
response once, then shows a thank-you state. Links expire after
`SURVEY_TOKEN_TTL_HOURS` (default 168h). The deployed frontend's
`VITE_API_BASE_URL` must be
`https://helpdesk-lite-ticket-management-system-production.up.railway.app/api`
so the browser can reach the public survey API.

### Optional: submit through Make.com instead of the browser

The built-in form calls `POST /api/surveys/:token/submit`. If a custom Make-hosted
form is used instead, the legacy adapter below still works.

### Submit the rating (legacy Make HTTP module)

```
POST https://<backend>/api/public/survey
Headers:
  X-API-Key:            <your API key>
  Idempotency-Key:       <any unique string, e.g. survey-{{1.survey_token}}-{{random()}}>
  Content-Type:         application/json
Body (raw JSON):
  {"token": "{{surveyToken}}", "rating": 5, "feedback": "Optional feedback"}
```

**Both headers are mandatory.** Missing `X-API-Key` → `401`; missing
`Idempotency-Key` → `400`.

| Response | Meaning |
|---|---|
| `200 {"survey":{…}}` | Accepted |
| `200 {"already_submitted":true,…}` | This survey was already answered — the original result is returned, nothing is overwritten |
| `404` | Unknown or mistyped token |
| `400` | `rating` not in 1–5, or a required header is missing |
| `410` | Survey link expired |

`rating` must be an integer from 1 to 5; `comment` is still accepted as a
legacy alias for `feedback`.

---

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| Nothing arrives in Make | `WEBHOOK_URL_*` is blank | Set it in `backend/.env` and restart. The log will say `webhook NOT queued for "…" … Set WEBHOOK_URL_…`. |
| Events arrive, then stop | Delivery marked `failed` after `WEBHOOK_MAX_RETRIES` | Check **Admin → Webhook events** for `last_error`, fix the receiver, then press **Resend** |
| `429` from Make | Make's free-tier rate limit | Nothing to fix server-side; reduce event volume |
| Signature mismatch | Body was re-serialised before hashing | HMAC the raw body bytes exactly as received |
| `401` on `/api/public/survey` | Missing/invalid `X-API-Key`, or key revoked | Create a new key in **Admin → API Keys** |
| `400` on `/api/public/survey` | Missing `Idempotency-Key` header | Add a unique value per submission |
| Survey page shows "link isn't valid" | Token missing/malformed, or frontend base URL lacks `/api` | Use the complete URL from the email; check `VITE_API_BASE_URL` ends in `/api` |
| Survey page shows "link has expired" | Older than `SURVEY_TOKEN_TTL_HOURS` | Ask support to create a new invitation (expiry is enforced server-side) |
| No events at all, no warning either | Backend not restarted after `.env` changes | Restart the backend |

Full payload and header reference: [`docs/API.md`](./API.md#outbound-webhooks).
