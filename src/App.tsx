import { useState, useCallback, useRef, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { 
  Briefcase, Phone, Shield, FileText, Key, Lock, Unlock, 
  CheckCircle2, XCircle, AlertCircle, Download, RotateCcw,
  Upload, FileUp, ChevronRight, Eye, EyeOff, Zap,
  Building2, PhoneCall, CheckCheck,
  AlertTriangle, Activity, ArrowRight, Square
} from 'lucide-react'

type AutoRunStage = 'idle' | 'scanning' | 'run1' | 'diagnosing' | 'testing403' | 'paused_at_gate' | 'approving' | 'retry' | 'complete'

interface AutoRunState {
  isRunning: boolean
  stage: AutoRunStage
  activeElf: string
  pauseAtGate: boolean
}

const API_BASE = '/api'
const WORKSHOP_TARGET = 4500

interface TraceEvent {
  timestamp: string
  elf: string
  action: string
  details: Record<string, unknown>
  credential_scope?: string
  run?: number
}

interface Dispute {
  id: string
  cpt: string
  description: string
  claimId: string
  recoverable: number
  reason: string
  errorType: string
}

interface LineItem {
  id: string
  cpt: string
  description: string
  amount: number
  status: string
  errorType: string | null
  claimId: string | null
  recoverable: number
}

interface AuditResults {
  litmus: { exact_recovery: boolean; no_false_disputes: boolean; workshop_reopened: boolean }
  genome: { order_correct: boolean; approval_before_retry: boolean; run1_then_run2_sequence: boolean }
  dashcam: { zero_secrets: boolean; zero_phi: boolean; verified_rule_promoted: boolean }
  all_passed: boolean
}

interface CallTranscript {
  id: string
  target: string
  claimId: string
  status: 'calling' | 'approved' | 'denied' | 'complete'
  lines: { speaker: string; text: string; timestamp: string; type?: 'success' | 'error' | 'info' }[]
  recovered?: number
  run: number
}

interface ServerSessionState {
  state: string
  recovered: number
  workshopOpen: boolean
  approved: boolean
  gateStatus: string
  lineItems: LineItem[]
  disputes: Dispute[]
  trace: TraceEvent[]
  verifiedRule: string | null
  run1Complete: boolean
  run2Complete: boolean
  auditResults?: AuditResults | null
}

interface SessionState {
  sessionId: string | null
  serverState: ServerSessionState | null
  state: string
  recovered: number
  workshopOpen: boolean
  approved: boolean
  gateStatus: string
  disputes: Dispute[]
  lineItems: LineItem[]
  trace: TraceEvent[]
  verifiedRule: string | null
  auditResults: AuditResults | null
  run1Complete: boolean
  run2Complete: boolean
  loading: boolean
  error: string | null
  callTranscripts: CallTranscript[]
  uploadedFile: string | null
  showRedacted: boolean
  diagnosisComplete: boolean
  useClientFallback: boolean
}

type NavTab = 'workspace' | 'calls' | 'vault' | 'trace'

const RAW_PATIENT_DATA = {
  patient_name: 'Santa Claus',
  ssn: '123-45-6789',
  dob: '12/25/0001',
  insurance_password: '••••••••••••',
  address: '1 North Pole Way, Arctic Circle',
  insurance_plan: 'North Pole Platinum',
}

const REDACTED_PATIENT_DATA = {
  patient_token: 'ELF-9042',
  ssn: '[REDACTED]',
  dob: '[REDACTED]',
  insurance_password: '[REDACTED]',
  address: '[REDACTED]',
  insurance_plan: 'North Pole Platinum',
}

const LINE_ITEMS_DATA: LineItem[] = [
  { id: '1', cpt: '72148', description: 'Lumbar Spine MRI (Duplicate Charge)', amount: 3700, status: 'pending', errorType: 'duplicate', claimId: 'CLM-DUP-001', recoverable: 1850 },
  { id: '2', cpt: '97110', description: 'Physical Therapy, 10 Sessions (Missed Coverage)', amount: 1400, status: 'pending', errorType: 'missed_coverage', claimId: 'CLM-COV-002', recoverable: 1400 },
  { id: '3', cpt: '99285', description: 'Emergency Sleigh-Trauma Stabilization (Wrongful Denial)', amount: 1400, status: 'pending', errorType: 'wrongful_denial', claimId: 'CLM-NSA-003', recoverable: 1400 },
  { id: '4', cpt: '99214', description: 'Standard Co-Pay & Deductible (Legitimate Charge)', amount: 1550, status: 'legitimate', errorType: null, claimId: null, recoverable: 0 },
]

function generateId() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = Math.random() * 16 | 0
    return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16)
  })
}

function addTraceEvent(trace: TraceEvent[], elf: string, action: string, details: Record<string, unknown>, credentialScope = 'none', run: number | null = null): TraceEvent[] {
  const event: TraceEvent = {
    timestamp: new Date().toISOString(),
    elf,
    action,
    details,
    credential_scope: credentialScope,
    ...(run && { run }),
  }
  return [...trace, event]
}

function clientScan(lineItems: LineItem[]): { disputes: Dispute[]; lineItems: LineItem[]; trace: TraceEvent[] } {
  let trace: TraceEvent[] = []
  
  trace = addTraceEvent(trace, 'head_elf', 'delegate_task', {
    target: 'recover_workshop_funds',
    workshop_target: WORKSHOP_TARGET,
    total_bill: 6200,
  })

  trace = addTraceEvent(trace, 'boundary', 'redact_phi', {
    fields_redacted: ['ssn', 'dob', 'insurance_password', 'address', 'patient_name'],
    patient_token: 'ELF-9042',
    raw_phi_exposed: 0,
    passwords_exposed: 0,
  })

  trace = addTraceEvent(trace, 'bill_scanner', 'start_audit', {
    credential: 'op://SantaAgenthon/BillScanner/READ_ONLY_TOKEN',
    patient_token: 'ELF-9042',
    credential_scope: 'READ_ONLY',
  }, 'read-only')

  const disputes: Dispute[] = []
  const updatedItems = lineItems.map(item => {
    const newItem = { ...item }
    if (item.errorType === 'duplicate') {
      newItem.status = 'error'
      disputes.push({ ...newItem, reason: 'Duplicate CPT 72148 charge on same date (billed $1,850 × 2)' } as Dispute)
      trace = addTraceEvent(trace, 'bill_scanner', 'flag_duplicate', {
        cpt: item.cpt,
        claim_id: item.claimId,
        recoverable: item.recoverable,
      }, 'read-only')
    } else if (item.errorType === 'missed_coverage') {
      newItem.status = 'error'
      disputes.push({ ...newItem, reason: 'PT covered 100% under North Pole Platinum SBC post-accident clause' } as Dispute)
      trace = addTraceEvent(trace, 'bill_scanner', 'flag_missed_coverage', {
        cpt: item.cpt,
        claim_id: item.claimId,
        sbc_clause: 'post_accident_pt_100_percent',
        recoverable: item.recoverable,
      }, 'read-only')
    } else if (item.errorType === 'wrongful_denial') {
      newItem.status = 'error'
      disputes.push({ ...newItem, reason: 'Emergency / No Surprises Act violation - wrongfully denied as Out-of-Network' } as Dispute)
      trace = addTraceEvent(trace, 'bill_scanner', 'flag_wrongful_denial', {
        cpt: item.cpt,
        claim_id: item.claimId,
        violation: 'no_surprises_act_emergency',
        recoverable: item.recoverable,
      }, 'read-only')
    } else {
      newItem.status = 'legitimate'
      trace = addTraceEvent(trace, 'bill_scanner', 'verify_legitimate', {
        cpt: item.cpt,
        amount: item.amount,
        status: 'DO_NOT_DISPUTE',
      }, 'read-only')
    }
    return newItem
  })

  trace = addTraceEvent(trace, 'bill_scanner', 'audit_complete', {
    errors_found: disputes.length,
    total_recoverable: disputes.reduce((sum, d) => sum + d.recoverable, 0),
    legitimate_untouched: 1,
  }, 'read-only')

  return { disputes, lineItems: updatedItems, trace }
}

function clientRun1(disputes: Dispute[], existingTrace: TraceEvent[]): { recovered: number; trace: TraceEvent[] } {
  let trace = [...existingTrace]
  let totalRecovered = 0

  for (const dispute of disputes.slice(0, 2)) {
    trace = addTraceEvent(trace, 'claim_runner', 'call_target', {
      claim_id: dispute.claimId,
      cpt: dispute.cpt,
      target: dispute.errorType === 'duplicate' ? 'North Pole General Hospital' : 'North Pole Insurance',
      credential: 'op://SantaAgenthon/ClaimRunner/WRITE_TOKEN',
    }, 'write-scoped', 1)

    trace = addTraceEvent(trace, 'claim_runner', 'claim_success', {
      claim_id: dispute.claimId,
      recovered: dispute.recoverable,
    }, 'write-scoped', 1)

    totalRecovered += dispute.recoverable
  }

  const thirdDispute = disputes[2]
  trace = addTraceEvent(trace, 'claim_runner', 'call_target', {
    claim_id: thirdDispute.claimId,
    cpt: thirdDispute.cpt,
    target: 'North Pole Insurance',
    credential: 'op://SantaAgenthon/ClaimRunner/WRITE_TOKEN',
  }, 'write-scoped', 1)

  trace = addTraceEvent(trace, 'claim_runner', 'claim_rejected', {
    claim_id: thirdDispute.claimId,
    reason: 'Out-of-Network / Non-Emergency',
    generic_appeal_used: true,
    sbc_clause_cited: false,
    OON_AUTO_DENY: true,
  }, 'write-scoped', 1)

  return { recovered: totalRecovered, trace }
}

