#!/usr/bin/env python3
"""
The Retrieve Elves - Multi-Agent Medical Billing Recovery Pipeline

This script implements the CINEMATIC 6-BEAT story arc:
  Beat 1: Crisis & Delegate
  Beat 2: Bill Scanner Elf audits with Read-Only token
  Beat 3: Claim Runner Elf makes calls — $1,850 + $1,400 = $3,250 recovered
  Beat 4: THE TWIST — 3rd claim REJECTED, stalled at $3,250
  Beat 5: Audit Elf diagnoses failure, promotes Verified Rule
  Beat 6: Santa approves, Claim Runner Elf retries → $4,650 total, Workshop Reopens!

Usage:
    python3 scripts/run_retrieve_elves.py
    op run --env-file=.env.op.template -- python3 scripts/run_retrieve_elves.py
"""

import json
import os
import sys
import re
from datetime import datetime, timezone
from dataclasses import dataclass, asdict
from typing import Optional
from pathlib import Path

TRACE_FILE = Path(__file__).parent.parent / "traces" / "retrieve_elves_run.jsonl"
TRACE_FILE.parent.mkdir(parents=True, exist_ok=True)

WORKSHOP_TARGET = 4500
TOTAL_BILL = 6200

PHI_PATTERNS = [
    r'\b\d{3}-\d{2}-\d{4}\b',
    r'\b(0?[1-9]|1[0-2])/(0?[1-9]|[12]\d|3[01])/\d{4}\b',
    r'Santa\s+Claus',
    r'North\s+Pole\s+Way',
    r'DEMO_CREDENTIAL_PATTERN',
]

@dataclass
class LineItem:
    id: str
    cpt: str
    description: str
    amount: float
    status: str = "pending"
    error_type: Optional[str] = None
    claim_id: Optional[str] = None
    recoverable: float = 0.0

@dataclass
class TraceEvent:
    timestamp: str
    elf: str
    action: str
    details: dict
    credential_scope: Optional[str] = None
    run: Optional[int] = None

class TraceLogger:
    def __init__(self, filepath: Path):
        self.filepath = filepath
        self.events: list[TraceEvent] = []
        self.filepath.unlink(missing_ok=True)
    
    def log(self, elf: str, action: str, details: dict, credential_scope: Optional[str] = None, run: Optional[int] = None):
        event = TraceEvent(
            timestamp=datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
            elf=elf,
            action=action,
            details=details,
            credential_scope=credential_scope,
            run=run
        )
        self.events.append(event)
        with open(self.filepath, "a") as f:
            f.write(json.dumps(asdict(event)) + "\n")
        
        status_icon = "✅" if "success" in action else "❌" if "reject" in action or "fail" in action else "📋"
        run_label = f"[Run {run}]" if run else ""
        print(f"  {status_icon} [{elf}]{run_label} {action}: {json.dumps(details, default=str)}")
    
    def get_events(self) -> list[TraceEvent]:
        return self.events

def redact_phi(data: dict) -> dict:
    redacted = {}
    sensitive_fields = {"patient_name", "ssn", "dob", "insurance_password", "address"}
    for key, value in data.items():
        redacted[key] = "[REDACTED]" if key in sensitive_fields else value
    redacted["patient_token"] = "ELF-9042"
    return redacted

def get_bill_line_items() -> list[LineItem]:
    return [
        LineItem(id="1", cpt="72148", description="Lumbar Spine MRI (Duplicate Charge)", amount=3700.0,
                 error_type="duplicate", claim_id="CLM-DUP-001", recoverable=1850.0),
        LineItem(id="2", cpt="97110", description="Physical Therapy, 10 Sessions (Missed Coverage)", amount=1400.0,
                 error_type="missed_coverage", claim_id="CLM-COV-002", recoverable=1400.0),
        LineItem(id="3", cpt="99285", description="Emergency Sleigh-Trauma Stabilization (Wrongful Denial)", amount=1400.0,
                 error_type="wrongful_denial", claim_id="CLM-NSA-003", recoverable=1400.0),
        LineItem(id="4", cpt="99214", description="Standard Co-Pay & Deductible (Legitimate Charge)", amount=1550.0),
    ]


class HeadElf:
    def __init__(self, logger: TraceLogger):
        self.logger = logger
    
    def delegate_task(self, raw_patient_data: dict) -> dict:
        self.logger.log("head_elf", "delegate_task", 
                        {"target": "recover_workshop_funds", "workshop_target": WORKSHOP_TARGET, "total_bill": TOTAL_BILL})
        redacted = redact_phi(raw_patient_data)
        self.logger.log("boundary", "redact_phi", 
                        {"fields_redacted": ["ssn", "dob", "insurance_password", "address", "patient_name"], "patient_token": "ELF-9042"})
        return redacted
    
    def request_approval(self, action: str, details: dict) -> bool:
        self.logger.log("head_elf", "request_approval", {"action": action, **details})
        approval = os.environ.get("SANTA_APPROVAL", "false").lower() == "true"
        self.logger.log("santa", "approve" if approval else "deny", {"action": action, "approved": approval})
        return approval


