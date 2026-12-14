"use client";

import { useState } from "react";
import Link from "next/link";
import { SeverityBadge, StatusBadge } from "./StatusBadges";
import { INCIDENT_CATEGORIES, CLOSED_LOOP_STAGES } from "@/lib/types";
import { AlertTriangle, ArrowRight, Clock, Repeat, Search } from "lucide-react";

export interface IncidentRow {
  id: string;
  title: string;
  category: string;
  severity: string;
  status: string;
  occurredAt: string;
  patientRef: string;
  department: string;
  recurrenceClusterId: string | null;
  overdueCapas: number;
  totalCapas: number;
}

export function IncidentTable({ incidents }: { incidents: IncidentRow[] }) {
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");

  const filtered = incidents.filter((inc) => {
    const matchesQuery =
      !query.trim() ||
      inc.title.toLowerCase().includes(query.toLowerCase()) ||
      inc.department.toLowerCase().includes(query.toLowerCase()) ||
      inc.patientRef.toLowerCase().includes(query.toLowerCase());
    const matchesCat = categoryFilter === "All" || inc.category === categoryFilter;
    const matchesStatus = statusFilter === "All" || inc.status === statusFilter;
    return matchesQuery && matchesCat && matchesStatus;
  });

  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
      <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Safety Incident Pipeline
          </h2>
          <p className="text-xs text-slate-500">
            Click any incident to open its Closed-Loop Investigation Workbench
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search title, unit, patient..."
              className="pl-8 pr-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-2.5 py-1.5 text-sm border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="All">All Categories</option>
            {INCIDENT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-2.5 py-1.5 text-sm border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="All">All Stages</option>
            {CLOSED_LOOP_STAGES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <th className="py-3 px-4">Incident &amp; Context</th>
              <th className="py-3 px-4">Category</th>
              <th className="py-3 px-4">Severity</th>
              <th className="py-3 px-4">Closed-Loop Stage</th>
              <th className="py-3 px-4">CAPAs &amp; Signals</th>
              <th className="py-3 px-4 text-right">Workbench</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-500">
                  No incidents match your current filters.
                </td>
              </tr>
            ) : (
              filtered.map((inc) => (
                <tr
                  key={inc.id}
                  className="hover:bg-indigo-50/30 transition-colors group"
                >
                  <td className="py-3.5 px-4 max-w-md">
                    <Link
                      href={`/incidents/${inc.id}`}
                      className="font-semibold text-slate-900 group-hover:text-indigo-600 transition-colors block"
                    >
                      {inc.title}
                    </Link>
                    <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-2">
                      <span>{inc.department}</span>
                      <span>•</span>
                      <span className="font-mono">{inc.patientRef}</span>
                      <span>•</span>
                      <span>{new Date(inc.occurredAt).toLocaleDateString()}</span>
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-slate-700 whitespace-nowrap">
                    {inc.category}
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <SeverityBadge severity={inc.severity} />
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <StatusBadge status={inc.status} />
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {inc.recurrenceClusterId && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                          <Repeat className="w-3 h-3" />
                          Recurring
                        </span>
                      )}
                      {inc.overdueCapas > 0 && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                          <Clock className="w-3 h-3" />
                          {inc.overdueCapas} Overdue
                        </span>
                      )}
                      {inc.totalCapas === 0 && inc.status !== "Verified Closed" && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs text-slate-500 bg-slate-100">
                          <AlertTriangle className="w-3 h-3" />
                          No CAPA
                        </span>
                      )}
                      {inc.totalCapas > 0 && inc.overdueCapas === 0 && !inc.recurrenceClusterId && (
                        <span className="text-xs text-slate-500">
                          {inc.totalCapas} CAPA{inc.totalCapas > 1 ? "s" : ""}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                    <Link
                      href={`/incidents/${inc.id}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800 px-2.5 py-1.5 rounded-lg hover:bg-indigo-50 transition-colors"
                    >
                      <span>Investigate</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
