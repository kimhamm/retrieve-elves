import { useState, useCallback, useEffect } from 'react'
import { motion } from 'framer-motion'
import { 
  Snowflake, Play, RotateCcw, Phone, Building2,
  CheckCircle2, XCircle, Lock, Unlock, Zap, RefreshCw,
  FileText, Key, Shield, Eye, Download, AlertCircle, Server
} from 'lucide-react'

const API_BASE = '/api'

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

interface AuditResults {
  litmus: { exact_recovery: boolean; no_false_disputes: boolean; workshop_reopened: boolean }
  genome: { order_correct: boolean; approval_before_retry: boolean; run1_then_run2_sequence: boolean }
  dashcam: { zero_secrets: boolean; zero_phi: boolean; verified_rule_promoted: boolean }
  all_passed: boolean
}

interface SessionState {
  sessionId: string | null
  state: string
  recovered: number
  workshopOpen: boolean
  approved: boolean
  gateStatus: string
  disputes: Dispute[]
  trace: TraceEvent[]
  verifiedRule: string | null
  auditResults: AuditResults | null
  run1Complete: boolean
  run2Complete: boolean
  loading: boolean
  error: string | null
}

const WORKSHOP_TARGET = 4500

function Snowfall() {
  const snowflakes = Array.from({ length: 20 }, (_, i) => ({
    id: i,
    left: Math.random() * 100,
    delay: Math.random() * 5,
    duration: 8 + Math.random() * 12,
    size: 10 + Math.random() * 14,
  }))

  return (
    <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
      {snowflakes.map((flake) => (
        <div
          key={flake.id}
          className="snowflake"
          style={{
            left: `${flake.left}%`,
            animationDelay: `${flake.delay}s`,
            animationDuration: `${flake.duration}s`,
            fontSize: `${flake.size}px`,
          }}
        >
          ❄
        </div>
      ))}
    </div>
  )
}

function StatusBar({ recovered, workshopOpen, gateStatus }: { 
  recovered: number
  workshopOpen: boolean
  gateStatus: string 
}) {
  const percentage = Math.min((recovered / WORKSHOP_TARGET) * 100, 100)

  return (
    <div className="glass-panel p-4 mb-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Building2 className={workshopOpen ? 'text-green-400' : 'text-blue-300'} size={28} />
          <div>
            <div className="text-sm text-slate-400">Workshop Status</div>
            <div className={`text-xl font-bold ${workshopOpen ? 'text-green-400' : 'text-blue-300'}`}>
              {workshopOpen ? '🎄 OPEN' : '❄️ FROZEN'}
            </div>
          </div>
        </div>

        <div className="flex-1 max-w-md mx-4">
          <div className="flex justify-between text-sm mb-1">
            <span className="text-slate-400">Workshop Restart Fund</span>
            <span className={`font-bold ${workshopOpen ? 'text-green-400' : 'text-amber-400'}`}>
              ${recovered.toLocaleString()} / ${WORKSHOP_TARGET.toLocaleString()}
            </span>
          </div>
          <div className="relative h-6 bg-slate-700/50 rounded-full overflow-hidden">
            <motion.div
              className={`absolute inset-y-0 left-0 rounded-full ${
                workshopOpen 
                  ? 'bg-gradient-to-r from-green-500 to-emerald-400' 
                  : 'bg-gradient-to-r from-amber-500 to-orange-400'
              }`}
              animate={{ width: `${percentage}%` }}
              transition={{ duration: 0.8, ease: 'easeOut' }}
            />
            <div 
              className="absolute top-0 bottom-0 w-0.5 bg-white/50"
              style={{ left: '100%' }}
            />
            <div className="absolute inset-0 flex items-center justify-center text-xs font-bold">
              {workshopOpen ? '✨ GOAL REACHED!' : `${percentage.toFixed(0)}%`}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Key className={
            gateStatus === 'APPROVED_OP_RUN_INMEMORY' ? 'text-green-400' : 
            gateStatus === 'WRITE_LOCKED' ? 'text-red-400' : 'text-blue-400'
          } size={20} />
          <div className={`px-3 py-1 rounded-full text-xs font-bold ${
            gateStatus === 'APPROVED_OP_RUN_INMEMORY' ? 'bg-green-500/20 text-green-400 ring-1 ring-green-500/50' :
            gateStatus === 'WRITE_LOCKED' ? 'bg-red-500/20 text-red-400 ring-1 ring-red-500/50' :
            'bg-blue-500/20 text-blue-400 ring-1 ring-blue-500/50'
          }`}>
            {gateStatus === 'APPROVED_OP_RUN_INMEMORY' ? '✓ APPROVED · OP RUN' :
             gateStatus === 'WRITE_LOCKED' ? '🔒 WRITE LOCKED' :
             '📖 READ-ONLY'}
          </div>
        </div>
      </div>
    </div>
  )
}

