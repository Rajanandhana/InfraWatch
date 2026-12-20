import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Cpu,
  MapPin,
  RefreshCw,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell.tsx';
import { ResilientImage } from '../../components/ui/ResilientImage.tsx';
import { RiskGauge } from '../../components/ui/RiskGauge.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiFetch, formatINR } from '../../utils/api.ts';
import type {
  EnvironmentalRecord,
  InfrastructureAsset,
  InspectionRecord,
  MaintenanceTask,
  RiskAssessment,
  TrafficRecord,
} from '../../types/infrawatch.ts';

interface AssetDetailPayload {
  asset: InfrastructureAsset;
  inspections: InspectionRecord[];
  environmentalRecords: EnvironmentalRecord[];
  trafficRecords: TrafficRecord[];
  riskAssessments: RiskAssessment[];
  maintenanceTasks: MaintenanceTask[];
}

export function AssetDetailPage() {
  const { id } = useParams();
  const { profile } = useAuth();
  const canPredict =
    profile?.role === 'super_admin' ||
    profile?.role === 'engineer' ||
    profile?.role === 'analyst';

  const [detail, setDetail] = useState<AssetDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [runningRisk, setRunningRisk] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<AssetDetailPayload>(`/api/assets/${id}`);
      setDetail(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load asset');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleRecalculate = async () => {
    if (!id) return;
    setRunningRisk(true);
    try {
      await apiFetch(`/api/risk/predict/${id}`, { method: 'POST' });
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Risk scoring failed');
    } finally {
      setRunningRisk(false);
    }
  };

  const latestRisk = detail?.riskAssessments?.[0] ?? null;

  return (
    <AppShell
      title={detail?.asset.assetName ?? 'Asset Intelligence'}
      subtitle={
        detail
          ? `${detail.asset.assetCode} · ${detail.asset.district} · ${detail.asset.location}`
          : 'Loading engineering telemetry...'
      }
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/app/infrastructure"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#2675C9] hover:underline"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Infrastructure Registry
          </Link>

          {canPredict && detail && (
            <button
              type="button"
              disabled={runningRisk}
              onClick={handleRecalculate}
              className="min-h-[42px] px-4 rounded-lg bg-[#142C45] hover:bg-[#1C3D5E] text-white text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-60"
            >
              <RefreshCw
                className={`w-4 h-4 ${runningRisk ? 'animate-spin' : ''}`}
              />
              {runningRisk
                ? 'Evaluating Model...'
                : 'Recalculate ML Risk Score'}
            </button>
          )}
        </div>

        {loading ? (
          <div className="h-72 rounded-xl bg-slate-200 animate-pulse" />
        ) : error ? (
          <div className="bg-white rounded-xl border border-[#DC2626]/30 p-6 text-sm text-[#B91C1C]">
            {error}
          </div>
        ) : detail ? (
          <>
            {/* Top Split: Asset Overview + Circular AI Risk Gauge */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 overflow-hidden">
                <div className="h-60 overflow-hidden">
                  <ResilientImage
                    src={detail.asset.imageUrls?.[0]}
                    alt={detail.asset.assetName}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-mono-data text-slate-500">
                      {detail.asset.assetCode} · {detail.asset.subCategory}
                    </span>
                    <span className="text-xs text-slate-500 flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#21A69A]" />
                      {detail.asset.latitude.toFixed(4)},{' '}
                      {detail.asset.longitude.toFixed(4)}
                      {detail.asset.isDemoLocation ? ' (Demo Location)' : ''}
                    </span>
                  </div>
                  <p className="text-sm text-slate-700 leading-relaxed">
                    {detail.asset.description || 'No description provided.'}
                  </p>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-3 border-t border-slate-100 text-xs">
                    <div>
                      <p className="text-slate-500">Built Year</p>
                      <p className="font-bold text-[#142C45] mt-0.5 tabular-nums">
                        {detail.asset.constructionYear}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Condition</p>
                      <p className="font-bold text-[#142C45] mt-0.5 capitalize">
                        {detail.asset.currentCondition}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Daily Traffic</p>
                      <p className="font-bold text-[#142C45] mt-0.5 tabular-nums">
                        {detail.asset.estimatedDailyUsage.toLocaleString()}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Last Maintained</p>
                      <p className="font-bold text-[#142C45] mt-0.5 tabular-nums">
                        {detail.asset.lastMaintenanceDate ?? 'Not logged'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Risk Score Card */}
              <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-6 flex flex-col justify-between space-y-5">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-bold text-[#142C45]">
                      Deterioration Risk Assessment
                    </h2>
                    <p className="text-xs text-slate-500">
                      {latestRisk?.modelVersion ?? 'InfraRisk-GBDT-RF-v1.0-Demo'}
                    </p>
                  </div>
                  <Cpu className="w-5 h-5 text-[#2675C9]" />
                </div>

                {latestRisk ? (
                  <>
                    <div className="flex flex-col sm:flex-row items-center gap-6">
                      <RiskGauge
                        score={latestRisk.riskScore}
                        category={latestRisk.riskCategory}
                      />
                      <div className="space-y-2 text-xs flex-1">
                        <p className="font-semibold text-[#142C45]">
                          Recommended Urgency:
                        </p>
                        <p className="text-slate-700 leading-relaxed">
                          {latestRisk.recommendedUrgency}
                        </p>
                        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 tabular-nums">
                          <div>
                            <span className="text-slate-400 block">GBDT</span>
                            <span className="font-bold">{latestRisk.gbdtScore}</span>
                          </div>
                          <div>
                            <span className="text-slate-400 block">RF</span>
                            <span className="font-bold">{latestRisk.rfScore}</span>
                          </div>
                          <div>
                            <span className="text-slate-400 block">Base</span>
                            <span className="font-bold">
                              {latestRisk.baselineScore}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <p className="text-xs text-slate-600 leading-relaxed bg-[#F4F7FA] p-3.5 rounded-lg">
                      {latestRisk.explanation}
                    </p>
                  </>
                ) : (
                  <p className="text-sm text-slate-500">
                    No risk assessment generated yet.
                  </p>
                )}
              </div>
            </div>

            {/* Explainable AI Drivers */}
            {latestRisk && (
              <div className="bg-white rounded-xl border border-slate-200 p-6">
                <h3 className="text-sm font-bold text-[#142C45]">
                  Explainable AI Feature Attribution
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Marginal contribution of each engineered variable relative to
                  corpus baseline
                </p>
                <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                  {latestRisk.contributingFactors.slice(0, 8).map((factor) => {
                    const isInc = factor.direction === 'increases';
                    return (
                      <div
                        key={factor.feature}
                        className="p-3.5 rounded-lg border border-slate-100 bg-[#F4F7FA]/60 space-y-1"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-[#142C45] flex items-center gap-1.5">
                            {isInc ? (
                              <TrendingUp className="w-3.5 h-3.5 text-[#DC2626]" />
                            ) : (
                              <TrendingDown className="w-3.5 h-3.5 text-[#16A34A]" />
                            )}
                            {factor.label}
                          </span>
                          <span
                            className={`font-mono-data font-bold ${
                              isInc ? 'text-[#DC2626]' : 'text-[#16A34A]'
                            }`}
                          >
                            {isInc ? '+' : '-'}
                            {factor.impact} pts ({factor.value})
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600">
                          {factor.description}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Inspections & Maintenance History */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
                <h3 className="text-sm font-bold text-[#142C45]">
                  Field Inspection History ({detail.inspections.length})
                </h3>
                {detail.inspections.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No inspection reports logged yet.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {detail.inspections.map((ins) => (
                      <div key={ins.id} className="py-3 space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-[#142C45]">
                            {ins.damageCategory} ·{' '}
                            <span className="capitalize">{ins.severity}</span>
                          </span>
                          <span className="text-slate-400 tabular-nums">
                            {ins.inspectionDate}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600">
                          {ins.description}
                        </p>
                        {ins.imageUrls?.length > 0 && (
                          <div className="flex gap-2">
                            {ins.imageUrls.map((url, idx) => (
                              <div
                                key={idx}
                                className="w-24 h-16 rounded-lg overflow-hidden border border-slate-200"
                              >
                                <ResilientImage
                                  src={url}
                                  alt={ins.damageCategory}
                                  className="w-full h-full object-cover"
                                />
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
                <h3 className="text-sm font-bold text-[#142C45]">
                  Maintenance &amp; Environmental Records
                </h3>
                <div className="space-y-3">
                  {detail.maintenanceTasks.map((t) => (
                    <div
                      key={t.id}
                      className="p-3 rounded-lg border border-slate-200 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-[#142C45] capitalize">
                          {t.status.replace('_', ' ')} · {t.priority}
                        </span>
                        <span className="font-mono-data text-slate-500">
                          {formatINR(t.estimatedCost)}
                        </span>
                      </div>
                      <p className="text-slate-700">{t.recommendedAction}</p>
                      <p className="text-slate-400">
                        {t.assignedTeam} · Due {t.dueDate}
                      </p>
                    </div>
                  ))}
                  {detail.environmentalRecords.map((e) => (
                    <div
                      key={e.id}
                      className="p-3 rounded-lg bg-[#F4F7FA] text-xs flex items-center justify-between"
                    >
                      <span>
                        Rainfall {e.rainfall} mm · Temp {e.temperature}°C ·{' '}
                        {e.dataSource}
                      </span>
                      <span className="text-slate-400 tabular-nums">
                        {e.observationDate}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>
        ) : null}
      </div>
    </AppShell>
  );
}
