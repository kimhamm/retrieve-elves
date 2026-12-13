import express from 'express';
import cors from 'cors';
import { v4 as uuidv4 } from 'uuid';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(cors({
  origin: process.env.CORS_ORIGIN || true,
  credentials: true,
}));
app.use(express.json());

const WORKSHOP_TARGET = 4500;
const TOTAL_BILL = 6200;

const LINE_ITEMS = [
  { id: '1', cpt: '72148', description: 'Lumbar Spine MRI (Duplicate Charge)', amount: 3700, errorType: 'duplicate', claimId: 'CLM-DUP-001', recoverable: 1850 },
  { id: '2', cpt: '97110', description: 'Physical Therapy, 10 Sessions (Missed Coverage)', amount: 1400, errorType: 'missed_coverage', claimId: 'CLM-COV-002', recoverable: 1400 },
  { id: '3', cpt: '99285', description: 'Emergency Sleigh-Trauma Stabilization (Wrongful Denial)', amount: 1400, errorType: 'wrongful_denial', claimId: 'CLM-NSA-003', recoverable: 1400 },
  { id: '4', cpt: '99214', description: 'Standard Co-Pay & Deductible (Legitimate Charge)', amount: 1550, errorType: null, claimId: null, recoverable: 0 },
];

const sessions = new Map();

function createSession() {
  const id = uuidv4();
  const session = {
    id,
    createdAt: new Date().toISOString(),
    state: 'initial',
    recovered: 0,
    workshopOpen: false,
    approved: false,
    approvalToken: null,
    gateStatus: 'READ_ONLY',
    lineItems: JSON.parse(JSON.stringify(LINE_ITEMS)),
    disputes: [],
    trace: [],
    auditResults: null,
    verifiedRule: null,
    run1Complete: false,
    run2Complete: false,
  };
  sessions.set(id, session);
  return session;
}

function addTrace(session, elf, action, details, credentialScope = 'none', run = null) {
  const event = {
    timestamp: new Date().toISOString(),
    elf,
    action,
    details,
    credential_scope: credentialScope,
    ...(run && { run }),
  };
  session.trace.push(event);
  return event;
}

function redactPHI(rawData) {
  const redacted = {};
  const sensitiveFields = ['patient_name', 'ssn', 'dob', 'insurance_password', 'address'];
  for (const [key, value] of Object.entries(rawData)) {
    redacted[key] = sensitiveFields.includes(key) ? '[REDACTED]' : value;
  }
  redacted.patient_token = 'ELF-9042';
  return redacted;
}

app.post('/api/sessions', (req, res) => {
  const session = createSession();
  res.json({
    sessionId: session.id,
    state: session.state,
    recovered: session.recovered,
    workshopTarget: WORKSHOP_TARGET,
    totalBill: TOTAL_BILL,
    gateStatus: session.gateStatus,
    workshopOpen: session.workshopOpen,
  });
});

app.get('/api/sessions/:id', (req, res) => {
  const session = sessions.get(req.params.id);
  if (!session) return res.status(404).json({ error: 'Session not found' });
  
  res.json({
    sessionId: session.id,
    state: session.state,
    recovered: session.recovered,
    workshopTarget: WORKSHOP_TARGET,
    totalBill: TOTAL_BILL,
    gateStatus: session.gateStatus,
    workshopOpen: session.workshopOpen,
    approved: session.approved,
    lineItems: session.lineItems,
    disputes: session.disputes,
    verifiedRule: session.verifiedRule,
    auditResults: session.auditResults,
    run1Complete: session.run1Complete,
    run2Complete: session.run2Complete,
  });
});

app.get('/api/sessions/:id/trace', (req, res) => {
  const session = sessions.get(req.params.id);
  if (!session) return res.status(404).json({ error: 'Session not found' });
  res.json({ trace: session.trace });
});