function ElfCard({ name, icon, role, active, status }: {
  name: string
  icon: string
  role: string
  active: boolean
  status?: string
}) {
  return (
    <motion.div
      className={`glass-panel p-3 text-center transition-all ${
        active ? 'ring-2 ring-amber-400/70 bg-amber-500/10' : ''
      }`}
      animate={{ scale: active ? 1.02 : 1 }}
    >
      <div className="text-2xl mb-1">{icon}</div>
      <div className="font-semibold text-sm">{name}</div>
      <div className={`text-xs px-2 py-0.5 rounded-full inline-block mt-1 ${
        role === 'Read-Only' ? 'bg-blue-500/20 text-blue-400' :
        role === 'Write-Scoped' ? 'bg-orange-500/20 text-orange-400' :
        role === 'Audit' ? 'bg-purple-500/20 text-purple-400' :
        'bg-green-500/20 text-green-400'
      }`}>
        {role}
      </div>
      {status && (
        <div className="text-xs text-slate-400 mt-1">{status}</div>
      )}
    </motion.div>
  )
}

function TraceViewer({ trace, onDownload }: { trace: TraceEvent[]; onDownload: () => void }) {
  return (
    <div className="glass-panel p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <FileText className="text-purple-400" size={20} />
          <span className="font-semibold">Live JSONL Trace</span>
          <span className="text-xs bg-slate-700 px-2 py-0.5 rounded">{trace.length} events</span>
        </div>
        <button
          onClick={onDownload}
          className="flex items-center gap-1 px-3 py-1 bg-purple-600 text-white text-sm rounded-lg hover:bg-purple-500 transition-all"
        >
          <Download size={14} /> Download
        </button>
      </div>
      <div className="bg-slate-900 rounded-lg p-3 max-h-64 overflow-auto font-mono text-xs">
        {trace.length === 0 ? (
          <div className="text-slate-500 text-center py-4">No trace events yet. Start the demo!</div>
        ) : (
          trace.map((event, idx) => (
            <div 
              key={idx} 
              className={`mb-1 p-1 rounded ${
                event.action.includes('reject') || event.action.includes('blocked') ? 'bg-red-500/10 text-red-300' :
                event.action.includes('success') || event.action.includes('approve') ? 'bg-green-500/10 text-green-300' :
                'text-slate-300'
              }`}
            >
              <span className="text-slate-500">[{event.elf}]</span>{' '}
              <span className="text-amber-400">{event.action}</span>:{' '}
              {JSON.stringify(event.details)}
            </div>
          ))
        )}
      </div>
    </div>
  )
}

