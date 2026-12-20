import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowUpRight,
  Building2,
  ClipboardList,
  ShieldAlert,
  ShieldCheck,
  Clock,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  CartesianGrid,
  Cell,
  Legend,
  LineChart,
  Line,
  PieChart,
  Pie,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AppShell } from '../../components/layout/AppShell.tsx';
import { ResilientImage } from '../../components/ui/ResilientImage.tsx';
import { apiFetch, RISK_COLORS } from '../../utils/api.ts';
import type { InfrastructureAsset } from '../../types/infrawatch.ts';

interface DashboardPayload {
  overview: {
    totalAssets: number;
    lowRisk: number;
    moderateRisk: number;
    highRisk: number;
    criticalRisk: number;
    pendingInspections: number;
    averageRiskScore?: number;
  };
  riskDistribution: Array<{
    name: string;
    key: string;
    value: number;
    color: string;
  }>;
  categoryDistribution: Array<{ name: string; key: string; value: number }>;
  monthlyDamageTrends: Array<{
    month: string;
    total: number;
    highCritical: number;
  }>;
  weatherExposure: Array<{
    assetCode: string;
    district: string;
    rainfall: number;
    temperature: number;
    floodExposureIndex: number;
  }>;
  maintenanceOverview: {
    byStatus: Array<{ status: string; count: number }>;
    byPriority: Array<{ priority: string; count: number }>;
  };
  recentlyInspected: Array<{
    id: number;
    assetId: number;
    assetCode: string;
    assetName: string;
    assetType: string;
    district: string;
    inspectionDate: string;
    damageCategory: string;
    severity: string;
    inspectorName: string;
  }>;
  highestRiskAssets: InfrastructureAsset[];
  recentActivities: Array<{
    id: number;
    userEmail: string;
    action: string;
    entityType: string;
    details: string;
    createdAt: string;
  }>;
}

