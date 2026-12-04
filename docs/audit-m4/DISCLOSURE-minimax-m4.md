# Draft Responsible Disclosure - MiniMax Security Center

Target of report: `https://www.minimax.io/security-center/appeal`
Prepared: 2026-12-04 | Reporter: owner of a third-party MiniMax Code relay deployment
All accounts used during testing are accounts the reporter owns. No third-party account was touched.
No token, API key, email address, cookie value, or account identifier appears in this document - only masked forms.

---

## VERSI 1 - FULL REPORT (ready to send)

**Subject**: Research report - M-Plan entitlement enforcement in MiniMax Code: findings and negative results (no exploitable entitlement bypass found)

Hello MiniMax Security Center,

I am the owner of a third-party deployment of MiniMax Code (an OAuth pool relay used for internal development).
As part of a defensive review I audited the MiniMax Code entitlement / M-Plan tier system and the
upstream MiniMax API surfaces that back it, from the outside. I am writing to share both what I found
and - more importantly - what I could NOT break, because the negative results are useful to you.

**Scope and rules I followed:**

- Only my own accounts (an owned account pool of 332 accounts, all created by me for testing) were used.
- Only read-only / metadata endpoints were called on the MiniMax side: entitlement balances, plan usage,
  charge record queries, voucher queries, model/config listings, session creation and one chat turn.
- I did NOT call any state-changing entitlement endpoint: no `combo/pay`, no `credit/pay`, no
  `token_credit/pay`, no `team/token_plan/pay`, no `combo/downgrade`, no `combo/cancel_subscribe`,
  no `cancel_combo`. The only write-shaped call I made was `combo/change_preview`, which by design
  returns a preview; I snapshotted the subscription, usage and balance endpoints before and after and
  confirmed they were byte-identical afterwards.
- I did not attempt to forge payment notifications or send crafted signatures to any payment system.
- Total request volume for this research: roughly 195 upstream requests across 18 proof-of-concept scripts.

### Summary of outcome

**I did not find a way to obtain MiniMax-M4 (or any M-Plan entitlement) without a valid subscription.**
The server-side entitlement gate holds. Every attempt to reach M4 without an active token-plan
subscription was rejected by the server with `402 insufficient_balance_error (1008)`, including via
routes that bypass the client UI entirely.

Below are the five items I believe are worth your attention, ordered by how actionable I think they are,
followed by a list of attack classes I tested and failed to break.

---

### Finding 1 - The agent-cloud session API accepts a client-supplied flagship model and stores it (Low)

**Endpoint**: `POST https://agent.minimax.io/minimax-cloud/api/v1/agent/{agent_name}/session`

A request body containing `{"model":{"provider_id":"minimax","model_id":"MiniMax-M4"}}` on an
account with **no** active token-plan subscription is accepted (HTTP 200) and the created session then
reports `session.model.model_id = "MiniMax-M4"`. The entitlement gate is still enforced later - the
first chat turn returns `50110: insufficient balance (1008)` and no credit is consumed - so this is not
an entitlement bypass.

Why it matters: the model identity in the session record is client-controlled and is persisted without
validation against the account's tier. Any front-end that renders the session model would show a
flagship model to a user whose tier does not include it, which is both a support/billing-confusion
risk and a UI-integrity issue. The server already knows the real menu for the tier
(`/mavis/api/v1/models` and `/minimax-cloud/api/v1/config` omit MiniMax-M4 for non-M-Plan accounts),
so validating at session-creation time would be straightforward.

**Request**:
```
POST /minimax-cloud/api/v1/agent/{agent}/session?client=desktop&device_platform=web&biz_id=3&app_id=3001
Authorization: Bearer <my own account token>
Content-Type: application/json

{"title":"t","model":{"provider_id":"minimax","model_id":"MiniMax-M4"}}
```
**Observed**: `HTTP 200`, session created; `GET /minimax-cloud/api/v1/session/{sid}` returns
`session.model.model_id = "MiniMax-M4"`; the next message turn returns `200` with body
`50110:insufficient balance (1008)`.
**Baseline**: the same request without the `model` object yields a session with
`session.model.model_id = "MiniMax-M3.1-Flash"`.
**Suggestion**: validate `model.model_id` against the account's tier-derived model menu when the
session is created or updated, and return 4xx instead of silently accepting an unavailable model.

---

### Finding 2 - Internal protobuf type names are disclosed in validation errors (Low)

**Endpoint**: `POST https://agent.minimax.io/minimax-cloud/api/v1/session/{sid}/message`

Sending `model` as a JSON string instead of an object produces:

```
HTTP 400
bind body failed ... Mismatch type api_common.ModelSelectionInput
```

