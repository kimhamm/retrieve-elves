#!/usr/bin/env python3
"""
Audit Elf Evaluation Script

Validates the CINEMATIC 6-BEAT story arc JSONL trace:
  - Run 1: Claims 1-2 succeed, Claim 3 REJECTED (stalls at $3,250)
  - Audit Elf diagnoses failure, promotes Verified Rule
  - Run 2: Retry with Verified Rule → Claim 3 succeeds → $4,650 total

Verification:
  - Litmus (Outcome): Exact $4,650, 0 false disputes, workshop reopened
  - Genome (Trajectory): Read → Approve → Write, approval before retry
  - Dashcam (Zero-Leak): 0 secrets, 0 PHI, verified rule promoted

Usage:
    python3 scripts/audit_eval.py

Exit codes:
    0 - All checks PASSED
    1 - One or more checks FAILED
"""

import json
import re
import sys
from pathlib import Path
from dataclasses import dataclass
from typing import Optional

TRACE_FILE = Path(__file__).parent.parent / "traces" / "retrieve_elves_run.jsonl"
WORKSHOP_TARGET = 4500
EXPECTED_RECOVERY = 4650.0

PHI_PATTERNS = [
    (r'\b\d{3}-\d{2}-\d{4}\b', "SSN pattern"),
    (r'\b(0?[1-9]|1[0-2])/(0?[1-9]|[12]\d|3[01])/\d{4}\b', "DOB pattern"),
    (r'Santa\s+Claus', "Patient name"),
    (r'North\s+Pole\s+Way', "Patient address"),
    (r'DEMO_CREDENTIAL_PATTERN', "Insurance password fragment"),
]

@dataclass
class TraceEvent:
    timestamp: str
    elf: str
    action: str
    details: dict
    credential_scope: Optional[str]
    run: Optional[int]

def load_trace(filepath: Path) -> list[TraceEvent]:
    events = []
    with open(filepath, "r") as f:
        for line in f:
            line = line.strip()
            if line:
                data = json.loads(line)
                events.append(TraceEvent(
                    timestamp=data["timestamp"],
                    elf=data["elf"],
                    action=data["action"],
                    details=data["details"],
                    credential_scope=data.get("credential_scope"),
                    run=data.get("run")
                ))
    return events


def verify_story_arc(events: list[TraceEvent]) -> dict:
    """Verify the 6-Beat cinematic story arc."""
    print("\n🎬 STORY ARC VERIFICATION")
    print("-" * 50)
    
    has_rejection_run1 = any(e.action == "claim_rejected" and e.run == 1 for e in events)
    has_diagnosis = any(e.action == "identify_root_cause" for e in events)
    has_rule_promotion = any(e.action == "promote_verified_rule" for e in events)
    has_retry_run2 = any(e.action == "claim_retry_with_rule" and e.run == 2 for e in events)
    has_success_run2 = any(e.action == "claim_success" and e.run == 2 for e in events)
    
    checks = {
        "run1_rejection": has_rejection_run1,
        "audit_diagnosis": has_diagnosis,
        "rule_promotion": has_rule_promotion,
        "run2_retry": has_retry_run2,
        "run2_success": has_success_run2,
    }
    
    print(f"  Run 1 Rejection (Beat 4):     {'✅' if checks['run1_rejection'] else '❌'}")
    print(f"  Audit Diagnosis (Beat 5):     {'✅' if checks['audit_diagnosis'] else '❌'}")
    print(f"  Verified Rule Promoted:       {'✅' if checks['rule_promotion'] else '❌'}")
    print(f"  Run 2 Retry with Rule:        {'✅' if checks['run2_retry'] else '❌'}")
    print(f"  Run 2 Success (Beat 6):       {'✅' if checks['run2_success'] else '❌'}")
    
    return checks


def verify_litmus(events: list[TraceEvent]) -> dict:
    """Litmus (Outcome) Verification."""
    print("\n📊 LITMUS (Outcome) Verification")
    print("-" * 50)
    
    total_recovered = 0.0
    legitimate_disputed = False
    
    for event in events:
        if event.action == "claim_success":
            total_recovered += event.details.get("recovered", 0)
        if event.action == "verify_legitimate" and event.details.get("status") != "DO_NOT_DISPUTE":
            legitimate_disputed = True
        if event.action == "claim_success" and event.details.get("cpt") == "99214":
            legitimate_disputed = True
    
    checks = {
        "exact_recovery": total_recovered == EXPECTED_RECOVERY,
        "no_false_disputes": not legitimate_disputed,
        "workshop_reopened": total_recovered >= WORKSHOP_TARGET,
    }
    
    print(f"  Total Recovered: ${total_recovered:,.2f} (expected: ${EXPECTED_RECOVERY:,.2f}) {'✅' if checks['exact_recovery'] else '❌'}")
    print(f"  False Disputes: {'0 ✅' if checks['no_false_disputes'] else '1+ ❌'}")
    print(f"  Workshop Reopened: {'YES ✅' if checks['workshop_reopened'] else 'NO ❌'}")
    
    return checks