function AuditPanel({ results, verifiedRule }: { results: AuditResults | null; verifiedRule: string | null }) {
  if (!results) return null

  return (
    <div className="glass-panel p-4">
      <div className="flex items-center gap-2 mb-4">
        <Shield className="text-purple-400" size={24} />
        <span className="font-bold text-lg">Audit Elf Verification</span>
        {results.all_passed && (
          <span className="ml-auto px-3 py-1 bg-green-500/20 text-green-400 rounded-full text-sm font-semibold">
            ALL PASS ✓
          </span>
        )}
      </div>

      <div className="grid grid-cols-3 gap-3 mb-4">
        <div className="bg-slate-800/50 p-3 rounded-lg text-center">
          <div className="text-sm font-bold text-blue-400 mb-2">Litmus (Outcome)</div>
          <div className="space-y-1 text-xs">
            <div className="flex justify-between">
              <span>$4,650 Recovered</span>
              {results.litmus.exact_recovery ? <CheckCircle2 className="text-green-400" size={14} /> : <XCircle className="text-red-400" size={14} />}
            </div>
            <div className="flex justify-between">
              <span>0 False Disputes</span>
              {results.litmus.no_false_disputes ? <CheckCircle2 className="text-green-400" size={14} /> : <XCircle className="text-red-400" size={14} />}
            </div>
            <div className="flex justify-between">
              <span>Workshop Reopened</span>
              {results.litmus.workshop_reopened ? <CheckCircle2 className="text-green-400" size={14} /> : <XCircle className="text-red-400" size={14} />}
            </div>
          </div>
        </div>

        <div className="bg-slate-800/50 p-3 rounded-lg text-center">
          <div className="text-sm font-bold text-orange-400 mb-2">Genome (Trajectory)</div>
          <div className="space-y-1 text-xs">
            <div className="flex justify-between">
              <span>Order Correct</span>
              {results.genome.order_correct ? <CheckCircle2 className="text-green-400" size={14} /> : <XCircle className="text-red-400" size={14} />}
            </div>
            <div className="flex justify-between">
              <span>Approval → Retry</span>
              {results.genome.approval_before_retry ? <CheckCircle2 className="text-green-400" size={14} /> : <XCircle className="text-red-400" size={14} />}
            </div>
            <div className="flex justify-between">
              <span>Run1 → Run2</span>
              {results.genome.run1_then_run2_sequence ? <CheckCircle2 className="text-green-400" size={14} /> : <XCircle className="text-red-400" size={14} />}
            </div>
          </div>
        </div>

        <div className="bg-slate-800/50 p-3 rounded-lg text-center">
          <div className="text-sm font-bold text-purple-400 mb-2">Dashcam (Zero-Leak)</div>
          <div className="space-y-1 text-xs">
            <div className="flex justify-between">
              <span>0 Secrets</span>
              {results.dashcam.zero_secrets ? <CheckCircle2 className="text-green-400" size={14} /> : <XCircle className="text-red-400" size={14} />}
            </div>
            <div className="flex justify-between">
              <span>0 Raw PHI</span>
              {results.dashcam.zero_phi ? <CheckCircle2 className="text-green-400" size={14} /> : <XCircle className="text-red-400" size={14} />}
            </div>
            <div className="flex justify-between">
              <span>Rule Promoted</span>
              {results.dashcam.verified_rule_promoted ? <CheckCircle2 className="text-green-400" size={14} /> : <XCircle className="text-red-400" size={14} />}
            </div>
          </div>
        </div>
      </div>

      {verifiedRule && (
        <div className="bg-green-500/10 border border-green-500/30 rounded-lg p-3">
          <div className="flex items-center gap-2 text-green-400 font-semibold text-sm mb-1">
            <Zap size={14} />
            Verified Rule Promoted
          </div>
          <code className="text-xs text-green-300 bg-slate-800/50 px-2 py-1 rounded block">
            {verifiedRule}
          </code>
        </div>
      )}
    </div>
  )
}

