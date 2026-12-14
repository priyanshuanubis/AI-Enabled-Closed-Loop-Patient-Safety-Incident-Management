import {
  CapaActionDTO,
  RecurrenceMatch,
  RootCauseDTO,
  TimelineEventDTO,
} from "./types";

interface IncidentInput {
  id: string;
  title: string;
  narrative: string;
  category: string;
  severity: string;
  occurredAt: Date | string;
  patientRef: string;
  department: string;
}

interface HistoricalIncidentInput extends IncidentInput {
  recurrenceClusterId: string | null;
  capaActions: {
    description: string;
    strengthLevel: string;
    status: string;
    verifiedClosed: boolean;
  }[];
}

/**
 * Optional LLM call (Gemini or OpenAI) if API key is configured in .env.
 * Returns null on missing key or error so deterministic fallback takes over seamlessly.
 */
async function tryExternalLLM(prompt: string): Promise<string | null> {
  const geminiKey = process.env.GEMINI_API_KEY;
  if (geminiKey) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${geminiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: "application/json" },
          }),
        }
      );
      if (res.ok) {
        const data = await res.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) return text;
      }
    } catch {
      // Fall through to deterministic engine
    }
  }

  const openaiKey = process.env.OPENAI_API_KEY;
  if (openaiKey) {
    try {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          messages: [{ role: "user", content: prompt }],
          response_format: { type: "json_object" },
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const text = data?.choices?.[0]?.message?.content;
        if (text) return text;
      }
    } catch {
      // Fall through to deterministic engine
    }
  }

  return null;
}

/**
 * Reconstructs & enriches a chronological timeline from incident narrative + EMR events,
 * highlighting care gaps, delays, and anomalies.
 */
export async function reconstructTimeline(
  incident: IncidentInput,
  existingEvents: TimelineEventDTO[]
): Promise<{
  events: TimelineEventDTO[];
  synthesis: string;
  engine: "llm" | "deterministic";
}> {
  const sorted = [...existingEvents].sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );

  // Ensure narrative event is represented if no Incident Report event exists
  const hasReport = sorted.some((e) => e.sourceSystem === "Incident Report");
  if (!hasReport) {
    sorted.push({
      timestamp: new Date(incident.occurredAt),
      sourceSystem: "Incident Report",
      description: `${incident.title} — ${incident.narrative.slice(0, 140)}`,
      isAnomaly: false,
      anomalyReason: null,
    });
    sorted.sort(
      (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
    );
  }

  // Try optional LLM synthesis
  const llmRaw = await tryExternalLLM(
    `You are a hospital patient safety investigator. Given this incident (${incident.category}, ${incident.severity}): "${incident.title}" - "${incident.narrative}", and ${sorted.length} timeline events, return JSON: {"synthesis": "2-sentence clinical timeline summary highlighting the primary care gap or anomaly."}`
  );

  if (llmRaw) {
    try {
      const parsed = JSON.parse(llmRaw);
      if (typeof parsed.synthesis === "string" && parsed.synthesis.trim()) {
        return { events: sorted, synthesis: parsed.synthesis, engine: "llm" };
      }
    } catch {
      // Fallback
    }
  }

  const anomalies = sorted.filter((e) => e.isAnomaly);
  const sources = Array.from(new Set(sorted.map((e) => e.sourceSystem))).join(", ");
  const synthesis =
    anomalies.length > 0
      ? `Reconstructed ${sorted.length} chronological events across ${sources}. Identified ${anomalies.length} systemic anomal${anomalies.length === 1 ? "y" : "ies"} centered on ${anomalies[0].sourceSystem} (${anomalies[0].anomalyReason ?? "workflow gap"}).`
      : `Reconstructed ${sorted.length} chronological events across ${sources}. No acute system anomalies flagged; manual clinical review recommended.`;

  return { events: sorted, synthesis, engine: "deterministic" };
}

/**
 * Generates evidence-backed Root Cause Analysis (5-Whys + Contributing Factors)
 * with explicit citations to timeline events.
 */