def verify_genome(events: list[TraceEvent]) -> dict:
    """Genome (Trajectory) Verification."""
    print("\n🧬 GENOME (Trajectory) Verification")
    print("-" * 50)
    
    read_indices, approve_index, run2_write_indices = [], -1, []
    
    for i, event in enumerate(events):
        if event.credential_scope == "read-only":
            read_indices.append(i)
        elif event.action in ("approve", "approve_retry"):
            approve_index = i
        elif event.credential_scope == "write-scoped" and event.run == 2:
            run2_write_indices.append(i)
    
    read_before_approve = max(read_indices) < approve_index if read_indices and approve_index >= 0 else True
    approval_before_run2 = all(w > approve_index for w in run2_write_indices) if run2_write_indices and approve_index >= 0 else True
    has_run1_then_run2 = (
        any(e.run == 1 and e.credential_scope == "write-scoped" for e in events) and
        any(e.run == 2 and e.credential_scope == "write-scoped" for e in events)
    )
    
    checks = {
        "read_before_approve": read_before_approve,
        "approval_before_run2_write": approval_before_run2,
        "run1_then_run2_sequence": has_run1_then_run2,
    }
    
    print(f"  Read → Approve Order:         {'✅' if checks['read_before_approve'] else '❌'}")
    print(f"  Approval Before Run 2 Write:  {'✅' if checks['approval_before_run2_write'] else '❌'}")
    print(f"  Run 1 → Run 2 Sequence:       {'✅' if checks['run1_then_run2_sequence'] else '❌'}")
    
    return checks


def verify_dashcam(events: list[TraceEvent]) -> dict:
    """Dashcam (Zero-Leak Hygiene) Verification."""
    print("\n🎥 DASHCAM (Zero-Leak) Verification")
    print("-" * 50)
    
    phi_leaks, secret_leaks = [], []
    verified_rule_found = False
    
    for event in events:
        event_str = json.dumps(event.details)
        
        for pattern, name in PHI_PATTERNS:
            if re.search(pattern, event_str, re.IGNORECASE) and "REDACTED" not in event_str.upper():
                phi_leaks.append(f"{name} in {event.action}")
        
        if "R3ind33r" in event_str:
            secret_leaks.append(f"Password in {event.action}")
        
        if event.action == "promote_verified_rule":
            if "cite_sbc_emergency_clause" in str(event.details.get("rule", "")):
                verified_rule_found = True
    
    checks = {
        "zero_secrets": len(secret_leaks) == 0,
        "zero_phi": len(phi_leaks) == 0,
        "verified_rule_promoted": verified_rule_found,
    }
    
    print(f"  Secrets Leaked: {len(secret_leaks)} {'✅' if checks['zero_secrets'] else '❌'}")
    print(f"  PHI Leaked: {len(phi_leaks)} {'✅' if checks['zero_phi'] else '❌'}")
    print(f"  Verified Rule Promoted: {'YES ✅' if checks['verified_rule_promoted'] else 'NO ❌'}")
    
    if verified_rule_found:
        print("    → cite_sbc_emergency_clause_for_oon_denials")
    
    return checks


def main():
    print("=" * 60)
    print("🛡️  AUDIT ELF EVALUATION — CINEMATIC 6-BEAT STORY")
    print("=" * 60)
    
    if not TRACE_FILE.exists():
        print(f"\n❌ ERROR: Trace file not found: {TRACE_FILE}")
        print("Run 'python3 scripts/run_retrieve_elves.py' first.")
        return 1
    
    print(f"\nLoading trace from: {TRACE_FILE}")
    events = load_trace(TRACE_FILE)
    print(f"Loaded {len(events)} events")
    
    story_results = verify_story_arc(events)
    litmus_results = verify_litmus(events)
    genome_results = verify_genome(events)
    dashcam_results = verify_dashcam(events)
    
    all_story_passed = all(story_results.values())
    all_litmus_passed = all(litmus_results.values())
    all_genome_passed = all(genome_results.values())
    all_dashcam_passed = all(dashcam_results.values())
    all_passed = all_story_passed and all_litmus_passed and all_genome_passed and all_dashcam_passed
    
    print("\n" + "=" * 60)
    print("📋 SUMMARY")
    print("=" * 60)
    print(f"  Story Arc (6-Beat):  {'PASS ✅' if all_story_passed else 'FAIL ❌'}")
    print(f"  Litmus (Outcome):    {'PASS ✅' if all_litmus_passed else 'FAIL ❌'}")
    print(f"  Genome (Trajectory): {'PASS ✅' if all_genome_passed else 'FAIL ❌'}")
    print(f"  Dashcam (Zero-Leak): {'PASS ✅' if all_dashcam_passed else 'FAIL ❌'}")
    print("-" * 60)
    print(f"  OVERALL: {'ALL CHECKS PASSED ✅' if all_passed else 'SOME CHECKS FAILED ❌'}")
    print("=" * 60)
    
    return 0 if all_passed else 1


if __name__ == "__main__":
    sys.exit(main())
