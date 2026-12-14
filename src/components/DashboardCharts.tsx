"use client";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  CartesianGrid,
  Legend,
} from "recharts";

interface CapaStrengthDatum {
  name: string;
  count: number;
  color: string;
}

interface CategoryDatum {
  category: string;
  total: number;
  recurring: number;
}

interface DashboardChartsProps {
  capaStrengthData: CapaStrengthDatum[];
  categoryData: CategoryDatum[];
}

export function DashboardCharts({
  capaStrengthData,
  categoryData,
}: DashboardChartsProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* CAPA Strength Distribution */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              CAPA Strength Distribution
            </h3>
            <p className="text-xs text-slate-500">
              System forcing functions (Strong) vs. human-dependent training (Weak)
            </p>
          </div>
          <span className="text-xs font-medium px-2 py-1 rounded bg-slate-100 text-slate-600">
            Action Hierarchy
          </span>
        </div>

        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={capaStrengthData}
                dataKey="count"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={55}
                outerRadius={85}
                paddingAngle={4}
              >
                {capaStrengthData.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{
                  backgroundColor: "#ffffff",
                  borderColor: "#e2e8f0",
                  borderRadius: "8px",
                  fontSize: "12px",
                }}
              />
              <Legend verticalAlign="bottom" height={32} iconType="circle" />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Category & Recurrence Trends */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Incidents &amp; Recurring Risks by Category
            </h3>
            <p className="text-xs text-slate-500">
              Total reported events vs. clustered systemic recurrences
            </p>
          </div>
          <span className="text-xs font-medium px-2 py-1 rounded bg-rose-50 text-rose-700 border border-rose-200">
            Recurrence Monitor
          </span>
        </div>

        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={categoryData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis
                dataKey="category"
                tick={{ fontSize: 11, fill: "#475569" }}
                axisLine={{ stroke: "#cbd5e1" }}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 11, fill: "#475569" }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#ffffff",
                  borderColor: "#e2e8f0",
                  borderRadius: "8px",
                  fontSize: "12px",
                }}
              />
              <Legend verticalAlign="bottom" height={32} iconType="square" />
              <Bar dataKey="total" name="Total Incidents" fill="#4F46E5" radius={[4, 4, 0, 0]} />
              <Bar dataKey="recurring" name="Recurring Risk" fill="#E11D48" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
