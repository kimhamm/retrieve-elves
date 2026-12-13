"""Writes sample-trace.jsonl: the 6-beat demo run in Trace Event Format v1."""
import json
from pathlib import Path

ev = []


def e(beat, actor, typ, msg, **data):
    n = len(ev) + 1
    ev.append({"v": 1, "run": "demo-001", "seq": n, "t": f"2026-12-12T20:00:{n:02d}Z",
               "beat": beat, "actor": actor, "type": typ, "data": data, "msg": msg})


e(1, "system", "run.start", "Workshop frozen. Santa needs $4,500.", goal_usd=4500, bill_usd=6200)
e(1, "system", "workshop.state", "Workshop is dark.", state="frozen")
e(1, "santa", "task.assign", "Santa asks Jimmy to recover the money.", to="head_elf", task="recover_wrongful_charges")

e(2, "head_elf", "task.assign", "Jimmy sends Bill Scanner Elf to read the documents.", to="elf_a", task="scan_bill_vs_sbc")
e(2, "onepassword", "secret.unlock", "Read-only key unlocked.", env="santa-read", scope="read", holder="elf_a", ttl_s=300)
e(2, "elf_a", "phi.redact", "Patient data masked at the boundary.", field="patient", token="PATIENT_TOKEN: ELF-9042")
e(2, "elf_a", "doc.read", "Reading the hospital bill.", doc="hospital_bill", items=7)
e(2, "elf_a", "doc.read", "Reading Santa's coverage (SBC).", doc="sbc", items=12)
e(2, "elf_a", "finding", "Duplicate lumbar MRI.", id="F1", kind="duplicate", label="Duplicate lumbar MRI", amount_usd=1850)
e(2, "elf_a", "finding", "Missed post-accident PT coverage.", id="F2", kind="missed_coverage", label="Post-accident PT", amount_usd=1400)
e(2, "elf_a", "finding", "Wrongful out-of-network ER denial.", id="F3", kind="wrongful_denial", label="Emergency care OON denial", amount_usd=1400)
e(2, "elf_a", "legit.keep", "Legitimate co-pay left alone.", label="Co-pay", amount_usd=1550)
e(2, "onepassword", "secret.lock", "Read-only key locked.", env="santa-read")
e(2, "head_elf", "approval.request", "Jimmy asks Santa to approve 3 disputes.", id="A1", findings=["F1", "F2", "F3"], total_usd=4650)
e(2, "santa", "approval.grant", "Santa approves.", id="A1")

e(3, "onepassword", "secret.unlock", "Write key unlocked for Claim Runner Elf.", env="santa-submit", scope="write", holder="elf_b", ttl_s=300, approval="A1")
for f, amt, lbl in [("F1", 1850, "MRI"), ("F2", 1400, "PT")]:
    e(3, "elf_b", "call.start", f"Claim Runner Elf calls the insurer about the {lbl}.", to="insurer", finding=f)
    e(3, "elf_b", "call.result", f"{lbl} dispute accepted.", to="insurer", finding=f, outcome="approved", amount_usd=amt)
e(3, "system", "fund.update", "Fund at $3,250.", recovered_usd=3250, goal_usd=4500)
e(3, "system", "workshop.state", "Some lights on.", state="partial")

e(4, "elf_b", "call.start", "Claim Runner Elf calls about the ER denial.", to="insurer", finding="F3")
fail_seq = len(ev)
e(4, "elf_b", "call.result", "Denied: out-of-network.", to="insurer", finding="F3", outcome="denied", amount_usd=0, reason="out_of_network")
e(4, "onepassword", "secret.lock", "Write key locked.", env="santa-submit")

e(5, "audit_elf", "replay", "Audit Elf replays the call trace.", target_seq=[fail_seq, fail_seq + 1])
e(5, "audit_elf", "diagnosis", "Missing citation: SBC emergency clause.", finding="F3", cause="emergency_clause_not_cited")
e(5, "audit_elf", "rule.promote", "New verified rule for Claim Runner Elf.", rule_id="cite_sbc_emergency_clause_for_oon_denials", applies_to="elf_b", from_finding="F3")

e(6, "head_elf", "approval.request", "New argument, so Jimmy asks Santa again.", id="A2", findings=["F3"], total_usd=1400, reason="new_argument")
e(6, "santa", "approval.grant", "Santa approves the retry.", id="A2")
e(6, "onepassword", "secret.unlock", "Write key unlocked again.", env="santa-submit", scope="write", holder="elf_b", ttl_s=300, approval="A2")
e(6, "elf_b", "call.start", "Claim Runner Elf calls again, citing the emergency clause.", to="insurer", finding="F3", rule="cite_sbc_emergency_clause_for_oon_denials")
e(6, "elf_b", "call.result", "ER dispute accepted.", to="insurer", finding="F3", outcome="approved", amount_usd=1400)
e(6, "onepassword", "secret.lock", "Write key locked.", env="santa-submit")
e(6, "system", "fund.update", "Fund at $4,650. Goal reached!", recovered_usd=4650, goal_usd=4500)
e(6, "system", "workshop.state", "Workshop lights up!", state="open")
for c, d in [("litmus", "$4,650 projected, 0 false disputes"),
             ("genome", "Read -> Approve -> Write order held"),
             ("dashcam", "0 secrets, 0 PHI leaked")]:
    e(6, "audit_elf", "audit.check", f"{c.title()} PASS: {d}", check=c, status="pass", detail=d)
e(6, "system", "run.end", "All checks passed.", recovered_usd=4650, leaks=0)

out = Path(__file__).with_name("sample-trace.jsonl")
out.write_text("\n".join(json.dumps(x, ensure_ascii=False) for x in ev) + "\n")
print(len(ev), "events ->", out)