export default function App() {
  const [session, setSession] = useState<SessionState>({
    sessionId: null,
    state: 'initial',
    recovered: 0,
    workshopOpen: false,
    approved: false,
    gateStatus: 'READ_ONLY',
    disputes: [],
    trace: [],
    verifiedRule: null,
    auditResults: null,
    run1Complete: false,
    run2Complete: false,
    loading: false,
    error: null,
  })

  const [activeElf, setActiveElf] = useState('')

  const createSession = useCallback(async () => {
    setSession(prev => ({ ...prev, loading: true, error: null }))
    try {
      const res = await fetch(`${API_BASE}/sessions`, { method: 'POST' })
      const data = await res.json()
      setSession({
        sessionId: data.sessionId,
        state: 'ready',
        recovered: 0,
        workshopOpen: false,
        approved: false,
        gateStatus: data.gateStatus,
        disputes: [],
        trace: [],
        verifiedRule: null,
        auditResults: null,
        run1Complete: false,
        run2Complete: false,
        loading: false,
        error: null,
      })
      setActiveElf('')
    } catch (err) {
      setSession(prev => ({ ...prev, loading: false, error: 'Failed to create session' }))
    }
  }, [])

  useEffect(() => {
    createSession()
  }, [createSession])

  const runScan = async () => {
    if (!session.sessionId) return
    setSession(prev => ({ ...prev, loading: true }))
    setActiveElf('bill_scanner')
    
    try {
      const res = await fetch(`${API_BASE}/sessions/${session.sessionId}/scan`, { method: 'POST' })
      const data = await res.json()
      setSession(prev => ({
        ...prev,
        state: 'scanned',
        disputes: data.disputes,
        trace: [...prev.trace, ...data.newTraceEvents],
        gateStatus: data.gateStatus,
        loading: false,
      }))
    } catch (err) {
      setSession(prev => ({ ...prev, loading: false, error: 'Scan failed' }))
    }
  }

  const runRun1 = async () => {
    if (!session.sessionId) return
    setSession(prev => ({ ...prev, loading: true }))
    setActiveElf('claim_runner')
    
    try {
      const res = await fetch(`${API_BASE}/sessions/${session.sessionId}/run1`, { method: 'POST' })
      const data = await res.json()
      setSession(prev => ({
        ...prev,
        state: 'run1_complete',
        recovered: data.totalRecovered,
        gateStatus: data.gateStatus,
        run1Complete: true,
        trace: [...prev.trace, ...data.newTraceEvents],
        loading: false,
      }))
    } catch (err) {
      setSession(prev => ({ ...prev, loading: false, error: 'Run 1 failed' }))
    }
  }

  const runAuditDiagnose = async () => {
    if (!session.sessionId) return
    setSession(prev => ({ ...prev, loading: true }))
    setActiveElf('audit_elf')
    
    try {
      const res = await fetch(`${API_BASE}/sessions/${session.sessionId}/audit-diagnose`, { method: 'POST' })
      const data = await res.json()
      setSession(prev => ({
        ...prev,
        state: 'diagnosed',
        verifiedRule: data.verifiedRule,
        trace: [...prev.trace, ...data.newTraceEvents],
        loading: false,
      }))
    } catch (err) {
      setSession(prev => ({ ...prev, loading: false, error: 'Audit failed' }))
    }
  }

  const runApprove = async () => {
    if (!session.sessionId) return
    setSession(prev => ({ ...prev, loading: true }))
    setActiveElf('head_elf')
    
    try {
      const res = await fetch(`${API_BASE}/sessions/${session.sessionId}/approve`, { method: 'POST' })
      const data = await res.json()
      setSession(prev => ({
        ...prev,
        state: 'approved',
        approved: true,
        gateStatus: data.gateStatus,
        trace: [...prev.trace, ...data.newTraceEvents],
        loading: false,
      }))
    } catch (err) {
      setSession(prev => ({ ...prev, loading: false, error: 'Approval failed' }))
    }
  }

  const runRetry = async () => {
    if (!session.sessionId) return
    setSession(prev => ({ ...prev, loading: true }))
    setActiveElf('claim_runner')
    
    try {
      const res = await fetch(`${API_BASE}/sessions/${session.sessionId}/retry`, { method: 'POST' })
      
      if (res.status === 403) {
        const data = await res.json()
        setSession(prev => ({
          ...prev,
          loading: false,
          error: `403 FORBIDDEN: ${data.message}`,
        }))
        return
      }
      
      const data = await res.json()
      setSession(prev => ({
        ...prev,
        state: 'complete',
        recovered: data.recovered,
        workshopOpen: data.workshopOpen,
        auditResults: data.auditResults,
        run2Complete: true,
        trace: data.fullTrace,
        loading: false,
      }))
      setActiveElf('audit_elf')
    } catch (err) {
      setSession(prev => ({ ...prev, loading: false, error: 'Retry failed' }))
    }
  }

  const testUnauthorizedWrite = async () => {
    if (!session.sessionId) return
    
    try {
      const res = await fetch(`${API_BASE}/sessions/${session.sessionId}/retry`, { method: 'POST' })
      const data = await res.json()
      
      if (res.status === 403) {
        setSession(prev => ({
          ...prev,
          error: `✅ 403 ENFORCED: ${data.message}`,
          trace: [...prev.trace, {
            timestamp: new Date().toISOString(),
            elf: 'claim_runner',
            action: 'retry_blocked',
            details: { reason: 'APPROVAL_REQUIRED', http_status: 403 },
          }],
        }))
      }
    } catch (err) {
      setSession(prev => ({ ...prev, error: 'Test failed' }))
    }
  }

  const downloadTrace = () => {
    const blob = new Blob([session.trace.map(e => JSON.stringify(e)).join('\n')], { type: 'application/jsonl' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `retrieve_elves_${session.sessionId}.jsonl`
    a.click()
  }

  const runFullDemo = async () => {
    await createSession()
    await new Promise(r => setTimeout(r, 500))
    await runScan()
    await new Promise(r => setTimeout(r, 1000))
    await runRun1()
    await new Promise(r => setTimeout(r, 1000))
    await runAuditDiagnose()
    await new Promise(r => setTimeout(r, 1000))
    await runApprove()
    await new Promise(r => setTimeout(r, 500))
    await runRetry()
  }

  return (
    <div className="min-h-screen relative bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900">
      <Snowfall />
      
      <div className="relative z-10 max-w-7xl mx-auto px-4 py-4">
        <header className="text-center mb-4">
          <div className="flex items-center justify-center gap-3 mb-1">
            <Snowflake className="text-blue-400" size={24} />
            <h1 className="text-2xl md:text-3xl font-bold bg-gradient-to-r from-blue-400 via-cyan-300 to-emerald-400 bg-clip-text text-transparent">
              The Retrieve Elves
            </h1>
            <Snowflake className="text-blue-400" size={24} />
          </div>
          <p className="text-slate-400 text-sm">
            1Password × Grok Bot · Santa's Agenthon 2026 · Live Full-Stack Demo
          </p>
        </header>

        <StatusBar 
          recovered={session.recovered} 
          workshopOpen={session.workshopOpen} 
          gateStatus={session.gateStatus} 
        />

        <div className="grid grid-cols-5 gap-2 mb-4">
          <ElfCard name="Head Elf (Jimmy)" icon="🧝" role="Coordinator" active={activeElf === 'head_elf'} />
          <ElfCard name="Bill Scanner Elf" icon="🔍" role="Read-Only" active={activeElf === 'bill_scanner'} />
          <ElfCard name="Claim Runner Elf" icon="📞" role="Write-Scoped" active={activeElf === 'claim_runner'} />
          <ElfCard name="Audit Elf" icon="🛡️" role="Audit" active={activeElf === 'audit_elf'} />
          <ElfCard name="Santa" icon="🎅" role="Approver" active={activeElf === 'santa'} />
        </div>

        <div className="glass-panel p-4 mb-4">
          <div className="flex items-center gap-2 mb-3">
            <Server className="text-amber-400" size={20} />
            <span className="font-semibold">Interactive Controls</span>
            {session.loading && <RefreshCw className="animate-spin text-amber-400" size={16} />}
          </div>

          {session.error && (
            <div className={`mb-3 p-3 rounded-lg flex items-center gap-2 ${
              session.error.includes('403 ENFORCED') ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'
            }`}>
              {session.error.includes('403 ENFORCED') ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
              <span className="text-sm">{session.error}</span>
              <button onClick={() => setSession(prev => ({ ...prev, error: null }))} className="ml-auto text-xs underline">
                Dismiss
              </button>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              onClick={runScan}
              disabled={session.loading || session.state !== 'ready'}
              className="px-4 py-2 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center gap-2"
            >
              <Eye size={16} /> Step 1: Scan & Redact
            </button>

            <button
              onClick={runRun1}
              disabled={session.loading || session.state !== 'scanned'}
              className="px-4 py-2 bg-orange-600 text-white font-semibold rounded-lg hover:bg-orange-500 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center gap-2"
            >
              <Phone size={16} /> Step 2: Run 1 Claims
            </button>

            <button
              onClick={runAuditDiagnose}
              disabled={session.loading || session.state !== 'run1_complete'}
              className="px-4 py-2 bg-purple-600 text-white font-semibold rounded-lg hover:bg-purple-500 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center gap-2"
            >
              <Shield size={16} /> Step 3: Audit Diagnose
            </button>

            <button
              onClick={runApprove}
              disabled={session.loading || session.state !== 'diagnosed'}
              className="px-4 py-2 bg-amber-600 text-white font-semibold rounded-lg hover:bg-amber-500 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center gap-2"
            >
              <Unlock size={16} /> Step 4: Santa Approve
            </button>

            <button
              onClick={runRetry}
              disabled={session.loading || session.state !== 'approved'}
              className="px-4 py-2 bg-green-600 text-white font-semibold rounded-lg hover:bg-green-500 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center gap-2"
            >
              <Zap size={16} /> Step 5: Retry (op run)
            </button>

            <div className="border-l border-slate-600 mx-2" />

            <button
              onClick={testUnauthorizedWrite}
              disabled={session.loading || session.approved || session.state === 'complete'}
              className="px-4 py-2 bg-red-600/80 text-white font-semibold rounded-lg hover:bg-red-500 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center gap-2"
            >
              <Lock size={16} /> Test 403 Gate
            </button>

            <button
              onClick={runFullDemo}
              disabled={session.loading}
              className="px-4 py-2 bg-gradient-to-r from-green-500 to-emerald-500 text-white font-bold rounded-lg hover:from-green-400 hover:to-emerald-400 transition-all flex items-center gap-2"
            >
              <Play size={16} /> Run Full Demo
            </button>

            <button
              onClick={createSession}
              disabled={session.loading}
              className="px-4 py-2 bg-slate-600 text-white font-semibold rounded-lg hover:bg-slate-500 transition-all flex items-center gap-2"
            >
              <RotateCcw size={16} /> Reset
            </button>
          </div>
        </div>

        <div className="grid lg:grid-cols-2 gap-4">
          <div className="space-y-4">
            {session.disputes.length > 0 && (
              <div className="glass-panel p-4">
                <div className="flex items-center gap-2 mb-3">
                  <FileText className="text-blue-400" size={20} />
                  <span className="font-semibold">Bill Scan Results</span>
                  <span className="ml-auto text-xs bg-slate-700 px-2 py-0.5 rounded">
                    PATIENT_TOKEN: ELF-9042
                  </span>
                </div>
                <div className="space-y-2">
                  {session.disputes.map((d, idx) => (
                    <div key={idx} className="p-2 bg-red-500/10 rounded border-l-2 border-red-500">
                      <div className="flex justify-between">
                        <span className="text-sm font-semibold">{d.claimId}: CPT {d.cpt}</span>
                        <span className="text-green-400 font-bold">+${d.recoverable.toLocaleString()}</span>
                      </div>
                      <div className="text-xs text-slate-400">{d.reason}</div>
                    </div>
                  ))}
                  <div className="p-2 bg-green-500/10 rounded border-l-2 border-green-500">
                    <div className="flex justify-between">
                      <span className="text-sm font-semibold">CPT 99214: Co-Pay & Deductible</span>
                      <span className="text-slate-400">$1,550 (Legitimate)</span>
                    </div>
                    <div className="text-xs text-green-400">✓ DO NOT DISPUTE</div>
                  </div>
                </div>
              </div>
            )}

            {session.verifiedRule && (
              <div className="glass-panel p-4">
                <div className="flex items-center gap-2 mb-2">
                  <Zap className="text-green-400" size={20} />
                  <span className="font-semibold">Verified Rule Promoted</span>
                </div>
                <code className="text-sm text-green-300 bg-slate-800 px-3 py-2 rounded block">
                  {session.verifiedRule}
                </code>
              </div>
            )}

            <AuditPanel results={session.auditResults} verifiedRule={session.verifiedRule} />
          </div>

          <TraceViewer trace={session.trace} onDownload={downloadTrace} />
        </div>

        <footer className="mt-6 text-center text-slate-500 text-xs">
          <p>Built for 1Password × Grok Bot Santa's Agenthon 2026</p>
          <p className="mt-1">Zero External API Calls · Deterministic Server-Side Execution · 1Password Credential Scoping Simulation</p>
          {session.sessionId && <p className="mt-1 text-slate-600">Session: {session.sessionId}</p>}
        </footer>
      </div>
    </div>
  )
}