export async function generateRcaSuggestions(
  incident: IncidentInput,
  timelineEvents: TimelineEventDTO[]
): Promise<RootCauseDTO[]> {
  const anomalies = timelineEvents.filter((e) => e.isAnomaly);
  const primaryCite = anomalies[0]
    ? `${anomalies[0].sourceSystem} @ ${new Date(anomalies[0].timestamp).toISOString().slice(11, 16)} UTC`
    : timelineEvents[0]
      ? `${timelineEvents[0].sourceSystem} @ ${new Date(timelineEvents[0].timestamp).toISOString().slice(11, 16)} UTC`
      : "Incident Narrative";

  const secondaryCite = anomalies[1]
    ? `${anomalies[1].sourceSystem} @ ${new Date(anomalies[1].timestamp).toISOString().slice(11, 16)} UTC`
    : primaryCite;

  const llmRaw = await tryExternalLLM(
    `You are a Joint Commission RCA specialist. For incident "${incident.title}" (${incident.category}, ${incident.severity}): "${incident.narrative}", return JSON {"rootCauses": [{"factorType": "System"|"Human"|"Environment"|"Communication", "statement": "...", "fiveWhys": ["Why 1...", "Why 2...", "Why 3...", "Why 4...", "Root Cause: ..."], "evidenceLink": "${primaryCite}"}]}`
  );

  if (llmRaw) {
    try {
      const parsed = JSON.parse(llmRaw);
      if (Array.isArray(parsed.rootCauses) && parsed.rootCauses.length > 0) {
        return parsed.rootCauses.map((rc: Record<string, unknown>) => ({
          factorType: String(rc.factorType ?? "System"),
          statement: String(rc.statement ?? ""),
          fiveWhys: Array.isArray(rc.fiveWhys) ? JSON.stringify(rc.fiveWhys) : null,
          evidenceLink: String(rc.evidenceLink ?? primaryCite),
        }));
      }
    } catch {
      // Fallback
    }
  }

  // Rich deterministic clinical RCA rules by category
  const text = `${incident.title} ${incident.narrative}`.toLowerCase();

  if (incident.category === "Medication Error") {
    const isAllergy = text.includes("allergy") || text.includes("penicillin");
    return [
      {
        factorType: "System",
        statement: isAllergy
          ? "EHR order-entry clinical decision support (CDS) allowed non-blocking bypass of documented severe allergy cross-reactivity."
          : "BCMA/EHR permitted single-user soft-stop override on high-alert medication dose variance without forcing function or dual-signoff.",
        fiveWhys: JSON.stringify([
          isAllergy
            ? "Why was the contraindicated antibiotic ordered? Prescriber used quick-order preference list."
            : "Why was the incorrect dose administered? Barcode mismatch warning was overridden.",
          "Why did the EHR not prevent completion? Alert was configured as a dismissible soft-stop.",
          "Why was the soft-stop dismissed? Alert fatigue (>85% override rate) during high-volume shift.",
          "Why wasn't a hard stop enforced? Formulary safety rules lacked mandatory hard-stop thresholds.",
          "Root Cause: Absence of EHR hard-stop forcing function for high-alert/allergy contraindications.",
        ]),
        evidenceLink: primaryCite,
      },
      {
        factorType: "Communication",
        statement:
          "High-workload shift transition reduced opportunity for proactive pharmacist-prescriber-nurse verification.",
        fiveWhys: JSON.stringify([
          "Why wasn't the discrepancy caught earlier? Verbal verification did not occur before administration/order.",
          "Why did verification fail? Concurrent admissions and 1:5+ staffing ratio during shift change.",
          "Root Cause: Unbuffered cognitive load during peak medication pass window.",
        ]),
        evidenceLink: secondaryCite,
      },
    ];
  }

  if (incident.category === "Fall") {
    return [
      {
        factorType: "Environment",
        statement:
          "Bed-exit alarm fatigue from frequent false positives led staff to mute safety alerts, removing the passive fall barrier.",
        fiveWhys: JSON.stringify([
          "Why did the patient reach the floor undetected? Bed-exit alarm was muted.",
          "Why was the alarm muted? 3+ false alerts triggered in the preceding hour.",
          "Why were false alerts occurring? Weight sensor threshold was uncalibrated for restless post-op patients.",
          "Root Cause: Alarm desensitization + absence of auto-resetting alarm mute timer.",
        ]),
        evidenceLink: primaryCite,
      },
      {
        factorType: "System",
        statement:
          "Evening diuretic/sedative administration timing increased nocturnal toileting urgency without scheduled rounding.",
        evidenceLink: secondaryCite,
      },
    ];
  }

  if (incident.category === "Handoff Failure") {
    return [
      {
        factorType: "Communication",
        statement:
          "Unstructured verbal handoff omitted pending diagnostic/medication-hold items during care transition.",
        fiveWhys: JSON.stringify([
          "Why was the critical item missed? It was not communicated during transfer.",
          "Why was it omitted from verbal report? Result/status changed immediately before transport.",
          "Why didn't the receiving team see it? No standardized EHR transfer checklist auto-pulled pending items.",
          "Root Cause: Reliance on memory-based verbal handoff instead of EHR-integrated I-PASS forcing function.",
        ]),
        evidenceLink: primaryCite,
      },
    ];
  }

  if (incident.category === "Surgical") {
    return [
      {
        factorType: "System",
        statement:
          "Mid-procedure staff relief occurred without a mandatory hard-stop interim surgical count reconciliation.",
        fiveWhys: JSON.stringify([
          "Why was the closing sponge count off? Sponge was retained during mid-case relief.",
          "Why wasn't it caught at relief? No mandatory interim count pause was enforced in the EHR intraoperative flowsheet.",
          "Root Cause: Absence of a standardized relief-handoff count forcing function.",
        ]),
        evidenceLink: primaryCite,
      },
    ];
  }

  // Device
  return [
    {
      factorType: "System",
      statement:
        "Preventive maintenance wear flags were not linked to automated clinical-pool quarantine, allowing degraded hardware to remain in service.",
      fiveWhys: JSON.stringify([
        "Why did the device fail during care? Mechanical latch/sensor wear.",
        "Why was a worn device on the unit? Biomed flag was logged only in maintenance software, not clinical asset tracking.",
        "Root Cause: Disconnected biomed-to-clinical asset quarantine workflow.",
      ]),
      evidenceLink: primaryCite,
    },
  ];
}

