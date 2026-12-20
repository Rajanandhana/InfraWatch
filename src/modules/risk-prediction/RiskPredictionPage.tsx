import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  Cpu,
  Info,
  Play,
  RefreshCw,
  Sliders,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AppShell } from '../../components/layout/AppShell.tsx';
import { RiskGauge } from '../../components/ui/RiskGauge.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiFetch, RISK_COLORS } from '../../utils/api.ts';
import type {
  ContributingFactor,
  InfrastructureAsset,
  ModelMetricRow,
  RiskAssessment,
  RiskCategory,
} from '../../types/infrawatch.ts';

interface RiskOverviewPayload {
  modelMetrics: ModelMetricRow[];
  assessments: Array<{
    asset: InfrastructureAsset;
    assessment: RiskAssessment | null;
  }>;
}

interface SimulationPrediction {
  riskScore: number;
  riskCategory: RiskCategory;
  rfScore: number;
  gbdtScore: number;
  baselineScore: number;
  recommendedUrgency: string;
  recommendedAction: string;
  explanation: string;
  contributingFactors: ContributingFactor[];
}

export function RiskPredictionPage() {
  const { profile } = useAuth();
  const canRunBatch =
    profile?.role === 'super_admin' || profile?.role === 'engineer';

  const [data, setData] = useState<RiskOverviewPayload | null>(null);
  const [selectedAssetId, setSelectedAssetId] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [runningBatch, setRunningBatch] = useState(false);
  const [runningSingle, setRunningSingle] = useState(false);

  // Interactive Multi-Model Simulator State
  const [simAssetType, setSimAssetType] = useState<'road' | 'bridge' | 'culvert'>('bridge');
  const [simAgeYears, setSimAgeYears] = useState(32);
  const [simCondition, setSimCondition] = useState<
    'excellent' | 'good' | 'fair' | 'poor' | 'critical'
  >('poor');
  const [simSeverity, setSimSeverity] = useState<
    'low' | 'moderate' | 'high' | 'critical'
  >('high');
  const [simDailyTraffic, setSimDailyTraffic] = useState(34000);
  const [simHeavyPct, setSimHeavyPct] = useState(28);
  const [simRainfallMm, setSimRainfallMm] = useState(220);
  const [simFloodIdx, setSimFloodIdx] = useState(0.75);
  const [simMaintYears, setSimMaintYears] = useState(7);
  const [simResult, setSimResult] = useState<SimulationPrediction | null>(null);
  const [simLoading, setSimLoading] = useState(false);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<RiskOverviewPayload>('/api/risk/overview');
      setData(res);
      if (res.assessments.length > 0 && selectedAssetId === 0) {
        setSelectedAssetId(res.assessments[0].asset.id);
      }
    } finally {
      setLoading(false);
    }
  }, [selectedAssetId]);

  const runSimulation = useCallback(async () => {
    setSimLoading(true);
    try {
      const res = await apiFetch<{ prediction: SimulationPrediction }>(
        '/api/risk/simulate',
        {
          method: 'POST',
          body: JSON.stringify({
            assetType: simAssetType,
            ageYears: simAgeYears,
            currentCondition: simCondition,
            recentSeverity: simSeverity,
            dailyTraffic: simDailyTraffic,
            heavyVehiclePct: simHeavyPct,
            rainfallMm: simRainfallMm,
            floodExposureIndex: simFloodIdx,
            yearsSinceMaintenance: simMaintYears,
          }),
        },
      );
      setSimResult(res.prediction);
    } catch {
      // handled gracefully in UI
    } finally {
      setSimLoading(false);
    }
  }, [
    simAssetType,
    simAgeYears,
    simCondition,
    simSeverity,
    simDailyTraffic,
    simHeavyPct,
    simRainfallMm,
    simFloodIdx,
    simMaintYears,
  ]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    runSimulation();
  }, [runSimulation]);

  const handleBatchRun = async () => {
    setRunningBatch(true);
    try {
      await apiFetch('/api/risk/predict-all', { method: 'POST' });
      await loadOverview();
    } finally {
      setRunningBatch(false);
    }
  };

  const handleSingleRun = async () => {
    if (!selectedAssetId) return;
    setRunningSingle(true);
    try {
      await apiFetch(`/api/risk/predict/${selectedAssetId}`, {
        method: 'POST',
      });
      await loadOverview();
    } finally {
      setRunningSingle(false);
    }
  };

  const activeEntry =
    data?.assessments.find((a) => a.asset.id === selectedAssetId) ??
    data?.assessments[0] ??
    null;

  const shapChartData =
    activeEntry?.assessment?.contributingFactors.slice(0, 8).map((f) => ({
      name: f.label,
      signedImpact: f.direction === 'increases' ? f.impact : -f.impact,
      direction: f.direction,
    })) ?? [];

  const simPal =
    RISK_COLORS[simResult?.riskCategory ?? 'moderate'] ?? RISK_COLORS.moderate;

  return (
    <AppShell
      title="AI Deterioration Risk Prediction Engine"
      subtitle="Calibrated ensemble combining Gradient Boosted Trees, Random Forest, and explainable civil feature attribution."
    >
      <div className="space-y-6">
        {/* Honesty & Methodological Transparency Banner */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <Info className="w-5 h-5 text-[#2675C9] shrink-0 mt-0.5" />
            <div className="text-xs text-slate-600 leading-relaxed">
              <strong className="text-[#142C45]">
                Model &amp; Dataset Transparency Notice:
              </strong>{' '}
              This calibrated ensemble (
              <span className="font-mono-data">
                InfraRisk-GBDT-RF-v1.1-Calibrated
              </span>
              ) trains on a 320-profile civil deterioration corpus with
              balanced risk tier separation because verified municipal
              failure-event labels are not present. Scores estimate potential
              deterioration priority and do not claim certainty of failure.
            </div>
          </div>

          {canRunBatch && (
            <button
              type="button"
              disabled={runningBatch}
              onClick={handleBatchRun}
              className="min-h-[42px] px-4 rounded-lg bg-[#142C45] hover:bg-[#1C3D5E] text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <RefreshCw
                className={`w-4 h-4 ${runningBatch ? 'animate-spin' : ''}`}
              />
              {runningBatch ? 'Recalculating All...' : 'Re-Score All Assets'}
            </button>
          )}
        </motion.div>

        {loading || !data ? (
          <div className="h-64 rounded-xl bg-slate-200 animate-pulse" />
        ) : (
          <>
            {/* Interactive Asset Risk Inspector */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-6 space-y-5">
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-[#142C45]">
                    Select Infrastructure Asset to Explain
                  </label>
                  <div className="flex gap-2">
                    <select
                      value={selectedAssetId}
                      onChange={(e) =>
                        setSelectedAssetId(Number(e.target.value))
                      }
                      className="flex-1 min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm bg-white"
                    >
                      {data.assessments.map((item) => (
                        <option key={item.asset.id} value={item.asset.id}>
                          {item.asset.assetCode} — {item.asset.assetName} (
                          {item.assessment?.riskScore ?? 0})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={runningSingle}
                      onClick={handleSingleRun}
                      className="min-h-[42px] px-3.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold"
                    >
                      {runningSingle ? '...' : 'Run'}
                    </button>
                  </div>
                </div>

                {activeEntry?.assessment && (
                  <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row items-center gap-6 pt-2">
                      <RiskGauge
                        score={activeEntry.assessment.riskScore}
                        category={activeEntry.assessment.riskCategory}
                        size={160}
                      />
                      <div className="space-y-2 text-xs flex-1">
                        <p className="font-bold text-[#142C45] text-sm">
                          {activeEntry.asset.assetName}
                        </p>
                        <p className="text-slate-500">
                          {activeEntry.asset.district} · Built{' '}
                          {activeEntry.asset.constructionYear}
                        </p>
                        <p className="text-slate-700 font-medium">
                          {activeEntry.assessment.recommendedUrgency}
                        </p>
                        <Link
                          to={`/app/infrastructure/${activeEntry.asset.id}`}
                          className="inline-block text-[#2675C9] font-semibold hover:underline"
                        >
                          Open Full Asset Dossier →
                        </Link>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-3 p-3.5 rounded-lg bg-[#F4F7FA] text-xs tabular-nums">
                      <div>
                        <span className="text-slate-500 block">
                          GBDT (XGB-style)
                        </span>
                        <span className="font-bold text-base text-[#142C45]">
                          {activeEntry.assessment.gbdtScore}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">
                          Random Forest
                        </span>
                        <span className="font-bold text-base text-[#142C45]">
                          {activeEntry.assessment.rfScore}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">
                          Civil Baseline
                        </span>
                        <span className="font-bold text-base text-[#142C45]">
                          {activeEntry.assessment.baselineScore}
                        </span>
                      </div>
                    </div>

                    <p className="text-xs text-slate-600 leading-relaxed">
                      {activeEntry.assessment.explanation}
                    </p>
                  </div>
                )}
              </div>

              {/* Explainable AI Feature Attribution Chart */}
              <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-6 flex flex-col">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <h2 className="text-base font-bold text-[#142C45]">
                      Explainable Feature Attribution (SHAP-Style Delta)
                    </h2>
                    <p className="text-xs text-slate-500">
                      Positive bars increased deterioration risk; negative green
                      bars reduced risk
                    </p>
                  </div>
                  <Cpu className="w-5 h-5 text-[#21A69A]" />
                </div>

                <div className="h-72 mt-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={shapChartData}
                      layout="vertical"
                      margin={{ left: 20, right: 20 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis type="number" tick={{ fontSize: 11 }} />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={165}
                        tick={{ fontSize: 11 }}
                      />
                      <Tooltip />
                      <Bar dataKey="signedImpact" radius={[4, 4, 4, 4]}>
                        {shapChartData.map((entry, idx) => (
                          <Cell
                            key={idx}
                            fill={
                              entry.direction === 'increases'
                                ? '#DC2626'
                                : '#16A34A'
                            }
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                {activeEntry?.assessment && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4 pt-4 border-t border-slate-100 text-xs">
                    <div>
                      <p className="font-bold text-[#B91C1C] flex items-center gap-1 mb-1">
                        <TrendingUp className="w-3.5 h-3.5" />
                        Top Risk Elevators
                      </p>
                      {activeEntry.assessment.contributingFactors
                        .filter((f) => f.direction === 'increases')
                        .slice(0, 3)
                        .map((f) => (
                          <p key={f.feature} className="text-slate-600">
                            {f.label} (+{f.impact} pts · {f.value})
                          </p>
                        ))}
                    </div>
                    <div>
                      <p className="font-bold text-[#15803D] flex items-center gap-1 mb-1">
                        <TrendingDown className="w-3.5 h-3.5" />
                        Top Mitigating Factors
                      </p>
                      {activeEntry.assessment.contributingFactors
                        .filter((f) => f.direction === 'reduces')
                        .slice(0, 3)
                        .map((f) => (
                          <p key={f.feature} className="text-slate-600">
                            {f.label} (-{f.impact} pts · {f.value})
                          </p>
                        ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Interactive Live Multi-Model What-If Simulator */}
            <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div className="flex items-center gap-2.5">
                  <Sliders className="w-5 h-5 text-[#2675C9]" />
                  <div>
                    <h3 className="text-base font-bold text-[#142C45]">
                      Interactive Multi-Model What-If Simulator
                    </h3>
                    <p className="text-xs text-slate-500">
                      Test how asset age, condition, rainfall, and heavy traffic
                      shift predictions across GBDT, Random Forest, and the
                      Civil Engineering Baseline.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={runSimulation}
                  disabled={simLoading}
                  className="min-h-[40px] px-4 rounded-lg bg-[#21A69A] hover:bg-[#1B8E83] text-white text-xs font-semibold inline-flex items-center gap-2 shrink-0 disabled:opacity-60"
                >
                  <Play className="w-3.5 h-3.5" />
                  {simLoading ? 'Evaluating...' : 'Evaluate Scenario'}
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Parameter Controls */}
                <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  <div>
                    <label className="block font-semibold text-[#142C45] mb-1">
                      Asset Category
                    </label>
                    <select
                      value={simAssetType}
                      onChange={(e) =>
                        setSimAssetType(
                          e.target.value as 'road' | 'bridge' | 'culvert',
                        )
                      }
                      className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 bg-white"
                    >
                      <option value="road">Road / Highway</option>
                      <option value="bridge">Bridge / Viaduct</option>
                      <option value="culvert">Culvert / Drainage</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-[#142C45] mb-1">
                      Structural Condition
                    </label>
                    <select
                      value={simCondition}
                      onChange={(e) =>
                        setSimCondition(
                          e.target.value as typeof simCondition,
                        )
                      }
                      className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 bg-white"
                    >
                      <option value="excellent">Excellent</option>
                      <option value="good">Good</option>
                      <option value="fair">Fair</option>
                      <option value="poor">Poor</option>
                      <option value="critical">Critical</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-[#142C45] mb-1">
                      Latest Damage Severity
                    </label>
                    <select
                      value={simSeverity}
                      onChange={(e) =>
                        setSimSeverity(e.target.value as typeof simSeverity)
                      }
                      className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 bg-white"
                    >
                      <option value="low">Low</option>
                      <option value="moderate">Moderate</option>
                      <option value="high">High</option>
                      <option value="critical">Critical</option>
                    </select>
                  </div>

                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="font-semibold text-[#142C45]">
                        Asset Age
                      </span>
                      <span className="font-mono-data">{simAgeYears} yrs</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={65}
                      value={simAgeYears}
                      onChange={(e) => setSimAgeYears(Number(e.target.value))}
                      className="w-full accent-[#2675C9]"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="font-semibold text-[#142C45]">
                        Years Since Repair
                      </span>
                      <span className="font-mono-data">{simMaintYears} yrs</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={20}
                      value={simMaintYears}
                      onChange={(e) => setSimMaintYears(Number(e.target.value))}
                      className="w-full accent-[#2675C9]"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="font-semibold text-[#142C45]">
                        Flood Exposure Index
                      </span>
                      <span className="font-mono-data">
                        {Math.round(simFloodIdx * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={simFloodIdx}
                      onChange={(e) => setSimFloodIdx(Number(e.target.value))}
                      className="w-full accent-[#2675C9]"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="font-semibold text-[#142C45]">
                        Rainfall (mm)
                      </span>
                      <span className="font-mono-data">{simRainfallMm} mm</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={380}
                      step={10}
                      value={simRainfallMm}
                      onChange={(e) => setSimRainfallMm(Number(e.target.value))}
                      className="w-full accent-[#2675C9]"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="font-semibold text-[#142C45]">
                        Daily Traffic (ADT)
                      </span>
                      <span className="font-mono-data">
                        {simDailyTraffic.toLocaleString()}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={1000}
                      max={65000}
                      step={1000}
                      value={simDailyTraffic}
                      onChange={(e) =>
                        setSimDailyTraffic(Number(e.target.value))
                      }
                      className="w-full accent-[#2675C9]"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="font-semibold text-[#142C45]">
                        Heavy Vehicles
                      </span>
                      <span className="font-mono-data">{simHeavyPct}%</span>
                    </div>
                    <input
                      type="range"
                      min={2}
                      max={50}
                      step={1}
                      value={simHeavyPct}
                      onChange={(e) => setSimHeavyPct(Number(e.target.value))}
                      className="w-full accent-[#2675C9]"
                    />
                  </div>
                </div>

                {/* Live Multi-Model Comparison Readout */}
                <div className="lg:col-span-5 bg-[#F4F7FA] rounded-xl p-5 space-y-4">
                  {simResult ? (
                    <>
                      <div className="flex items-center gap-5">
                        <RiskGauge
                          score={simResult.riskScore}
                          category={simResult.riskCategory}
                          size={130}
                        />
                        <div className="space-y-1.5 text-xs flex-1">
                          <p className={`text-sm font-bold ${simPal.text}`}>
                            {simPal.label} ({simResult.riskScore}/100)
                          </p>
                          <p className="font-semibold text-[#142C45]">
                            {simResult.recommendedUrgency}
                          </p>
                          <p className="text-slate-600">
                            {simResult.recommendedAction}
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2.5 text-xs tabular-nums">
                        <div className="bg-white rounded-lg border border-slate-200 p-2.5">
                          <span className="text-slate-500 block">
                            GBDT Score
                          </span>
                          <span className="font-bold text-base text-[#142C45]">
                            {simResult.gbdtScore}
                          </span>
                        </div>
                        <div className="bg-white rounded-lg border border-slate-200 p-2.5">
                          <span className="text-slate-500 block">
                            Random Forest
                          </span>
                          <span className="font-bold text-base text-[#142C45]">
                            {simResult.rfScore}
                          </span>
                        </div>
                        <div className="bg-white rounded-lg border border-slate-200 p-2.5">
                          <span className="text-slate-500 block">
                            Civil Baseline
                          </span>
                          <span className="font-bold text-base text-[#142C45]">
                            {simResult.baselineScore}
                          </span>
                        </div>
                      </div>

                      <p className="text-xs text-slate-600 leading-relaxed">
                        {simResult.explanation}
                      </p>
                    </>
                  ) : (
                    <div className="h-44 flex items-center justify-center text-xs text-slate-500">
                      Running scenario across models...
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Model Comparison Benchmark Table */}
            <div className="bg-white rounded-xl border border-slate-200 p-6">
              <h3 className="text-base font-bold text-[#142C45]">
                Model Evaluation &amp; Comparison (Hold-Out Validation)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Metrics computed on the 20% hold-out test split (n=64) of the
                synthetic engineering corpus — not reported as real-world
                operational failure accuracy.
              </p>

              <div className="overflow-x-auto mt-4">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs text-slate-500">
                      <th className="py-2.5 pr-4 font-medium">Model</th>
                      <th className="py-2.5 pr-4 font-medium">Architecture</th>
                      <th className="py-2.5 pr-4 font-medium text-right">
                        RMSE
                      </th>
                      <th className="py-2.5 pr-4 font-medium text-right">
                        MAE
                      </th>
                      <th className="py-2.5 pr-4 font-medium text-right">R²</th>
                      <th className="py-2.5 font-medium text-right">
                        Tier Match (%)
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.modelMetrics.map((m) => (
                      <tr key={m.modelName}>
                        <td className="py-3 pr-4 font-semibold text-[#142C45]">
                          {m.modelName}
                        </td>
                        <td className="py-3 pr-4 text-xs text-slate-600">
                          {m.algorithm}
                        </td>
                        <td className="py-3 pr-4 text-right font-mono-data">
                          {m.rmse}
                        </td>
                        <td className="py-3 pr-4 text-right font-mono-data">
                          {m.mae}
                        </td>
                        <td className="py-3 pr-4 text-right font-mono-data">
                          {m.r2}
                        </td>
                        <td className="py-3 text-right font-mono-data font-bold text-[#2675C9]">
                          {m.tierAccuracy}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* All Scored Assets Table */}
            <div className="bg-white rounded-xl border border-slate-200 p-6">
              <h3 className="text-base font-bold text-[#142C45] mb-3">
                Asset Risk Rankings
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs text-slate-500">
                      <th className="py-2 pr-3 font-medium">Asset</th>
                      <th className="py-2 pr-3 font-medium">Category</th>
                      <th className="py-2 pr-3 font-medium">District</th>
                      <th className="py-2 pr-3 font-medium text-right">
                        Score
                      </th>
                      <th className="py-2 font-medium">Recommended Urgency</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {[...data.assessments]
                      .sort(
                        (a, b) =>
                          (b.assessment?.riskScore ?? 0) -
                          (a.assessment?.riskScore ?? 0),
                      )
                      .map(({ asset, assessment }) => {
                        const cat = assessment?.riskCategory ?? 'low';
                        const pal = RISK_COLORS[cat] ?? RISK_COLORS.low;
                        return (
                          <tr
                            key={asset.id}
                            onClick={() => setSelectedAssetId(asset.id)}
                            className="cursor-pointer hover:bg-slate-50"
                          >
                            <td className="py-2.5 pr-3">
                              <span className="font-semibold text-[#142C45]">
                                {asset.assetName}
                              </span>
                              <span className="block text-xs text-slate-400 font-mono-data">
                                {asset.assetCode}
                              </span>
                            </td>
                            <td className="py-2.5 pr-3 text-xs capitalize">
                              {asset.assetType}
                            </td>
                            <td className="py-2.5 pr-3 text-xs">
                              {asset.district}
                            </td>
                            <td
                              className={`py-2.5 pr-3 text-right font-bold tabular-nums ${pal.text}`}
                            >
                              {assessment?.riskScore ?? 0} · {pal.label}
                            </td>
                            <td className="py-2.5 text-xs text-slate-600">
                              {assessment?.recommendedUrgency}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
