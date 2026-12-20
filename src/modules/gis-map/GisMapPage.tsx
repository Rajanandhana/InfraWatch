import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import L from 'leaflet';
import { Flame, List, Map as MapIcon, Search } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell.tsx';
import { apiFetch, RISK_COLORS } from '../../utils/api.ts';
import type { InfrastructureAsset } from '../../types/infrawatch.ts';

export function GisMapPage() {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  const [assets, setAssets] = useState<InfrastructureAsset[]>([]);
  const [districts, setDistricts] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [districtFilter, setDistrictFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [viewMode, setViewMode] = useState<'map' | 'list'>('map');
  const [selectedAsset, setSelectedAsset] =
    useState<InfrastructureAsset | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    apiFetch<{ assets: InfrastructureAsset[]; districts: string[] }>(
      '/api/assets',
    )
      .then((res) => {
        setAssets(res.assets);
        setDistricts(res.districts);
        if (res.assets.length > 0) {
          setSelectedAsset(res.assets[0]);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const filteredAssets = useMemo(() => {
    return assets.filter((a) => {
      if (
        districtFilter !== 'all' &&
        a.district.toLowerCase() !== districtFilter.toLowerCase()
      ) {
        return false;
      }
      if (typeFilter !== 'all' && a.assetType !== typeFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        if (
          !a.assetName.toLowerCase().includes(q) &&
          !a.assetCode.toLowerCase().includes(q) &&
          !a.district.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [assets, districtFilter, typeFilter, search]);

  // Initialize Leaflet map
  useEffect(() => {
    if (viewMode !== 'map' || !mapContainerRef.current) return;
    if (mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [11.4, 78.7],
      zoom: 7,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, [viewMode]);

  // Sync markers and heatmap circles
  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group || viewMode !== 'map') return;

    group.clearLayers();
    if (filteredAssets.length === 0) return;

    const bounds: L.LatLngTuple[] = [];

    for (const asset of filteredAssets) {
      const cat = asset.latestRisk?.riskCategory ?? 'low';
      const score = asset.latestRisk?.riskScore ?? 0;
      const color = RISK_COLORS[cat]?.hex ?? '#16A34A';
      const pos: L.LatLngTuple = [asset.latitude, asset.longitude];
      bounds.push(pos);

      if (showHeatmap) {
        L.circle(pos, {
          radius: 8000 + score * 260,
          color: color,
          weight: 0,
          fillColor: color,
          fillOpacity: 0.16,
          interactive: false,
        }).addTo(group);
      }

      const marker = L.circleMarker(pos, {
        radius: 9,
        color: '#FFFFFF',
        weight: 2,
        fillColor: color,
        fillOpacity: 0.95,
      }).addTo(group);

      const topFactor =
        asset.latestRisk?.contributingFactors?.[0]?.label ??
        'Condition telemetry';

      const popupEl = document.createElement('div');
      popupEl.style.minWidth = '200px';
      popupEl.style.fontFamily = 'sans-serif';

      const metaEl = document.createElement('div');
      metaEl.style.fontSize = '11px';
      metaEl.style.color = '#64748b';
      metaEl.textContent = `${asset.assetCode} · ${asset.assetType.toUpperCase()}${asset.isDemoLocation ? ' · Demo Coord' : ''}`;

      const titleEl = document.createElement('div');
      titleEl.style.fontWeight = '700';
      titleEl.style.fontSize = '13px';
      titleEl.style.color = '#142C45';
      titleEl.style.margin = '2px 0';
      titleEl.textContent = asset.assetName;

      const scoreEl = document.createElement('div');
      scoreEl.style.fontSize = '12px';
      scoreEl.style.margin = '4px 0';
      scoreEl.textContent = `Risk Score: ${score}/100`;
      scoreEl.style.color = color;
      scoreEl.style.fontWeight = '700';

      const insEl = document.createElement('div');
      insEl.style.fontSize = '11px';
      insEl.style.color = '#475569';
      insEl.textContent = `Last Inspection: ${asset.lastInspectionDate ?? 'Pending'}`;

      const driverEl = document.createElement('div');
      driverEl.style.fontSize = '11px';
      driverEl.style.color = '#475569';
      driverEl.textContent = `Key Driver: ${topFactor}`;

      popupEl.append(metaEl, titleEl, scoreEl, insEl, driverEl);
      marker.bindPopup(popupEl);

      marker.on('click', () => {
        setSelectedAsset(asset);
      });
    }

    if (bounds.length > 0) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 11 });
    }
  }, [filteredAssets, showHeatmap, viewMode]);

  return (
    <AppShell
      title="Geospatial Infrastructure Risk Map"
      subtitle="Interactive GIS map visualizing roads, bridges, culverts, risk tiers, and spatial heatmap density."
    >
      <div className="space-y-4">
        {/* Controls */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col lg:flex-row gap-3 justify-between">
          <div className="flex flex-wrap gap-3 flex-1">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search map assets..."
                className="w-full min-h-[40px] pl-9 pr-3 rounded-lg border border-slate-300 text-xs"
              />
            </div>

            <select
              value={districtFilter}
              onChange={(e) => setDistrictFilter(e.target.value)}
              className="min-h-[40px] px-3 rounded-lg border border-slate-300 text-xs bg-white"
            >
              <option value="all">All Districts</option>
              {districts.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="min-h-[40px] px-3 rounded-lg border border-slate-300 text-xs bg-white"
            >
              <option value="all">All Asset Types</option>
              <option value="road">Roads</option>
              <option value="bridge">Bridges</option>
              <option value="culvert">Culverts</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowHeatmap((s) => !s)}
              className={`min-h-[40px] px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 ${
                showHeatmap
                  ? 'bg-[#EA580C]/10 border-[#EA580C]/40 text-[#C2410C]'
                  : 'border-slate-300 text-slate-600'
              }`}
            >
              <Flame className="w-3.5 h-3.5" />
              Risk Heatmap
            </button>

            <div className="flex items-center p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setViewMode('map')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1 ${
                  viewMode === 'map'
                    ? 'bg-white text-[#142C45] shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                <MapIcon className="w-3.5 h-3.5" />
                Map
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1 ${
                  viewMode === 'list'
                    ? 'bg-white text-[#142C45] shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                List
              </button>
            </div>
          </div>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-1 text-xs text-slate-600">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-[#16A34A]" /> Low (0–24)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-[#D97706]" /> Moderate
              (25–49)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-[#EA580C]" /> High (50–74)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-[#DC2626]" /> Critical
              (75–100)
            </span>
          </div>
          <span className="text-[11px] text-slate-500">
            Coordinates marked &quot;Demo Location&quot; represent illustrative
            regional corridors.
          </span>
        </div>

        {loading ? (
          <div className="h-[480px] rounded-xl bg-slate-200 animate-pulse" />
        ) : viewMode === 'map' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div ref={mapContainerRef} className="w-full h-[460px] lg:h-[560px]" />
            </div>

            <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200 p-5 flex flex-col justify-between space-y-4">
              {selectedAsset ? (
                <div className="space-y-4">
                  <div>
                    <p className="text-xs font-mono-data text-slate-500">
                      {selectedAsset.assetCode} ·{' '}
                      {selectedAsset.assetType.toUpperCase()}
                      {selectedAsset.isDemoLocation ? ' · Demo Location' : ''}
                    </p>
                    <h2 className="text-lg font-bold text-[#142C45] mt-1">
                      {selectedAsset.assetName}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {selectedAsset.district} · {selectedAsset.location}
                    </p>
                  </div>

                  <div className="p-4 rounded-lg bg-[#F4F7FA] space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Risk Index</span>
                      <span
                        className={`font-bold tabular-nums ${
                          RISK_COLORS[
                            selectedAsset.latestRisk?.riskCategory ?? 'low'
                          ]?.text
                        }`}
                      >
                        {selectedAsset.latestRisk?.riskScore ?? 0} / 100 ·{' '}
                        {
                          RISK_COLORS[
                            selectedAsset.latestRisk?.riskCategory ?? 'low'
                          ]?.label
                        }
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Last Inspection</span>
                      <span className="font-semibold tabular-nums">
                        {selectedAsset.lastInspectionDate ?? 'Pending'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Coordinates</span>
                      <span className="font-mono-data">
                        {selectedAsset.latitude.toFixed(4)},{' '}
                        {selectedAsset.longitude.toFixed(4)}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-xs font-bold text-[#142C45]">
                      Primary Risk Factors
                    </p>
                    {selectedAsset.latestRisk?.contributingFactors
                      ?.slice(0, 3)
                      .map((f) => (
                        <p key={f.feature} className="text-xs text-slate-600">
                          {f.label}: {f.value} ({f.direction === 'increases' ? '+' : '-'}
                          {f.impact} pts)
                        </p>
                      ))}
                  </div>

                  <Link
                    to={`/app/infrastructure/${selectedAsset.id}`}
                    className="w-full min-h-[44px] rounded-lg bg-[#142C45] hover:bg-[#1C3D5E] text-white text-xs font-semibold flex items-center justify-center"
                  >
                    View Details
                  </Link>
                </div>
              ) : (
                <p className="text-sm text-slate-500">
                  Select a marker on the map to view asset risk intelligence.
                </p>
              )}

              <div className="pt-4 border-t border-slate-100 max-h-48 overflow-y-auto space-y-1.5">
                <p className="text-[11px] font-semibold text-slate-400">
                  Filtered Markers ({filteredAssets.length})
                </p>
                {filteredAssets.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => {
                      setSelectedAsset(a);
                      mapRef.current?.setView([a.latitude, a.longitude], 11);
                    }}
                    className={`w-full text-left px-2.5 py-2 rounded-lg text-xs flex items-center justify-between transition-colors ${
                      selectedAsset?.id === a.id
                        ? 'bg-[#2675C9]/10 text-[#142C45] font-semibold'
                        : 'hover:bg-slate-50 text-slate-600'
                    }`}
                  >
                    <span className="truncate pr-2">{a.assetName}</span>
                    <span className="font-mono-data shrink-0">
                      {a.latestRisk?.riskScore ?? 0}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="p-4 font-medium">Asset</th>
                  <th className="p-4 font-medium">District</th>
                  <th className="p-4 font-medium">Coordinates</th>
                  <th className="p-4 font-medium text-right">Risk Score</th>
                  <th className="p-4 font-medium text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAssets.map((a) => {
                  const cat = a.latestRisk?.riskCategory ?? 'low';
                  const pal = RISK_COLORS[cat] ?? RISK_COLORS.low;
                  return (
                    <tr key={a.id}>
                      <td className="p-4">
                        <p className="font-semibold text-[#142C45]">
                          {a.assetName}
                        </p>
                        <p className="text-xs text-slate-400 font-mono-data">
                          {a.assetCode} · {a.assetType}
                        </p>
                      </td>
                      <td className="p-4 text-xs">{a.district}</td>
                      <td className="p-4 text-xs font-mono-data">
                        {a.latitude.toFixed(4)}, {a.longitude.toFixed(4)}
                        {a.isDemoLocation ? ' (Demo)' : ''}
                      </td>
                      <td
                        className={`p-4 text-right font-bold tabular-nums ${pal.text}`}
                      >
                        {a.latestRisk?.riskScore ?? 0} · {pal.label}
                      </td>
                      <td className="p-4 text-right">
                        <Link
                          to={`/app/infrastructure/${a.id}`}
                          className="text-xs font-semibold text-[#2675C9] hover:underline"
                        >
                          View Details
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AppShell>
  );
}