/**
 * Recommends Strong system-level CAPAs (Forcing Functions, EHR Hard Stops, Standardization)
 * over Weak actions (Retraining, Policy Reminders), linked to Root Causes.
 */
export async function generateSmartCapas(
  incident: IncidentInput,
  rootCauses: (RootCauseDTO & { id?: string })[]
): Promise<CapaActionDTO[]> {
  const dueStrong = new Date(Date.now() + 14 * 86400000);
  const dueIntermediate = new Date(Date.now() + 10 * 86400000);
  const primaryRcId = rootCauses[0]?.id ?? null;

  if (incident.category === "Medication Error") {
    const isAllergy = `${incident.title} ${incident.narrative}`.toLowerCase().includes("allergy");
    return [
      {
        rootCauseId: primaryRcId,
        description: isAllergy
          ? "Configure EHR Hard-Stop requiring attending + clinical pharmacist override justification for any documented anaphylactic cross-reactivity order."
          : "Implement EHR/BCMA Hard-Stop forcing dual-RN + pharmacist verification for high-alert medication dose variances >2x, and remove concentrated multi-dose vials from floor Pyxis.",
        strengthLevel: "Strong",
        actionType: "EHR Hard Stop",
        ownerName: "CMIO & Director of Pharmacy",
        dueDate: dueStrong,
        status: "Planned",
        effectivenessMetric: "0 unverified high-alert overrides & 100% Pyxis audit compliance over 30 days",
        verifiedClosed: false,
      },
      {
        rootCauseId: rootCauses[1]?.id ?? primaryRcId,
        description:
          "Establish dedicated quiet-zone medication pass protocol and automated pharmacy real-time alert routing during shift change.",
        strengthLevel: "Intermediate",
        actionType: "Standardization",
        ownerName: `${incident.department} Nurse Manager`,
        dueDate: dueIntermediate,
        status: "Planned",
        effectivenessMetric: "30-day BCMA override rate reduced below 2%",
        verifiedClosed: false,
      },
    ];
  }

  if (incident.category === "Fall") {
    return [
      {
        rootCauseId: primaryRcId,
        description:
          "Deploy auto-resetting bed-exit alarm mute (max 3-minute silence) and EHR default diuretic scheduling <=16:00 unless STAT.",
        strengthLevel: "Strong",
        actionType: "Forcing Function",
        ownerName: `${incident.department} Nurse Manager & Biomed`,
        dueDate: dueStrong,
        status: "Planned",
        effectivenessMetric: "30-day nocturnal fall rate reduced >=40% & 0 prolonged alarm mutes",
        verifiedClosed: false,
      },
    ];
  }

  if (incident.category === "Handoff Failure") {
    return [
      {
        rootCauseId: primaryRcId,
        description:
          "Enforce EHR Transfer Hard-Stop requiring signed I-PASS handoff widget that auto-imports pending labs and held anticoagulants.",
        strengthLevel: "Strong",
        actionType: "EHR Hard Stop",
        ownerName: "Chief Quality Officer & Nursing Informatics",
        dueDate: dueStrong,
        status: "Planned",
        effectivenessMetric: ">=98% I-PASS completion & 0 missed critical handoff items over 30 days",
        verifiedClosed: false,
      },
    ];
  }

  if (incident.category === "Surgical") {
    return [
      {
        rootCauseId: primaryRcId,
        description:
          "Add mandatory EHR Intraoperative Relief Count Hard-Stop before scrub/circulator handoff can be signed.",
        strengthLevel: "Strong",
        actionType: "Forcing Function",
        ownerName: "Perioperative Services Director",
        dueDate: dueStrong,
        status: "Planned",
        effectivenessMetric: "100% documented relief counts & 0 retained-item discrepancies over 60 days",
        verifiedClosed: false,
      },
    ];
  }

  return [
    {
      rootCauseId: primaryRcId,
      description:
        "Integrate Biomed wear-flag alerts with RFID asset tracking to auto-quarantine flagged infusion pumps from clinical circulation.",
      strengthLevel: "Strong",
      actionType: "Forcing Function",
      ownerName: "Director of Clinical Engineering",
      dueDate: dueStrong,
      status: "Planned",
      effectivenessMetric: "0 flagged devices in active clinical use on 30-day spot audit",
      verifiedClosed: false,
    },
  ];
}

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "were", "was", "are",
  "into", "during", "patient", "unit", "nurse", "order", "prior", "after",
  "due", "not", "had", "has", "have", "been", "when", "without",
]);