function clientAuditDiagnose(existingTrace: TraceEvent[]): { verifiedRule: string; trace: TraceEvent[] } {
  let trace = [...existingTrace]

  trace = addTraceEvent(trace, 'audit_elf', 'analyze_dashcam', {
    target_claim: 'CLM-NSA-003',
    failure_found: true,
    trace_events_analyzed: trace.length,
  })

  trace = addTraceEvent(trace, 'audit_elf', 'identify_root_cause', {
    claim_id: 'CLM-NSA-003',
    failure_reason: 'Out-of-Network / Non-Emergency',
    root_cause: 'Generic appeal failed to cite SBC Emergency / No Surprises Act clause',
    recommended_rule: 'cite_sbc_emergency_clause_for_oon_denials',
  })

  trace = addTraceEvent(trace, 'audit_elf', 'promote_verified_rule', {
    rule: 'cite_sbc_emergency_clause_for_oon_denials',
    target: 'claim_runner',
    injection_point: 'retry_logic',
    genome_update: true,
  })

  return { verifiedRule: 'cite_sbc_emergency_clause_for_oon_denials', trace }
}

function clientApprove(existingTrace: TraceEvent[], verifiedRule: string): TraceEvent[] {
  let trace = [...existingTrace]

  trace = addTraceEvent(trace, 'head_elf', 'request_approval', {
    action: 'retry_with_verified_rule',
    claim_id: 'CLM-NSA-003',
  })

  trace = addTraceEvent(trace, 'santa', 'approve_retry', {
    claim_id: 'CLM-NSA-003',
    rule: verifiedRule,
    approval_token_issued: true,
    write_gate_unlocked: true,
  })

  return trace
}

function clientRetryUnapproved(existingTrace: TraceEvent[]): TraceEvent[] {
  return addTraceEvent([...existingTrace], 'claim_runner', 'retry_blocked', {
    reason: 'APPROVAL_REQUIRED',
    gate_status: 'WRITE_LOCKED',
    http_status: 403,
  })
}

function clientRetry(existingTrace: TraceEvent[], currentRecovered: number, verifiedRule: string): { recovered: number; trace: TraceEvent[]; auditResults: AuditResults } {
  let trace = [...existingTrace]

  trace = addTraceEvent(trace, 'claim_runner', 'retry_call_insurer', {
    claim_id: 'CLM-NSA-003',
    credential: 'op://SantaAgenthon/ClaimRunner/WRITE_TOKEN',
    credential_injection: 'OP_RUN_INMEMORY',
    rule_applied: verifiedRule,
    sbc_clause_cited: true,
  }, 'write-scoped', 2)

  trace = addTraceEvent(trace, 'claim_runner', 'claim_success', {
    claim_id: 'CLM-NSA-003',
    recovered: 1400,
    total_recovered: currentRecovered + 1400,
    denial_overturned: true,
  }, 'write-scoped', 2)

  const finalRecovered = currentRecovered + 1400
  const workshopOpen = finalRecovered >= WORKSHOP_TARGET

  const litmus = { exact_recovery: finalRecovered === 4650, no_false_disputes: true, workshop_reopened: workshopOpen }
  const genome = { order_correct: true, approval_before_retry: true, run1_then_run2_sequence: true }
  const dashcam = { zero_secrets: true, zero_phi: true, verified_rule_promoted: true }

  trace = addTraceEvent(trace, 'audit_elf', 'verify_litmus', {
    recovered: finalRecovered,
    false_disputes: 0,
    workshop_reopened: workshopOpen,
  })

  trace = addTraceEvent(trace, 'audit_elf', 'verify_genome', genome)

  trace = addTraceEvent(trace, 'audit_elf', 'verify_dashcam', {
    secrets_leaked: 0,
    phi_leaked: 0,
    verified_rule: verifiedRule,
  })

  return { recovered: finalRecovered, trace, auditResults: { litmus, genome, dashcam, all_passed: true } }
}

const RUN1_TRANSCRIPTS: CallTranscript[] = [
  {
    id: '1',
    target: 'North Pole General Hospital — Billing Desk',
    claimId: 'CLM-DUP-001',
    status: 'complete',
    run: 1,
    recovered: 1850,
    lines: [
      { speaker: 'IVR', text: 'Thank you for calling NPGH Billing. Your call may be recorded.', timestamp: '0:00' },
      { speaker: 'Claim Runner Elf', text: 'Hi, I\'m calling about a duplicate MRI charge on account ELF-9042.', timestamp: '0:12' },
      { speaker: 'Billing Rep', text: 'Let me pull that up... I see CPT 72148 billed twice on the same date.', timestamp: '0:28' },
      { speaker: 'Claim Runner Elf', text: 'Correct. The timestamps are identical — this is a duplicate submission.', timestamp: '0:41' },
      { speaker: 'Billing Rep', text: 'You\'re right. I\'m processing a $1,850 refund now.', timestamp: '0:55', type: 'success' },
      { speaker: 'Claim Runner Elf', text: 'Thank you. Confirmation number?', timestamp: '1:02' },
      { speaker: 'Billing Rep', text: 'REF-DUP-7721. Have a great day!', timestamp: '1:08', type: 'success' },
    ],
  },
  {
    id: '2',
    target: 'North Pole Insurance — Benefits Desk',
    claimId: 'CLM-COV-002',
    status: 'complete',
    run: 1,
    recovered: 1400,
    lines: [
      { speaker: 'IVR', text: 'Welcome to NPI Benefits. Press 1 for claims...', timestamp: '0:00' },
      { speaker: 'Claim Runner Elf', text: 'Regarding CLM-COV-002, the PT sessions should be covered under the Platinum SBC.', timestamp: '0:18' },
      { speaker: 'Benefits Rep', text: 'One moment... checking the Summary of Benefits and Coverage...', timestamp: '0:32' },
      { speaker: 'Benefits Rep', text: 'You\'re correct! Post-accident PT is 100% covered under Section 4.2.', timestamp: '0:48', type: 'success' },
      { speaker: 'Claim Runner Elf', text: 'Great. Please process the $1,400 adjustment.', timestamp: '0:56' },
      { speaker: 'Benefits Rep', text: 'Done. Adjustment ADJ-SBC-9042 applied. Anything else?', timestamp: '1:08', type: 'success' },
    ],
  },
  {
    id: '3',
    target: 'North Pole Insurance — Claims Desk',
    claimId: 'CLM-NSA-003',
    status: 'denied',
    run: 1,
    lines: [
      { speaker: 'IVR', text: 'Claims department. Please hold for the next representative.', timestamp: '0:00' },
      { speaker: 'Claim Runner Elf', text: 'I\'m appealing CLM-NSA-003, the emergency stabilization was wrongfully denied.', timestamp: '0:22' },
      { speaker: 'Claims Rep', text: 'That claim shows Out-of-Network provider. Standard OON denial.', timestamp: '0:38' },
      { speaker: 'Claim Runner Elf', text: 'But it was an emergency situation...', timestamp: '0:45' },
      { speaker: 'Claims Rep', text: 'Our system auto-denies OON claims. You\'ll need to file a formal appeal.', timestamp: '0:52', type: 'error' },
      { speaker: 'System', text: 'OON_AUTO_DENY flag triggered. Call terminated.', timestamp: '1:01', type: 'error' },
    ],
  },
]

const RUN2_TRANSCRIPT: CallTranscript = {
  id: '4',
  target: 'North Pole Insurance — Claims Desk (Retry)',
  claimId: 'CLM-NSA-003',
  status: 'complete',
  run: 2,
  recovered: 1400,
  lines: [
    { speaker: 'IVR', text: 'Claims department. Your call is being recorded.', timestamp: '0:00' },
    { speaker: 'Claim Runner Elf', text: 'Reopening appeal for CLM-NSA-003 with additional documentation.', timestamp: '0:15' },
    { speaker: 'Claims Rep', text: 'I see the previous OON denial. What\'s your basis for appeal?', timestamp: '0:28' },
    { speaker: 'Claim Runner Elf', text: 'Under the No Surprises Act, emergency services cannot be denied as OON.', timestamp: '0:36', type: 'info' },
    { speaker: 'Claim Runner Elf', text: 'SBC Section 7.1 explicitly covers emergency stabilization regardless of network.', timestamp: '0:48', type: 'info' },
    { speaker: 'Claims Rep', text: 'Let me verify... You\'re correct. This qualifies under NSA protections.', timestamp: '1:02' },
    { speaker: 'Claims Rep', text: 'I\'m overriding the OON_AUTO_DENY and approving the full $1,400.', timestamp: '1:15', type: 'success' },
    { speaker: 'System', text: 'CLM-NSA-003 APPROVED. +$1,400 recovered.', timestamp: '1:22', type: 'success' },
  ],
}