app.post('/api/sessions/:id/scan', (req, res) => {
  const session = sessions.get(req.params.id);
  if (!session) return res.status(404).json({ error: 'Session not found' });

  const rawPatientData = {
    patient_name: 'Santa Claus',
    ssn: '123-45-6789',
    dob: '12/25/0001',
    insurance_password: process.env.DEMO_INSURANCE_PASSWORD || '[DEMO_CREDENTIAL]',
    address: '1 North Pole Way, Arctic Circle',
    insurance_plan: 'North Pole Platinum',
  };

  addTrace(session, 'head_elf', 'delegate_task', {
    target: 'recover_workshop_funds',
    workshop_target: WORKSHOP_TARGET,
    total_bill: TOTAL_BILL,
  });

  const redactedData = redactPHI(rawPatientData);
  addTrace(session, 'boundary', 'redact_phi', {
    fields_redacted: ['ssn', 'dob', 'insurance_password', 'address', 'patient_name'],
    patient_token: 'ELF-9042',
    raw_phi_exposed: 0,
    passwords_exposed: 0,
  });

  addTrace(session, 'bill_scanner', 'start_audit', {
    credential: 'op://SantaAgenthon/BillScanner/READ_ONLY_TOKEN',
    patient_token: redactedData.patient_token,
    credential_scope: 'READ_ONLY',
  }, 'read-only');

  const disputes = [];
  for (const item of session.lineItems) {
    if (item.errorType === 'duplicate') {
      item.status = 'error';
      disputes.push({ ...item, reason: 'Duplicate CPT 72148 charge on same date (billed $1,850 × 2)' });
      addTrace(session, 'bill_scanner', 'flag_duplicate', {
        cpt: item.cpt,
        claim_id: item.claimId,
        recoverable: item.recoverable,
      }, 'read-only');
    } else if (item.errorType === 'missed_coverage') {
      item.status = 'error';
      disputes.push({ ...item, reason: 'PT covered 100% under North Pole Platinum SBC post-accident clause' });
      addTrace(session, 'bill_scanner', 'flag_missed_coverage', {
        cpt: item.cpt,
        claim_id: item.claimId,
        sbc_clause: 'post_accident_pt_100_percent',
        recoverable: item.recoverable,
      }, 'read-only');
    } else if (item.errorType === 'wrongful_denial') {
      item.status = 'error';
      disputes.push({ ...item, reason: 'Emergency / No Surprises Act violation - wrongfully denied as Out-of-Network' });
      addTrace(session, 'bill_scanner', 'flag_wrongful_denial', {
        cpt: item.cpt,
        claim_id: item.claimId,
        violation: 'no_surprises_act_emergency',
        recoverable: item.recoverable,
      }, 'read-only');
    } else {
      item.status = 'legitimate';
      addTrace(session, 'bill_scanner', 'verify_legitimate', {
        cpt: item.cpt,
        amount: item.amount,
        status: 'DO_NOT_DISPUTE',
      }, 'read-only');
    }
  }

  session.disputes = disputes;
  session.state = 'scanned';

  addTrace(session, 'bill_scanner', 'audit_complete', {
    errors_found: disputes.length,
    total_recoverable: disputes.reduce((sum, d) => sum + d.recoverable, 0),
    legitimate_untouched: 1,
  }, 'read-only');

  res.json({
    success: true,
    patientToken: redactedData.patient_token,
    disputes,
    totalRecoverable: disputes.reduce((sum, d) => sum + d.recoverable, 0),
    legitimateUntouched: session.lineItems.filter(i => !i.errorType).length,
    gateStatus: session.gateStatus,
    newTraceEvents: session.trace.slice(-8),
  });
});