function tokenize(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !STOP_WORDS.has(w))
  );
}

/**
 * Compares a target incident against historical incidents using keyword/semantic
 * token overlap + category boost, flagging recurring systemic risks and evaluating
 * whether prior CAPAs actually prevented recurrence.
 */
export function detectRecurrence(
  target: IncidentInput,
  historical: HistoricalIncidentInput[]
): RecurrenceMatch[] {
  const targetTokens = tokenize(`${target.title} ${target.narrative}`);
  const matches: RecurrenceMatch[] = [];

  for (const hist of historical) {
    if (hist.id === target.id) continue;

    const histTokens = tokenize(`${hist.title} ${hist.narrative}`);
    let intersection = 0;
    for (const t of targetTokens) {
      if (histTokens.has(t)) intersection++;
    }
    const union = new Set([...targetTokens, ...histTokens]).size;
    const jaccard = union === 0 ? 0 : intersection / union;
    const categoryBoost = hist.category === target.category ? 0.22 : 0;
    const score = Math.min(0.99, Number((jaccard * 1.4 + categoryBoost).toFixed(2)));

    if (score >= 0.32) {
      const hasOnlyWeakCapas =
        hist.capaActions.length > 0 &&
        hist.capaActions.every((c) => c.strengthLevel === "Weak");
      const hasNoCapas = hist.capaActions.length === 0;

      let assessment = "Moderate thematic similarity; monitor for systemic pattern.";
      if (hasOnlyWeakCapas) {
        assessment =
          "CRITICAL RECURRENCE: Prior incident relied solely on Weak CAPA (e.g., training/reminders), which failed to prevent this repeat event. Strong system-level forcing function required.";
      } else if (hasNoCapas) {
        assessment =
          "RECURRING RISK: Prior similar incident has no completed CAPA on record.";
      } else {
        assessment =
          "RECURRING PATTERN: Prior incident had Intermediate/Strong CAPA — audit compliance & effectiveness in this unit.";
      }

      matches.push({
        incidentId: hist.id,
        title: hist.title,
        category: hist.category,
        severity: hist.severity,
        occurredAt: new Date(hist.occurredAt).toISOString(),
        similarityScore: score,
        clusterId: hist.recurrenceClusterId,
        priorCapas: hist.capaActions.map((c) => ({
          description: c.description,
          strengthLevel: c.strengthLevel,
          status: c.status,
          verifiedClosed: c.verifiedClosed,
        })),
        assessment,
      });
    }
  }

  return matches.sort((a, b) => b.similarityScore - a.similarityScore).slice(0, 3);
}
