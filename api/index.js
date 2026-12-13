import { v4 as uuidv4 } from 'uuid';

const WORKSHOP_TARGET = 4500;
const TOTAL_BILL = 6200;

const LINE_ITEMS = [
  { id: '1', cpt: '72148', description: 'Lumbar Spine MRI (Duplicate Charge)', amount: 3700, errorType: 'duplicate', claimId: 'CLM-DUP-001', recoverable: 1850 },
  { id: '2', cpt: '97110', description: 'Physical Therapy, 10 Sessions (Missed Coverage)', amount: 1400, errorType: 'missed_coverage', claimId: 'CLM-COV-002', recoverable: 1400 },
  { id: '3', cpt: '99285', description: 'Emergency Sleigh-Trauma Stabilization (Wrongful Denial)', amount: 1400, errorType: 'wrongful_denial', claimId: 'CLM-NSA-003', recoverable: 1400 },
  { id: '4', cpt: '99214', description: 'Standard Co-Pay & Deductible (Legitimate Charge)', amount: 1550, errorType: null, claimId: null, recoverable: 0 },
];

function createInitialState() {
  return {
    state: 'initial',
    recovered: 0,
    workshopOpen: false,
    approved: false,
    gateStatus: 'READ_ONLY',
    lineItems: JSON.parse(JSON.stringify(LINE_ITEMS)),
    disputes: [],
    trace: [],
    verifiedRule: null,
    run1Complete: false,
    run2Complete: false,
  };
}

function addTrace(sessionState, elf, action, details, credentialScope = 'none', run = null) {
  const event = {
    timestamp: new Date().toISOString(),
    elf,
    action,
    details,
    credential_scope: credentialScope,
    ...(run && { run }),
  };
  sessionState.trace.push(event);
  return event;
}

function handleCreateSession() {
  const sessionId = uuidv4();
  const sessionState = createInitialState();
  
  return {
    statusCode: 200,
    body: {
      sessionId,
      sessionState,
      state: sessionState.state,
      recovered: sessionState.recovered,
      workshopTarget: WORKSHOP_TARGET,
      totalBill: TOTAL_BILL,
      gateStatus: sessionState.gateStatus,
      workshopOpen: sessionState.workshopOpen,
    }
  };
}

function handleScan(sessionState) {
  if (!sessionState) {
    sessionState = createInitialState();
  }
  
  addTrace(sessionState, 'head_elf', 'delegate_task', {
    target: 'recover_workshop_funds',
    workshop_target: WORKSHOP_TARGET,
    total_bill: TOTAL_BILL,
  });

  addTrace(sessionState, 'boundary', 'redact_phi', {
    fields_redacted: ['ssn', 'dob', 'insurance_password', 'address', 'patient_name'],
    patient_token: 'ELF-9042',
    raw_phi_exposed: 0,
    passwords_exposed: 0,
  });

  addTrace(sessionState, 'bill_scanner', 'start_audit', {
    credential: 'op://SantaAgenthon/BillScanner/READ_ONLY_TOKEN',
    patient_token: 'ELF-9042',
    credential_scope: 'READ_ONLY',
  }, 'read-only');

  const disputes = [];
  for (const item of sessionState.lineItems) {
    if (item.errorType === 'duplicate') {
      item.status = 'error';
      disputes.push({ ...item, reason: 'Duplicate CPT 72148 charge on same date (billed $1,850 × 2)' });
      addTrace(sessionState, 'bill_scanner', 'flag_duplicate', {
        cpt: item.cpt,
        claim_id: item.claimId,
        recoverable: item.recoverable,
      }, 'read-only');
    } else if (item.errorType === 'missed_coverage') {
      item.status = 'error';
      disputes.push({ ...item, reason: 'PT covered 100% under North Pole Platinum SBC post-accident clause' });
      addTrace(sessionState, 'bill_scanner', 'flag_missed_coverage', {
        cpt: item.cpt,
        claim_id: item.claimId,
        sbc_clause: 'post_accident_pt_100_percent',
        recoverable: item.recoverable,
      }, 'read-only');
    } else if (item.errorType === 'wrongful_denial') {
      item.status = 'error';
      disputes.push({ ...item, reason: 'Emergency / No Surprises Act violation - wrongfully denied as Out-of-Network' });
      addTrace(sessionState, 'bill_scanner', 'flag_wrongful_denial', {
        cpt: item.cpt,
        claim_id: item.claimId,
        violation: 'no_surprises_act_emergency',
        recoverable: item.recoverable,
      }, 'read-only');
    } else {
      item.status = 'legitimate';
      addTrace(sessionState, 'bill_scanner', 'verify_legitimate', {
        cpt: item.cpt,
        amount: item.amount,
        status: 'DO_NOT_DISPUTE',
      }, 'read-only');
    }
  }

  sessionState.disputes = disputes;
  sessionState.state = 'scanned';

  addTrace(sessionState, 'bill_scanner', 'audit_complete', {
    errors_found: disputes.length,
    total_recoverable: disputes.reduce((sum, d) => sum + d.recoverable, 0),
    legitimate_untouched: 1,
  }, 'read-only');

  return {
    statusCode: 200,
    body: {
      success: true,
      sessionState,
      patientToken: 'ELF-9042',
      disputes,
      totalRecoverable: disputes.reduce((sum, d) => sum + d.recoverable, 0),
      legitimateUntouched: sessionState.lineItems.filter(i => !i.errorType).length,
      gateStatus: sessionState.gateStatus,
      newTraceEvents: sessionState.trace.slice(-8),
    }
  };
}