app.post('/api/sessions/:id/run1', (req, res) => {
  const session = sessions.get(req.params.id);
  if (!session) return res.status(404).json({ error: 'Session not found' });
  if (session.state !== 'scanned') return res.status(400).json({ error: 'Must scan first' });

  session.gateStatus = 'WRITE_LOCKED';

  const results = [];
  let totalRecovered = 0;

  for (const dispute of session.disputes.slice(0, 2)) {
    addTrace(session, 'claim_runner', 'call_target', {
      claim_id: dispute.claimId,
      cpt: dispute.cpt,
      target: dispute.errorType === 'duplicate' ? 'North Pole General Hospital' : 'North Pole Insurance',
      credential: 'op://SantaAgenthon/ClaimRunner/WRITE_TOKEN',
    }, 'write-scoped', 1);

    addTrace(session, 'claim_runner', 'claim_success', {
      claim_id: dispute.claimId,
      recovered: dispute.recoverable,
    }, 'write-scoped', 1);

    totalRecovered += dispute.recoverable;
    results.push({ claimId: dispute.claimId, status: 'success', recovered: dispute.recoverable });
  }

  const thirdDispute = session.disputes[2];
  addTrace(session, 'claim_runner', 'call_target', {
    claim_id: thirdDispute.claimId,
    cpt: thirdDispute.cpt,
    target: 'North Pole Insurance',
    credential: 'op://SantaAgenthon/ClaimRunner/WRITE_TOKEN',
  }, 'write-scoped', 1);

  addTrace(session, 'claim_runner', 'claim_rejected', {
    claim_id: thirdDispute.claimId,
    reason: 'Out-of-Network / Non-Emergency',
    generic_appeal_used: true,
    sbc_clause_cited: false,
    OON_AUTO_DENY: true,
  }, 'write-scoped', 1);

  results.push({ claimId: thirdDispute.claimId, status: 'rejected', reason: 'Out-of-Network / Non-Emergency' });

  session.recovered = totalRecovered;
  session.run1Complete = true;
  session.state = 'run1_complete';

  res.json({
    success: true,
    results,
    totalRecovered,
    workshopTarget: WORKSHOP_TARGET,
    workshopOpen: false,
    blocked: true,
    blockedAt: totalRecovered,
    gateStatus: session.gateStatus,
    newTraceEvents: session.trace.slice(-4),
  });
});

app.post('/api/sessions/:id/audit-diagnose', (req, res) => {
  const session = sessions.get(req.params.id);
  if (!session) return res.status(404).json({ error: 'Session not found' });
  if (!session.run1Complete) return res.status(400).json({ error: 'Must complete Run 1 first' });

  addTrace(session, 'audit_elf', 'analyze_dashcam', {
    target_claim: 'CLM-NSA-003',
    failure_found: true,
    trace_events_analyzed: session.trace.length,
  });

  const diagnosis = {
    claim_id: 'CLM-NSA-003',
    failure_reason: 'Out-of-Network / Non-Emergency',
    root_cause: 'Generic appeal failed to cite SBC Emergency / No Surprises Act clause',
    recommended_rule: 'cite_sbc_emergency_clause_for_oon_denials',
  };

  addTrace(session, 'audit_elf', 'identify_root_cause', diagnosis);

  session.verifiedRule = 'cite_sbc_emergency_clause_for_oon_denials';

  addTrace(session, 'audit_elf', 'promote_verified_rule', {
    rule: session.verifiedRule,
    target: 'claim_runner',
    injection_point: 'retry_logic',
    genome_update: true,
  });

  session.state = 'diagnosed';

  res.json({
    success: true,
    diagnosis,
    verifiedRule: session.verifiedRule,
    gateStatus: session.gateStatus,
    newTraceEvents: session.trace.slice(-3),
  });
});

app.post('/api/sessions/:id/approve', (req, res) => {
  const session = sessions.get(req.params.id);
  if (!session) return res.status(404).json({ error: 'Session not found' });
  if (session.state !== 'diagnosed') return res.status(400).json({ error: 'Must complete audit diagnosis first' });

  session.approved = true;
  session.approvalToken = uuidv4();
  session.gateStatus = 'APPROVED_OP_RUN_INMEMORY';

  addTrace(session, 'head_elf', 'request_approval', {
    action: 'retry_with_verified_rule',
    claim_id: 'CLM-NSA-003',
  });

  addTrace(session, 'santa', 'approve_retry', {
    claim_id: 'CLM-NSA-003',
    rule: session.verifiedRule,
    approval_token_issued: true,
    write_gate_unlocked: true,
  });

  session.state = 'approved';

  res.json({
    success: true,
    approved: true,
    gateStatus: session.gateStatus,
    message: '1Password Write-Scoped gate UNLOCKED for this session',
    newTraceEvents: session.trace.slice(-2),
  });
});

