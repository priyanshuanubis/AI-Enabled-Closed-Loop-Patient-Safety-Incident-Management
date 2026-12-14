export const CLOSED_LOOP_STAGES = [
  "Intake",
  "EMR Aggregated",
  "Timeline Ready",
  "RCA In Progress",
  "CAPA Active",
  "Verified Closed",
] as const;

export type ClosedLoopStage = (typeof CLOSED_LOOP_STAGES)[number];

export const INCIDENT_CATEGORIES = [
  "Medication Error",
  "Fall",
  "Handoff Failure",
  "Surgical",
  "Device",
] as const;

export const INCIDENT_SEVERITIES = [
  "Near Miss",
  "Minor Harm",
  "Moderate Harm",
  "Severe Harm",
  "Sentinel",
] as const;

export const FACTOR_TYPES = [
  "System",
  "Human",
  "Environment",
  "Communication",
] as const;

export const CAPA_STRENGTHS = ["Strong", "Intermediate", "Weak"] as const;

export const CAPA_STATUSES = [
  "Planned",
  "In Progress",
  "Implemented",
  "Verified",
] as const;

export interface TimelineEventDTO {
  id?: string;
  timestamp: string | Date;
  sourceSystem: string;
  description: string;
  isAnomaly: boolean;
  anomalyReason?: string | null;
}

export interface RootCauseDTO {
  id?: string;
  factorType: string;
  statement: string;
  fiveWhys?: string | null;
  evidenceLink?: string | null;
}

export interface CapaActionDTO {
  id?: string;
  rootCauseId?: string | null;
  description: string;
  strengthLevel: string;
  actionType?: string | null;
  ownerName: string;
  dueDate: string | Date;
  status: string;
  effectivenessMetric?: string | null;
  effectivenessEvidence?: string | null;
  verifiedClosed: boolean;
  verifiedAt?: string | Date | null;
}

export interface RecurrenceMatch {
  incidentId: string;
  title: string;
  category: string;
  severity: string;
  occurredAt: string;
  similarityScore: number;
  clusterId: string | null;
  priorCapas: {
    description: string;
    strengthLevel: string;
    status: string;
    verifiedClosed: boolean;
  }[];
  assessment: string;
}

export function getStageIndex(status: string): number {
  const idx = CLOSED_LOOP_STAGES.indexOf(status as ClosedLoopStage);
  return idx === -1 ? 0 : idx;
}
