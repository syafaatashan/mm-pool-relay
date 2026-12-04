# Draft Responsible Disclosure - MiniMax Security Center

Tujuan: kirim ke https://www.minimax.io/security-center/appeal (atau security contact resminya).
Versi ini sudah disensor: tanpa token, tanpa email penuh, tanpa data akun milik orang lain.

---

## Report 1 - Information disclosure: internal schema leaked via protobuf bind error (agent cloud turn API)

**Severity**: Low-Medium (CWE-209) - tidak ada akses tak terotorisasi, hanya skema internal yang bocor.

**Affected endpoint**:
`POST https://agent.minimax.io/minimax-cloud/api/v1/session/{session_id}/message`
(body turn pada session agent cloud)

**Reproduction**:
1. Authenticate with any valid MiniMax Code account (OAuth token, scope `agent.default`).
2. Create a cloud session: `POST /minimax-cloud/api/v1/agent/{agent_name}/session?client=desktop&device_platform=web&biz_id=3&app_id=3001&version_code=22201&timezone_offset=28800&is_desktop=1&desktop_version=3.1.19&sys_language=en&lang=en`.
3. Send a turn whose `model` field is a JSON **string** instead of an object:

```json
{
  "content": "hello",
  "sender": { "session_id": "<sid>", "device_name": "test", "agent_name": "<agent_name>" },
  "model": "MiniMax-M4"
}
```

**Observed response** (HTTP 400):
```json
{
  "key": "invalid_params",
  "message": "invalid params",
  "errorCode": 40002,
  "detail": "bind body failed, err=Mismatch type api_common.ModelSelectionInput with value string \"at index 117: mismatched type with value\\n\\n\\t73771488\\\"},\\\"model\\\":\\\"MiniMax-M4\\\"}\\n\\t...................^............\\n\"",
  "base_resp": { "status_msg": "ok", "status_code": 0 },
  "code": 1406010011
}
```

**Impact**: the error discloses (a) the internal protobuf type name `api_common.ModelSelectionInput`,
(b) the wire offset of the offending field, (c) the fact that `model` must be a structured object.
This lowers the effort for a third party to discover the exact request schema, and exposes internal
type naming that is not part of the public API contract.

**Suggested fix**: return a generic validation error for body-shape mismatches on this endpoint
(no type name, no byte offset), or move the struct name to a non-enumerable internal alias.

**Additional note (non-vulnerability, verified positive control)**: sending the correctly-shaped
`"model": {"provider_id": "minimax", "model_id": "MiniMax-M4"}` is accepted and the request is
then denied by the server-side entitlement gate with `insufficient balance (1008)` - i.e. the M-Plan
quota gate is enforced server-side as intended. We report the schema leak only; we are not asking
for any quota to be granted, and no entitlement was obtained during this test.

---

## Report 2 - (if MiniMax wants to check its own edge) summary of M-Plan entitlement surface we mapped

For completeness, the read-only entitlement surface we identified while investigating:
- `GET /v1/api/openplatform/coding_plan/remains?business=Agent` (platform.minimax.io)
- `GET /v1/api/openplatform/charge/token_plan/usage`
- `GET /v1/api/openplatform/charge/charge_record/query`
- `GET /v1/api/openplatform/charge/query_voucher_by_type?voucher_types=6`
- `GET /v1/api/openplatform/charge/credit_auto_billing/query`
- `GET /account/query_balance`
- `GET /matrix/api/v1/commerce/get_membership_info`

Tier fields observed in the client: `subscription_type`, `token_plan_tier`, `token_plan_combo_id`,
`has_token_plan`, `upgrade_action`, `suggest_plan_key`, `suggest_limit`, `suggest_combo_id`,
`suggest_billing_period`, `personal_plan_type`, `op_group_id`.

We only performed read-only calls with our own accounts. We did not call any state-changing
subscription endpoint, and we did not attempt to obtain or modify entitlements on any account.

---

## Test account / contact

- Test accounts: our own MiniMax Code accounts (no third-party credentials involved).
- Traffic volume: low (a few dozen requests total, read-only plus one validation-error trigger).
- We can provide raw request/response transcripts (redacted) on request.
- Contact: replace with your contact details before sending.

## Confidentiality note

This report contains no tokens, no email addresses, no session IDs belonging to other users, and no
account identifiers. Please treat it as a coordinated disclosure request; we are happy to keep it
private until a fix is shipped.
