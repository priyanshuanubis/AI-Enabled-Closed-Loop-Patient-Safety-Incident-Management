import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { detectRecurrence } from "@/lib/ai-engine";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const incident = await prisma.incident.findUnique({
      where: { id },
      include: {
        timelineEvents: { orderBy: { timestamp: "asc" } },
        rootCauses: true,
        capaActions: { orderBy: { dueDate: "asc" } },
      },
    });

    if (!incident) {
      return NextResponse.json({ error: "Incident not found" }, { status: 404 });
    }

    const historical = await prisma.incident.findMany({
      where: { id: { not: id } },
      include: { capaActions: true },
    });

    const recurrenceMatches = detectRecurrence(incident, historical);

    return NextResponse.json({ ...incident, recurrenceMatches });
  } catch (error) {
    console.error("GET /api/incidents/[id] error:", error);
    return NextResponse.json({ error: "Failed to fetch incident" }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();

    const existing = await prisma.incident.findUnique({
      where: { id },
      include: { capaActions: true },
    });

    if (!existing) {
      return NextResponse.json({ error: "Incident not found" }, { status: 404 });
    }

    // Closed-Loop Verification Gate: prevent premature closure without effectiveness evidence
    if (body.status === "Verified Closed") {
      if (existing.capaActions.length === 0) {
        return NextResponse.json(
          {
            error:
              "Verification Gate Blocked: Cannot mark incident as Verified Closed without at least one CAPA action.",
          },
          { status: 400 }
        );
      }

      const unverified = existing.capaActions.filter(
        (c) => !c.verifiedClosed || !c.effectivenessEvidence?.trim()
      );
      if (unverified.length > 0) {
        return NextResponse.json(
          {
            error: `Verification Gate Blocked: ${unverified.length} CAPA action(s) lack verified effectiveness evidence. Submit measurable 30-day/audit evidence on each CAPA before closing.`,
          },
          { status: 400 }
        );
      }
    }

    const updated = await prisma.incident.update({
      where: { id },
      data: {
        ...(body.status ? { status: String(body.status) } : {}),
        ...(body.severity ? { severity: String(body.severity) } : {}),
        ...(body.recurrenceClusterId !== undefined
          ? { recurrenceClusterId: body.recurrenceClusterId }
          : {}),
        ...(body.recurrenceNotes !== undefined
          ? { recurrenceNotes: body.recurrenceNotes }
          : {}),
      },
      include: {
        timelineEvents: { orderBy: { timestamp: "asc" } },
        rootCauses: true,
        capaActions: { orderBy: { dueDate: "asc" } },
      },
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error("PATCH /api/incidents/[id] error:", error);
    return NextResponse.json({ error: "Failed to update incident" }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    await prisma.incident.delete({ where: { id } });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("DELETE /api/incidents/[id] error:", error);
    return NextResponse.json({ error: "Failed to delete incident" }, { status: 500 });
  }
}
