import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { detectRecurrence } from "@/lib/ai-engine";

export async function GET() {
  try {
    const incidents = await prisma.incident.findMany({
      orderBy: { occurredAt: "desc" },
      include: {
        timelineEvents: { orderBy: { timestamp: "asc" } },
        rootCauses: true,
        capaActions: true,
      },
    });
    return NextResponse.json(incidents);
  } catch (error) {
    console.error("GET /api/incidents error:", error);
    return NextResponse.json({ error: "Failed to fetch incidents" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      title,
      narrative,
      category,
      severity,
      occurredAt,
      patientRef,
      department,
    } = body;

    if (!title || !narrative || !category || !severity) {
      return NextResponse.json(
        { error: "Missing required fields: title, narrative, category, severity" },
        { status: 400 }
      );
    }

    const occurredDate = occurredAt ? new Date(occurredAt) : new Date();

    const created = await prisma.incident.create({
      data: {
        title: String(title).trim(),
        narrative: String(narrative).trim(),
        category: String(category),
        severity: String(severity),
        status: "Intake",
        occurredAt: occurredDate,
        patientRef: patientRef ? String(patientRef).trim() : `PT-${Math.floor(10000 + Math.random() * 89999)}`,
        department: department ? String(department).trim() : "General Medical",
        emrPulled: false,
      },
    });

    // Run Recurrence Detection against historical incidents
    const historical = await prisma.incident.findMany({
      where: { id: { not: created.id } },
      include: { capaActions: true },
    });

    const matches = detectRecurrence(created, historical);
    let updated = created;

    if (matches.length > 0) {
      const top = matches[0];
      const clusterId =
        top.clusterId ??
        `CLUSTER-${created.category.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 6)}-${top.incidentId.slice(-4).toUpperCase()}`;

      // Ensure matched historical incident also shares the clusterId if it didn't have one
      if (!top.clusterId) {
        await prisma.incident.update({
          where: { id: top.incidentId },
          data: { recurrenceClusterId: clusterId },
        });
      }

      updated = await prisma.incident.update({
        where: { id: created.id },
        data: {
          recurrenceClusterId: clusterId,
          recurrenceNotes: `${top.assessment} (Similarity: ${Math.round(top.similarityScore * 100)}% with "${top.title}")`,
        },
      });
    }

    return NextResponse.json(
      { incident: updated, recurrenceMatches: matches },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/incidents error:", error);
    return NextResponse.json({ error: "Failed to create incident" }, { status: 500 });
  }
}
