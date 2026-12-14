import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();

    const existing = await prisma.capaAction.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "CAPA action not found" }, { status: 404 });
    }

    const nextEvidence =
      body.effectivenessEvidence !== undefined
        ? String(body.effectivenessEvidence).trim()
        : existing.effectivenessEvidence ?? "";

    // Verification Gate: Cannot mark CAPA as verifiedClosed without Effectiveness Evidence!
    if (body.verifiedClosed === true && !nextEvidence) {
      return NextResponse.json(
        {
          error:
            "Verification Gate Blocked: Effectiveness Evidence (e.g., 30-day zero-recurrence metric or audit compliance %) is required before verifying closure.",
        },
        { status: 400 }
      );
    }

    const updated = await prisma.capaAction.update({
      where: { id },
      data: {
        ...(body.status ? { status: String(body.status) } : {}),
        ...(body.effectivenessMetric !== undefined
          ? { effectivenessMetric: String(body.effectivenessMetric).trim() }
          : {}),
        ...(body.effectivenessEvidence !== undefined
          ? { effectivenessEvidence: nextEvidence || null }
          : {}),
        ...(body.verifiedClosed !== undefined
          ? {
              verifiedClosed: Boolean(body.verifiedClosed),
              verifiedAt: body.verifiedClosed ? new Date() : null,
              status: body.verifiedClosed ? "Verified" : body.status ?? existing.status,
            }
          : {}),
      },
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error("PATCH /api/capas/[id] error:", error);
    return NextResponse.json({ error: "Failed to update CAPA action" }, { status: 500 });
  }
}