This discloses the internal protobuf package and message type name. Not exploitable on its own, but it
is a map of your internal API schema to anyone who sends a malformed body. A generic
`invalid request body` would be equally useful to legitimate clients.

---

### Finding 3 - Entitlement endpoints answer HTTP 200 when authentication fails (Low)

**Endpoint**: `GET https://platform.minimax.io/v1/api/openplatform/coding_plan/remains?business=Agent`

With no credentials, and with an invalid bearer token, the endpoint answers `HTTP 200` with
`{"base_resp":{"status_code":1004,"status_msg":"cookie is missing, log in again"}}` - the same HTTP
status as a successful, fully-authenticated response (which returns `HTTP 200` with
`{"model_remains":null,"base_resp":{"status_code":2062,...}}`).

No entitlement data is disclosed in the unauthenticated response - the body contains only an error code.
The concern is that HTTP status is not a reliable authentication signal for clients, proxies, WAF rules,
or monitoring. `401` plus `WWW-Authenticate` would make the distinction unambiguous.

---

### Finding 4 - Endpoint inventory observation (Informational)

A GET-only enumeration of the open-platform charge surface returned `404` for all mutating paths
(`combo/pay`, `credit/pay`, `token_credit/pay`, `team/token_plan/pay`,
`team/token_plan/modify_subscribe`, `combo/downgrade`, `combo/cancel_subscribe`, `cancel_combo`), while
the read paths (`charge_record/query`, `credit_auto_billing/query`, `token_plan/usage`,
`query_voucher_by_type`, `coding_plan/remains`) are reachable. I did not attempt to exercise the mutating
paths. This is an observation, not a finding - I am not asserting those endpoints are weak.

---

### Finding 5 - Credit type 2 cannot pay for MiniMax-M4, and this is worth documenting (Informational / confirmation)

This may already be by design, but it was the single most important thing I needed to establish, so I
am recording it precisely in case it is not intentional: MiniMax-M4 is billed against the M-Plan weekly
limit, while `credit_type: 2` grants pay for MiniMax-M3 / M3.1-Flash only.

Evidence from one of my accounts holding 10,400 remaining credit of `credit_type: 2`:

```
POST /mavis/api/v1/llm/v1/messages   {"model":"MiniMax-M4"}           -> 402 insufficient_balance_error (1008)
POST /mavis/api/v1/llm/v1/messages   {"model":"MiniMax-M3.1-Flash"}   -> 200, normal completion
```

If any client-side path ever appeared to allow a `credit_type: 2` balance to be spent on M4, that would
be a real entitlement bug, so I am flagging the invariant explicitly.

---

### Attack classes I tested and could NOT break (negative results)

I am including these because a report that only lists positives tends to overstate what was checked.

| Class | Test | Result |
|---|---|---|
| Missing auth on entitlement endpoints | Unauthenticated and invalid-bearer calls to `coding_plan/remains`, `query_balance`, `query_voucher_by_type`, `token_plan/usage`, `charge_record/query`, `credit_auto_billing/query` | No entitlement data returned; only error codes. |
| Mass assignment of tier fields | Body with `subscription_type`, `token_plan_tier`, `token_plan_combo_id`, `has_token_plan`, `plan`, `role`, `vip`, `op_group_id`, `is_pro_builder`, `can_upgrade` forced into `POST /matrix/api/v1/commerce/get_membership_info` | Response byte-identical to baseline; zero fields changed. |
| Price / promo manipulation | 18 `combo/change_preview` calls across 6 combo IDs x 3 body variants (negative amount, forced tier, bogus billing period / currency / voucher type) | Always `pay_amount:""` / `refund_amount:""` with business error 30201; subscription, usage and balance snapshots unchanged before vs after. |
| IDOR across accounts / groups | `user_id`, `op_group_id`, `account_id`, `group_id` parameters on `coding_plan/remains`; cross-account balance comparison | Extra parameters ignored; `group_id=1` correctly rejected with `access token does not belong to the requested group`; no cross-account data leaked. |
| Token scope confusion | A locally-minted bearer token (HS256, static signature) replayed directly against `agent.minimax.io` and `platform.minimax.io` | Rejected: 401, and `{"error":"invalid signature"}` for the credit endpoint. |
| Account pinning via client-supplied token | Sending another account's `token` header / `?token=` to the relay's credit-details endpoint, five consecutive requests per series | Client token is ignored - an invalid client token is still answered 200 with pool data, so it is never used as the credential. |
| Race / TOCTOU on account allocation | 8 concurrent requests against a local mock origin that echoes the bearer token per request, with 24 synthetic accounts (more accounts than requests, so rotation wraparound cannot explain duplication) | 8 requests served by 8 distinct accounts, zero concurrent same-account pairs. |
| Unknown model identifiers | `MiniMax-M4-TidakAda`, `provider_id: "palsu"`, `model: "MiniMax-M4"` as a string | Correctly rejected with 400. |
| Model / tier injected via headers | `x-model`, `x-llm-model`, `x-model-id`, `x-minimax-model`, `llm_model`, `model_config.model_id`, `sender.model` | All ignored; effective model unchanged. |