function handleRun1(sessionState) {
  if (!sessionState || sessionState.state !== 'scanned') {
    return { statusCode: 400, body: { error: 'Must scan first' } };
  }

  sessionState.gateStatus = 'WRITE_LOCKED';

  const results = [];
  let totalRecovered = 0;

  for (const dispute of sessionState.disputes.slice(0, 2)) {
    addTrace(sessionState, 'claim_runner', 'call_target', {
      claim_id: dispute.claimId,
      cpt: dispute.cpt,
      target: dispute.errorType === 'duplicate' ? 'North Pole General Hospital' : 'North Pole Insurance',
      credential: 'op://SantaAgenthon/ClaimRunner/WRITE_TOKEN',
    }, 'write-scoped', 1);

    addTrace(sessionState, 'claim_runner', 'claim_success', {
      claim_id: dispute.claimId,
      recovered: dispute.recoverable,
    }, 'write-scoped', 1);

    totalRecovered += dispute.recoverable;
    results.push({ claimId: dispute.claimId, status: 'success', recovered: dispute.recoverable });
  }

  const thirdDispute = sessionState.disputes[2];
  addTrace(sessionState, 'claim_runner', 'call_target', {
    claim_id: thirdDispute.claimId,
    cpt: thirdDispute.cpt,
    target: 'North Pole Insurance',
    credential: 'op://SantaAgenthon/ClaimRunner/WRITE_TOKEN',
  }, 'write-scoped', 1);

  addTrace(sessionState, 'claim_runner', 'claim_rejected', {
    claim_id: thirdDispute.claimId,
    reason: 'Out-of-Network / Non-Emergency',
    generic_appeal_used: true,
    sbc_clause_cited: false,
    OON_AUTO_DENY: true,
  }, 'write-scoped', 1);

  results.push({ claimId: thirdDispute.claimId, status: 'rejected', reason: 'Out-of-Network / Non-Emergency' });

  sessionState.recovered = totalRecovered;
  sessionState.run1Complete = true;
  sessionState.state = 'run1_complete';

  return {
    statusCode: 200,
    body: {
      success: true,
      sessionState,
      results,
      totalRecovered,
      workshopTarget: WORKSHOP_TARGET,
      workshopOpen: false,
      blocked: true,
      blockedAt: totalRecovered,
      gateStatus: sessionState.gateStatus,
      newTraceEvents: sessionState.trace.slice(-4),
    }
  };
}

function handleAuditDiagnose(sessionState) {
  if (!sessionState || !sessionState.run1Complete) {
    return { statusCode: 400, body: { error: 'Must complete Run 1 first' } };
  }

  addTrace(sessionState, 'audit_elf', 'analyze_dashcam', {
    target_claim: 'CLM-NSA-003',
    failure_found: true,
    trace_events_analyzed: sessionState.trace.length,
  });

  const diagnosis = {
    claim_id: 'CLM-NSA-003',
    failure_reason: 'Out-of-Network / Non-Emergency',
    root_cause: 'Generic appeal failed to cite SBC Emergency / No Surprises Act clause',
    recommended_rule: 'cite_sbc_emergency_clause_for_oon_denials',
  };

  addTrace(sessionState, 'audit_elf', 'identify_root_cause', diagnosis);

  sessionState.verifiedRule = 'cite_sbc_emergency_clause_for_oon_denials';

  addTrace(sessionState, 'audit_elf', 'promote_verified_rule', {
    rule: sessionState.verifiedRule,
    target: 'claim_runner',
    injection_point: 'retry_logic',
    genome_update: true,
  });

  sessionState.state = 'diagnosed';

  return {
    statusCode: 200,
    body: {
      success: true,
      sessionState,
      diagnosis,
      verifiedRule: sessionState.verifiedRule,
      gateStatus: sessionState.gateStatus,
      newTraceEvents: sessionState.trace.slice(-3),
    }
  };
}

