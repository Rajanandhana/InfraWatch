import { useCallback, useEffect, useState } from 'react';
import { Download, FileText } from 'lucide-react';
import {
  BarChart,
  Bar,
  CartesianGrid,
  Legend,
  LineChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AppShell } from '../../components/layout/AppShell.tsx';
import { apiFetch, formatINR } from '../../utils/api.ts';
import { auth } from '../../lib/firebase.ts';
import {
  exportAnalyticsPdf,
  type ReportRow,
} from '../../utils/pdfReport.ts';
import type { ModelMetricRow } from '../../types/infrawatch.ts';

interface AnalyticsPayload {
  summary: {
    assetCount: number;
    inspectionCount: number;
    maintenanceCount: number;
    totalEstimatedExpenditure: number;
  };
  districtRisk: Array<{
    district: string;
    avgRisk: number;
    count: number;
    highCritical: number;
  }>;
  typeComparison: Array<{ type: string; count: number; avgRisk: number }>;
  monthlyInspections: Array<{ month: string; count: number; severe: number }>;
  damageFrequency: Array<{ category: string; count: number }>;
  expenditureByStatus: Array<{ status: string; amount: number }>;
  conditionDistribution: Array<{ condition: string; count: number }>;
  modelMetrics: ModelMetricRow[];
  reportRows: ReportRow[];
}

export function AnalyticsPage() {
  const [district, setDistrict] = useState('all');
  const [assetType, setAssetType] = useState('all');
  const [riskCategory, setRiskCategory] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [districtsList, setDistrictsList] = useState<string[]>([]);
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        district,
        assetType,
        riskCategory,
        dateFrom,
        dateTo,
      });
      const [res, assetsMeta] = await Promise.all([
        apiFetch<AnalyticsPayload>(`/api/analytics?${qs.toString()}`),
        apiFetch<{ districts: string[] }>('/api/assets'),
      ]);
      setData(res);
      setDistrictsList(assetsMeta.districts);
    } finally {
      setLoading(false);
    }
  }, [district, assetType, riskCategory, dateFrom, dateTo]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const handleDownloadCsv = async () => {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return;
    const res = await fetch('/api/analytics/export-csv', {
      headers: { Authorization: `Bearer ${token}` },
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `infrawatch-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadPdf = () => {
    if (!data) return;
    exportAnalyticsPdf({
      rows: data.reportRows,
      summary: data.summary,
      filtersLabel: `District=${district}, Type=${assetType}, Tier=${riskCategory}`,
    });
  };

  return (
    <AppShell
      title="Analytics & Government Reports"
      subtitle="Condition trends, district risk distributions, maintenance expenditure, and exportable briefing documents."
    >
      <div className="space-y-6">
        {/* Filter & Export Toolbar */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col xl:flex-row gap-3 justify-between">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 flex-1">
            <select
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              className="min-h-[40px] px-3 rounded-lg border border-slate-300 text-xs bg-white"
            >
              <option value="all">All Districts</option>
              {districtsList.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>

            <select
              value={assetType}
              onChange={(e) => setAssetType(e.target.value)}
              className="min-h-[40px] px-3 rounded-lg border border-slate-300 text-xs bg-white"
            >
              <option value="all">All Categories</option>
              <option value="road">Roads</option>
              <option value="bridge">Bridges</option>
              <option value="culvert">Culverts</option>
            </select>

            <select
              value={riskCategory}
              onChange={(e) => setRiskCategory(e.target.value)}
              className="min-h-[40px] px-3 rounded-lg border border-slate-300 text-xs bg-white"
            >
              <option value="all">All Risk Tiers</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="moderate">Moderate</option>
              <option value="low">Low</option>
            </select>

            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              aria-label="Date from"
              className="min-h-[40px] px-2.5 rounded-lg border border-slate-300 text-xs"
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              aria-label="Date to"
              className="min-h-[40px] px-2.5 rounded-lg border border-slate-300 text-xs"
            />
          </div>

          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="min-h-[40px] px-4 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="min-h-[40px] px-4 rounded-lg bg-[#142C45] hover:bg-[#1C3D5E] text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <FileText className="w-3.5 h-3.5" />
              Download PDF Report
            </button>
          </div>
        </div>

        {loading || !data ? (
          <div className="h-64 rounded-xl bg-slate-200 animate-pulse" />
        ) : (
          <>
            {/* Summary Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white rounded-xl border border-slate-200 p-4">
                <p className="text-xs text-slate-500">Filtered Assets</p>
                <p className="text-2xl font-bold text-[#142C45] tabular-nums mt-1">
                  {data.summary.assetCount}
                </p>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-4">
                <p className="text-xs text-slate-500">Logged Inspections</p>
                <p className="text-2xl font-bold text-[#2675C9] tabular-nums mt-1">
                  {data.summary.inspectionCount}
                </p>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-4">
                <p className="text-xs text-slate-500">Maintenance Tasks</p>
                <p className="text-2xl font-bold text-[#21A69A] tabular-nums mt-1">
                  {data.summary.maintenanceCount}
                </p>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-4">
                <p className="text-xs text-slate-500">
                  Estimated Expenditure
                </p>
                <p className="text-2xl font-bold text-[#142C45] tabular-nums mt-1">
                  {formatINR(data.summary.totalEstimatedExpenditure)}
                </p>
              </div>
            </div>

            {/* Charts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white rounded-xl border border-slate-200 p-5">
                <h3 className="text-sm font-bold text-[#142C45] mb-3">
                  District-Wise Average Risk Score
                </h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.districtRisk}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="district" tick={{ fontSize: 11 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar
                        dataKey="avgRisk"
                        name="Avg Risk Index"
                        fill="#2675C9"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-5">
                <h3 className="text-sm font-bold text-[#142C45] mb-3">
                  Damage Category Frequency
                </h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.damageFrequency}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar
                        dataKey="count"
                        name="Reported Cases"
                        fill="#EA580C"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-5">
                <h3 className="text-sm font-bold text-[#142C45] mb-3">
                  Monthly Inspection Statistics
                </h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data.monthlyInspections}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Line
                        type="monotone"
                        dataKey="count"
                        name="Total Inspections"
                        stroke="#142C45"
                        strokeWidth={2}
                      />
                      <Line
                        type="monotone"
                        dataKey="severe"
                        name="High/Critical"
                        stroke="#DC2626"
                        strokeWidth={2}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-5">
                <h3 className="text-sm font-bold text-[#142C45] mb-3">
                  Infrastructure Type Comparison (Avg Risk)
                </h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.typeComparison}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="type" tick={{ fontSize: 12 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar
                        dataKey="avgRisk"
                        name="Avg Risk Score"
                        fill="#21A69A"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
