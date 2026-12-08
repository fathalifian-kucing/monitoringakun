"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { DailyMetric, WeekBlockMetric } from "@/features/reports/aggregation";

export function DashboardCharts({
  daily,
  weekBlocks,
  totalLogins,
  totalLogouts,
  monthLabel,
}: {
  daily: DailyMetric[];
  weekBlocks: WeekBlockMetric[];
  totalLogins: number;
  totalLogouts: number;
  monthLabel: string;
}) {
  const dailyData = daily.map((d) => ({
    day: d.date.slice(8, 10),
    Login: d.loginCount,
    Logout: d.logoutCount,
  }));

  const weekData = weekBlocks.map((w) => ({
    name: w.label,
    Okupansi: w.occupancyPercent ?? 0,
  }));

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader className="flex flex-row items-start justify-between border-b-0 pb-2">
          <div>
            <CardTitle>Aktivitas Harian ({monthLabel})</CardTitle>
            <p className="mt-0.5 text-xs text-[#71717A]">
              Perbandingan jadwal login dan logout per tanggal (WIB)
            </p>
          </div>
          <div className="text-right">
            <p className="text-lg font-bold text-[#18181B]">
              {totalLogins} Login / {totalLogouts} Logout
            </p>
            <p className="text-[11px] text-[#71717A]">Total bulan berjalan</p>
          </div>
        </CardHeader>
        <CardContent className="h-64 pt-2">
          {dailyData.every((d) => d.Login === 0 && d.Logout === 0) ? (
            <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-[#E4E4E7] text-xs text-[#71717A]">
              Belum ada aktivitas login/logout pada bulan ini.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailyData} barGap={2}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#E4E4E7"
                />
                <XAxis
                  dataKey="day"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: "#71717A" }}
                />
                <YAxis
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: "#71717A" }}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: "12px",
                    borderColor: "#E4E4E7",
                    fontSize: "12px",
                  }}
                />
                <Bar
                  dataKey="Login"
                  fill="#F9531E"
                  radius={[5, 5, 0, 0]}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="Logout"
                  fill="#FDBA74"
                  radius={[5, 5, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="border-b-0 pb-2">
          <CardTitle>Okupansi per Blok Minggu (%)</CardTitle>
          <p className="mt-0.5 text-xs text-[#71717A]">
            Blok 1–7, 8–14, 15–21, 22–28, 29–akhir
          </p>
        </CardHeader>
        <CardContent className="h-64 pt-2">
          {weekData.every((w) => w.Okupansi === 0) ? (
            <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-[#E4E4E7] text-xs text-[#71717A]">
              Belum ada data okupansi pada bulan ini.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weekData}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#E4E4E7"
                />
                <XAxis
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: "#71717A" }}
                />
                <YAxis
                  domain={[0, 100]}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: "#71717A" }}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: "12px",
                    borderColor: "#E4E4E7",
                    fontSize: "12px",
                  }}
                  formatter={(val) => [`${val}%`, "Okupansi"]}
                />
                <Bar
                  dataKey="Okupansi"
                  fill="#FB923C"
                  radius={[6, 6, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
