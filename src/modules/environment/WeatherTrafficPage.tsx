import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CloudRain,
  Download,
  RefreshCw,
  Upload,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AppShell } from '../../components/layout/AppShell.tsx';
import { apiFetch } from '../../utils/api.ts';
import type {
  EnvironmentalRecord,
  InfrastructureAsset,
  TrafficRecord,
} from '../../types/infrawatch.ts';

interface EnvPayload {
  weatherRecords: EnvironmentalRecord[];
  trafficRecords: TrafficRecord[];
  missingDataWarnings: Array<{
    assetId: number;
    assetCode: string;
    assetName: string;
    missing: string[];
  }>;
}

export function WeatherTrafficPage() {
  const [assets, setAssets] = useState<InfrastructureAsset[]>([]);
  const [data, setData] = useState<EnvPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [assetId, setAssetId] = useState(0);
  const [rainfall, setRainfall] = useState('165');
  const [temperature, setTemperature] = useState('34');
  const [floodIndex, setFloodIndex] = useState('0.55');
  const [weatherSource, setWeatherSource] = useState('IMD Station Manual Entry');

  const [adt, setAdt] = useState('24000');
  const [heavyPct, setHeavyPct] = useState('28');
  const [trafficSource, setTrafficSource] = useState('Highway Traffic Count');

  const [csvKind, setCsvKind] = useState<'weather' | 'traffic'>('weather');
  const [syncingOpenMeteo, setSyncingOpenMeteo] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [assetsRes, envRes] = await Promise.all([
        apiFetch<{ assets: InfrastructureAsset[] }>('/api/assets'),
        apiFetch<EnvPayload>('/api/environment/records'),
      ]);
      setAssets(assetsRes.assets);
      setData(envRes);
      if (assetsRes.assets.length > 0 && assetId === 0) {
        setAssetId(assetsRes.assets[0].id);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load exposure records',
      );
    } finally {
      setLoading(false);
    }
  }, [assetId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleWeatherSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    try {
      await apiFetch('/api/environment/weather', {
        method: 'POST',
        body: JSON.stringify({
          assetId,
          rainfall: Number(rainfall),
          temperature: Number(temperature),
          floodExposureIndex: Number(floodIndex),
          dataSource: weatherSource,
        }),
      });
      setMessage('Weather observation logged and asset risk recalculated.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save weather');
    }
  };

  const handleTrafficSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    try {
      await apiFetch('/api/environment/traffic', {
        method: 'POST',
        body: JSON.stringify({
          assetId,
          averageDailyTraffic: Number(adt),
          heavyVehiclePercentage: Number(heavyPct),
          dataSource: trafficSource,
        }),
      });
      setMessage('Traffic record logged and asset risk recalculated.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save traffic');
    }
  };

  const handleCsvUpload = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setMessage(null);
    try {
      const csvText = await file.text();
      const res = await apiFetch<{
        importedCount: number;
        updatedAssets: number;
      }>('/api/environment/import-csv', {
        method: 'POST',
        body: JSON.stringify({ kind: csvKind, csvText }),
      });
      setMessage(
        `Imported ${res.importedCount} ${csvKind} records and updated ${res.updatedAssets} asset risk scores.`,
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'CSV import failed');
    }
  };

  const handleOpenMeteoSync = async () => {
    if (!assetId) return;
    setSyncingOpenMeteo(true);
    setError(null);
    setMessage(null);
    try {
      await apiFetch(`/api/environment/sync-open-meteo/${assetId}`, {
        method: 'POST',
      });
      setMessage(
        'Synced 3-day precipitation & max temperature from Open-Meteo Public API.',
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Open-Meteo sync failed');
    } finally {
      setSyncingOpenMeteo(false);
    }
  };

  const downloadSampleCsv = () => {
    const firstCode = assets[0]?.assetCode ?? 'INF-BR-101';
    const content =
      csvKind === 'weather'
        ? `assetCode,rainfallMm,temperatureC,floodExposureIndex,observationDate,dataSource\n${firstCode},210.5,33.2,0.72,2026-12-10,IMD CSV Import`
        : `assetCode,averageDailyTraffic,heavyVehiclePercentage,recordedAt,dataSource\n${firstCode},36500,32.5,2026-12-10,NHAI Traffic CSV`;
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `infrawatch-${csvKind}-template.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AppShell
      title="Weather & Traffic Exposure Analysis"
      subtitle="Ingest rainfall, flooding, and heavy axle traffic telemetry with source attribution and CSV batch import."
    >
      <div className="space-y-6">
        {error && (
          <div className="p-3 rounded-lg bg-[#DC2626]/10 border border-[#DC2626]/30 text-xs text-[#B91C1C]">
            {error}
          </div>
        )}
        {message && (
          <div className="p-3 rounded-lg bg-[#16A34A]/10 border border-[#16A34A]/30 text-xs text-[#15803D]">
            {message}
          </div>
        )}

        {/* Missing Data Warnings */}
        {data && data.missingDataWarnings.length > 0 && (
          <div className="bg-white rounded-xl border border-[#D97706]/40 p-4 space-y-2">
            <div className="flex items-center gap-2 text-[#B45309] font-bold text-xs">
              <AlertTriangle className="w-4 h-4" />
              <span>
                Missing Environmental or Traffic Telemetry (
                {data.missingDataWarnings.length} assets)
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs text-slate-600">
              {data.missingDataWarnings.map((w) => (
                <div key={w.assetId}>
                  <strong>{w.assetCode}</strong> ({w.assetName}): Missing{' '}
                  {w.missing.join(' & ')}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Input & Integration Controls */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Weather Form + Open-Meteo */}
          <form
            onSubmit={handleWeatherSubmit}
            className="bg-white rounded-xl border border-slate-200 p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#142C45]">
                Log Weather &amp; Rainfall
              </h2>
              <button
                type="button"
                disabled={syncingOpenMeteo || !assetId}
                onClick={handleOpenMeteoSync}
                className="text-xs font-semibold text-[#2675C9] hover:underline flex items-center gap-1"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${syncingOpenMeteo ? 'animate-spin' : ''}`}
                />
                Sync Open-Meteo
              </button>
            </div>

            <select
              value={assetId}
              onChange={(e) => setAssetId(Number(e.target.value))}
              className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-xs bg-white"
            >
              {assets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.assetCode} — {a.assetName}
                </option>
              ))}
            </select>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-[11px] font-medium block mb-1">
                  Rain (mm)
                </label>
                <input
                  type="number"
                  step="0.1"
                  required
                  value={rainfall}
                  onChange={(e) => setRainfall(e.target.value)}
                  className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 text-xs"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium block mb-1">
                  Temp (°C)
                </label>
                <input
                  type="number"
                  step="0.1"
                  required
                  value={temperature}
                  onChange={(e) => setTemperature(e.target.value)}
                  className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 text-xs"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium block mb-1">
                  Flood (0–1)
                </label>
                <input
                  type="number"
                  step="0.05"
                  min="0"
                  max="1"
                  required
                  value={floodIndex}
                  onChange={(e) => setFloodIndex(e.target.value)}
                  className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 text-xs"
                />
              </div>
            </div>

            <input
              value={weatherSource}
              onChange={(e) => setWeatherSource(e.target.value)}
              placeholder="Data source (e.g. IMD Station)"
              className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 text-xs"
            />

            <button
              type="submit"
              className="w-full min-h-[40px] rounded-lg bg-[#142C45] text-white text-xs font-semibold"
            >
              Save Weather Record
            </button>
          </form>

          {/* Traffic Form */}
          <form
            onSubmit={handleTrafficSubmit}
            className="bg-white rounded-xl border border-slate-200 p-5 space-y-3"
          >
            <h2 className="text-sm font-bold text-[#142C45]">
              Log Traffic Exposure
            </h2>
            <select
              value={assetId}
              onChange={(e) => setAssetId(Number(e.target.value))}
              className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-xs bg-white"
            >
              {assets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.assetCode} — {a.assetName}
                </option>
              ))}
            </select>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] font-medium block mb-1">
                  Avg Daily Traffic
                </label>
                <input
                  type="number"
                  required
                  value={adt}
                  onChange={(e) => setAdt(e.target.value)}
                  className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 text-xs"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium block mb-1">
                  Heavy Vehicles (%)
                </label>
                <input
                  type="number"
                  step="0.1"
                  required
                  value={heavyPct}
                  onChange={(e) => setHeavyPct(e.target.value)}
                  className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 text-xs"
                />
              </div>
            </div>

            <input
              value={trafficSource}
              onChange={(e) => setTrafficSource(e.target.value)}
              placeholder="Data source"
              className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 text-xs"
            />

            <button
              type="submit"
              className="w-full min-h-[40px] rounded-lg bg-[#2675C9] text-white text-xs font-semibold"
            >
              Save Traffic Count
            </button>
          </form>

          {/* CSV Batch Importer */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
            <div className="flex items-center gap-2">
              <CloudRain className="w-4 h-4 text-[#21A69A]" />
              <h2 className="text-sm font-bold text-[#142C45]">
                CSV Dataset Upload
              </h2>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Import historical IMD rainfall, OpenStreetMap, or state highway
              traffic census CSV exports matched by Asset Code.
            </p>

            <select
              value={csvKind}
              onChange={(e) =>
                setCsvKind(e.target.value as 'weather' | 'traffic')
              }
              className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-xs bg-white"
            >
              <option value="weather">Weather / Rainfall CSV</option>
              <option value="traffic">Traffic Census CSV</option>
            </select>

            <div className="flex gap-2">
              <label className="flex-1 min-h-[40px] px-3 rounded-lg bg-[#21A69A] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer">
                <Upload className="w-4 h-4" />
                <span>Upload CSV</span>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={(e) => handleCsvUpload(e.target.files?.[0])}
                />
              </label>
              <button
                type="button"
                onClick={downloadSampleCsv}
                className="min-h-[40px] px-3 rounded-lg border border-slate-300 text-xs font-medium inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                Template
              </button>
            </div>
          </div>
        </div>

        {/* Charts */}
        {!loading && data && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <h3 className="text-sm font-bold text-[#142C45] mb-3">
                Rainfall &amp; Flood Exposure by Asset
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.weatherRecords.slice(0, 10)}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="assetCode" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar
                      dataKey="rainfall"
                      name="Rainfall (mm)"
                      fill="#21A69A"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <h3 className="text-sm font-bold text-[#142C45] mb-3">
                Average Daily Traffic &amp; Heavy Axle Exposure
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.trafficRecords.slice(0, 10)}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="assetCode" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar
                      dataKey="averageDailyTraffic"
                      name="Daily Vehicles (ADT)"
                      fill="#2675C9"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}

        {/* Recent Records Tables */}
        {data && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-xl border border-slate-200 p-5 overflow-x-auto">
              <h3 className="text-sm font-bold text-[#142C45] mb-3">
                Environmental Observations ({data.weatherRecords.length})
              </h3>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3">Asset</th>
                    <th className="py-2 pr-3 text-right">Rain (mm)</th>
                    <th className="py-2 pr-3 text-right">Temp</th>
                    <th className="py-2">Source &amp; Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.weatherRecords.slice(0, 10).map((r) => (
                    <tr key={r.id}>
                      <td className="py-2 pr-3 font-semibold">{r.assetCode}</td>
                      <td className="py-2 pr-3 text-right font-mono-data">
                        {r.rainfall}
                      </td>
                      <td className="py-2 pr-3 text-right font-mono-data">
                        {r.temperature}°C
                      </td>
                      <td className="py-2 text-slate-500">
                        {r.dataSource} · {r.observationDate}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5 overflow-x-auto">
              <h3 className="text-sm font-bold text-[#142C45] mb-3">
                Traffic Census Records ({data.trafficRecords.length})
              </h3>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3">Asset</th>
                    <th className="py-2 pr-3 text-right">ADT</th>
                    <th className="py-2 pr-3 text-right">Heavy %</th>
                    <th className="py-2">Source &amp; Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.trafficRecords.slice(0, 10).map((t) => (
                    <tr key={t.id}>
                      <td className="py-2 pr-3 font-semibold">{t.assetCode}</td>
                      <td className="py-2 pr-3 text-right font-mono-data">
                        {t.averageDailyTraffic.toLocaleString()}
                      </td>
                      <td className="py-2 pr-3 text-right font-mono-data">
                        {t.heavyVehiclePercentage}%
                      </td>
                      <td className="py-2 text-slate-500">
                        {t.dataSource} · {t.recordedAt}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