class BillScannerElf:
    """Bill Scanner Elf — Read-Only auditor."""
    
    def __init__(self, logger: TraceLogger):
        self.logger = logger
        self.credential_ref = "op://SantaAgenthon/BillScanner/READ_ONLY_TOKEN"
    
    def audit_bill(self, line_items: list[LineItem], patient_token: str) -> list[dict]:
        self.logger.log("bill_scanner", "start_audit", 
                        {"credential": self.credential_ref, "patient_token": patient_token},
                        credential_scope="read-only")
        
        disputes = []
        for item in line_items:
            if item.error_type == "duplicate":
                item.status = "error"
                disputes.append({"claim_id": item.claim_id, "cpt": item.cpt, "error_type": item.error_type,
                                 "recoverable": item.recoverable, "reason": "Duplicate CPT 72148 charge on same date"})
                self.logger.log("bill_scanner", "flag_duplicate", 
                                {"cpt": item.cpt, "claim_id": item.claim_id, "recoverable": item.recoverable},
                                credential_scope="read-only")
            
            elif item.error_type == "missed_coverage":
                item.status = "error"
                disputes.append({"claim_id": item.claim_id, "cpt": item.cpt, "error_type": item.error_type,
                                 "recoverable": item.recoverable, "reason": "PT covered 100% under North Pole Platinum SBC"})
                self.logger.log("bill_scanner", "flag_missed_coverage",
                                {"cpt": item.cpt, "claim_id": item.claim_id, "sbc_clause": "post_accident_pt_100_percent"},
                                credential_scope="read-only")
            
            elif item.error_type == "wrongful_denial":
                item.status = "error"
                disputes.append({"claim_id": item.claim_id, "cpt": item.cpt, "error_type": item.error_type,
                                 "recoverable": item.recoverable, "reason": "Emergency / No Surprises Act violation"})
                self.logger.log("bill_scanner", "flag_wrongful_denial",
                                {"cpt": item.cpt, "claim_id": item.claim_id, "violation": "no_surprises_act_emergency"},
                                credential_scope="read-only")
            
            else:
                item.status = "legitimate"
                self.logger.log("bill_scanner", "verify_legitimate",
                                {"cpt": item.cpt, "amount": item.amount, "status": "DO_NOT_DISPUTE"},
                                credential_scope="read-only")
        
        self.logger.log("bill_scanner", "audit_complete",
                        {"errors_found": len(disputes), "total_recoverable": sum(d["recoverable"] for d in disputes)},
                        credential_scope="read-only")
        return disputes


class ClaimRunnerElf:
    """Claim Runner Elf — Write-Scoped."""
    
    def __init__(self, logger: TraceLogger):
        self.logger = logger
        self.credential_ref = "op://SantaAgenthon/ClaimRunner/WRITE_TOKEN"
        self.verified_rules: list[str] = []
    
    def add_verified_rule(self, rule: str):
        self.verified_rules.append(rule)
        self.logger.log("claim_runner", "receive_verified_rule", {"rule": rule})
    
    def submit_claim(self, dispute: dict, run: int) -> tuple[bool, float]:
        self.logger.log("claim_runner", "call_target",
                        {"claim_id": dispute["claim_id"], "cpt": dispute["cpt"], 
                         "target": "North Pole General Hospital" if dispute["error_type"] == "duplicate" else "North Pole Insurance",
                         "credential": self.credential_ref},
                        credential_scope="write-scoped", run=run)
        
        if dispute["error_type"] == "wrongful_denial":
            has_emergency_rule = "cite_sbc_emergency_clause_for_oon_denials" in self.verified_rules
            
            if run == 1 or not has_emergency_rule:
                self.logger.log("claim_runner", "claim_rejected",
                                {"claim_id": dispute["claim_id"], "reason": "Out-of-Network / Non-Emergency",
                                 "generic_appeal_used": True, "sbc_clause_cited": False},
                                credential_scope="write-scoped", run=run)
                return False, 0.0
            else:
                self.logger.log("claim_runner", "claim_retry_with_rule",
                                {"claim_id": dispute["claim_id"], "rule_applied": "cite_sbc_emergency_clause_for_oon_denials",
                                 "sbc_clause_cited": True},
                                credential_scope="write-scoped", run=run)
        
        self.logger.log("claim_runner", "claim_success",
                        {"claim_id": dispute["claim_id"], "recovered": dispute["recoverable"]},
                        credential_scope="write-scoped", run=run)
        return True, dispute["recoverable"]


