import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { reconstructTimeline } from "@/lib/ai-engine";
import { getStageIndex } from "@/lib/types";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const incident = await prisma.incident.findUnique({
      where: { id },
      include: { timelineEvents: { orderBy: { timestamp: "asc" } } },
    });

    if (!incident) {
      return NextResponse.json({ error: "Incident not found" }, { status: 404 });
    }

    const result = await reconstructTimeline(incident, incident.timelineEvents);

    // If the reconstructor added an Incident Report anchor event that wasn't in DB yet, persist it
    if (result.events.length > incident.timelineEvents.length) {
      const existingTimestamps = new Set(
        incident.timelineEvents.map((e) => `${e.sourceSystem}-${e.timestamp.toISOString()}`)
      );
      const toCreate = result.events.filter(
        (e) => !existingTimestamps.has(`${e.sourceSystem}-${new Date(e.timestamp).toISOString()}`)
      );
      if (toCreate.length > 0) {
        await prisma.timelineEvent.createMany({
          data: toCreate.map((ev) => ({
            incidentId: incident.id,
            timestamp: new Date(ev.timestamp),
            sourceSystem: ev.sourceSystem,
            description: ev.description,
            isAnomaly: ev.isAnomaly,
            anomalyReason: ev.anomalyReason ?? null,
          })),
        });
      }
    }

    const nextStatus =
      getStageIndex(incident.status) < getStageIndex("Timeline Ready")
        ? "Timeline Ready"
        : incident.status;

    const updated = await prisma.incident.update({
      where: { id },
      data: { status: nextStatus },
      include: {
        timelineEvents: { orderBy: { timestamp: "asc" } },
        rootCauses: true,
        capaActions: true,
      },
    });

    return NextResponse.json({
      incident: updated,
      synthesis: result.synthesis,
      engine: result.engine,
    });
  } catch (error) {
    console.error("POST /api/incidents/[id]/timeline error:", error);
    return NextResponse.json({ error: "Failed to reconstruct timeline" }, { status: 500 });
  }
}
