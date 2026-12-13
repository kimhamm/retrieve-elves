# The Retrieve Elves 🎅

AI elves that win back wrong medical charges, without ever seeing a secret.
Built at Santa's Agenthon (1Password Developers), December 12, 2026.

## The story
A sleigh crash leaves Santa with a $6,200 hospital bill, and the workshop needs $4,500 to reopen.
$4,650 of the bill is wrong: a duplicate MRI ($1,850), missed physical-therapy coverage ($1,400) and a wrongful out-of-network ER denial ($1,400). The fair $1,550 co-pay is left alone.

| Elf | Job | Access |
|---|---|---|
| Jimmy, Head Elf | plans and delegates | none |
| Bill Scanner Elf | reads the bill and coverage (SBC) | read-only, via 1Password |
| Claim Runner Elf | files disputes with the insurer | write, via 1Password, only after Santa approves |
| Audit Elf | replays failures, promotes new rules | trace only |

## How 1Password keeps secrets away from the elves
- Credentials and patient data live in **1Password Environments** and are injected at runtime with `op run --environment <ID>`.
- The model only ever sees variable names, tokens (`PATIENT_TOKEN: ELF-9042`) and last-4 digits.
- Order is enforced: **Read → Santa approves → Write**. A new argument (a learned rule) needs a new approval.

## What's in this repo
| Path | What |
|---|---|
| `TRACE_EVENTS.md` | Trace Event Format v1: the JSONL every viewer reads |
| `make_sample.py` → `sample-trace.jsonl` | the 6-beat demo run (40 events) |
| `world3d/` | Three.js 3D workshop that replays a trace (`python3 world3d/build.py [trace.jsonl]`, open `world3d/index.html`) |
| `deck/` | 8-slide explainer and a 90-second voice script |

Run locally:
```bash
python3 make_sample.py && python3 world3d/build.py
python3 -m http.server 8765   # then open http://127.0.0.1:8765/world3d/index.html
```
URL options: `?speed=2`, `?rec` (hide controls), `?free` (free camera), `?loop`.

## Notes
- All data is **synthetic**. Amounts are projected recovery, not real refunds.
- No secrets, API keys or patient data are stored in this repo.
