import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { DashboardCharts } from "@/components/DashboardCharts";
import { IncidentTable, IncidentRow } from "@/components/IncidentTable";
import { INCIDENT_CATEGORIES } from "@/lib/types";
import {
  AlertOctagon,
  BookOpen,
  CheckCircle2,
  Clock,
  PlusCircle,
  Repeat,
  ShieldAlert,
} from "lucide-react";

export const dynamic = "force-dynamic";

export default async function ExecutiveDashboardPage() {
  const incidents = await prisma.incident.findMany({
    orderBy: { occurredAt: "desc" },
    include: {
      capaActions: true,
      rootCauses: true,
    },
  });

  const now = new Date();
  const openRisks = incidents.filter((i) => i.status !== "Verified Closed").length;
  const verifiedClosed = incidents.filter((i) => i.status === "Verified Closed").length;
  const allCapas = incidents.flatMap((i) => i.capaActions);
  const overdueCapas = allCapas.filter(
    (c) => !c.verifiedClosed && new Date(c.dueDate) < now
  ).length;

  const recurringIncidents = incidents.filter((i) => Boolean(i.recurrenceClusterId));
  const uniqueClusters = new Set(
    recurringIncidents.map((i) => i.recurrenceClusterId).filter(Boolean)
  ).size;

  const strongCount = allCapas.filter((c) => c.strengthLevel === "Strong").length;
  const intermediateCount = allCapas.filter((c) => c.strengthLevel === "Intermediate").length;
  const weakCount = allCapas.filter((c) => c.strengthLevel === "Weak").length;

  const capaStrengthData = [
    { name: "Strong (Hard Stops / Forcing)", count: strongCount, color: "#10B981" },
    { name: "Intermediate (Standardization)", count: intermediateCount, color: "#4F46E5" },
    { name: "Weak (Training / Reminders)", count: weakCount, color: "#E11D48" },
  ];

  const categoryData = INCIDENT_CATEGORIES.map((cat) => {
    const inCat = incidents.filter((i) => i.category === cat);
    return {
      category: cat.replace(" Error", "").replace(" Failure", ""),
      total: inCat.length,
      recurring: inCat.filter((i) => Boolean(i.recurrenceClusterId)).length,
    };
  });

  const rows: IncidentRow[] = incidents.map((inc) => ({
    id: inc.id,
    title: inc.title,
    category: inc.category,
    severity: inc.severity,
    status: inc.status,
    occurredAt: inc.occurredAt.toISOString(),
    patientRef: inc.patientRef,
    department: inc.department,
    recurrenceClusterId: inc.recurrenceClusterId,
    overdueCapas: inc.capaActions.filter(
      (c) => !c.verifiedClosed && new Date(c.dueDate) < now
    ).length,
    totalCapas: inc.capaActions.length,
  }));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Executive Patient Safety Dashboard
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Real-time closed-loop oversight: open systemic risks, CAPA strength, recurrence clusters, and verified risk reduction.
          </p>
        </div>
        <Link
          href="/incidents/new"
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 shadow-sm transition-colors shrink-0"
        >
          <PlusCircle className="w-4 h-4" />
          <span>New Safety Incident</span>
        </Link>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Open Risks
            </span>
            <ShieldAlert className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900">{openRisks}</span>
            <span className="text-xs text-slate-500">of {incidents.length} total</span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Active investigations awaiting verification gate
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Overdue CAPAs
            </span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900">{overdueCapas}</span>
            <span className="text-xs text-amber-700 font-medium">
              {overdueCapas > 0 ? "Action required" : "On track"}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Past due date without effectiveness verification
          </p>
        </div>

        <div className="bg-white border border-rose-200 rounded-xl p-4 shadow-sm bg-rose-50/20">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-rose-700">
              Recurring Risk Clusters
            </span>
            <Repeat className="w-4 h-4 text-rose-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-rose-700">{uniqueClusters}</span>
            <span className="text-xs text-rose-600 font-medium">
              ({recurringIncidents.length} linked events)
            </span>
          </div>
          <p className="text-xs text-slate-600 mt-1">
            Systemic patterns flagged by AI Recurrence Detector
          </p>
        </div>

        <div className="bg-white border border-emerald-200 rounded-xl p-4 shadow-sm bg-emerald-50/20">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
              Verified Closed
            </span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-emerald-700">
              {verifiedClosed}
            </span>
            <span className="text-xs text-emerald-700 font-medium">
              ({incidents.length > 0 ? Math.round((verifiedClosed / incidents.length) * 100) : 0}% closed-loop)
            </span>
          </div>
          <p className="text-xs text-slate-600 mt-1">
            Backed by measurable effectiveness evidence
          </p>
        </div>
      </div>

      {/* Charts */}
      <DashboardCharts
        capaStrengthData={capaStrengthData}
        categoryData={categoryData}
      />

      {/* Organizational Learning Briefs */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
        <div className="flex items-center gap-2 mb-3">
          <BookOpen className="w-4 h-4 text-indigo-600" />
          <h2 className="text-sm font-semibold text-slate-900">
            Organizational Learning Briefs
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-3.5 rounded-lg bg-rose-50/70 border border-rose-200 flex gap-3">
            <AlertOctagon className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-bold text-rose-800 uppercase tracking-wide">
                Recurrence Alert: Weak CAPAs Fail Under Shift Load
              </div>
              <p className="text-xs text-rose-900 mt-1 leading-relaxed">
                High-alert medication override events (Insulin 10x &amp; Heparin 5x) recurred within 41 days because the initial CAPA relied solely on staff huddle retraining (Weak). Transitioning to EHR Hard-Stops &amp; Pyxis concentration removal is in progress.
              </p>
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-emerald-50/70 border border-emerald-200 flex gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-bold text-emerald-800 uppercase tracking-wide">
                Verified Win: ED-to-ICU I-PASS Transfer Hard-Stop
              </div>
              <p className="text-xs text-emerald-900 mt-1 leading-relaxed">
                Auto-importing pending lab results into a mandatory EHR transfer signoff achieved 98.6% compliance across 418 transfers with zero missed critical troponin escalations over 30 days.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Incident Pipeline Table */}
      <IncidentTable incidents={rows} />
    </div>
  );
}
