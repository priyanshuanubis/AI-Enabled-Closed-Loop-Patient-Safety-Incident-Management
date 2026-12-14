import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { detectRecurrence } from "@/lib/ai-engine";
import {
  IncidentDetail,
  IncidentWorkbench,
} from "@/components/IncidentWorkbench";

export const dynamic = "force-dynamic";

export default async function IncidentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const incident = await prisma.incident.findUnique({
    where: { id },
    include: {
      timelineEvents: { orderBy: { timestamp: "asc" } },
      rootCauses: true,
      capaActions: { orderBy: { dueDate: "asc" } },
    },
  });

  if (!incident) {
    notFound();
  }

  const historical = await prisma.incident.findMany({
    where: { id: { not: id } },
    include: { capaActions: true },
  });

  const recurrenceMatches = detectRecurrence(incident, historical);

  const serialized: IncidentDetail = {
    id: incident.id,
    title: incident.title,
    narrative: incident.narrative,
    category: incident.category,
    severity: incident.severity,
    status: incident.status,
    occurredAt: incident.occurredAt.toISOString(),
    patientRef: incident.patientRef,
    department: incident.department,
    emrPulled: incident.emrPulled,
    recurrenceClusterId: incident.recurrenceClusterId,
    recurrenceNotes: incident.recurrenceNotes,
    timelineEvents: incident.timelineEvents.map((e) => ({
      id: e.id,
      timestamp: e.timestamp.toISOString(),
      sourceSystem: e.sourceSystem,
      description: e.description,
      isAnomaly: e.isAnomaly,
      anomalyReason: e.anomalyReason,
    })),
    rootCauses: incident.rootCauses.map((r) => ({
      id: r.id,
      factorType: r.factorType,
      statement: r.statement,
      fiveWhys: r.fiveWhys,
      evidenceLink: r.evidenceLink,
    })),
    capaActions: incident.capaActions.map((c) => ({
      id: c.id,
      rootCauseId: c.rootCauseId,
      description: c.description,
      strengthLevel: c.strengthLevel,
      actionType: c.actionType,
      ownerName: c.ownerName,
      dueDate: c.dueDate.toISOString(),
      status: c.status,
      effectivenessMetric: c.effectivenessMetric,
      effectivenessEvidence: c.effectivenessEvidence,
      verifiedClosed: c.verifiedClosed,
      verifiedAt: c.verifiedAt ? c.verifiedAt.toISOString() : null,
    })),
    recurrenceMatches,
  };

  return <IncidentWorkbench initialIncident={serialized} />;
}
