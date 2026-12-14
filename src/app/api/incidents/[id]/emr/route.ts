import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { simulateEmrEvidence } from "@/lib/emr-simulator";
import { getStageIndex } from "@/lib/types";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const incident = await prisma.incident.findUnique({
      where: { id },
      include: { timelineEvents: true },
    });

    if (!incident) {
      return NextResponse.json({ error: "Incident not found" }, { status: 404 });
    }

    if (!incident.emrPulled) {
      const simulated = simulateEmrEvidence({
        title: incident.title,
        narrative: incident.narrative,
        category: incident.category,
        occurredAt: incident.occurredAt,
        patientRef: incident.patientRef,
        department: incident.department,
      });

      await prisma.timelineEvent.createMany({
        data: simulated.map((ev) => ({
          incidentId: incident.id,
          timestamp: new Date(ev.timestamp),
          sourceSystem: ev.sourceSystem,
          description: ev.description,
          isAnomaly: ev.isAnomaly,
          anomalyReason: ev.anomalyReason ?? null,
        })),
      });
    }

    const nextStatus =
      getStageIndex(incident.status) < getStageIndex("EMR Aggregated")
        ? "EMR Aggregated"
        : incident.status;

    const updated = await prisma.incident.update({
      where: { id },
      data: { emrPulled: true, status: nextStatus },
      include: {
        timelineEvents: { orderBy: { timestamp: "asc" } },
        rootCauses: true,
        capaActions: true,
      },
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error("POST /api/incidents/[id]/emr error:", error);
    return NextResponse.json({ error: "Failed to pull EMR evidence" }, { status: 500 });
  }
}
