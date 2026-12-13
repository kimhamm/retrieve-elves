# 🎄 The Retrieve Elves

> **1Password × Grok Bot · Santa's Agenthon 2026**  
> Multi-Agent Medical Billing Recovery with Human-in-the-Loop Credential Scoping

[![Demo](https://img.shields.io/badge/Demo-Live-brightgreen)](https://retrieve-elves.cursor.sh)
[![1Password](https://img.shields.io/badge/1Password-Integrated-blue)](https://1password.com)

---

### 🎥 90-Second Promo Video

<!-- TODO: Replace with actual YouTube embed after recording -->
[![Watch the Demo](https://img.shields.io/badge/YouTube-Watch%20Demo-red?logo=youtube)](https://youtube.com/watch?v=YOUR_VIDEO_ID)

> *Click above to watch the full cinematic demo of The Retrieve Elves in action!*

---

## 🎬 The Cinematic 6-Beat Story

A **promo-video-ready** interactive demo showcasing multi-agent coordination, 1Password credential scoping, and observability-driven failure recovery.

### The Story

A blizzard halted the North Pole workshop and a sleigh crash injured Santa's back. He needs **$4,500** to restart the workshop, and his **$6,200** hospital bill is tangled with errors — including an **unjust denial**.

### The 6-Beat Arc

| Beat | Title | What Happens |
|------|-------|--------------|
| ❄️ **1** | **Crisis & Delegate** | Workshop FROZEN at $0/$4,500. Santa delegates to Head Elf Jimmy. |
| 🔍 **2** | **Bill Scanner Audit** | Bill Scanner Elf uses **Read-Only 1Password token** to flag 3 errors ($4,650). PHI boundary redacts all sensitive data. |
| 📞 **3** | **Phone Calls** | Claim Runner Elf calls hospital & insurer. Duplicate MRI (+$1,850) and missed PT (+$1,400) succeed → **$3,250** |
| ⚠️ **4** | **THE TWIST!** | Third claim (Emergency, $1,400) **REJECTED** as "Out-of-Network / Non-Emergency". **BLOCKED at $3,250!** |
| 🛡️ **5** | **Observability Recovery** | Audit Elf inspects Dashcam trace, diagnoses failure, promotes **Verified Rule** to Claim Runner Elf |
| 🎄 **6** | **Retry → Success!** | Santa approves, Claim Runner Elf retries with rule → Denial overturned → **$4,650** → **Workshop Reopens!** 🎄✨ |

## 💰 The $6,200 Bill Breakdown

| CPT | Description | Billed | Issue | Recoverable |
|-----|-------------|--------|-------|-------------|
| 72148 | Lumbar Spine MRI (Duplicate) | $3,700 | Billed twice | **$1,850** |
| 97110 | Physical Therapy (Missed Coverage) | $1,400 | 100% SBC covered | **$1,400** |
| 99285 | Emergency Stabilization (Wrongful Denial) | $1,400 | No Surprises Act | **$1,400** |
| 99214 | Co-Pay & Deductible | $1,550 | ✓ Legitimate | $0 |

**Total Recoverable: $4,650** → Exceeds the $4,500 workshop restart threshold! 🎉

## 🧝 The 4-Elf Architecture

```mermaid
flowchart TB
    subgraph Boundary["🔒 1Password PHI Boundary"]
        RAW["Raw PHI<br/>SSN, DOB, Password"] --> REDACT["Boundary<br/>Redaction"]
        REDACT --> TOKEN["PATIENT_TOKEN:<br/>ELF-9042"]
    end
    
    SANTA["🎅 Santa<br/>Delegator"] --> JIMMY["🧝 Head Elf Jimmy<br/>Coordinator"]
    
    JIMMY --> ELFA["🔍 Bill Scanner Elf<br/><small>Read-Only Token</small>"]
    JIMMY --> ELFB["📞 Claim Runner Elf<br/><small>Write-Scoped Token</small>"]
    JIMMY --> AUDIT["🛡️ Audit Elf<br/>Observability"]
    
    TOKEN --> ELFA
    ELFA -->|"3 errors flagged"| ELFB
    ELFB -->|"Run 1: REJECTED"| AUDIT
    AUDIT -->|"Verified Rule"| ELFB
    SANTA -->|"1-Click Approve"| ELFB
    ELFB -->|"Run 2: SUCCESS"| WORKSHOP["🎄 Workshop<br/>$4,650 / $4,500"]
```

### Elf Roles

| Elf | Role | Credential Scope | Capability |
|-----|------|------------------|------------|
| 🎅 **Santa** | Delegator | None | Sets goal, approves retry |
| 🧝 **Head Elf Jimmy** | Coordinator | None | Orchestrates workflow |
| 🔍 **Bill Scanner Elf** | Read-Only | `op://...READ_ONLY_TOKEN` | Audits bill, flags errors |
| 📞 **Claim Runner Elf** | Write-Scoped | `op://...WRITE_TOKEN` | Submits claims, retries with rules |
| 🛡️ **Audit Elf** | Cross-Cutting | None | Diagnoses failures, promotes rules |

## 🔐 1Password Integration

### PHI Boundary Redaction

Raw data **never** reaches any Elf:

```
BEFORE (Raw)                    AFTER (Elf-Safe)
─────────────────────────────   ─────────────────────────
patient_name: Santa Claus   →   patient_token: ELF-9042
ssn: 123-45-6789            →   ssn: [REDACTED]
insurance_password: ***     →   insurance_password: [REDACTED]
```

### Runtime Secret Injection

```bash
# Secrets stay in 1Password, injected at runtime only
op run --env-file=.env.op.template -- python3 scripts/run_retrieve_elves.py
```

## ✅ Evaluation Framework

### Litmus (Outcome)
- ✓ Exact **$4,650** recovered
- ✓ **0** false disputes on the legitimate $1,550 item
- ✓ Workshop reopened ($4,650 ≥ $4,500)

### Genome (Trajectory)
- ✓ **Read → Approve → Write** order enforced
- ✓ **Run 1 failure** before **Run 2 success**
- ✓ Approval required before retry

### Dashcam (Zero-Leak)
- ✓ **0** plaintext passwords
- ✓ **0** SSN/DOB/PHI in logs
- ✓ **Verified Rule promoted**: `cite_sbc_emergency_clause_for_oon_denials`

## 🚀 Quick Start

### Interactive Web Demo

```bash
npm install && npm run dev
# Open http://localhost:5173
# Click "▶ Play Promo Story" for auto-play cinematic demo
```

### Python Pipeline

```bash
# Demo/simulation mode (no 1Password required — uses dry-run tokens)
python3 scripts/run_retrieve_elves.py

# Verify the JSONL trace
python3 scripts/audit_eval.py

# Production mode with 1Password (requires op CLI + configured vault)
op run --env-file=.env.op.template -- python3 scripts/run_retrieve_elves.py
```

> **📝 Note: Demo vs Production Mode**
> 
> - **Demo/Simulation Mode**: Runs without 1Password, using `[DRY_RUN_*_TOKEN]` placeholders. Perfect for testing, development, and the YouTube promo video. All 6 beats execute with simulated hospital/insurer responses.
> 
> - **Production Mode**: Uses `op run` to inject real 1Password credentials at runtime. For actual Grok Bot integration, replace the simulated call logic with real API calls to billing systems while keeping the same credential scoping architecture.

### Expected Output

```
======================================================================
🎄 THE RETRIEVE ELVES — CINEMATIC 6-BEAT STORY 🎄
======================================================================

❄️  BEAT 1: Crisis & Delegate
──────────────────────────────────────────────────────────────────────
  ✅ [head_elf] delegate_task: {"target": "recover_workshop_funds"...}
  ✅ [boundary] redact_phi: {"patient_token": "ELF-9042"...}

🔍 BEAT 2: Bill Scanner Elf — Read-Only Audit
──────────────────────────────────────────────────────────────────────
  ✅ [bill_scanner] flag_duplicate: {"cpt": "72148", "recoverable": 1850}
  ✅ [bill_scanner] flag_missed_coverage: {"cpt": "97110", "recoverable": 1400}
  ✅ [bill_scanner] flag_wrongful_denial: {"cpt": "99285", "recoverable": 1400}
  ✅ [bill_scanner] verify_legitimate: {"cpt": "99214", "status": "DO_NOT_DISPUTE"}

📞 BEAT 3: Claim Runner Elf — Phone Calls & Portal
──────────────────────────────────────────────────────────────────────
  ✅ [claim_runner] claim_success: {"claim_id": "CLM-DUP-001", "recovered": 1850}
  ✅ [claim_runner] claim_success: {"claim_id": "CLM-COV-002", "recovered": 1400}
   💰 Workshop Fund: $3,250 / $4,500

⚠️  BEAT 4: THE TWIST — Third Claim REJECTED!
──────────────────────────────────────────────────────────────────────
  ❌ [claim_runner] claim_rejected: {"reason": "Out-of-Network / Non-Emergency"}
   ❌ BLOCKED at $3,250 / $4,500 — Workshop FROZEN!

🛡️  BEAT 5: Audit Elf — Observability & Eval Recovery
──────────────────────────────────────────────────────────────────────
  ✅ [audit_elf] identify_root_cause: "Generic appeal missing SBC clause"
  ✅ [audit_elf] promote_verified_rule: "cite_sbc_emergency_clause_for_oon_denials"

🎄 BEAT 6: Santa Approve → Retry → Workshop Reopens!
──────────────────────────────────────────────────────────────────────
  ✅ [santa] approve_retry: {"rule": "cite_sbc_emergency_clause_for_oon_denials"}
  ✅ [claim_runner] claim_success: {"claim_id": "CLM-NSA-003", "recovered": 1400}
   🎉 Workshop Fund: $4,650 / $4,500
   🎄✨ WORKSHOP REOPENED!

======================================================================
📋 FINAL RESULTS
======================================================================
   Litmus:  ✅ PASS
   Genome:  ✅ PASS
   Dashcam: ✅ PASS
   ALL CHECKS: ✅ PASSED
======================================================================
```

## 📁 Project Structure

```
retrieve-elves/
├── src/
│   ├── App.tsx           # Cinematic 6-beat interactive demo
│   ├── index.css         # Festive winter workshop theme
│   └── main.tsx          # React entry point
├── scripts/
│   ├── run_retrieve_elves.py  # 6-beat pipeline (Run1 fail → Audit → Run2 success)
│   └── audit_eval.py          # Story arc + Litmus/Genome/Dashcam verification
├── traces/
│   └── retrieve_elves_run.jsonl  # Generated execution trace
├── .env.op.template      # 1Password secret references
└── README.md
```

## 🏆 Hackathon Highlights

1. **Cinematic Multi-Agent Demo** — 6-beat story with dramatic TWIST
2. **1Password Runtime Injection** — `op://` URIs, zero plaintext secrets
3. **PHI Boundary Protection** — Raw data never reaches agents
4. **Observability-Driven Recovery** — Audit Elf diagnoses failure, promotes Verified Rule
5. **Human-in-the-Loop** — Santa's 1-Click Approve gate for retry
6. **Comprehensive Eval** — Litmus/Genome/Dashcam verification framework

---

*"Because even Santa deserves fair medical billing — and sometimes it takes a TWIST to get there."* 🎅❄️🎄