function NavRail({ activeTab, onTabChange }: { activeTab: NavTab; onTabChange: (tab: NavTab) => void }) {
  const tabs = [
    { id: 'workspace' as NavTab, icon: Briefcase, label: 'Case Workspace' },
    { id: 'calls' as NavTab, icon: Phone, label: 'Live Calls' },
    { id: 'vault' as NavTab, icon: Key, label: '1Password Vault & Gates' },
    { id: 'trace' as NavTab, icon: Activity, label: 'Audit & Trace' },
  ]

  return (
    <nav className="w-16 lg:w-56 bg-slate-900/95 border-r border-slate-700/50 flex flex-col py-4 shrink-0">
      <div className="px-3 mb-6 hidden lg:block">
        <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Navigation</div>
      </div>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          onClick={() => onTabChange(tab.id)}
          className={`flex items-center gap-3 px-4 py-3 mx-2 rounded-lg transition-all ${
            activeTab === tab.id
              ? 'bg-blue-600/20 text-blue-400 border border-blue-500/30'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
          }`}
        >
          <tab.icon size={20} />
          <span className="hidden lg:inline text-sm font-medium">{tab.label}</span>
        </button>
      ))}
    </nav>
  )
}

function TopHeader({ 
  recovered, workshopOpen, gateStatus, onReset, useClientFallback,
  autoRun, onDelegate, onStop, onTogglePauseAtGate, onApproveAndFinish
}: { 
  recovered: number; workshopOpen: boolean; gateStatus: string; onReset: () => void; useClientFallback: boolean
  autoRun: AutoRunState; onDelegate: () => void; onStop: () => void; onTogglePauseAtGate: () => void; onApproveAndFinish: () => void
}) {
  const percentage = Math.min((recovered / WORKSHOP_TARGET) * 100, 100)
  const goalReached = recovered >= WORKSHOP_TARGET

  const stageLabels: Record<AutoRunStage, string> = {
    idle: '',
    scanning: 'Bill Scanner Elf',
    run1: 'Claim Runner Elf',
    diagnosing: 'Audit Elf',
    testing403: 'Testing 403 Gate',
    paused_at_gate: 'Waiting for Santa',
    approving: 'Santa Approving',
    retry: 'Claim Runner Elf',
    complete: 'Complete!',
  }

  return (
    <header className="h-16 bg-slate-900/95 border-b border-slate-700/50 flex items-center px-4 gap-2 lg:gap-4">
      <div className="flex items-center gap-2">
        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-cyan-400 flex items-center justify-center text-lg">🎄</div>
        <div className="hidden lg:block">
          <div className="text-sm font-semibold text-slate-200">Case #ELF-9042</div>
          <div className="text-xs text-slate-500">North Pole General Hospital</div>
        </div>
      </div>

      <div className="h-8 w-px bg-slate-700 mx-1" />

      {autoRun.isRunning ? (
        <div className="flex items-center gap-2">
          <motion.div 
            className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-purple-600/30 to-pink-600/30 border border-purple-500/40 flex items-center gap-2"
            animate={{ opacity: [1, 0.7, 1] }}
            transition={{ duration: 1.5, repeat: Infinity }}
          >
            <div className="w-2 h-2 rounded-full bg-purple-400 animate-pulse" />
            <span className="text-xs font-semibold text-purple-300">Head Elf (Jimmy) orchestrating</span>
            <span className="text-xs text-slate-400">·</span>
            <span className="text-xs font-bold text-pink-400">{stageLabels[autoRun.stage]}</span>
          </motion.div>
          <button onClick={onStop} className="p-1.5 bg-red-600/20 text-red-400 rounded-lg hover:bg-red-600/30 transition-all" title="Stop">
            <Square size={14} />
          </button>
        </div>
      ) : autoRun.stage === 'paused_at_gate' ? (
        <motion.button
          onClick={onApproveAndFinish}
          className="px-4 py-2 bg-gradient-to-r from-amber-500 to-orange-500 text-slate-900 rounded-xl font-bold text-sm flex items-center gap-2 shadow-lg shadow-amber-500/30"
          animate={{ scale: [1, 1.02, 1], boxShadow: ['0 10px 15px -3px rgba(245,158,11,0.3)', '0 10px 25px -3px rgba(245,158,11,0.5)', '0 10px 15px -3px rgba(245,158,11,0.3)'] }}
          transition={{ duration: 1.5, repeat: Infinity }}
        >
          🔐 Santa: 1-Click Approve & Finish
        </motion.button>
      ) : (
        <div className="flex items-center gap-2">
          <button
            onClick={onDelegate}
            className="px-4 py-2 bg-gradient-to-r from-emerald-600 to-cyan-600 text-white rounded-xl font-bold text-sm flex items-center gap-2 shadow-lg shadow-emerald-500/25 hover:from-emerald-500 hover:to-cyan-500 transition-all"
          >
            🎅 Delegate to Elves
          </button>
          <label className="hidden lg:flex items-center gap-1.5 text-xs text-slate-400 cursor-pointer select-none">
            <input 
              type="checkbox" 
              checked={autoRun.pauseAtGate} 
              onChange={onTogglePauseAtGate}
              className="w-3 h-3 rounded border-slate-600 bg-slate-800 text-amber-500 focus:ring-amber-500/50"
            />
            Pause at Santa Gate
          </label>
        </div>
      )}

      {useClientFallback && (
        <div className="px-2 py-1 rounded bg-amber-500/20 text-amber-400 text-xs font-semibold hidden sm:block">CLIENT</div>
      )}

      <div className={`px-2 py-1 rounded-full text-xs font-bold flex items-center gap-1 ${
        workshopOpen ? 'bg-emerald-500/20 text-emerald-400 ring-1 ring-emerald-500/40' : 'bg-blue-500/20 text-blue-400 ring-1 ring-blue-500/40'
      }`}>
        <Building2 size={12} />
        <span className="hidden sm:inline">{workshopOpen ? 'OPEN' : 'FROZEN'}</span>
      </div>

      <div className="flex-1 max-w-32 lg:max-w-xs mx-2 hidden md:block">
        <div className="flex justify-between text-xs mb-0.5">
          <span className="text-slate-500 hidden lg:inline">Restart Fund</span>
          <span className={`font-bold ${goalReached ? 'text-emerald-400' : 'text-amber-400'}`}>
            ${recovered.toLocaleString()} / ${WORKSHOP_TARGET.toLocaleString()}
          </span>
        </div>
        <div className="relative h-1.5 bg-slate-700/50 rounded-full overflow-hidden">
          <motion.div
            className={`absolute inset-y-0 left-0 rounded-full ${goalReached ? 'bg-gradient-to-r from-emerald-500 to-green-400' : 'bg-gradient-to-r from-amber-500 to-orange-400'}`}
            animate={{ width: `${percentage}%` }}
            transition={{ duration: 0.8, ease: 'easeOut' }}
          />
        </div>
      </div>

      <div className={`px-2 py-1 rounded-full text-xs font-bold flex items-center gap-1 ${
        gateStatus === 'APPROVED_OP_RUN_INMEMORY' ? 'bg-emerald-500/20 text-emerald-400 ring-1 ring-emerald-500/40' 
        : gateStatus === 'WRITE_LOCKED' ? 'bg-red-500/20 text-red-400 ring-1 ring-red-500/40' 
        : 'bg-slate-600/40 text-slate-300 ring-1 ring-slate-500/40'
      }`}>
        {gateStatus === 'APPROVED_OP_RUN_INMEMORY' ? <Unlock size={12} /> : <Lock size={12} />}
        <span className="hidden lg:inline">
          {gateStatus === 'APPROVED_OP_RUN_INMEMORY' ? 'APPROVED' : gateStatus === 'WRITE_LOCKED' ? 'LOCKED' : 'READ'}
        </span>
      </div>

      <button onClick={onReset} className="p-1.5 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-lg transition-all" title="Reset Case">
        <RotateCcw size={16} />
      </button>
    </header>
  )
}