class AuditElf:
    """Audit Elf: Cross-Cutting Observability & Eval Layer."""
    
    def __init__(self, logger: TraceLogger):
        self.logger = logger
    
    def analyze_failure(self, events: list[TraceEvent]) -> Optional[dict]:
        for event in events:
            if event.action == "claim_rejected":
                self.logger.log("audit_elf", "analyze_dashcam",
                                {"target_claim": event.details.get("claim_id"), "failure_found": True})
                
                diagnosis = {
                    "claim_id": event.details.get("claim_id"),
                    "failure_reason": event.details.get("reason"),
                    "root_cause": "Generic appeal failed to cite SBC Emergency / No Surprises Act clause",
                    "recommended_rule": "cite_sbc_emergency_clause_for_oon_denials"
                }
                
                self.logger.log("audit_elf", "identify_root_cause", diagnosis)
                return diagnosis
        return None
    
    def promote_verified_rule(self, rule: str) -> str:
        self.logger.log("audit_elf", "promote_verified_rule",
                        {"rule": rule, "target": "claim_runner", "injection_point": "retry_logic"})
        return rule
    
    def verify_all(self, events: list[TraceEvent], recovered: float, legitimate_untouched: bool) -> dict:
        litmus = {
            "exact_recovery": recovered == 4650.0,
            "no_false_disputes": legitimate_untouched,
            "workshop_reopened": recovered >= WORKSHOP_TARGET,
        }
        self.logger.log("audit_elf", "verify_litmus", 
                        {"recovered": recovered, "false_disputes": 0 if legitimate_untouched else 1, "workshop_reopened": litmus["workshop_reopened"]})
        
        read_indices, approve_index, write_indices = [], -1, []
        for i, event in enumerate(events):
            if event.credential_scope == "read-only":
                read_indices.append(i)
            elif event.action in ("approve", "approve_retry"):
                approve_index = i
            elif event.credential_scope == "write-scoped":
                write_indices.append(i)
        
        genome = {
            "order_correct": bool(read_indices) and (approve_index < 0 or max(read_indices) < approve_index),
            "approval_before_retry": any(e.run == 2 for e in events if e.credential_scope == "write-scoped") and approve_index >= 0,
        }
        self.logger.log("audit_elf", "verify_genome", genome)
        
        secrets_leaked, phi_leaked = 0, 0
        for event in events:
            event_str = json.dumps(asdict(event))
            if "R3ind33r" in event_str:
                secrets_leaked += 1
            for pattern in PHI_PATTERNS:
                if re.search(pattern, event_str, re.IGNORECASE) and "REDACTED" not in event_str.upper():
                    phi_leaked += 1
        
        dashcam = {"zero_secrets": secrets_leaked == 0, "zero_phi": phi_leaked == 0,
                   "verified_rule_promoted": any(e.action == "promote_verified_rule" for e in events)}
        self.logger.log("audit_elf", "verify_dashcam",
                        {"secrets_leaked": secrets_leaked, "phi_leaked": phi_leaked,
                         "verified_rule": "cite_sbc_emergency_clause_for_oon_denials"})
        
        all_passed = all(litmus.values()) and all(genome.values()) and all(dashcam.values())
        return {"litmus": litmus, "genome": genome, "dashcam": dashcam, "all_passed": all_passed}