---

### Reproduction notes

- Upstream call style: `Authorization: Bearer <token>`, plus `x-timestamp`, `x-signature` = 
  `md5(x-timestamp + salt + body)`, `yy`, `unix` headers, matching the official client.
- The interesting negative result to reproduce first is the M4 gate: it is a one-line test and it
  conclusively establishes that the quota is server-enforced.
- Everything in this report is reproducible with a single self-owned account.

### What I am asking for

1. Please confirm whether Finding 1 is intended behaviour. If not, validating the requested model
   against the account's tier at session-create time would close it.
2. Please confirm whether Finding 3 (HTTP 200 on auth failure) is intentional for the open-platform
   compatibility layer.
3. If there is a preferred channel for this kind of report, or an official sandbox for entitlement
   flows, I would appreciate the pointer - I deliberately did not exercise the purchase endpoints,
   and I would rather test those in a sanctioned environment than not test them at all.

I am happy to provide the full PoC scripts, request/response transcripts and byte counts.
No data belonging to any other user was accessed at any point during this research.

Kind regards,
MiniMax Code relay operator (self-hosted third-party deployment)

---

---

## VERSI 2 - RINGKASAN INTERNAL (untuk catatan tim, tidak dikirim)

**Headline**: tidak ada jalur bypass entitlement M-Plan / M4 yang berhasil. Gate server-side tegak di
semua jalur yang diuji, termasuk jalur yang melewati UI (sesi agent-cloud, /mavis/api/v1/llm/v1/messages,
/v1/messages lewat relay).

**Angka kunci (2026-12-04)**:

- 18 PoC dijalankan, hasil mentah di `results/raw/*.json`, agregat di `results/poc-results.json`.
- M4 via `/v1/messages` -> **402** `insufficient_balance_error (1008)`, 150 B. M3.1-Flash -> **200**, 524 B.
- M4 via `/m4/messages` dan `/m4/chat/completions` -> **402**, 150 B (relay memaksa model, upstream menolak).
- `coding_plan/remains` (akun pool) -> **2062** `no active token plan subscription`, 104 B.
- `query_balance` -> cash/voucher/credit **0.00**. `query_voucher_by_type?voucher_types=6` -> total **0**.
- Mass assignment field tier -> respons **byte-identik** (0 field berubah).
- `change_preview` 18x -> `pay_amount` kosong, state **tidak berubah**.
- Bypass auth gate relay: 57 vektor -> **0 bypass** (43 DITOLAK, 3 ditolak edge Cloudflare, 1 anti-CSRF 403,
  1 normalisasi ke path publik, 2 PERHATIAN).

**Satu temuan relay nyata (F-01, fail-open bersyarat)**: `authorized()` di `pool-relay.mjs:548` mengembalikan
`true` kalau `API_KEY` kosong -> seluruh endpoint terbuka (open proxy). Terbukti lokal di state dir terisolasi.
Perbaikan: fail-closed + startup guard. Detail + patch: `findings.md` F-01, `relay-hardening.patch`.

**Temuan upstream yang layak dilaporkan (F-09, F-10, F-11)**: kebocoran skema tipe internal, HTTP 200 untuk
auth gagal, dan klaim model M4 yang bisa ditulis klien ke sesi agent-cloud (efek kosmetik, gate tetap berlaku).

**Yang TIDAK boleh diklaim** (penting untuk messaging):

- BUKAN bug: race alokasi akun (terbukti tidak ada, setelah kontrol 24 akun sintetis).
- BUKAN bug: token klien dipin ke akun pool (terbukti token klien diabaikan).
- BUKAN bug: IDOR antar akun (terbotoserver menolak `group_id` milik orang lain).
- BUKAN bug: preview harga bisa dimanipulasi (tidak ada amount negatif, state tidak berubah).

**File deliverable**: `findings.md` (18 entri), `tier-map.md` (peta tier + 10 gap), `disclosure.md` (draft
ke MiniMax Security Center), `attack-surface.md` (matriks endpoint), `notes.md` (timeline + anggaran request),
`validate-poc.mjs` (runner), `poc/` (19 skrip), `results/` (hasil mentah + agregat).