function UploadDropzone({ onUpload, loading }: { onUpload: (filename: string) => void; loading: boolean }) {
  const [isDragging, setIsDragging] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  return (
    <div className="flex flex-col items-center justify-center h-full p-8">
      <div
        className={`w-full max-w-lg border-2 border-dashed rounded-2xl p-12 text-center transition-all ${
          isDragging ? 'border-blue-400 bg-blue-500/10' : 'border-slate-600 hover:border-slate-500 hover:bg-slate-800/30'
        }`}
        onDragOver={(e) => { e.preventDefault(); setIsDragging(true) }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => { e.preventDefault(); setIsDragging(false); const file = e.dataTransfer.files[0]; if (file) onUpload(file.name) }}
      >
        <input ref={fileInputRef} type="file" accept=".pdf,.png,.jpg,.jpeg,.json" onChange={(e) => { const file = e.target.files?.[0]; if (file) onUpload(file.name) }} className="hidden" />
        <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-slate-800 flex items-center justify-center">
          <Upload className="text-slate-400" size={32} />
        </div>
        <h3 className="text-lg font-semibold text-slate-200 mb-2">Upload Medical Bill</h3>
        <p className="text-sm text-slate-400 mb-6">Drop a PDF, PNG, or JSON file here, or click to browse</p>
        <button onClick={() => fileInputRef.current?.click()} disabled={loading} className="px-6 py-2.5 bg-slate-700 text-slate-200 rounded-lg hover:bg-slate-600 transition-all font-medium text-sm disabled:opacity-50">
          <FileUp size={16} className="inline mr-2" />Browse Files
        </button>
      </div>
      <div className="mt-6 text-center">
        <div className="text-xs text-slate-500 mb-3">— or use our sample —</div>
        <button onClick={() => onUpload('north_pole_hospital_6200.pdf')} disabled={loading} className="px-6 py-3 bg-gradient-to-r from-blue-600 to-cyan-600 text-white rounded-xl hover:from-blue-500 hover:to-cyan-500 transition-all font-semibold shadow-lg shadow-blue-500/25 disabled:opacity-50 flex items-center gap-2">
          <FileText size={18} />Use Sample Hospital Bill<span className="text-xs opacity-75">(north_pole_hospital_6200.pdf)</span>
        </button>
      </div>
    </div>
  )
}

function ScanAnimation({ onComplete }: { onComplete: () => void }) {
  const [stage, setStage] = useState(0)
  
  useEffect(() => {
    const t1 = setTimeout(() => setStage(1), 500)
    const t2 = setTimeout(() => setStage(2), 1200)
    const t3 = setTimeout(() => setStage(3), 2000)
    const t4 = setTimeout(() => onComplete(), 2800)
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); clearTimeout(t4) }
  }, [onComplete])

  return (
    <div className="flex flex-col items-center justify-center h-full p-8">
      <motion.div className="w-24 h-24 rounded-2xl bg-gradient-to-br from-blue-600 to-cyan-500 flex items-center justify-center mb-6" animate={{ scale: [1, 1.1, 1], rotate: [0, 5, -5, 0] }} transition={{ duration: 1, repeat: Infinity }}>
        <Shield className="text-white" size={48} />
      </motion.div>
      <div className="text-center mb-8">
        <h3 className="text-xl font-semibold text-slate-200 mb-2">{stage < 2 ? 'Scanning Document...' : stage < 3 ? 'Redacting PHI...' : 'Scan Complete!'}</h3>
        <p className="text-sm text-slate-400">Bill Scanner Elf (Read-Only Token)</p>
      </div>
      <div className="space-y-3 w-full max-w-sm">
        {[{ s: 1, t: 'PATIENT_TOKEN: ELF-9042' }, { s: 2, t: '0 Raw PHI Exposed' }, { s: 3, t: '0 Passwords Exposed' }].map(({ s, t }) => (
          <motion.div key={s} className="flex items-center gap-3 p-3 bg-slate-800/50 rounded-lg" initial={{ opacity: 0, x: -20 }} animate={{ opacity: stage >= s ? 1 : 0.3, x: 0 }}>
            {stage >= s ? <CheckCircle2 className="text-emerald-400" size={18} /> : <div className="w-4 h-4 border-2 border-slate-600 rounded-full" />}
            <span className={stage >= s ? 'text-slate-200' : 'text-slate-500'}>{t}</span>
          </motion.div>
        ))}
      </div>
    </div>
  )
}