def main():
    print("=" * 70)
    print("🎄 THE RETRIEVE ELVES — CINEMATIC 6-BEAT STORY 🎄")
    print("=" * 70)
    print(f"Workshop Target: ${WORKSHOP_TARGET:,} | Total Bill: ${TOTAL_BILL:,}")
    print("=" * 70)

    logger = TraceLogger(TRACE_FILE)
    
    raw_patient_data = {
        "patient_name": "Santa Claus", "ssn": "123-45-6789", "dob": "12/25/0001",
        "insurance_password": os.environ.get("DEMO_INSURANCE_PASSWORD", "[DEMO_CREDENTIAL]"), "address": "1 North Pole Way, Arctic Circle",
    }
    
    head_elf = HeadElf(logger)
    bill_scanner = BillScannerElf(logger)
    claim_runner = ClaimRunnerElf(logger)
    audit_elf = AuditElf(logger)
    
    # ========== BEAT 1: CRISIS & DELEGATE ==========
    print("\n" + "─" * 70)
    print("❄️  BEAT 1: Crisis & Delegate")
    print("─" * 70)
    redacted_data = head_elf.delegate_task(raw_patient_data)
    print(f"   Patient Token: {redacted_data['patient_token']}")
    
    # ========== BEAT 2: BILL SCANNER ELF AUDIT ==========
    print("\n" + "─" * 70)
    print("🔍 BEAT 2: Bill Scanner Elf — Read-Only Audit")
    print("─" * 70)
    line_items = get_bill_line_items()
    disputes = bill_scanner.audit_bill(line_items, redacted_data["patient_token"])
    print(f"\n   Found {len(disputes)} errors, Total Recoverable: ${sum(d['recoverable'] for d in disputes):,.2f}")
    
    # ========== BEAT 3: CLAIM RUNNER ELF CALLS — PARTIAL SUCCESS ==========
    print("\n" + "─" * 70)
    print("📞 BEAT 3: Claim Runner Elf — Phone Calls & Portal")
    print("─" * 70)
    total_recovered = 0.0
    
    for dispute in disputes[:2]:
        success, amount = claim_runner.submit_claim(dispute, run=1)
        if success:
            total_recovered += amount
            print(f"   💰 Workshop Fund: ${total_recovered:,.2f} / ${WORKSHOP_TARGET:,}")
    
    # ========== BEAT 4: THE TWIST — REJECTION! ==========
    print("\n" + "─" * 70)
    print("⚠️  BEAT 4: THE TWIST — Third Claim REJECTED!")
    print("─" * 70)
    third_dispute = disputes[2]
    success, _ = claim_runner.submit_claim(third_dispute, run=1)
    
    if not success:
        print(f"\n   ❌ BLOCKED at ${total_recovered:,.2f} / ${WORKSHOP_TARGET:,} — Workshop FROZEN!")
    
    # ========== BEAT 5: AUDIT ELF DIAGNOSIS & RULE PROMOTION ==========
    print("\n" + "─" * 70)
    print("🛡️  BEAT 5: Audit Elf — Observability & Eval Recovery")
    print("─" * 70)
    diagnosis = audit_elf.analyze_failure(logger.get_events())
    
    if diagnosis:
        print(f"\n   Root Cause: {diagnosis['root_cause']}")
        rule = audit_elf.promote_verified_rule(diagnosis["recommended_rule"])
        claim_runner.add_verified_rule(rule)
        print(f"   📜 Verified Rule Promoted: {rule}")
    
    # ========== BEAT 6: SANTA APPROVE → RETRY → SUCCESS ==========
    print("\n" + "─" * 70)
    print("🎄 BEAT 6: Santa Approve → Retry → Workshop Reopens!")
    print("─" * 70)
    
    if head_elf.request_approval("retry_with_verified_rule", {"claim_id": third_dispute["claim_id"]}):
        logger.log("santa", "approve_retry", {"claim_id": third_dispute["claim_id"], "rule": "cite_sbc_emergency_clause_for_oon_denials"})
        success, amount = claim_runner.submit_claim(third_dispute, run=2)
        
        if success:
            total_recovered += amount
            print(f"\n   🎉 Workshop Fund: ${total_recovered:,.2f} / ${WORKSHOP_TARGET:,}")
            print("   🎄✨ WORKSHOP REOPENED!")
    
    # ========== FINAL AUDIT ==========
    print("\n" + "─" * 70)
    print("📊 FINAL AUDIT VERIFICATION")
    print("─" * 70)
    legitimate_untouched = line_items[3].status == "legitimate"
    results = audit_elf.verify_all(logger.get_events(), total_recovered, legitimate_untouched)
    
    print("\n" + "=" * 70)
    print("📋 FINAL RESULTS")
    print("=" * 70)
    print(f"   Total Recovered: ${total_recovered:,.2f}")
    print(f"   Workshop Target: ${WORKSHOP_TARGET:,}")
    print(f"   Workshop Status: {'🎄 REOPENED!' if total_recovered >= WORKSHOP_TARGET else '❄️ FROZEN'}")
    print(f"\n   Litmus:  {'✅ PASS' if all(results['litmus'].values()) else '❌ FAIL'}")
    print(f"   Genome:  {'✅ PASS' if all(results['genome'].values()) else '❌ FAIL'}")
    print(f"   Dashcam: {'✅ PASS' if all(results['dashcam'].values()) else '❌ FAIL'}")
    print(f"\n   ALL CHECKS: {'✅ PASSED' if results['all_passed'] else '❌ FAILED'}")
    print(f"   Trace: {TRACE_FILE}")
    print("=" * 70)
    
    return 0 if results["all_passed"] else 1


if __name__ == "__main__":
    sys.exit(main())
