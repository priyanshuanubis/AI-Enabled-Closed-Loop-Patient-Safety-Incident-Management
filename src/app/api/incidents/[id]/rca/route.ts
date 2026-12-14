import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { generateRcaSuggestions } from "@/lib/ai-engine";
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
      include: { timelineEvents: { orderBy: { timestamp: "asc" } } },
    });

    if (!incident) {
      return NextResponse.json({ error: "Incident not found" }, { status: 404 });
    }

    if (body.mode === "ai") {
      const suggestions = await generateRcaSuggestions(incident, incident.timelineEvents);
      await prisma.rootCause.createMany({
        data: suggestions.map((s) => ({
          incidentId: incident.id,
          factorType: s.factorType,
          statement: s.statement,
          fiveWhys: s.fiveWhys ?? null,
          evidenceLink: s.evidenceLink ?? null,
        })),
      });
    } else {
      const { factorType, statement, fiveWhys, evidenceLink } = body;
      if (!factorType || !statement) {
        return NextResponse.json(
          { error: "factorType and statement are required" },
          { status: 400 }
        );
      }
      await prisma.rootCause.create({
        data: {
          incidentId: incident.id,
          factorType: String(factorType),
          statement: String(statement).trim(),
          fiveWhys: fiveWhys ? (typeof fiveWhys === "string" ? fiveWhys : JSON.stringify(fiveWhys)) : null,
          evidenceLink: evidenceLink ? String(evidenceLink).trim() : null,
        },
      });
    }

    const nextStatus =
      getStageIndex(incident.status) < getStageIndex("RCA In Progress")
        ? "RCA In Progress"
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

    return NextResponse.json(updated);
  } catch (error) {
    console.error("POST /api/incidents/[id]/rca error:", error);
    return NextResponse.json({ error: "Failed to save RCA" }, { status: 500 });
  }
}