export function DashboardPage() {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    apiFetch<DashboardPayload>('/api/dashboard')
      .then((res) => setData(res))
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load dashboard'),
      )
      .finally(() => setLoading(false));
  }, []);

  return (
    <AppShell
      title="Welcome to InfraWatch"
      subtitle="Monitor infrastructure health and identify maintenance priorities."
    >
      {loading ? (
        <div className="space-y-6">
          <div className="h-36 rounded-xl bg-slate-200 animate-pulse" />
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-24 rounded-xl bg-slate-200 animate-pulse"
              />
            ))}
          </div>
        </div>
      ) : error ? (
        <div className="bg-white rounded-xl border border-[#DC2626]/30 p-6 text-sm text-[#B91C1C]">
          {error}
        </div>
      ) : !data || data.overview.totalAssets === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-4">
          <Building2 className="w-10 h-10 text-slate-400 mx-auto" />
          <h2 className="text-lg font-bold text-[#142C45]">
            No Infrastructure Assets Registered
          </h2>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Register your first road, bridge, or culvert asset to begin
            collecting inspection telemetry and running risk assessments.
          </p>
          <Link
            to="/app/infrastructure"
            className="inline-flex items-center px-5 py-2.5 rounded-lg bg-[#142C45] text-white text-sm font-semibold"
          >
            Add Infrastructure Asset
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Hero Command Banner */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="relative rounded-xl overflow-hidden bg-[#142C45] text-white border border-slate-200 shadow-sm"
          >
            <ResilientImage
              src="/src/assets/images/hero_bridge_infrastructure_1797096165956.jpg"
              alt="Public infrastructure network overview"
              className="absolute inset-0 w-full h-full object-cover opacity-30"
            />
            <div className="relative z-10 p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6 bg-gradient-to-r from-[#142C45] via-[#142C45]/90 to-[#142C45]/45">
              <div className="space-y-2 max-w-2xl">
                <p className="text-xs font-semibold text-[#21A69A]">
                  Decision-Support Command Center
                </p>
                <h2 className="text-xl sm:text-2xl font-bold">
                  Regional Public Infrastructure Risk Overview
                </h2>
                <p className="text-xs sm:text-sm text-slate-200">
                  Aggregating field inspections, heavy axle loading, and weather
                  exposure across roads, bridges, and culverts to prioritize
                  engineering review.
                </p>
                <div className="pt-2 flex flex-wrap items-center gap-6 text-xs">
                  <div>
                    <span className="text-slate-300">Fleet Avg Risk Index: </span>
                    <span className="font-mono-data font-bold text-white text-sm">
                      {data.overview.averageRiskScore ?? 0} / 100
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-300">Active Critical/High: </span>
                    <span className="font-mono-data font-bold text-[#F59E0B] text-sm">
                      {data.overview.criticalRisk + data.overview.highRisk} assets
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-3 shrink-0">
                <Link
                  to="/app/map"
                  className="px-4 py-2.5 rounded-lg bg-[#21A69A] hover:bg-[#1B8E83] text-white text-xs font-semibold whitespace-nowrap transition-colors"
                >
                  Open GIS Risk Map
                </Link>
                <Link
                  to="/app/risk-engine"
                  className="px-4 py-2.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold whitespace-nowrap transition-colors"
                >
                  Run AI Risk Engine
                </Link>
              </div>
            </div>
          </motion.div>

          {/* 6 KPI Overview Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {[
              {
                label: 'Total Assets',
                value: data.overview.totalAssets,
                icon: Building2,
                tone: 'text-[#142C45]',
                to: '/app/infrastructure',
              },
              {
                label: 'Low Risk',
                value: data.overview.lowRisk,
                icon: ShieldCheck,
                tone: 'text-[#16A34A]',
                to: '/app/infrastructure?riskCategory=low',
              },
              {
                label: 'Moderate Risk',
                value: data.overview.moderateRisk,
                icon: Clock,
                tone: 'text-[#D97706]',
                to: '/app/infrastructure?riskCategory=moderate',
              },
              {
                label: 'High Risk',
                value: data.overview.highRisk,
                icon: AlertTriangle,
                tone: 'text-[#EA580C]',
                to: '/app/infrastructure?riskCategory=high',
              },
              {
                label: 'Critical Risk',
                value: data.overview.criticalRisk,
                icon: ShieldAlert,
                tone: 'text-[#DC2626]',
                to: '/app/infrastructure?riskCategory=critical',
              },
              {
                label: 'Pending Inspections',
                value: data.overview.pendingInspections,
                icon: ClipboardList,
                tone: 'text-[#2675C9]',
                to: '/app/inspections',
              },
            ].map((card, idx) => {
              const Icon = card.icon;
              return (
                <motion.div
                  key={card.label}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, delay: idx * 0.04 }}
                >
                  <Link
                    to={card.to}
                    className="block bg-white rounded-xl border border-slate-200 p-4 hover:border-[#2675C9]/45 hover:shadow-sm transition-all"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-slate-500">
                        {card.label}
                      </span>
                      <Icon className={`w-4 h-4 ${card.tone}`} />
                    </div>
                    <div className="flex items-baseline justify-between mt-2">
                      <p
                        className={`text-2xl font-bold tabular-nums ${card.tone}`}
                      >
                        {card.value}
                      </p>
                      <ArrowUpRight className="w-3.5 h-3.5 text-slate-300" />
                    </div>
                  </Link>
                </motion.div>
              );
            })}
          </div>

          {/* Charts A & B */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <h3 className="text-sm font-bold text-[#142C45]">
                A. Infrastructure Risk Distribution
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Latest ML deterioration risk tier across active assets
              </p>
              <div className="h-64 mt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.riskDistribution}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={84}
                      paddingAngle={3}
                    >
                      {data.riskDistribution.map((entry) => (
                        <Cell key={entry.key} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <h3 className="text-sm font-bold text-[#142C45]">
                B. Infrastructure Category Distribution
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Registered roads, bridges, and culverts
              </p>
              <div className="h-64 mt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.categoryDistribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="value" fill="#2675C9" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Charts C & D */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <h3 className="text-sm font-bold text-[#142C45]">
                C. Monthly Damage Trends
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Total inspections vs. high/critical damage observations
              </p>
              <div className="h-64 mt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.monthlyDamageTrends}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Line
                      type="monotone"
                      dataKey="total"
                      name="All Inspections"
                      stroke="#2675C9"
                      strokeWidth={2.5}
                    />
                    <Line
                      type="monotone"
                      dataKey="highCritical"
                      name="High / Critical"
                      stroke="#DC2626"
                      strokeWidth={2.5}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <h3 className="text-sm font-bold text-[#142C45]">
                D. Weather and Rainfall Exposure
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Observed precipitation (mm) and flood index (%) by asset
              </p>
              <div className="h-64 mt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.weatherExposure}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="assetCode" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar
                      dataKey="rainfall"
                      name="Rainfall (mm)"
                      fill="#21A69A"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="floodExposureIndex"
                      name="Flood Exposure (%)"
                      fill="#D97706"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Chart E + Maintenance Summary + H. Recent Activities */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <h3 className="text-sm font-bold text-[#142C45]">
                E. Maintenance Priority Overview
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Task lifecycle counts across engineering units
              </p>
              <div className="h-56 mt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.maintenanceOverview.byStatus}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="status" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#142C45" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-5">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h3 className="text-sm font-bold text-[#142C45]">
                    G. Highest-Risk Infrastructure Assets
                  </h3>
                  <p className="text-xs text-slate-500">
                    Prioritized by potential deterioration risk index
                  </p>
                </div>
                <Link
                  to="/app/infrastructure"
                  className="text-xs font-semibold text-[#2675C9] hover:underline"
                >
                  View All
                </Link>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs text-slate-500">
                      <th className="py-2 pr-3 font-medium">Asset</th>
                      <th className="py-2 pr-3 font-medium">District</th>
                      <th className="py-2 pr-3 font-medium text-right">
                        Risk Score
                      </th>
                      <th className="py-2 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {data.highestRiskAssets.map((asset) => {
                      const cat = asset.latestRisk?.riskCategory ?? 'low';
                      const pal = RISK_COLORS[cat] ?? RISK_COLORS.low;
                      return (
                        <tr key={asset.id} className="hover:bg-slate-50">
                          <td className="py-2.5 pr-3">
                            <p className="font-semibold text-[#142C45] truncate max-w-[230px]">
                              {asset.assetName}
                            </p>
                            <p className="text-xs text-slate-500 font-mono-data">
                              {asset.assetCode} · {asset.assetType}
                            </p>
                          </td>
                          <td className="py-2.5 pr-3 text-xs text-slate-600">
                            {asset.district}
                          </td>
                          <td className="py-2.5 pr-3 text-right tabular-nums">
                            <span className={`font-bold ${pal.text}`}>
                              {asset.latestRisk?.riskScore ?? 0}
                            </span>
                            <span className="text-xs text-slate-400">
                              {' '}
                              / 100 · {pal.label}
                            </span>
                          </td>
                          <td className="py-2.5 text-right">
                            <Link
                              to={`/app/infrastructure/${asset.id}`}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#2675C9] hover:underline"
                            >
                              Inspect
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* F. Recently Inspected & H. Recent Activities */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold text-[#142C45]">
                  F. Recently Inspected Infrastructure
                </h3>
                <Link
                  to="/app/inspections"
                  className="text-xs font-semibold text-[#2675C9] hover:underline"
                >
                  Log Inspection
                </Link>
              </div>
              <div className="divide-y divide-slate-100">
                {data.recentlyInspected.map((ins) => (
                  <div
                    key={ins.id}
                    className="py-3 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <Link
                        to={`/app/infrastructure/${ins.assetId}`}
                        className="text-sm font-semibold text-[#142C45] hover:text-[#2675C9] truncate block"
                      >
                        {ins.assetName}
                      </Link>
                      <p className="text-xs text-slate-500 truncate">
                        {ins.assetCode} · {ins.damageCategory} ·{' '}
                        {ins.inspectorName}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs font-semibold text-[#142C45] capitalize">
                        {ins.severity}
                      </p>
                      <p className="text-[11px] text-slate-400 tabular-nums">
                        {ins.inspectionDate}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <h3 className="text-sm font-bold text-[#142C45] mb-3">
                H. Recent Activities
              </h3>
              <div className="divide-y divide-slate-100">
                {data.recentActivities.map((log) => (
                  <div key={log.id} className="py-2.5">
                    <p className="text-xs font-semibold text-[#142C45]">
                      {log.action.replace(/_/g, ' ')}
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {log.details}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                      {log.userEmail} ·{' '}
                      {new Date(log.createdAt).toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
