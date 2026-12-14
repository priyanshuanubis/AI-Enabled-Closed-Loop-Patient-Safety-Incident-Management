"use client";

import { useState } from "react";
import Link from "next/link";
import { ClosedLoopStepper } from "./ClosedLoopStepper";
import { SeverityBadge, StatusBadge, StrengthBadge } from "./StatusBadges";
import {
  CAPA_STATUSES,
  CAPA_STRENGTHS,
  FACTOR_TYPES,
  RecurrenceMatch,
} from "@/lib/types";
import {
  AlertOctagon,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Database,
  GitBranch,
  Link2,
  Loader2,
  Lock,
  Plus,
  Repeat,
  ShieldCheck,
  Sparkles,
  Unlock,
} from "lucide-react";

export interface IncidentDetail {
  id: string;
  title: string;
  narrative: string;
  category: string;
  severity: string;
  status: string;
  occurredAt: string;
  patientRef: string;
  department: string;
  emrPulled: boolean;
  recurrenceClusterId: string | null;
  recurrenceNotes: string | null;
  timelineEvents: {
    id: string;
    timestamp: string;
    sourceSystem: string;
    description: string;
    isAnomaly: boolean;
    anomalyReason: string | null;
  }[];
  rootCauses: {
    id: string;
    factorType: string;
    statement: string;
    fiveWhys: string | null;
    evidenceLink: string | null;
  }[];
  capaActions: {
    id: string;
    rootCauseId: string | null;
    description: string;
    strengthLevel: string;
    actionType: string | null;
    ownerName: string;
    dueDate: string;
    status: string;
    effectivenessMetric: string | null;
    effectivenessEvidence: string | null;
    verifiedClosed: boolean;
    verifiedAt: string | null;
  }[];
  recurrenceMatches: RecurrenceMatch[];
}

