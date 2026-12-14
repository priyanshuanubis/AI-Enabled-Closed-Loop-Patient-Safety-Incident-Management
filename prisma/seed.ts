import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding SafeLoop AI database...");

  // Clear existing data idempotently
  await prisma.capaAction.deleteMany();
  await prisma.rootCause.deleteMany();
  await prisma.timelineEvent.deleteMany();
  await prisma.incident.deleteMany();

  const now = new Date("2026-12-14T09:00:00Z");
  const daysAgo = (d: number, hourOffset = 0) =>
    new Date(now.getTime() - d * 86400000 + hourOffset * 3600000);
  const daysFromNow = (d: number) => new Date(now.getTime() + d * 86400000);

  // 1. Recurring Medication Incident #1 (Historical - Weak CAPA failed to prevent recurrence)
  await prisma.incident.create({
    data: {
      title: "High-Alert Insulin 10x Dose Override on 4B Med-Surg",
      narrative:
        "During evening med pass, nurse administered 50 units of regular insulin instead of 5 units ordered. Barcode scanner flagged dose mismatch, but alert was overridden during high-census shift change.",
      category: "Medication Error",
      severity: "Moderate Harm",
      status: "Verified Closed",
      occurredAt: daysAgo(45, 2),
      patientRef: "PT-88412",
      department: "4B Medical-Surgical",
      emrPulled: true,
      recurrenceClusterId: "CLUSTER-MED-OVERRIDE",
      recurrenceNotes:
        "Clustered with repeat high-alert medication override events; prior training-only CAPA proved insufficient.",
      timelineEvents: {
        create: [
          {
            timestamp: daysAgo(45, 0.5),
            sourceSystem: "EHR Orders",
            description: "Order placed: Regular Insulin 5 units SubQ QAC.",
            isAnomaly: false,
          },
          {
            timestamp: daysAgo(45, 1.5),
            sourceSystem: "Staffing Roster",
            description:
              "4B unit at 105% capacity; 1:6 nurse-to-patient ratio during 19:00 shift handoff.",
            isAnomaly: true,
            anomalyReason: "Unsafe staffing ratio during peak medication administration window.",
          },
          {
            timestamp: daysAgo(45, 1.9),
            sourceSystem: "MAR",
            description:
              "BCMA soft-stop warning triggered: 'Scanned 50 units vial vs 5 units ordered'. Nurse selected 'Override - Clinical Judgment'.",
            isAnomaly: true,
            anomalyReason: "Soft-stop allowed 10x overdose override without secondary pharmacist/RN verification.",
          },
          {
            timestamp: daysAgo(45, 3.0),
            sourceSystem: "Lab System",
            description: "Point-of-care glucose dropped to 42 mg/dL; D50W rescue protocol initiated.",
            isAnomaly: true,
            anomalyReason: "Delayed hypoglycemia detection 65 minutes post-administration.",
          },
        ],
      },
      rootCauses: {
        create: [
          {
            factorType: "System",
            statement:
              "BCMA system permitted single-click override of >3x high-alert insulin dose discrepancies without a hard stop or independent double-check.",
            fiveWhys: JSON.stringify([
              "Why did the patient receive 50 units? Nurse drew up full vial concentration.",
              "Why did BCMA not stop it? BCMA only displayed a dismissible soft-stop.",
              "Why was the soft-stop dismissed? High alert fatigue and 1:6 shift-change workload.",
              "Why was a 10x discrepancy allowed to be overridden? EHR lacked a hard-stop forcing function for high-alert dose ratios >2x.",
              "Root Cause: Absence of EHR hard-stop & mandatory dual-signoff for high-alert medication dose variance.",
            ]),
            evidenceLink: "MAR Event @ T+1.9h (BCMA soft-stop override)",
          },
        ],
      },
      capaActions: {
        create: [
          {
            description:
              "Conduct mandatory 15-minute nursing huddle retraining on insulin pen/vial verification.",
            strengthLevel: "Weak",
            actionType: "Training",
            ownerName: "Elena Vance, RN (Unit Educator)",
            dueDate: daysAgo(35),
            status: "Verified",
            effectivenessMetric: "100% staff attendance sheet signed",
            effectivenessEvidence: "42/42 nurses signed huddle attendance log.",
            verifiedClosed: true,
            verifiedAt: daysAgo(32),
          },
        ],
      },
    },
  });

  // 2. Recurring Medication Incident #2 (Recent - Linked to Incident #1, demonstrating prior Weak CAPA failure!)
  await prisma.incident.create({
    data: {
      title: "Repeat High-Alert Medication Override: Heparin Bolus 5x Dose",
      narrative:
        "Patient on 3A Telemetry received 25,000 units IV heparin bolus instead of 5,000 units due to BCMA dose-mismatch soft-stop override during shift change. Mirrors prior insulin override pattern.",
      category: "Medication Error",
      severity: "Severe Harm",
      status: "RCA In Progress",
      occurredAt: daysAgo(4, 1),
      patientRef: "PT-91044",
      department: "3A Cardiac Telemetry",
      emrPulled: true,
      recurrenceClusterId: "CLUSTER-MED-OVERRIDE",
      recurrenceNotes:
        "RECURRING RISK: Matches 'High-Alert Insulin 10x Dose Override' (45 days ago). Prior CAPA ('Staff Huddle Retraining', Weak) failed to prevent recurrence.",
      timelineEvents: {
        create: [
          {
            timestamp: daysAgo(4, 0),
            sourceSystem: "EHR Orders",
            description: "STAT Heparin 5,000 units IV bolus ordered for acute NSTEMI protocol.",
            isAnomaly: false,
          },
          {
            timestamp: daysAgo(4, 0.4),
            sourceSystem: "Staffing Roster",
            description: "3A Telemetry float nurse covering 2 acute admissions simultaneously.",
            isAnomaly: true,
            anomalyReason: "Float nurse unfamiliar with 3A Pyxis multi-dose heparin pocket layout.",
          },
          {
            timestamp: daysAgo(4, 0.8),
            sourceSystem: "MAR",
            description:
              "BCMA flagged 25,000-unit vial scan against 5,000-unit order; soft-stop bypassed in 2 seconds.",
            isAnomaly: true,
            anomalyReason: "Alert fatigue + soft-stop design allowed 5x high-alert overdose.",
          },
          {
            timestamp: daysAgo(4, 2.5),
            sourceSystem: "Lab System",
            description: "aPTT critical >180 sec; protamine sulfate reversal administered.",
            isAnomaly: true,
            anomalyReason: "Critical coagulopathy requiring emergency reversal.",
          },
        ],
      },
      rootCauses: {
        create: [
          {
            factorType: "System",
            statement:
              "Dismissible BCMA soft-stops for high-alert medications fail under cognitive load; previous training-only CAPA did not alter system design.",
            fiveWhys: JSON.stringify([
              "Why was 25,000 units infused? 25,000-unit vial was pulled from adjacent Pyxis bin.",
              "Why wasn't the wrong vial caught by BCMA? Soft-stop warning was bypassed in 2 seconds.",
              "Why did the prior insulin CAPA not prevent this? Training relies on human vigilance, not system barriers.",
              "Why are 25,000-unit vials stocked in floor Pyxis? Legacy formulary configuration.",
              "Root Cause: Lack of EHR hard-stop forcing function + floor stocking of concentrated multi-dose high-alert vials.",
            ]),
            evidenceLink: "MAR Event @ T+0.8h (BCMA soft-stop bypassed)",
          },
        ],
      },
      capaActions: {
        create: [
          {
            description:
              "Implement EHR Hard Stop requiring dual-RN + clinical pharmacist verification for any high-alert medication dose variance >2x, and remove 25,000-unit vials from floor Pyxis.",
            strengthLevel: "Strong",
            actionType: "EHR Hard Stop",
            ownerName: "Dr. Marcus Chen (CMIO) & Pharmacy Dir.",
            dueDate: daysFromNow(7),
            status: "In Progress",
            effectivenessMetric: "0 high-alert BCMA overrides & 100% Pyxis audit compliance over 30 days",
            verifiedClosed: false,
          },
        ],
      },
    },
  });

  // 3. Fall Incident (CAPA Active - Ready for Verification Demo)
  await prisma.incident.create({
    data: {
      title: "Unwitnessed Nocturnal Fall with Hip Contusion in 5C Geriatrics",
      narrative:
        "82-year-old post-op patient fell attempting to reach bathroom at 02:30. Bed exit alarm was muted by night shift due to false-positive triggers.",
      category: "Fall",
      severity: "Moderate Harm",
      status: "CAPA Active",
      occurredAt: daysAgo(12, 2),
      patientRef: "PT-77301",
      department: "5C Geriatrics",
      emrPulled: true,
      timelineEvents: {
        create: [
          {
            timestamp: daysAgo(12, 0),
            sourceSystem: "Nursing Notes",
            description: "Morse Fall Scale scored 65 (High Risk); diuretic administered at 21:00.",
            isAnomaly: true,
            anomalyReason: "Late-evening loop diuretic increased nocturnal toileting urgency.",
          },
          {
            timestamp: daysAgo(12, 1.5),
            sourceSystem: "Device",
            description: "Bed exit alarm silenced at nursing station after 4 false alerts.",
            isAnomaly: true,
            anomalyReason: "Safety alarm disabled without bedside reassessment.",
          },
          {
            timestamp: daysAgo(12, 2.5),
            sourceSystem: "Incident Report",
            description: "Patient found on floor near bathroom; CT negative for fracture, hip contusion noted.",
            isAnomaly: false,
          },
        ],
      },
      rootCauses: {
        create: [
          {
            factorType: "Environment",
            statement:
              "Bed alarm desensitization caused by uncalibrated weight sensors led staff to mute alarms; evening diuretic timing compounded fall risk.",
            evidenceLink: "Device Log @ T+1.5h & Nursing Notes @ T+0h",
          },
        ],
      },
      capaActions: {
        create: [
          {
            description:
              "Configure EHR default diuretic administration window to <=16:00 unless STAT, and deploy auto-resetting bed-alarm mute (max 3 min).",
            strengthLevel: "Strong",
            actionType: "Forcing Function",
            ownerName: "Sarah Jenkins, RN (5C Manager)",
            dueDate: daysAgo(2), // Overdue! Great for executive dashboard
            status: "Implemented",
            effectivenessMetric: "30-day nocturnal fall rate reduction >= 40% on 5C",
            verifiedClosed: false,
          },
        ],
      },
    },
  });

  // 4. Handoff Failure (Verified Closed with Strong CAPA & Effectiveness Evidence)
  await prisma.incident.create({
    data: {
      title: "Missed Critical Troponin Escalation During ED-to-ICU Handoff",
      narrative:
        "Rising troponin-I result (0.84 -> 2.10 ng/mL) was resulted 10 minutes before ED-to-ICU transport. Verbal handoff omitted pending lab, delaying cardiology consult by 2.5 hours.",
      category: "Handoff Failure",
      severity: "Moderate Harm",
      status: "Verified Closed",
      occurredAt: daysAgo(38, 4),
      patientRef: "PT-64219",
      department: "ED / Medical ICU",
      emrPulled: true,
      timelineEvents: {
        create: [
          {
            timestamp: daysAgo(38, 0),
            sourceSystem: "Lab System",
            description: "Critical Troponin-I 2.10 ng/mL resulted in LIS.",
            isAnomaly: true,
            anomalyReason: "Resulted during active bed transfer window.",
          },
          {
            timestamp: daysAgo(38, 0.2),
            sourceSystem: "Nursing Notes",
            description: "Unstructured verbal handoff completed in hallway; pending labs not reviewed.",
            isAnomaly: true,
            anomalyReason: "No structured I-PASS checklist used.",
          },
          {
            timestamp: daysAgo(38, 2.7),
            sourceSystem: "EHR Orders",
            description: "ICU resident discovered elevated troponin during morning rounding; STAT cardiology paged.",
            isAnomaly: true,
            anomalyReason: "2.5-hour delay in ACS intervention.",
          },
        ],
      },
      rootCauses: {
        create: [
          {
            factorType: "Communication",
            statement:
              "Absence of mandatory EHR-integrated I-PASS handoff tool with automated pending-lab pull at transfer.",
            evidenceLink: "Lab System @ T+0h & Nursing Notes @ T+0.2h",
          },
        ],
      },
      capaActions: {
        create: [
          {
            description:
              "Deploy EHR Transfer Hard-Stop requiring signed I-PASS widget that auto-imports all labs resulted within 4 hours.",
            strengthLevel: "Strong",
            actionType: "EHR Hard Stop",
            ownerName: "Dr. Priya Nair (ED Safety Lead)",
            dueDate: daysAgo(15),
            status: "Verified",
            effectivenessMetric: "98% I-PASS completion & 0 missed critical lab handoffs over 30 days",
            effectivenessEvidence:
              "30-day post-deployment audit: 412/418 transfers (98.6%) completed EHR I-PASS; 0 critical lab escalation delays.",
            verifiedClosed: true,
            verifiedAt: daysAgo(5),
          },
        ],
      },
    },
  });

  // 5. Surgical Incident (Timeline Ready)
  await prisma.incident.create({
    data: {
      title: "Retained Surgical Sponge Count Discrepancy in OR-4",
      narrative:
        "Closing count showed 1 missing lap sponge after emergency laparotomy. Intraoperative X-ray located sponge prior to skin closure; no patient harm (Near Miss caught by X-ray).",
      category: "Surgical",
      severity: "Near Miss",
      status: "Timeline Ready",
      occurredAt: daysAgo(2, 5),
      patientRef: "PT-92811",
      department: "Main OR - Suite 4",
      emrPulled: true,
      timelineEvents: {
        create: [
          {
            timestamp: daysAgo(2, 0),
            sourceSystem: "Nursing Notes",
            description: "Emergency case started; scrub tech relieved mid-case during massive transfusion.",
            isAnomaly: true,
            anomalyReason: "Mid-procedure staff relief without formal interim sponge count.",
          },
          {
            timestamp: daysAgo(2, 1.5),
            sourceSystem: "Incident Report",
            description: "Initial closing count off by 1; mandatory X-ray protocol triggered and sponge retrieved.",
            isAnomaly: false,
          },
        ],
      },
    },
  });

  // 6. Device Incident (EMR Aggregated)
  await prisma.incident.create({
    data: {
      title: "Infusion Pump Free-Flow Alarm Failure on NICU Isolette 3",
      narrative:
        "Smart infusion pump tubing clamp failed to engage during syringe swap, triggering brief bolus of maintenance D10W. Nurse caught within 15 seconds.",
      category: "Device",
      severity: "Near Miss",
      status: "EMR Aggregated",
      occurredAt: daysAgo(1, 3),
      patientRef: "PT-93105",
      department: "NICU",
      emrPulled: true,
      timelineEvents: {
        create: [
          {
            timestamp: daysAgo(1, 0),
            sourceSystem: "Device",
            description: "Pump serial #INF-4402 passed PM 6 months ago; latch wear noted in biomed log.",
            isAnomaly: true,
            anomalyReason: "Recurring mechanical latch wear on 2021 pump batch.",
          },
          {
            timestamp: daysAgo(1, 0.2),
            sourceSystem: "MAR",
            description: "D10W infusion rate spiked briefly during cassette reload; corrected in 15s.",
            isAnomaly: false,
          },
        ],
      },
    },
  });

  // 7. Medication Error (Intake - Freshly Submitted)
  await prisma.incident.create({
    data: {
      title: "Penicillin Allergy Cross-Reactivity Order Not Flagged in Outpatient Clinic",
      narrative:
        "Patient with documented anaphylactic penicillin allergy was prescribed amoxicillin-clavulanate; pharmacist caught discrepancy prior to dispensing.",
      category: "Medication Error",
      severity: "Near Miss",
      status: "Intake",
      occurredAt: daysAgo(0, -3),
      patientRef: "PT-94012",
      department: "Ambulatory Urgent Care",
      emrPulled: false,
    },
  });

  // 8. Handoff Failure (CAPA Active - Intermediate CAPA)
  await prisma.incident.create({
    data: {
      title: "Delayed Anticoagulation Restart Post-Endoscopy Due to Discharge Summary Gap",
      narrative:
        "Patient held apixaban for GI endoscopy; discharge instructions omitted restart date, resulting in 5-day gap and TIA readmission.",
      category: "Handoff Failure",
      severity: "Severe Harm",
      status: "CAPA Active",
      occurredAt: daysAgo(19, 1),
      patientRef: "PT-81509",
      department: "GI Endoscopy / 6A",
      emrPulled: true,
      timelineEvents: {
        create: [
          {
            timestamp: daysAgo(19, 0),
            sourceSystem: "EHR Orders",
            description: "Apixaban placed on temporary 48-hour hold for polypectomy.",
            isAnomaly: false,
          },
          {
            timestamp: daysAgo(19, 2),
            sourceSystem: "Nursing Notes",
            description: "Patient discharged home with generic 'resume home meds' text.",
            isAnomaly: true,
            anomalyReason: "No explicit restart date for held high-risk anticoagulant.",
          },
        ],
      },
      rootCauses: {
        create: [
          {
            factorType: "System",
            statement:
              "EHR discharge medication reconciliation does not automatically surface temporarily held anticoagulants.",
            evidenceLink: "EHR Orders @ T+0h & Nursing Notes @ T+2h",
          },
        ],
      },
      capaActions: {
        create: [
          {
            description:
              "Add mandatory 'Anticoagulation Hold/Restart' checklist field to GI discharge template.",
            strengthLevel: "Intermediate",
            actionType: "Standardization",
            ownerName: "Dr. Alan Brooks (GI Quality Chair)",
            dueDate: daysAgo(4), // Overdue
            status: "In Progress",
            effectivenessMetric: "95% discharge summaries specify exact restart date",
            verifiedClosed: false,
          },
        ],
      },
    },
  });

  console.log("Seeded 8 realistic hospital safety incidents.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