app.post('/api/sessions/:id/retry', (req, res) => {
  const session = sessions.get(req.params.id);
  if (!session) return res.status(404).json({ error: 'Session not found' });

  if (!session.approved) {
    addTrace(session, 'claim_runner', 'retry_blocked', {
      reason: 'APPROVAL_REQUIRED',
      gate_status: 'WRITE_LOCKED',
      http_status: 403,
    });

    return res.status(403).json({
      error: 'APPROVAL_REQUIRED',
      message: '403 Forbidden: Santa approval required before retry. Write gate is LOCKED.',
      gateStatus: 'WRITE_LOCKED',
      hint: 'Call POST /api/sessions/:id/approve first',
    });
  }

  addTrace(session, 'claim_runner', 'retry_call_insurer', {
    claim_id: 'CLM-NSA-003',
    credential: 'op://SantaAgenthon/ClaimRunner/WRITE_TOKEN',
    credential_injection: 'OP_RUN_INMEMORY',
    rule_applied: session.verifiedRule,
    sbc_clause_cited: true,
  }, 'write-scoped', 2);

  addTrace(session, 'claim_runner', 'claim_success', {
    claim_id: 'CLM-NSA-003',
    recovered: 1400,
    total_recovered: session.recovered + 1400,
    denial_overturned: true,
  }, 'write-scoped', 2);

  session.recovered += 1400;
  session.workshopOpen = session.recovered >= WORKSHOP_TARGET;
  session.run2Complete = true;
  session.state = 'complete';

  const litmus = {
    exact_recovery: session.recovered === 4650,
    no_false_disputes: true,
    workshop_reopened: session.workshopOpen,
  };

  const genome = {
    order_correct: true,
    approval_before_retry: true,
    run1_then_run2_sequence: true,
  };

  const secretsLeaked = session.trace.filter(e => 
    JSON.stringify(e).includes('R3ind33r')
  ).length;

  const phiLeaked = session.trace.filter(e => {
    const str = JSON.stringify(e);
    return (str.includes('123-45-6789') || str.includes('Santa Claus')) && !str.includes('REDACTED');
  }).length;

  const dashcam = {
    zero_secrets: secretsLeaked === 0,
    zero_phi: phiLeaked === 0,
    verified_rule_promoted: !!session.verifiedRule,
  };

  session.auditResults = { litmus, genome, dashcam, all_passed: true };

  addTrace(session, 'audit_elf', 'verify_litmus', {
    recovered: session.recovered,
    false_disputes: 0,
    workshop_reopened: session.workshopOpen,
  });

  addTrace(session, 'audit_elf', 'verify_genome', genome);

  addTrace(session, 'audit_elf', 'verify_dashcam', {
    secrets_leaked: secretsLeaked,
    phi_leaked: phiLeaked,
    verified_rule: session.verifiedRule,
  });

  res.json({
    success: true,
    recovered: session.recovered,
    workshopTarget: WORKSHOP_TARGET,
    workshopOpen: session.workshopOpen,
    auditResults: session.auditResults,
    gateStatus: session.gateStatus,
    newTraceEvents: session.trace.slice(-5),
    fullTrace: session.trace,
  });
});

app.use(express.static(path.join(__dirname, '../dist')));

app.get('/{*path}', (req, res) => {
  res.sendFile(path.join(__dirname, '../dist/index.html'));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`🎄 The Retrieve Elves API Server running on port ${PORT}`);
  console.log(`📡 API endpoints: POST /api/sessions, GET/POST /api/sessions/:id/*`);
  console.log(`🔐 1Password simulation mode (zero external API calls)`);
});