export function IncidentWorkbench({
  initialIncident,
}: {
  initialIncident: IncidentDetail;
}) {
  const [incident, setIncident] = useState<IncidentDetail>(initialIncident);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [timelineSynthesis, setTimelineSynthesis] = useState<string | null>(null);

  // Manual RCA form
  const [showRcaForm, setShowRcaForm] = useState(false);
  const [rcaFactor, setRcaFactor] = useState<string>(FACTOR_TYPES[0]);
  const [rcaStatement, setRcaStatement] = useState("");
  const [rcaEvidence, setRcaEvidence] = useState("");

  // Manual CAPA form
  const [showCapaForm, setShowCapaForm] = useState(false);
  const [capaDesc, setCapaDesc] = useState("");
  const [capaStrength, setCapaStrength] = useState<string>(CAPA_STRENGTHS[0]);
  const [capaType, setCapaType] = useState("EHR Hard Stop");
  const [capaOwner, setCapaOwner] = useState("");
  const [capaDue, setCapaDue] = useState(() =>
    new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)
  );
  const [capaMetric, setCapaMetric] = useState("");

  // Per-CAPA effectiveness evidence drafts
  const [evidenceDrafts, setEvidenceDrafts] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const c of initialIncident.capaActions) {
      map[c.id] = c.effectivenessEvidence ?? "";
    }
    return map;
  });

  async function refreshIncident() {
    const res = await fetch(`/api/incidents/${incident.id}`);
    if (res.ok) {
      const data = await res.json();
      setIncident(data);
      const map: Record<string, string> = {};
      for (const c of data.capaActions) {
        map[c.id] = evidenceDrafts[c.id] ?? c.effectivenessEvidence ?? "";
      }
      setEvidenceDrafts(map);
    }
  }

  async function handlePullEmr() {
    setBusyAction("emr");
    setBannerMsg(null);
    try {
      const res = await fetch(`/api/incidents/${incident.id}/emr`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to pull EMR");
      await refreshIncident();
      setBannerMsg({
        type: "success",
        text: "Simulated EMR evidence (MAR, Nursing Notes, Lab System, Staffing Roster) aggregated.",
      });
    } catch (err) {
      setBannerMsg({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to pull EMR",
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleReconstructTimeline() {
    setBusyAction("timeline");
    setBannerMsg(null);
    try {
      const res = await fetch(`/api/incidents/${incident.id}/timeline`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to reconstruct timeline");
      setTimelineSynthesis(data.synthesis);
      await refreshIncident();
      setBannerMsg({
        type: "success",
        text: `Timeline reconstructed (${data.engine === "llm" ? "AI LLM" : "Clinical NLP Engine"}).`,
      });
    } catch (err) {
      setBannerMsg({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to reconstruct timeline",
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleAiRca() {
    setBusyAction("ai-rca");
    setBannerMsg(null);
    try {
      const res = await fetch(`/api/incidents/${incident.id}/rca`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "ai" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to generate RCA");
      await refreshIncident();
      setBannerMsg({
        type: "success",
        text: "AI generated evidence-backed Root Causes & 5-Whys chains.",
      });
    } catch (err) {
      setBannerMsg({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to generate RCA",
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleManualRca(e: React.FormEvent) {
    e.preventDefault();
    setBusyAction("manual-rca");
    setBannerMsg(null);
    try {
      const res = await fetch(`/api/incidents/${incident.id}/rca`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          factorType: rcaFactor,
          statement: rcaStatement,
          evidenceLink: rcaEvidence || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save Root Cause");
      setRcaStatement("");
      setRcaEvidence("");
      setShowRcaForm(false);
      await refreshIncident();
    } catch (err) {
      setBannerMsg({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to save Root Cause",
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleAiCapa() {
    setBusyAction("ai-capa");
    setBannerMsg(null);
    try {
      const res = await fetch(`/api/incidents/${incident.id}/capa`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "ai" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to generate CAPAs");
      await refreshIncident();
      setBannerMsg({
        type: "success",
        text: "Smart CAPA Generator added system-level Strong/Intermediate actions.",
      });
    } catch (err) {
      setBannerMsg({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to generate CAPAs",
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleManualCapa(e: React.FormEvent) {
    e.preventDefault();
    setBusyAction("manual-capa");
    setBannerMsg(null);
    try {
      const res = await fetch(`/api/incidents/${incident.id}/capa`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: capaDesc,
          strengthLevel: capaStrength,
          actionType: capaType,
          ownerName: capaOwner,
          dueDate: capaDue,
          effectivenessMetric: capaMetric,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to add CAPA");
      setCapaDesc("");
      setCapaOwner("");
      setCapaMetric("");
      setShowCapaForm(false);
      await refreshIncident();
    } catch (err) {
      setBannerMsg({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to add CAPA",
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleUpdateCapa(
    capaId: string,
    payload: {
      status?: string;
      effectivenessEvidence?: string;
      verifiedClosed?: boolean;
    }
  ) {
    setBusyAction(`capa-${capaId}`);
    setBannerMsg(null);
    try {
      const res = await fetch(`/api/capas/${capaId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setBannerMsg({ type: "error", text: data.error ?? "CAPA update blocked" });
        return;
      }
      await refreshIncident();
      if (payload.verifiedClosed) {
        setBannerMsg({
          type: "success",
          text: "CAPA verified with effectiveness evidence.",
        });
      }
    } catch {
      setBannerMsg({ type: "error", text: "Network error updating CAPA" });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleVerifyCloseIncident() {
    setBusyAction("close-gate");
    setBannerMsg(null);
    try {
      const res = await fetch(`/api/incidents/${incident.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "Verified Closed" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBannerMsg({
          type: "error",
          text: data.error ?? "Verification Gate blocked closure.",
        });
        return;
      }
      await refreshIncident();
      setBannerMsg({
        type: "success",
        text: "Incident passed Closed-Loop Verification Gate and is now Verified Closed.",
      });
    } catch {
      setBannerMsg({ type: "error", text: "Network error verifying closure" });
    } finally {
      setBusyAction(null);
    }
  }

  const allCapasVerified =
    incident.capaActions.length > 0 &&
    incident.capaActions.every(
      (c) => c.verifiedClosed && Boolean(c.effectivenessEvidence?.trim())
    );

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Executive Dashboard</span>
        </Link>

        <div className="flex items-center gap-2">
          <SeverityBadge severity={incident.severity} />
          <StatusBadge status={incident.status} />
        </div>
      </div>

      {/* Incident Header Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded">
                {incident.category}
              </span>
              <span>•</span>
              <span>{incident.department}</span>
              <span>•</span>
              <span className="font-mono">{incident.patientRef}</span>
              <span>•</span>
              <span>Occurred {new Date(incident.occurredAt).toLocaleString()}</span>
            </div>
            <h1 className="text-xl font-bold text-slate-900">{incident.title}</h1>
            <p className="text-sm text-slate-700 leading-relaxed max-w-4xl">
              {incident.narrative}
            </p>
          </div>
        </div>
      </div>

      {/* Closed-Loop Stepper */}
      <ClosedLoopStepper currentStatus={incident.status} />

      {/* Feedback Banner */}
      {bannerMsg && (
        <div
          className={`p-3.5 rounded-xl border text-sm font-medium flex items-start gap-2.5 ${
            bannerMsg.type === "error"
              ? "bg-rose-50 border-rose-300 text-rose-900"
              : "bg-emerald-50 border-emerald-300 text-emerald-900"
          }`}
        >
          {bannerMsg.type === "error" ? (
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          )}
          <span>{bannerMsg.text}</span>
        </div>
      )}

      {/* Recurrence Detection Alert */}
      {(incident.recurrenceClusterId || incident.recurrenceMatches.length > 0) && (
        <div className="bg-rose-50/80 border border-rose-300 rounded-xl p-5 shadow-sm space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <Repeat className="w-5 h-5 text-rose-600 shrink-0" />
              <div>
                <h2 className="text-sm font-bold text-rose-900">
                  Recurrence Detector: Systemic Pattern Flagged
                </h2>
                <p className="text-xs text-rose-800">
                  {incident.recurrenceNotes ??
                    "Matched against historical incidents with overlapping clinical/systemic failure modes."}
                </p>
              </div>
            </div>
            {incident.recurrenceClusterId && (
              <span className="text-xs font-mono font-semibold px-2.5 py-1 rounded bg-rose-100 text-rose-800 border border-rose-200 shrink-0">
                {incident.recurrenceClusterId}
              </span>
            )}
          </div>

          {incident.recurrenceMatches.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
              {incident.recurrenceMatches.map((m) => (
                <div
                  key={m.incidentId}
                  className="bg-white border border-rose-200 rounded-lg p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      href={`/incidents/${m.incidentId}`}
                      className="text-xs font-bold text-slate-900 hover:text-indigo-600 flex items-center gap-1"
                    >
                      <Link2 className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      <span className="truncate">{m.title}</span>
                    </Link>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-700 shrink-0">
                      {Math.round(m.similarityScore * 100)}% Match
                    </span>
                  </div>
                  <p className="text-xs text-rose-800 leading-snug">{m.assessment}</p>
                  {m.priorCapas.length > 0 && (
                    <div className="pt-1 border-t border-slate-100 space-y-1">
                      <div className="text-[11px] font-semibold text-slate-500 uppercase">
                        Prior CAPAs Evaluated:
                      </div>
                      {m.priorCapas.map((pc, idx) => (
                        <div key={idx} className="text-xs text-slate-700 flex items-center justify-between gap-2">
                          <span className="truncate">{pc.description}</span>
                          <StrengthBadge strength={pc.strengthLevel} />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Main Workbench Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 7 cols: EMR + Timeline + RCA */}
        <div className="lg:col-span-7 space-y-6">
          {/* 1. EMR Evidence & Chronological Timeline */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  1. EMR Evidence &amp; AI Timeline Reconstructor
                </h2>
                <p className="text-xs text-slate-500">
                  Aggregate MAR, Nursing Notes, Lab &amp; Staffing logs into a unified anomaly-highlighted timeline.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handlePullEmr}
                  disabled={busyAction !== null}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  {busyAction === "emr" ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Database className="w-3.5 h-3.5 text-indigo-600" />
                  )}
                  <span>{incident.emrPulled ? "EMR Pulled" : "Pull EMR Evidence"}</span>
                </button>

                <button
                  type="button"
                  onClick={handleReconstructTimeline}
                  disabled={busyAction !== null}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {busyAction === "timeline" ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>AI Reconstruct Timeline</span>
                </button>
              </div>
            </div>

            {timelineSynthesis && (
              <div className="p-3 rounded-lg bg-indigo-50 border border-indigo-200 text-xs text-indigo-950">
                <span className="font-bold">AI Timeline Synthesis: </span>
                {timelineSynthesis}
              </div>
            )}

            {incident.timelineEvents.length === 0 ? (
              <div className="py-8 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-lg">
                No timeline events yet. Click <strong>Pull EMR Evidence</strong> to fetch fragmented EHR logs.
              </div>
            ) : (
              <div className="relative pl-5 space-y-4 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
                {incident.timelineEvents.map((ev) => (
                  <div key={ev.id} className="relative">
                    <span
                      className={`absolute -left-[17px] top-1.5 w-3 h-3 rounded-full border-2 border-white ${
                        ev.isAnomaly ? "bg-rose-600 ring-2 ring-rose-200" : "bg-indigo-500"
                      }`}
                    />
                    <div
                      className={`p-3 rounded-lg border text-sm ${
                        ev.isAnomaly
                          ? "bg-rose-50/60 border-rose-200"
                          : "bg-slate-50/70 border-slate-200"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                        <span className="text-xs font-bold text-slate-800">
                          {ev.sourceSystem}
                        </span>
                        <span className="text-[11px] font-mono text-slate-500">
                          {new Date(ev.timestamp).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-xs text-slate-700 leading-relaxed">
                        {ev.description}
                      </p>
                      {ev.isAnomaly && ev.anomalyReason && (
                        <div className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700">
                          <AlertOctagon className="w-3.5 h-3.5 shrink-0" />
                          <span>Care Gap / Anomaly: {ev.anomalyReason}</span>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 2. Evidence-Based RCA Workbench */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  2. Evidence-Based RCA &amp; 5-Whys Workbench
                </h2>
                <p className="text-xs text-slate-500">
                  Identify Human, System, Environment, and Communication factors cited to timeline evidence.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setShowRcaForm((v) => !v)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Factor</span>
                </button>
                <button
                  type="button"
                  onClick={handleAiRca}
                  disabled={busyAction !== null}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {busyAction === "ai-rca" ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <GitBranch className="w-3.5 h-3.5" />
                  )}
                  <span>AI Suggest Root Causes</span>
                </button>
              </div>
            </div>

            {showRcaForm && (
              <form
                onSubmit={handleManualRca}
                className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <select
                    value={rcaFactor}
                    onChange={(e) => setRcaFactor(e.target.value)}
                    className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {FACTOR_TYPES.map((f) => (
                      <option key={f} value={f}>
                        {f} Factor
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={rcaEvidence}
                    onChange={(e) => setRcaEvidence(e.target.value)}
                    placeholder="Timeline citation (e.g., MAR @ 19:15)"
                    className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <textarea
                  required
                  rows={2}
                  value={rcaStatement}
                  onChange={(e) => setRcaStatement(e.target.value)}
                  placeholder="Root cause statement..."
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowRcaForm(false)}
                    className="px-3 py-1 text-xs text-slate-600"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busyAction === "manual-rca"}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white"
                  >
                    Save Root Cause
                  </button>
                </div>
              </form>
            )}

            {incident.rootCauses.length === 0 ? (
              <div className="py-6 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-lg">
                No root causes documented yet. Click <strong>AI Suggest Root Causes</strong> to analyze timeline anomalies.
              </div>
            ) : (
              <div className="space-y-3">
                {incident.rootCauses.map((rc) => {
                  let whys: string[] = [];
                  if (rc.fiveWhys) {
                    try {
                      const parsed = JSON.parse(rc.fiveWhys);
                      if (Array.isArray(parsed)) whys = parsed;
                    } catch {
                      whys = [];
                    }
                  }
                  return (
                    <div
                      key={rc.id}
                      className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/50 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                          {rc.factorType} Factor
                        </span>
                        {rc.evidenceLink && (
                          <span className="text-[11px] font-mono text-slate-600 bg-white px-2 py-0.5 rounded border border-slate-200">
                            Evidence: {rc.evidenceLink}
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-medium text-slate-900">
                        {rc.statement}
                      </p>
                      {whys.length > 0 && (
                        <div className="pl-3 border-l-2 border-indigo-200 space-y-1 pt-1">
                          {whys.map((w, i) => (
                            <div key={i} className="text-xs text-slate-600">
                              <span className="font-semibold text-indigo-700 mr-1">
                                {i + 1}.
                              </span>
                              {w}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right 5 cols: Smart CAPA + Verification Gate */}
        <div className="lg:col-span-5 space-y-6">
          {/* 3. Smart CAPA Generator & Tracker */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  3. Smart CAPA Workbench
                </h2>
                <p className="text-xs text-slate-500">
                  Prioritize Strong system forcing functions over Weak training.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowCapaForm((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
                <button
                  type="button"
                  onClick={handleAiCapa}
                  disabled={busyAction !== null}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {busyAction === "ai-capa" ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>AI Smart CAPAs</span>
                </button>
              </div>
            </div>

            {showCapaForm && (
              <form
                onSubmit={handleManualCapa}
                className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2.5"
              >
                <textarea
                  required
                  rows={2}
                  value={capaDesc}
                  onChange={(e) => setCapaDesc(e.target.value)}
                  placeholder="Corrective/Preventive Action description..."
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={capaStrength}
                    onChange={(e) => setCapaStrength(e.target.value)}
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    {CAPA_STRENGTHS.map((s) => (
                      <option key={s} value={s}>
                        {s} Strength
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={capaType}
                    onChange={(e) => setCapaType(e.target.value)}
                    placeholder="Type (e.g., EHR Hard Stop)"
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    value={capaOwner}
                    onChange={(e) => setCapaOwner(e.target.value)}
                    placeholder="Owner Name"
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  />
                  <input
                    type="date"
                    required
                    value={capaDue}
                    onChange={(e) => setCapaDue(e.target.value)}
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <input
                  type="text"
                  value={capaMetric}
                  onChange={(e) => setCapaMetric(e.target.value)}
                  placeholder="Target Effectiveness Metric (e.g., 0 recurrences in 30d)"
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCapaForm(false)}
                    className="px-3 py-1 text-xs text-slate-600"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busyAction === "manual-capa"}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white"
                  >
                    Create CAPA
                  </button>
                </div>
              </form>
            )}

            {incident.capaActions.length === 0 ? (
              <div className="py-6 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-lg">
                No CAPAs assigned yet. Use <strong>AI Smart CAPAs</strong> to generate system-level controls.
              </div>
            ) : (
              <div className="space-y-3">
                {incident.capaActions.map((c) => (
                  <div
                    key={c.id}
                    className={`p-3.5 rounded-lg border space-y-2.5 ${
                      c.verifiedClosed
                        ? "bg-emerald-50/40 border-emerald-200"
                        : "bg-slate-50/60 border-slate-200"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <StrengthBadge strength={c.strengthLevel} />
                      <select
                        value={c.status}
                        disabled={c.verifiedClosed || busyAction === `capa-${c.id}`}
                        onChange={(e) =>
                          handleUpdateCapa(c.id, { status: e.target.value })
                        }
                        className="text-xs font-medium px-2 py-1 rounded border border-slate-300 bg-white disabled:opacity-60"
                      >
                        {CAPA_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>

                    <p className="text-xs font-medium text-slate-900 leading-relaxed">
                      {c.description}
                    </p>

                    <div className="text-[11px] text-slate-500 flex flex-wrap gap-x-3 gap-y-1">
                      <span>Owner: {c.ownerName}</span>
                      <span>Due: {new Date(c.dueDate).toLocaleDateString()}</span>
                    </div>

                    {c.effectivenessMetric && (
                      <div className="text-[11px] text-indigo-800 bg-indigo-50/70 px-2.5 py-1 rounded border border-indigo-100">
                        <strong>Target Metric:</strong> {c.effectivenessMetric}
                      </div>
                    )}

                    {/* Effectiveness Evidence & Verification */}
                    <div className="pt-2 border-t border-slate-200/80 space-y-2">
                      <label className="block text-[11px] font-semibold text-slate-700">
                        Effectiveness Evidence (Required for Verification Gate)
                      </label>
                      <textarea
                        rows={2}
                        disabled={c.verifiedClosed}
                        value={evidenceDrafts[c.id] ?? ""}
                        onChange={(e) =>
                          setEvidenceDrafts((prev) => ({
                            ...prev,
                            [c.id]: e.target.value,
                          }))
                        }
                        placeholder="e.g., 30-day audit shows 0 BCMA overrides across 412 administrations..."
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
                      />
                      {!c.verifiedClosed ? (
                        <button
                          type="button"
                          disabled={busyAction === `capa-${c.id}`}
                          onClick={() =>
                            handleUpdateCapa(c.id, {
                              effectivenessEvidence: evidenceDrafts[c.id] ?? "",
                              verifiedClosed: true,
                            })
                          }
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          <ClipboardCheck className="w-3.5 h-3.5" />
                          <span>Verify CAPA Effectiveness</span>
                        </button>
                      ) : (
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>
                            Verified on{" "}
                            {c.verifiedAt
                              ? new Date(c.verifiedAt).toLocaleDateString()
                              : "record"}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 4. Closed-Loop Verification Gate */}
          <section
            className={`border rounded-xl p-5 shadow-sm space-y-4 ${
              incident.status === "Verified Closed"
                ? "bg-emerald-50/60 border-emerald-300"
                : "bg-white border-slate-200"
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {incident.status === "Verified Closed" ? (
                  <Unlock className="w-5 h-5 text-emerald-600" />
                ) : (
                  <Lock className="w-5 h-5 text-indigo-600" />
                )}
                <h2 className="text-base font-bold text-slate-900">
                  4. Closed-Loop Verification Gate
                </h2>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Incidents cannot be closed merely by marking tasks &ldquo;Done.&rdquo; All CAPAs must have verified measurable <strong>Effectiveness Evidence</strong> before transitioning to <strong>Verified Closed</strong>.
            </p>

            <ul className="space-y-2 text-xs">
              <li className="flex items-center gap-2">
                <CheckCircle2
                  className={`w-4 h-4 ${
                    incident.emrPulled ? "text-emerald-600" : "text-slate-300"
                  }`}
                />
                <span className={incident.emrPulled ? "text-slate-800" : "text-slate-400"}>
                  EMR Evidence Aggregated
                </span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2
                  className={`w-4 h-4 ${
                    incident.timelineEvents.length > 0
                      ? "text-emerald-600"
                      : "text-slate-300"
                  }`}
                />
                <span
                  className={
                    incident.timelineEvents.length > 0
                      ? "text-slate-800"
                      : "text-slate-400"
                  }
                >
                  Chronological Timeline Reconstructed
                </span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2
                  className={`w-4 h-4 ${
                    incident.rootCauses.length > 0
                      ? "text-emerald-600"
                      : "text-slate-300"
                  }`}
                />
                <span
                  className={
                    incident.rootCauses.length > 0 ? "text-slate-800" : "text-slate-400"
                  }
                >
                  Evidence-Backed Root Cause(s) Documented
                </span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2
                  className={`w-4 h-4 ${
                    allCapasVerified ? "text-emerald-600" : "text-slate-300"
                  }`}
                />
                <span className={allCapasVerified ? "text-slate-800" : "text-slate-400"}>
                  All CAPAs Verified with Effectiveness Evidence
                </span>
              </li>
            </ul>

            {incident.status !== "Verified Closed" ? (
              <button
                type="button"
                disabled={busyAction === "close-gate"}
                onClick={handleVerifyCloseIncident}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50 transition-colors"
              >
                {busyAction === "close-gate" ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ShieldCheck className="w-4 h-4" />
                )}
                <span>Mark Incident Verified Closed</span>
              </button>
            ) : (
              <div className="p-3 rounded-lg bg-emerald-100/80 border border-emerald-300 text-emerald-900 text-xs font-semibold flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>
                  Closed-Loop Verified: Risk reduction evidenced and locked.
                </span>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
