# Retrieve Elves — Trace Event Format (v1)

One JSON object per line (JSONL). The agent pipeline writes it; the 2D app, the 3D world and the Audit Elf only read it.

## Common fields

| field | type | meaning |
|---|---|---|
| `v` | int | format version, `1` |
| `run` | string | run id, e.g. `demo-001` |
| `seq` | int | 1, 2, 3 … strictly increasing, no gaps |
| `t` | ISO-8601 UTC | when it happened (viewers may ignore it and use fixed durations) |
| `beat` | int 1–6 | story beat (for the video and the 3D camera) |
| `actor` | enum | `santa` `head_elf` `elf_a` `elf_b` `audit_elf` `onepassword` `insurer` `hospital` `system` |
| `type` | enum | see below |
| `data` | object | type-specific payload |
| `msg` | string | one short English caption (subtitles / speech bubble) |

## Hard rules

1. **Never** a secret value or raw PHI in any field. Only env names (`santa-read`), tokens (`PATIENT_TOKEN: ELF-9042`), last-4 digits.
2. Money is integer USD (`amount_usd`, `recovered_usd`, `goal_usd`).
3. Every `call.start` / write action must come after an `approval.grant` and a `secret.unlock` with `scope:"write"` that names that approval. (Genome checks this.)
4. A new argument (e.g. a learned rule) needs a **new** approval (`A2`), not the old one.

## Event types

| type | actor | data |
|---|---|---|
| `run.start` | system | `goal_usd`, `bill_usd` |
| `workshop.state` | system | `state`: `frozen` \| `partial` \| `open` |
| `task.assign` | santa / head_elf | `to`, `task` |
| `secret.unlock` | onepassword | `env`, `scope`: `read`\|`write`, `holder`, `ttl_s`, `approval?` |
| `secret.lock` | onepassword | `env` |
| `phi.redact` | elf_a | `field`, `token` |
| `doc.read` | elf_a | `doc`: `hospital_bill`\|`sbc`, `items` |
| `finding` | elf_a | `id` (`F1`…), `kind`: `duplicate`\|`missed_coverage`\|`wrongful_denial`, `label`, `amount_usd` |
| `legit.keep` | elf_a | `label`, `amount_usd` |
| `approval.request` | head_elf | `id` (`A1`…), `findings[]`, `total_usd`, `reason?` |
| `approval.grant` | santa | `id` |
| `call.start` | elf_b | `to`: `insurer`\|`hospital`, `finding`, `rule?` |
| `call.result` | elf_b | `to`, `finding`, `outcome`: `approved`\|`denied`, `amount_usd`, `reason?` |
| `fund.update` | system | `recovered_usd`, `goal_usd` |
| `replay` | audit_elf | `target_seq[]` |
| `diagnosis` | audit_elf | `finding`, `cause` |
| `rule.promote` | audit_elf | `rule_id`, `applies_to`, `from_finding` |
| `audit.check` | audit_elf | `check`: `litmus`\|`genome`\|`dashcam`, `status`: `pass`\|`fail`, `detail` |
| `run.end` | system | `recovered_usd`, `leaks` |

Unknown types must be ignored by viewers (forward compatible).

## 3D mapping (viewer)

| event | scene |
|---|---|
| `workshop.state` | lights off / half / on, chimney smoke on `open` |
| `secret.unlock` read / write | blue key / red key appears in the elf's hand, 1Password vault opens |
| `secret.lock` | key returns to the vault |
| `phi.redact` | document turns into a locked box |
| `finding` | red tag pops above the bill pile with the amount |
| `approval.request` / `grant` | ✋ bubble over Santa, elves freeze / Santa stamps |
| `call.start` / `call.result` | elf walks to the phone booth / booth green or flashing red |
| `rule.promote` | Audit Elf hands a scroll to Claim Runner Elf |
| `fund.update` | gauge fills |
| `audit.check` | badge PASS/FAIL on the audit board |

A full sample run of the 6 beats is in `sample-trace.jsonl`.
