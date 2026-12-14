import { TimelineEventDTO } from "./types";

interface IncidentContext {
  title: string;
  narrative: string;
  category: string;
  occurredAt: Date;
  patientRef: string;
  department: string;
}

function offsetMinutes(base: Date, minutes: number): Date {
  return new Date(base.getTime() + minutes * 60_000);
}

/**
 * Generates realistic simulated EMR records (MAR, Nursing Notes, Lab System,
 * Staffing Roster, EHR Orders, Device logs) anchored around the incident window.
 */
export function simulateEmrEvidence(incident: IncidentContext): TimelineEventDTO[] {
  const base = new Date(incident.occurredAt);
  const text = `${incident.title} ${incident.narrative}`.toLowerCase();
  const events: TimelineEventDTO[] = [];

  // Always include Staffing Roster context
  events.push({
    timestamp: offsetMinutes(base, -45),
    sourceSystem: "Staffing Roster",
    description: `${incident.department} shift roster: 1:5 RN-to-patient ratio; 1 float RN assigned during peak transition.`,
    isAnomaly: text.includes("shift") || text.includes("float") || text.includes("census") || text.includes("override"),
    anomalyReason:
      text.includes("shift") || text.includes("float") || text.includes("override")
        ? "Elevated cognitive load during shift handoff window."
        : null,
  });

  if (incident.category === "Medication Error") {
    const isAllergy = text.includes("allergy") || text.includes("penicillin") || text.includes("amoxicillin");
    const isHighAlert =
      text.includes("insulin") || text.includes("heparin") || text.includes("override") || text.includes("dose");

    events.push({
      timestamp: offsetMinutes(base, -65),
      sourceSystem: "EHR Orders",
      description: isAllergy
        ? `Outpatient/Unit order entered for ${incident.patientRef}; allergy alert banner suppressed in quick-order view.`
        : `Medication order placed for ${incident.patientRef} in ${incident.department}.`,
      isAnomaly: isAllergy,
      anomalyReason: isAllergy
        ? "Cross-reactivity CDS alert was non-blocking during order entry."
        : null,
    });

    events.push({
      timestamp: offsetMinutes(base, -15),
      sourceSystem: "MAR",
      description: isHighAlert
        ? `BCMA barcode scan triggered dose-variance soft-stop for ${incident.patientRef}; override selected without dual-RN signoff.`
        : `Pharmacy verification & MAR dispensing log recorded for ${incident.patientRef}.`,
      isAnomaly: isHighAlert,
      anomalyReason: isHighAlert
        ? "BCMA soft-stop bypassed without secondary verification."
        : null,
    });

    events.push({
      timestamp: offsetMinutes(base, 35),
      sourceSystem: "Lab System",
      description: isAllergy
        ? "Pharmacist intercepted order prior to administration; baseline vitals stable."
        : "Follow-up metabolic/coagulation panel drawn 35 min post-event for safety monitoring.",
      isAnomaly: !isAllergy && isHighAlert,
      anomalyReason:
        !isAllergy && isHighAlert
          ? "Delayed post-administration physiological monitoring."
          : null,
    });
  } else if (incident.category === "Fall") {
    events.push({
      timestamp: offsetMinutes(base, -120),
      sourceSystem: "Nursing Notes",
      description: `Morse Fall Risk assessment documented for ${incident.patientRef} (High Risk >= 45); evening PRN/diuretic administered.`,
      isAnomaly: true,
      anomalyReason: "High fall-risk patient received nocturia-inducing medication late in evening.",
    });
    events.push({
      timestamp: offsetMinutes(base, -25),
      sourceSystem: "Device",
      description: `Bed-exit sensor log: 3 false-positive alerts triggered; alarm volume lowered/muted at central console.`,
      isAnomaly: true,
      anomalyReason: "Safety alarm silenced due to alert fatigue prior to fall.",
    });
  } else if (incident.category === "Handoff Failure") {
    events.push({
      timestamp: offsetMinutes(base, -30),
      sourceSystem: "Lab System",
      description: `Critical or pending diagnostic result posted in LIS for ${incident.patientRef} during unit transfer window.`,
      isAnomaly: true,
      anomalyReason: "Result posted during active transport; no closed-loop acknowledgement.",
    });
    events.push({
      timestamp: offsetMinutes(base, -10),
      sourceSystem: "Nursing Notes",
      description: `Verbal handoff documented between sending and receiving teams without structured EHR I-PASS signoff.`,
      isAnomaly: true,
      anomalyReason: "Unstructured verbal handoff omitted pending orders/labs.",
    });
  } else if (incident.category === "Surgical") {
    events.push({
      timestamp: offsetMinutes(base, -75),
      sourceSystem: "EHR Orders",
      description: `Pre-op timeout and baseline surgical count logged in ${incident.department}.`,
      isAnomaly: false,
    });
    events.push({
      timestamp: offsetMinutes(base, -20),
      sourceSystem: "Nursing Notes",
      description: `Mid-procedure scrub/circulator relief documented without formal interim count reconciliation.`,
      isAnomaly: true,
      anomalyReason: "Staff relief occurred without documented interim sponge/instrument count.",
    });
  } else {
    // Device
    events.push({
      timestamp: offsetMinutes(base, -90),
      sourceSystem: "Device",
      description: `Biomed telemetry log for ${incident.department}: device passed routine check 180 days ago; minor latch/sensor wear flagged.`,
      isAnomaly: true,
      anomalyReason: "Preventive maintenance flag not escalated to unit equipment pool.",
    });
    events.push({
      timestamp: offsetMinutes(base, -10),
      sourceSystem: "MAR",
      description: `Infusion/monitoring parameter change logged for ${incident.patientRef}.`,
      isAnomaly: false,
    });
  }

  // Always include the core Incident Report anchor event
  events.push({
    timestamp: base,
    sourceSystem: "Incident Report",
    description: `Safety event reported: ${incident.title}`,
    isAnomaly: false,
  });

  return events.sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );
}
