"use client";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";

export type ActivityChartData = {
  label: string;
  commits: number | null;
  pullRequests: number | null;
  trelloCards: number | null;
};

type ActivityChartProps = {
  title: string;
  timeWindowDays: number;
  data: ActivityChartData[];
};
export default function ActivityChart({
  title,
  timeWindowDays,
  data,
}: ActivityChartProps) {
  return (
    <div className="card shadow-sm mb-4">
      <div className="card-body">
        <h2 className="h5">{title}</h2>

        <p className="text-secondary">
          Recorded activity over the last {timeWindowDays} days
        </p>

        <ResponsiveContainer width="100%" height={320}>
        <BarChart data={data}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="label" />
            <YAxis allowDecimals={false} />
            <Tooltip />
            <Legend />
            <Bar
            dataKey="commits"
            name="Commits"
            fill="#0d6efd"
            />
        </BarChart>
        </ResponsiveContainer>      </div>
            </div>
        );
}