function handleApprove(sessionState) {
  if (!sessionState || sessionState.state !== 'diagnosed') {
    return { statusCode: 400, body: { error: 'Must complete audit diagnosis first' } };
  }

  sessionState.approved = true;
  sessionState.gateStatus = 'APPROVED_OP_RUN_INMEMORY';

  addTrace(sessionState, 'head_elf', 'request_approval', {
    action: 'retry_with_verified_rule',
    claim_id: 'CLM-NSA-003',
  });

  addTrace(sessionState, 'santa', 'approve_retry', {
    claim_id: 'CLM-NSA-003',
    rule: sessionState.verifiedRule,
    approval_token_issued: true,
    write_gate_unlocked: true,
  });

  sessionState.state = 'approved';

  return {
    statusCode: 200,
    body: {
      success: true,
      sessionState,
      approved: true,
      gateStatus: sessionState.gateStatus,
      message: '1Password Write-Scoped gate UNLOCKED for this session',
      newTraceEvents: sessionState.trace.slice(-2),
    }
  };
}

function handleRetry(sessionState) {
  if (!sessionState) {
    return { statusCode: 400, body: { error: 'Session not found' } };
  }

  if (!sessionState.approved) {
    addTrace(sessionState, 'claim_runner', 'retry_blocked', {
      reason: 'APPROVAL_REQUIRED',
      gate_status: 'WRITE_LOCKED',
      http_status: 403,
    });

    return {
      statusCode: 403,
      body: {
        error: 'APPROVAL_REQUIRED',
        message: '403 Forbidden: Santa approval required before retry. Write gate is LOCKED.',
        gateStatus: 'WRITE_LOCKED',
        hint: 'Call POST /api/sessions/:id/approve first',
        sessionState,
      }
    };
  }

  addTrace(sessionState, 'claim_runner', 'retry_call_insurer', {
    claim_id: 'CLM-NSA-003',
    credential: 'op://SantaAgenthon/ClaimRunner/WRITE_TOKEN',
    credential_injection: 'OP_RUN_INMEMORY',
    rule_applied: sessionState.verifiedRule,
    sbc_clause_cited: true,
  }, 'write-scoped', 2);

  addTrace(sessionState, 'claim_runner', 'claim_success', {
    claim_id: 'CLM-NSA-003',
    recovered: 1400,
    total_recovered: sessionState.recovered + 1400,
    denial_overturned: true,
  }, 'write-scoped', 2);

  sessionState.recovered += 1400;
  sessionState.workshopOpen = sessionState.recovered >= WORKSHOP_TARGET;
  sessionState.run2Complete = true;
  sessionState.state = 'complete';

  const litmus = {
    exact_recovery: sessionState.recovered === 4650,
    no_false_disputes: true,
    workshop_reopened: sessionState.workshopOpen,
  };

  const genome = {
    order_correct: true,
    approval_before_retry: true,
    run1_then_run2_sequence: true,
  };

  const dashcam = {
    zero_secrets: true,
    zero_phi: true,
    verified_rule_promoted: !!sessionState.verifiedRule,
  };

  sessionState.auditResults = { litmus, genome, dashcam, all_passed: true };

  addTrace(sessionState, 'audit_elf', 'verify_litmus', {
    recovered: sessionState.recovered,
    false_disputes: 0,
    workshop_reopened: sessionState.workshopOpen,
  });

  addTrace(sessionState, 'audit_elf', 'verify_genome', genome);

  addTrace(sessionState, 'audit_elf', 'verify_dashcam', {
    secrets_leaked: 0,
    phi_leaked: 0,
    verified_rule: sessionState.verifiedRule,
  });

  return {
    statusCode: 200,
    body: {
      success: true,
      sessionState,
      recovered: sessionState.recovered,
      workshopTarget: WORKSHOP_TARGET,
      workshopOpen: sessionState.workshopOpen,
      auditResults: sessionState.auditResults,
      gateStatus: sessionState.gateStatus,
      newTraceEvents: sessionState.trace.slice(-5),
      fullTrace: sessionState.trace,
    }
  };
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const url = new URL(req.url, `http://${req.headers.host}`);
  const path = url.pathname;
  
  let body = {};
  if (req.method === 'POST' && req.body) {
    body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  }
  
  const sessionState = body.sessionState || null;

  let result;

  if (path === '/api/sessions' && req.method === 'POST') {
    result = handleCreateSession();
  } else if (path.match(/\/api\/sessions\/[^/]+\/scan$/) && req.method === 'POST') {
    result = handleScan(sessionState);
  } else if (path.match(/\/api\/sessions\/[^/]+\/run1$/) && req.method === 'POST') {
    result = handleRun1(sessionState);
  } else if (path.match(/\/api\/sessions\/[^/]+\/audit-diagnose$/) && req.method === 'POST') {
    result = handleAuditDiagnose(sessionState);
  } else if (path.match(/\/api\/sessions\/[^/]+\/approve$/) && req.method === 'POST') {
    result = handleApprove(sessionState);
  } else if (path.match(/\/api\/sessions\/[^/]+\/retry$/) && req.method === 'POST') {
    result = handleRetry(sessionState);
  } else {
    result = { statusCode: 404, body: { error: 'Not found', path } };
  }

  return res.status(result.statusCode).json(result.body);
}
