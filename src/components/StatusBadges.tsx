import React from "react";

export function SeverityBadge({ severity }: { severity: string }) {
  const styles: Record<string, string> = {
    Sentinel: "bg-rose-100 text-rose-800 border-rose-300",
    "Severe Harm": "bg-rose-50 text-rose-700 border-rose-200",
    "Moderate Harm": "bg-amber-50 text-amber-800 border-amber-200",
    "Minor Harm": "bg-sky-50 text-sky-700 border-sky-200",
    "Near Miss": "bg-slate-100 text-slate-700 border-slate-200",
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium border ${
        styles[severity] ?? "bg-slate-100 text-slate-700 border-slate-200"
      }`}
    >
      {severity}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const isClosed = status === "Verified Closed";
  const isCapa = status === "CAPA Active";
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
        isClosed
          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
          : isCapa
            ? "bg-indigo-50 text-indigo-700 border-indigo-200"
            : "bg-slate-100 text-slate-700 border-slate-200"
      }`}
    >
      {status}
    </span>
  );
}

export function StrengthBadge({ strength }: { strength: string }) {
  const styles: Record<string, string> = {
    Strong: "bg-emerald-50 text-emerald-700 border-emerald-200",
    Intermediate: "bg-amber-50 text-amber-700 border-amber-200",
    Weak: "bg-rose-50 text-rose-700 border-rose-200",
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold border ${
        styles[strength] ?? "bg-slate-100 text-slate-700 border-slate-200"
      }`}
    >
      {strength} Action
    </span>
  );
}
