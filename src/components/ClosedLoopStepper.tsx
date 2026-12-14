"use client";

import { CLOSED_LOOP_STAGES, getStageIndex } from "@/lib/types";
import { Check, Lock } from "lucide-react";

interface ClosedLoopStepperProps {
  currentStatus: string;
}

export function ClosedLoopStepper({ currentStatus }: ClosedLoopStepperProps) {
  const currentIdx = getStageIndex(currentStatus);
  const isClosed = currentStatus === "Verified Closed";

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-sm">
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Closed-Loop Investigation Lifecycle
        </span>
        <span
          className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
            isClosed
              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
              : "bg-indigo-50 text-indigo-700 border border-indigo-200"
          }`}
        >
          Stage {currentIdx + 1} of {CLOSED_LOOP_STAGES.length}: {currentStatus}
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {CLOSED_LOOP_STAGES.map((stage, idx) => {
          const completed = isClosed ? true : idx < currentIdx;
          const active = !isClosed && idx === currentIdx;
          const isFinalGate = stage === "Verified Closed";

          return (
            <div
              key={stage}
              className={`relative flex items-center gap-2.5 p-2.5 rounded-lg border transition-colors ${
                completed
                  ? "bg-emerald-50/70 border-emerald-200 text-emerald-900"
                  : active
                    ? "bg-indigo-50 border-indigo-400 text-indigo-950 ring-1 ring-indigo-300"
                    : "bg-slate-50 border-slate-200 text-slate-500"
              }`}
            >
              <div
                className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                  completed
                    ? "bg-emerald-500 text-white"
                    : active
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-200 text-slate-600"
                }`}
              >
                {completed ? (
                  <Check className="w-3.5 h-3.5" />
                ) : isFinalGate ? (
                  <Lock className="w-3 h-3" />
                ) : (
                  idx + 1
                )}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold truncate">{stage}</div>
                <div className="text-[10px] opacity-75 truncate">
                  {completed ? "Completed" : active ? "Current" : isFinalGate ? "Evidence Gate" : "Pending"}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
