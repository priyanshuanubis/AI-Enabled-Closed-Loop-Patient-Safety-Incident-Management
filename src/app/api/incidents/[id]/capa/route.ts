import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { generateSmartCapas } from "@/lib/ai-engine";
import { getStageIndex } from "@/lib/types";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();

    const incident = await prisma.incident.findUnique({
      where: { id },
      include: { rootCauses: true },
    });

    if (!incident) {
      return NextResponse.json({ error: "Incident not found" }, { status: 404 });
    }

    if (body.mode === "ai") {
      const suggestions = await generateSmartCapas(incident, incident.rootCauses);
      await prisma.capaAction.createMany({
        data: suggestions.map((c) => ({
          incidentId: incident.id,
          rootCauseId: c.rootCauseId ?? null,
          description: c.description,
          strengthLevel: c.strengthLevel,
          actionType: c.actionType ?? null,
          ownerName: c.ownerName,
          dueDate: new Date(c.dueDate),
          status: c.status,
          effectivenessMetric: c.effectivenessMetric ?? null,
          verifiedClosed: false,
        })),
      });
    } else {
      const {
        rootCauseId,
        description,
        strengthLevel,
        actionType,
        ownerName,
        dueDate,
        effectivenessMetric,
      } = body;

      if (!description || !strengthLevel || !ownerName || !dueDate) {
        return NextResponse.json(
          { error: "description, strengthLevel, ownerName, and dueDate are required" },
          { status: 400 }
        );
      }

      await prisma.capaAction.create({
        data: {
          incidentId: incident.id,
          rootCauseId: rootCauseId || null,
          description: String(description).trim(),
          strengthLevel: String(strengthLevel),
          actionType: actionType ? String(actionType) : null,
          ownerName: String(ownerName).trim(),
          dueDate: new Date(dueDate),
          status: "Planned",
          effectivenessMetric: effectivenessMetric ? String(effectivenessMetric).trim() : null,
          verifiedClosed: false,
        },
      });
    }

    const nextStatus =
      getStageIndex(incident.status) < getStageIndex("CAPA Active")
        ? "CAPA Active"
        : incident.status;

    const updated = await prisma.incident.update({
      where: { id },
      data: { status: nextStatus },
      include: {
        timelineEvents: { orderBy: { timestamp: "asc" } },
        rootCauses: true,
        capaActions: { orderBy: { dueDate: "asc" } },
      },
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error("POST /api/incidents/[id]/capa error:", error);
    return NextResponse.json({ error: "Failed to create CAPA" }, { status: 500 });
  }
}