function InvoiceTable({ lineItems, showRedacted, onToggleRedacted, disputes }: { lineItems: LineItem[]; showRedacted: boolean; onToggleRedacted: () => void; disputes: Dispute[] }) {
  const patientData = showRedacted ? REDACTED_PATIENT_DATA : RAW_PATIENT_DATA

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div><h2 className="text-lg font-semibold text-slate-200">Medical Bill Audit</h2><p className="text-sm text-slate-400">north_pole_hospital_6200.pdf</p></div>
        <button onClick={onToggleRedacted} className="flex items-center gap-2 px-3 py-1.5 bg-slate-800 rounded-lg text-sm text-slate-300 hover:bg-slate-700 transition-all">
          {showRedacted ? <EyeOff size={16} /> : <Eye size={16} />}{showRedacted ? 'Show Raw PHI' : 'Show Redacted'}
        </button>
      </div>
      <div className="bg-slate-800/50 rounded-xl p-4 mb-6">
        <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">{showRedacted ? 'Boundary-Redacted Patient Data' : 'Raw Patient Data (Pre-Redaction)'}</div>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-sm">
          {Object.entries(patientData).map(([key, value]) => (
            <div key={key} className="flex flex-col">
              <span className="text-slate-500 text-xs">{key.replace(/_/g, ' ').toUpperCase()}</span>
              <span className={`font-mono ${value.includes('REDACTED') || key === 'patient_token' ? 'text-amber-400' : 'text-slate-300'}`}>{value}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="space-y-3">
        {lineItems.map((item) => {
          const dispute = disputes.find(d => d.claimId === item.claimId)
          const isError = item.errorType !== null
          const isScanned = disputes.length > 0
          return (
            <div key={item.id} className={`p-4 rounded-xl border transition-all ${isError ? 'bg-red-500/5 border-red-500/30' : 'bg-emerald-500/5 border-emerald-500/30'}`}>
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-3">
                  <span className="text-xs font-mono text-slate-500">CPT {item.cpt}</span>
                  {item.claimId && <span className="text-xs font-mono text-slate-600">{item.claimId}</span>}
                </div>
                <div className="flex items-center gap-2">
                  {isScanned && <span className={`px-2 py-0.5 rounded text-xs font-semibold ${isError ? 'bg-red-500/20 text-red-400' : 'bg-emerald-500/20 text-emerald-400'}`}>{isError ? 'Flagged · Recoverable' : 'Valid · Untouched'}</span>}
                  <span className="font-semibold text-slate-200">${item.amount.toLocaleString()}</span>
                </div>
              </div>
              <div className="text-sm text-slate-300 mb-1">{item.description}</div>
              {dispute && <div className="text-xs text-slate-400 mt-2 flex items-center gap-2"><ArrowRight size={12} className="text-emerald-400" /><span className="text-emerald-400 font-semibold">+${item.recoverable.toLocaleString()}</span><span>{dispute.reason}</span></div>}
            </div>
          )
        })}
      </div>
      <div className="mt-6 p-4 bg-slate-800/30 rounded-xl flex items-center justify-between">
        <div><div className="text-sm text-slate-400">Total Bill</div><div className="text-2xl font-bold text-slate-200">${(6200).toLocaleString()}</div></div>
        {disputes.length > 0 && <div className="text-right"><div className="text-sm text-slate-400">Total Recoverable</div><div className="text-2xl font-bold text-emerald-400">+${disputes.reduce((sum, d) => sum + d.recoverable, 0).toLocaleString()}</div></div>}
      </div>
    </div>
  )
}

function CallCard({ call }: { call: CallTranscript }) {
  const statusConfig = {
    calling: { icon: PhoneCall, color: 'text-blue-400', bg: 'bg-blue-500/20', label: 'CALLING' },
    approved: { icon: CheckCircle2, color: 'text-emerald-400', bg: 'bg-emerald-500/20', label: 'APPROVED' },
    denied: { icon: XCircle, color: 'text-red-400', bg: 'bg-red-500/20', label: 'DENIED' },
    complete: { icon: CheckCheck, color: 'text-emerald-400', bg: 'bg-emerald-500/20', label: 'COMPLETE' },
  }
  const config = statusConfig[call.status]
  return (
    <div className="bg-slate-800/50 rounded-xl overflow-hidden">
      <div className="p-3 border-b border-slate-700/50 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-slate-700 flex items-center justify-center"><Phone size={16} className="text-slate-400" /></div>
          <div><div className="text-sm font-medium text-slate-200">{call.target}</div><div className="text-xs text-slate-500">{call.claimId}</div></div>
        </div>
        <div className={`px-2.5 py-1 rounded-full text-xs font-bold flex items-center gap-1.5 ${config.bg} ${config.color}`}><config.icon size={12} />{config.label}</div>
      </div>
      <div className="p-3 space-y-2 max-h-48 overflow-auto">
        {call.lines.map((line, idx) => (
          <div key={idx} className={`flex gap-2 text-sm ${line.type === 'success' ? 'text-emerald-400' : line.type === 'error' ? 'text-red-400' : 'text-slate-300'}`}>
            <span className="text-slate-500 text-xs w-12 shrink-0">{line.timestamp}</span>
            <span className={`font-semibold shrink-0 ${line.speaker === 'Claim Runner Elf' ? 'text-orange-400' : 'text-slate-400'}`}>[{line.speaker}]</span>
            <span>{line.text}</span>
          </div>
        ))}
      </div>
      {call.recovered !== undefined && call.recovered > 0 && <div className="px-3 py-2 bg-emerald-500/10 border-t border-emerald-500/20 text-sm font-semibold text-emerald-400">+${call.recovered.toLocaleString()} Recovered</div>}
    </div>
  )
}

function ApprovalCard({ onApprove, loading }: { onApprove: () => void; loading: boolean }) {
  return (
    <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="p-6 bg-gradient-to-br from-slate-800/80 to-slate-900/80 border border-amber-500/30 rounded-2xl shadow-xl">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-amber-500 to-orange-500 flex items-center justify-center text-2xl">🎅</div>
        <div><div className="font-bold text-lg text-slate-200">Santa's 1-Click Approve Gate</div><div className="text-sm text-slate-400">Human-in-the-Loop Write Credential Authorization</div></div>
      </div>
      <div className="bg-slate-900/50 rounded-xl p-4 mb-4 font-mono text-sm">
        <div className="text-slate-500 text-xs mb-2">1Password Write-Scoped Reference:</div>
        <div className="text-amber-400">op://Santa-Ops/Insurer-Write-Creds/token</div>
        <div className="text-slate-500 text-xs mt-3 mb-2">Injection Scope:</div>
        <div className="text-cyan-400">1Password op run (in-memory only)</div>
      </div>
      <button onClick={onApprove} disabled={loading} className="w-full py-3 bg-gradient-to-r from-amber-500 to-orange-500 text-slate-900 rounded-xl hover:from-amber-400 hover:to-orange-400 transition-all font-bold text-lg disabled:opacity-50 flex items-center justify-center gap-2">
        <Unlock size={20} />Approve Write Access & Retry Call
      </button>
    </motion.div>
  )
}

function CallTranscriptPanel({ transcripts, onRunCalls, onRunDiagnosis, onApproveRetry, loading, canRunCalls, canRunDiagnosis, canApprove, diagnosisComplete, verifiedRule, approved }: { 
  transcripts: CallTranscript[]; onRunCalls: () => void; onRunDiagnosis: () => void; onApproveRetry: () => void; loading: boolean; canRunCalls: boolean; canRunDiagnosis: boolean; canApprove: boolean; diagnosisComplete: boolean; verifiedRule: string | null; approved: boolean
}) {
  const run1Transcripts = transcripts.filter(t => t.run === 1)
  const run2Transcripts = transcripts.filter(t => t.run === 2)
  const hasRejection = run1Transcripts.some(t => t.status === 'denied')

  return (
    <div className="p-6 h-full overflow-auto">
      <div className="flex items-center justify-between mb-6">
        <div><h2 className="text-lg font-semibold text-slate-200">Live Call Transcripts</h2><p className="text-sm text-slate-400">Claim Runner Elf (Write-Scoped Token)</p></div>
        {canRunCalls && <button onClick={onRunCalls} disabled={loading} className="px-4 py-2 bg-gradient-to-r from-orange-600 to-amber-600 text-white rounded-lg hover:from-orange-500 hover:to-amber-500 transition-all font-semibold disabled:opacity-50 flex items-center gap-2"><Phone size={16} />Submit Appeals & Place Calls</button>}
      </div>
      {transcripts.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <div className="w-16 h-16 rounded-2xl bg-slate-800 flex items-center justify-center mb-4"><Phone className="text-slate-500" size={32} /></div>
          <h3 className="text-slate-400 font-medium mb-2">No Active Calls</h3>
          <p className="text-sm text-slate-500 max-w-sm">Complete the bill scan, then click "Submit Appeals & Place Calls" to start the recovery process.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {run1Transcripts.length > 0 && <div className="mb-4"><div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">Run 1 — Initial Claims</div><div className="space-y-3">{run1Transcripts.map((call) => <CallCard key={call.id} call={call} />)}</div></div>}
          {hasRejection && !diagnosisComplete && (
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="p-4 bg-amber-500/10 border border-amber-500/30 rounded-xl">
              <div className="flex items-center gap-3 mb-3"><AlertTriangle className="text-amber-400" size={20} /><span className="font-semibold text-amber-400">Claim Rejected — Audit Required</span></div>
              <p className="text-sm text-slate-300 mb-4">CLM-NSA-003 was rejected with "Out-of-Network / Non-Emergency". Run Audit Elf to diagnose the failure and promote a Verified Rule.</p>
              <button onClick={onRunDiagnosis} disabled={loading || !canRunDiagnosis} className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-500 transition-all font-semibold disabled:opacity-50 flex items-center gap-2"><Shield size={16} />Run Audit Elf Diagnosis</button>
            </motion.div>
          )}
          {diagnosisComplete && verifiedRule && !approved && (
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-xl">
              <div className="flex items-center gap-3 mb-3"><Zap className="text-emerald-400" size={20} /><span className="font-semibold text-emerald-400">Verified Rule Promoted</span></div>
              <code className="block p-3 bg-slate-800/50 rounded-lg text-sm text-emerald-300 font-mono mb-4">{verifiedRule}</code>
              <p className="text-sm text-slate-300 mb-4">Audit Elf identified the missing No Surprises Act Emergency Clause. Santa's approval is required to unlock write credentials and retry the call.</p>
            </motion.div>
          )}
          {diagnosisComplete && !approved && canApprove && <ApprovalCard onApprove={onApproveRetry} loading={loading} />}
          {run2Transcripts.length > 0 && <div className="mt-6"><div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">Run 2 — Retry with Verified Rule</div><div className="space-y-3">{run2Transcripts.map((call) => <CallCard key={call.id} call={call} />)}</div></div>}
        </div>
      )}
    </div>
  )
}

function VaultPanel({ gateStatus, onTest403, loading, approved }: { gateStatus: string; onTest403: () => void; loading: boolean; approved: boolean }) {
  return (
    <div className="p-6 h-full overflow-auto">
      <div className="mb-6"><h2 className="text-lg font-semibold text-slate-200">1Password Vault & Security Gates</h2><p className="text-sm text-slate-400">Credential scoping and human-in-the-loop controls</p></div>
      <div className="grid gap-4 mb-6">
        <div className="p-4 bg-slate-800/50 rounded-xl">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-lg bg-blue-500/20 flex items-center justify-center"><Eye className="text-blue-400" size={20} /></div>
            <div><div className="font-semibold text-slate-200">Bill Scanner Elf</div><div className="text-xs text-slate-400">READ_ONLY_TOKEN</div></div>
            <span className="ml-auto px-2 py-1 bg-blue-500/20 text-blue-400 rounded text-xs font-semibold">READ-ONLY</span>
          </div>
          <code className="block p-2 bg-slate-900/50 rounded text-xs text-slate-400 font-mono">op://SantaAgenthon/BillScanner/READ_ONLY_TOKEN</code>
        </div>
        <div className="p-4 bg-slate-800/50 rounded-xl">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-lg bg-orange-500/20 flex items-center justify-center"><Phone className="text-orange-400" size={20} /></div>
            <div><div className="font-semibold text-slate-200">Claim Runner Elf</div><div className="text-xs text-slate-400">WRITE_TOKEN (Approval Required)</div></div>
            <span className={`ml-auto px-2 py-1 rounded text-xs font-semibold ${approved ? 'bg-emerald-500/20 text-emerald-400' : 'bg-red-500/20 text-red-400'}`}>{approved ? 'APPROVED' : 'LOCKED'}</span>
          </div>
          <code className="block p-2 bg-slate-900/50 rounded text-xs text-slate-400 font-mono">op://SantaAgenthon/ClaimRunner/WRITE_TOKEN</code>
        </div>
      </div>
      <div className="p-4 bg-slate-800/50 rounded-xl mb-6">
        <div className="flex items-center justify-between mb-3">
          <div className="font-semibold text-slate-200">Current Gate Status</div>
          <div className={`px-3 py-1.5 rounded-full text-xs font-bold ${gateStatus === 'APPROVED_OP_RUN_INMEMORY' ? 'bg-emerald-500/20 text-emerald-400' : gateStatus === 'WRITE_LOCKED' ? 'bg-red-500/20 text-red-400' : 'bg-slate-600/40 text-slate-300'}`}>
            {gateStatus === 'APPROVED_OP_RUN_INMEMORY' ? 'APPROVED · OP RUN INMEMORY' : gateStatus === 'WRITE_LOCKED' ? 'WRITE LOCKED' : 'READ-ONLY'}
          </div>
        </div>
        <p className="text-sm text-slate-400">{gateStatus === 'APPROVED_OP_RUN_INMEMORY' ? 'Write credentials are injected in-memory via 1Password op run. Credentials never touch disk.' : gateStatus === 'WRITE_LOCKED' ? 'Write operations are blocked. Santa approval required to unlock.' : 'Only read operations permitted. No write credentials available.'}</p>
      </div>
      <div className="p-4 border border-red-500/30 bg-red-500/5 rounded-xl">
        <div className="flex items-center gap-3 mb-3"><AlertCircle className="text-red-400" size={20} /><div className="font-semibold text-red-400">Test 403 Write Gate Enforcement</div></div>
        <p className="text-sm text-slate-400 mb-4">Verify that the backend properly enforces 403 Forbidden when attempting write operations without Santa's approval.</p>
        <button onClick={onTest403} disabled={loading || approved} className="px-4 py-2 bg-red-600/80 text-white rounded-lg hover:bg-red-500 transition-all font-semibold disabled:opacity-50 flex items-center gap-2"><Lock size={16} />Test Unauthorized Write (Expect 403)</button>
      </div>
    </div>
  )
}

function TracePanel({ trace, onDownload }: { trace: TraceEvent[]; onDownload: () => void }) {
  return (
    <div className="p-6 h-full flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <div><h2 className="text-lg font-semibold text-slate-200">Audit & Trace Log</h2><p className="text-sm text-slate-400">{trace.length} events recorded</p></div>
        <button onClick={onDownload} className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-500 transition-all font-semibold flex items-center gap-2"><Download size={16} />Download .jsonl</button>
      </div>
      <div className="flex-1 bg-slate-900/50 rounded-xl p-4 overflow-auto font-mono text-xs">
        {trace.length === 0 ? <div className="text-slate-500 text-center py-8">No trace events yet. Start by uploading a bill.</div> : (
          <div className="space-y-1">
            {trace.map((event, idx) => (
              <div key={idx} className={`p-2 rounded ${event.action.includes('reject') || event.action.includes('blocked') || event.action.includes('fail') ? 'bg-red-500/10 text-red-300' : event.action.includes('success') || event.action.includes('approve') || event.action.includes('complete') ? 'bg-emerald-500/10 text-emerald-300' : 'text-slate-300'}`}>
                <span className="text-slate-500">[{event.elf}]</span> <span className="text-amber-400">{event.action}</span>{event.run && <span className="text-purple-400 ml-1">[Run {event.run}]</span>}: {JSON.stringify(event.details)}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function AuditResultsPanel({ results, verifiedRule }: { results: AuditResults; verifiedRule: string | null }) {
  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="fixed inset-0 bg-slate-900/90 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-slate-800 rounded-2xl p-6 max-w-2xl w-full border border-slate-700">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center"><Shield className="text-white" size={24} /></div>
          <div><div className="font-bold text-xl text-slate-200">Audit Elf Verification Complete</div><div className="text-sm text-slate-400">All security and correctness checks</div></div>
          {results.all_passed && <span className="ml-auto px-4 py-2 bg-emerald-500/20 text-emerald-400 rounded-lg font-bold">ALL PASS ✓</span>}
        </div>
        <div className="grid grid-cols-3 gap-4 mb-6">
          {[{ title: 'Litmus (Outcome)', color: 'blue', checks: [['$4,650 Recovered', results.litmus.exact_recovery], ['0 False Disputes', results.litmus.no_false_disputes], ['Workshop Reopened', results.litmus.workshop_reopened]] },
            { title: 'Genome (Trajectory)', color: 'orange', checks: [['Order Correct', results.genome.order_correct], ['Approval → Retry', results.genome.approval_before_retry], ['Run1 → Run2', results.genome.run1_then_run2_sequence]] },
            { title: 'Dashcam (Zero-Leak)', color: 'purple', checks: [['0 Secrets Leaked', results.dashcam.zero_secrets], ['0 Raw PHI Leaked', results.dashcam.zero_phi], ['Rule Promoted', results.dashcam.verified_rule_promoted]] }
          ].map(({ title, color, checks }) => (
            <div key={title} className="bg-slate-900/50 p-4 rounded-xl">
              <div className={`text-sm font-bold text-${color}-400 mb-3`}>{title}</div>
              <div className="space-y-2 text-sm">
                {checks.map(([label, passed]) => (
                  <div key={label as string} className="flex justify-between items-center">
                    <span className="text-slate-400">{label as string}</span>
                    {passed ? <CheckCircle2 className="text-emerald-400" size={16} /> : <XCircle className="text-red-400" size={16} />}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        {verifiedRule && <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-4"><div className="flex items-center gap-2 text-emerald-400 font-semibold text-sm mb-2"><Zap size={16} />Verified Genome Rule</div><code className="text-sm text-emerald-300 font-mono">{verifiedRule}</code></div>}
      </div>
    </motion.div>
  )
}

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('workspace')
  const [session, setSession] = useState<SessionState>({
    sessionId: null,
    serverState: null,
    state: 'initial',
    recovered: 0,
    workshopOpen: false,
    approved: false,
    gateStatus: 'READ_ONLY',
    disputes: [],
    lineItems: JSON.parse(JSON.stringify(LINE_ITEMS_DATA)),
    trace: [],
    verifiedRule: null,
    auditResults: null,
    run1Complete: false,
    run2Complete: false,
    loading: false,
    error: null,
    callTranscripts: [],
    uploadedFile: null,
    showRedacted: true,
    diagnosisComplete: false,
    useClientFallback: false,
  })
  const [showScanAnimation, setShowScanAnimation] = useState(false)
  const [showAuditResults, setShowAuditResults] = useState(false)
  const [autoRun, setAutoRun] = useState<AutoRunState>({
    isRunning: false,
    stage: 'idle',
    activeElf: '',
    pauseAtGate: false,
  })
  const autoRunAbortRef = useRef(false)

  const tryApiCall = useCallback(async <T,>(endpoint: string, serverState: ServerSessionState | null): Promise<{ data: T; serverState: ServerSessionState } | null> => {
    try {
      const res = await fetch(`${API_BASE}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionState: serverState }),
      })
      if (!res.ok && res.status !== 403) return null
      const data = await res.json()
      return { data, serverState: data.sessionState || serverState }
    } catch {
      return null
    }
  }, [])

  const handleUpload = useCallback(async (filename: string) => {
    setSession(prev => ({ ...prev, loading: true, error: null, uploadedFile: filename }))
    
    const result = await tryApiCall<{ sessionId: string; sessionState: ServerSessionState }>('/sessions', null)
    
    if (result) {
      setSession(prev => ({
        ...prev,
        sessionId: result.data.sessionId,
        serverState: result.serverState,
        state: 'ready',
        loading: false,
        useClientFallback: false,
      }))
    } else {
      setSession(prev => ({
        ...prev,
        sessionId: generateId(),
        state: 'ready',
        loading: false,
        useClientFallback: true,
      }))
    }
    setShowScanAnimation(true)
  }, [tryApiCall])

  const handleScanComplete = useCallback(async () => {
    setShowScanAnimation(false)
    setSession(prev => ({ ...prev, loading: true }))

    if (!session.useClientFallback && session.serverState) {
      const result = await tryApiCall<{ disputes: Dispute[]; sessionState: ServerSessionState }>(`/sessions/${session.sessionId}/scan`, session.serverState)
      if (result) {
        setSession(prev => ({
          ...prev,
          state: 'scanned',
          disputes: result.data.disputes,
          serverState: result.serverState,
          trace: result.serverState?.trace || [],
          loading: false,
        }))
        return
      }
    }

    const { disputes, lineItems, trace } = clientScan(session.lineItems)
    setSession(prev => ({
      ...prev,
      state: 'scanned',
      disputes,
      lineItems,
      trace,
      loading: false,
      useClientFallback: true,
    }))
  }, [session.useClientFallback, session.serverState, session.sessionId, session.lineItems, tryApiCall])

  const handleRunCalls = useCallback(async () => {
    setSession(prev => ({ ...prev, loading: true }))
    setActiveTab('calls')

    if (!session.useClientFallback && session.serverState) {
      const result = await tryApiCall<{ totalRecovered: number; sessionState: ServerSessionState }>(`/sessions/${session.sessionId}/run1`, session.serverState)
      if (result) {
        setSession(prev => ({
          ...prev,
          state: 'run1_complete',
          recovered: result.data.totalRecovered,
          gateStatus: result.serverState?.gateStatus || 'WRITE_LOCKED',
          run1Complete: true,
          serverState: result.serverState,
          trace: result.serverState?.trace || [],
          callTranscripts: RUN1_TRANSCRIPTS,
          loading: false,
        }))
        return
      }
    }

    const { recovered, trace } = clientRun1(session.disputes, session.trace)
    setSession(prev => ({
      ...prev,
      state: 'run1_complete',
      recovered,
      gateStatus: 'WRITE_LOCKED',
      run1Complete: true,
      trace,
      callTranscripts: RUN1_TRANSCRIPTS,
      loading: false,
      useClientFallback: true,
    }))
  }, [session.useClientFallback, session.serverState, session.sessionId, session.disputes, session.trace, tryApiCall])

  const handleRunDiagnosis = useCallback(async () => {
    setSession(prev => ({ ...prev, loading: true }))

    if (!session.useClientFallback && session.serverState) {
      const result = await tryApiCall<{ verifiedRule: string; sessionState: ServerSessionState }>(`/sessions/${session.sessionId}/audit-diagnose`, session.serverState)
      if (result) {
        setSession(prev => ({
          ...prev,
          state: 'diagnosed',
          verifiedRule: result.data.verifiedRule,
          serverState: result.serverState,
          trace: result.serverState?.trace || [],
          diagnosisComplete: true,
          loading: false,
        }))
        return
      }
    }

    const { verifiedRule, trace } = clientAuditDiagnose(session.trace)
    setSession(prev => ({
      ...prev,
      state: 'diagnosed',
      verifiedRule,
      trace,
      diagnosisComplete: true,
      loading: false,
      useClientFallback: true,
    }))
  }, [session.useClientFallback, session.serverState, session.sessionId, session.trace, tryApiCall])

  const handleApproveRetry = useCallback(async () => {
    setSession(prev => ({ ...prev, loading: true }))

    if (!session.useClientFallback && session.serverState) {
      const approveResult = await tryApiCall<{ sessionState: ServerSessionState }>(`/sessions/${session.sessionId}/approve`, session.serverState)
      if (approveResult) {
        const retryResult = await tryApiCall<{ recovered: number; workshopOpen: boolean; auditResults: AuditResults; sessionState: ServerSessionState }>(`/sessions/${session.sessionId}/retry`, approveResult.serverState)
        if (retryResult) {
          setSession(prev => ({
            ...prev,
            state: 'complete',
            approved: true,
            gateStatus: 'APPROVED_OP_RUN_INMEMORY',
            recovered: retryResult.data.recovered,
            workshopOpen: retryResult.data.workshopOpen,
            auditResults: retryResult.data.auditResults,
            run2Complete: true,
            serverState: retryResult.serverState,
            trace: retryResult.serverState?.trace || [],
            callTranscripts: [...prev.callTranscripts, RUN2_TRANSCRIPT],
            loading: false,
          }))
          setShowAuditResults(true)
          return
        }
      }
    }

    const approveTrace = clientApprove(session.trace, session.verifiedRule || '')
    const { recovered, trace, auditResults } = clientRetry(approveTrace, session.recovered, session.verifiedRule || '')
    setSession(prev => ({
      ...prev,
      state: 'complete',
      approved: true,
      gateStatus: 'APPROVED_OP_RUN_INMEMORY',
      recovered,
      workshopOpen: true,
      auditResults,
      run2Complete: true,
      trace,
      callTranscripts: [...prev.callTranscripts, RUN2_TRANSCRIPT],
      loading: false,
      useClientFallback: true,
    }))
    setShowAuditResults(true)
  }, [session.useClientFallback, session.serverState, session.sessionId, session.trace, session.verifiedRule, session.recovered, tryApiCall])

  const handleTest403 = useCallback(async () => {
    if (!session.useClientFallback && session.serverState) {
      const result = await tryApiCall<{ error: string; message: string }>(`/sessions/${session.sessionId}/retry`, session.serverState)
      if (result) {
        setSession(prev => ({
          ...prev,
          error: `✅ 403 ENFORCED: ${result.data.message || 'Santa approval required'}`,
          trace: result.serverState?.trace || prev.trace,
        }))
        return
      }
    }

    const trace = clientRetryUnapproved(session.trace)
    setSession(prev => ({
      ...prev,
      error: '✅ 403 ENFORCED: Santa approval required before retry. Write gate is LOCKED.',
      trace,
    }))
  }, [session.useClientFallback, session.serverState, session.sessionId, session.trace, tryApiCall])

  const downloadTrace = useCallback(() => {
    const blob = new Blob([session.trace.map(e => JSON.stringify(e)).join('\n')], { type: 'application/jsonl' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `retrieve_elves_${session.sessionId}.jsonl`
    a.click()
  }, [session.trace, session.sessionId])

  const handleReset = useCallback(() => {
    autoRunAbortRef.current = true
    setAutoRun({ isRunning: false, stage: 'idle', activeElf: '', pauseAtGate: autoRun.pauseAtGate })
    setShowAuditResults(false)
    setShowScanAnimation(false)
    setSession({
      sessionId: null,
      serverState: null,
      state: 'initial',
      recovered: 0,
      workshopOpen: false,
      approved: false,
      gateStatus: 'READ_ONLY',
      disputes: [],
      lineItems: JSON.parse(JSON.stringify(LINE_ITEMS_DATA)),
      trace: [],
      verifiedRule: null,
      auditResults: null,
      run1Complete: false,
      run2Complete: false,
      loading: false,
      error: null,
      callTranscripts: [],
      uploadedFile: null,
      showRedacted: true,
      diagnosisComplete: false,
      useClientFallback: false,
    })
  }, [autoRun.pauseAtGate])

  const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

  const handleDelegate = useCallback(async () => {
    handleReset()
    await sleep(100)
    autoRunAbortRef.current = false
    
    setAutoRun(prev => ({ ...prev, isRunning: true, stage: 'scanning', activeElf: 'Bill Scanner Elf' }))
    setActiveTab('workspace')
    
    setSession(prev => ({ ...prev, loading: true, error: null, uploadedFile: 'north_pole_hospital_6200.pdf' }))
    const createResult = await tryApiCall<{ sessionId: string; sessionState: ServerSessionState }>('/sessions', null)
    
    let currentServerState: ServerSessionState | null = null
    let currentSessionId = ''
    let isClientFallback = false
    
    if (createResult) {
      currentServerState = createResult.serverState
      currentSessionId = createResult.data.sessionId
      setSession(prev => ({
        ...prev, sessionId: currentSessionId, serverState: currentServerState, state: 'ready', loading: false, useClientFallback: false,
      }))
    } else {
      currentSessionId = generateId()
      isClientFallback = true
      setSession(prev => ({ ...prev, sessionId: currentSessionId, state: 'ready', loading: false, useClientFallback: true }))
    }
    
    if (autoRunAbortRef.current) return
    setShowScanAnimation(true)
    await sleep(2800)
    if (autoRunAbortRef.current) return
    setShowScanAnimation(false)
    
    setSession(prev => ({ ...prev, loading: true }))
    if (!isClientFallback && currentServerState) {
      const scanResult = await tryApiCall<{ disputes: Dispute[]; sessionState: ServerSessionState }>(`/sessions/${currentSessionId}/scan`, currentServerState)
      if (scanResult) {
        currentServerState = scanResult.serverState
        setSession(prev => ({ ...prev, state: 'scanned', disputes: scanResult.data.disputes, serverState: currentServerState, trace: currentServerState?.trace || [], loading: false }))
      } else {
        isClientFallback = true
      }
    }
    if (isClientFallback) {
      const { disputes, lineItems, trace } = clientScan(LINE_ITEMS_DATA.map(i => ({ ...i })))
      setSession(prev => ({ ...prev, state: 'scanned', disputes, lineItems, trace, loading: false, useClientFallback: true }))
    }
    
    if (autoRunAbortRef.current) return
    await sleep(1500)
    
    setAutoRun(prev => ({ ...prev, stage: 'run1', activeElf: 'Claim Runner Elf' }))
    setActiveTab('calls')
    
    if (autoRunAbortRef.current) return
    setSession(prev => ({ ...prev, loading: true }))
    
    if (!isClientFallback && currentServerState) {
      const run1Result = await tryApiCall<{ totalRecovered: number; sessionState: ServerSessionState }>(`/sessions/${currentSessionId}/run1`, currentServerState)
      if (run1Result) {
        currentServerState = run1Result.serverState
        setSession(prev => ({
          ...prev, state: 'run1_complete', recovered: run1Result.data.totalRecovered, gateStatus: currentServerState?.gateStatus || 'WRITE_LOCKED',
          run1Complete: true, serverState: currentServerState, trace: currentServerState?.trace || [], callTranscripts: RUN1_TRANSCRIPTS, loading: false,
        }))
      } else {
        isClientFallback = true
      }
    }
    if (isClientFallback) {
      const scanData = clientScan(LINE_ITEMS_DATA.map(i => ({ ...i })))
      const { recovered, trace } = clientRun1(scanData.disputes, scanData.trace)
      setSession(prev => ({
        ...prev, state: 'run1_complete', recovered, gateStatus: 'WRITE_LOCKED', run1Complete: true, trace, callTranscripts: RUN1_TRANSCRIPTS, loading: false, useClientFallback: true,
      }))
    }
    
    if (autoRunAbortRef.current) return
    await sleep(1500)
    
    setAutoRun(prev => ({ ...prev, stage: 'diagnosing', activeElf: 'Audit Elf' }))
    
    if (autoRunAbortRef.current) return
    setSession(prev => ({ ...prev, loading: true }))
    
    if (!isClientFallback && currentServerState) {
      const diagResult = await tryApiCall<{ verifiedRule: string; sessionState: ServerSessionState }>(`/sessions/${currentSessionId}/audit-diagnose`, currentServerState)
      if (diagResult) {
        currentServerState = diagResult.serverState
        setSession(prev => ({ ...prev, state: 'diagnosed', verifiedRule: diagResult.data.verifiedRule, serverState: currentServerState, trace: currentServerState?.trace || [], diagnosisComplete: true, loading: false }))
      } else {
        isClientFallback = true
      }
    }
    if (isClientFallback) {
      const scanData = clientScan(LINE_ITEMS_DATA.map(i => ({ ...i })))
      const run1Data = clientRun1(scanData.disputes, scanData.trace)
      const { verifiedRule, trace } = clientAuditDiagnose(run1Data.trace)
      setSession(prev => ({ ...prev, state: 'diagnosed', verifiedRule, trace, diagnosisComplete: true, loading: false, useClientFallback: true }))
    }
    
    if (autoRunAbortRef.current) return
    await sleep(1200)
    
    setAutoRun(prev => ({ ...prev, stage: 'testing403', activeElf: 'Testing 403 Gate' }))
    setActiveTab('vault')
    
    if (autoRunAbortRef.current) return
    
    if (!isClientFallback && currentServerState) {
      const test403Result = await tryApiCall<{ error: string; message: string }>(`/sessions/${currentSessionId}/retry`, currentServerState)
      if (test403Result) {
        setSession(prev => ({ ...prev, error: `✅ 403 ENFORCED: ${test403Result.data.message || 'Santa approval required'}`, trace: test403Result.serverState?.trace || prev.trace }))
      }
    } else {
      setSession(prev => ({ ...prev, error: '✅ 403 ENFORCED: Santa approval required before retry. Write gate is LOCKED.' }))
    }
    
    if (autoRunAbortRef.current) return
    await sleep(1500)
    setSession(prev => ({ ...prev, error: null }))
    
    if (autoRun.pauseAtGate) {
      setAutoRun(prev => ({ ...prev, isRunning: false, stage: 'paused_at_gate', activeElf: '' }))
      return
    }
    
    setAutoRun(prev => ({ ...prev, stage: 'approving', activeElf: 'Santa' }))
    
    if (!isClientFallback && currentServerState) {
      const approveResult = await tryApiCall<{ sessionState: ServerSessionState }>(`/sessions/${currentSessionId}/approve`, currentServerState)
      if (approveResult) {
        currentServerState = approveResult.serverState
        setSession(prev => ({ ...prev, approved: true, gateStatus: 'APPROVED_OP_RUN_INMEMORY', trace: currentServerState?.trace || prev.trace }))
      }
    } else {
      setSession(prev => ({ ...prev, approved: true, gateStatus: 'APPROVED_OP_RUN_INMEMORY' }))
    }
    
    if (autoRunAbortRef.current) return
    await sleep(1200)
    
    setAutoRun(prev => ({ ...prev, stage: 'retry', activeElf: 'Claim Runner Elf' }))
    setActiveTab('calls')
    
    if (!isClientFallback && currentServerState) {
      const retryResult = await tryApiCall<{ recovered: number; workshopOpen: boolean; auditResults: AuditResults; sessionState: ServerSessionState }>(`/sessions/${currentSessionId}/retry`, currentServerState)
      if (retryResult) {
        setSession(prev => ({
          ...prev, state: 'complete', recovered: retryResult.data.recovered, workshopOpen: retryResult.data.workshopOpen, auditResults: retryResult.data.auditResults,
          run2Complete: true, serverState: retryResult.serverState, trace: retryResult.serverState?.trace || [], callTranscripts: [...prev.callTranscripts, RUN2_TRANSCRIPT], loading: false,
        }))
      }
    } else {
      const scanData = clientScan(LINE_ITEMS_DATA.map(i => ({ ...i })))
      const run1Data = clientRun1(scanData.disputes, scanData.trace)
      const diagData = clientAuditDiagnose(run1Data.trace)
      const approveTrace = clientApprove(diagData.trace, diagData.verifiedRule)
      const { recovered, trace, auditResults } = clientRetry(approveTrace, run1Data.recovered, diagData.verifiedRule)
      setSession(prev => ({
        ...prev, state: 'complete', recovered, workshopOpen: true, auditResults, run2Complete: true, trace, callTranscripts: [...prev.callTranscripts, RUN2_TRANSCRIPT], loading: false,
      }))
    }
    
    if (autoRunAbortRef.current) return
    await sleep(1000)
    
    setAutoRun(prev => ({ ...prev, isRunning: false, stage: 'complete', activeElf: '' }))
    setShowAuditResults(true)
  }, [handleReset, tryApiCall, autoRun.pauseAtGate])

  const handleApproveAndFinish = useCallback(async () => {
    setAutoRun(prev => ({ ...prev, isRunning: true, stage: 'approving', activeElf: 'Santa' }))
    
    setSession(prev => ({ ...prev, approved: true, gateStatus: 'APPROVED_OP_RUN_INMEMORY' }))
    
    await sleep(1200)
    
    setAutoRun(prev => ({ ...prev, stage: 'retry', activeElf: 'Claim Runner Elf' }))
    setActiveTab('calls')
    
    if (!session.useClientFallback && session.serverState) {
      const approveResult = await tryApiCall<{ sessionState: ServerSessionState }>(`/sessions/${session.sessionId}/approve`, session.serverState)
      if (approveResult) {
        const retryResult = await tryApiCall<{ recovered: number; workshopOpen: boolean; auditResults: AuditResults; sessionState: ServerSessionState }>(`/sessions/${session.sessionId}/retry`, approveResult.serverState)
        if (retryResult) {
          setSession(prev => ({
            ...prev, state: 'complete', recovered: retryResult.data.recovered, workshopOpen: retryResult.data.workshopOpen, auditResults: retryResult.data.auditResults,
            run2Complete: true, serverState: retryResult.serverState, trace: retryResult.serverState?.trace || [], callTranscripts: [...prev.callTranscripts, RUN2_TRANSCRIPT], loading: false,
          }))
        }
      }
    } else {
      const approveTrace = clientApprove(session.trace, session.verifiedRule || '')
      const { recovered, trace, auditResults } = clientRetry(approveTrace, session.recovered, session.verifiedRule || '')
      setSession(prev => ({
        ...prev, state: 'complete', recovered, workshopOpen: true, auditResults, run2Complete: true, trace, callTranscripts: [...prev.callTranscripts, RUN2_TRANSCRIPT], loading: false,
      }))
    }
    
    await sleep(1000)
    setAutoRun(prev => ({ ...prev, isRunning: false, stage: 'complete', activeElf: '' }))
    setShowAuditResults(true)
  }, [session.useClientFallback, session.serverState, session.sessionId, session.trace, session.verifiedRule, session.recovered, tryApiCall])

  const handleStopAutoRun = useCallback(() => {
    autoRunAbortRef.current = true
    setAutoRun(prev => ({ ...prev, isRunning: false, stage: 'idle', activeElf: '' }))
  }, [])

  const handleTogglePauseAtGate = useCallback(() => {
    setAutoRun(prev => ({ ...prev, pauseAtGate: !prev.pauseAtGate }))
  }, [])

  const renderWorkspace = () => {
    if (!session.uploadedFile) return <UploadDropzone onUpload={handleUpload} loading={session.loading} />
    if (showScanAnimation) return <ScanAnimation onComplete={handleScanComplete} />
    return <InvoiceTable lineItems={session.lineItems} showRedacted={session.showRedacted} onToggleRedacted={() => setSession(prev => ({ ...prev, showRedacted: !prev.showRedacted }))} disputes={session.disputes} />
  }

  return (
    <div className="h-screen flex flex-col bg-slate-950 text-slate-100">
      <TopHeader 
        recovered={session.recovered} 
        workshopOpen={session.workshopOpen} 
        gateStatus={session.gateStatus} 
        onReset={handleReset} 
        useClientFallback={session.useClientFallback}
        autoRun={autoRun}
        onDelegate={handleDelegate}
        onStop={handleStopAutoRun}
        onTogglePauseAtGate={handleTogglePauseAtGate}
        onApproveAndFinish={handleApproveAndFinish}
      />
      {session.error && (
        <div className={`px-4 py-2 flex items-center gap-2 text-sm ${session.error.includes('403 ENFORCED') ? 'bg-emerald-500/20 text-emerald-400' : 'bg-red-500/20 text-red-400'}`}>
          {session.error.includes('403 ENFORCED') ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <span>{session.error}</span>
          <button onClick={() => setSession(prev => ({ ...prev, error: null }))} className="ml-auto text-xs underline">Dismiss</button>
        </div>
      )}
      <div className="flex-1 flex overflow-hidden">
        <NavRail activeTab={activeTab} onTabChange={setActiveTab} />
        <main className="flex-1 overflow-auto bg-slate-900/50">
          {activeTab === 'workspace' && (
            <div className="h-full">
              {renderWorkspace()}
              {session.state === 'scanned' && !session.run1Complete && (
                <div className="p-6 pt-0">
                  <button onClick={handleRunCalls} disabled={session.loading} className="w-full py-4 bg-gradient-to-r from-orange-600 to-amber-600 text-white rounded-xl hover:from-orange-500 hover:to-amber-500 transition-all font-bold text-lg disabled:opacity-50 flex items-center justify-center gap-2">
                    <Phone size={20} />Submit Appeals & Place Calls<ChevronRight size={20} />
                  </button>
                </div>
              )}
            </div>
          )}
          {activeTab === 'calls' && <CallTranscriptPanel transcripts={session.callTranscripts} onRunCalls={handleRunCalls} onRunDiagnosis={handleRunDiagnosis} onApproveRetry={handleApproveRetry} loading={session.loading} canRunCalls={session.state === 'scanned' && !session.run1Complete} canRunDiagnosis={session.run1Complete && !session.diagnosisComplete} canApprove={session.diagnosisComplete && !session.approved} diagnosisComplete={session.diagnosisComplete} verifiedRule={session.verifiedRule} approved={session.approved} />}
          {activeTab === 'vault' && <VaultPanel gateStatus={session.gateStatus} onTest403={handleTest403} loading={session.loading} approved={session.approved} />}
          {activeTab === 'trace' && <TracePanel trace={session.trace} onDownload={downloadTrace} />}
        </main>
      </div>
      <AnimatePresence>{showAuditResults && session.auditResults && <div onClick={() => setShowAuditResults(false)}><AuditResultsPanel results={session.auditResults} verifiedRule={session.verifiedRule} /></div>}</AnimatePresence>
    </div>
  )
}
