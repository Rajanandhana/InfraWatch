import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Building2,
  Edit2,
  Eye,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell.tsx';
import { ResilientImage } from '../../components/ui/ResilientImage.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiFetch, RISK_COLORS, uploadImageFile } from '../../utils/api.ts';
import type { AssetType, InfrastructureAsset } from '../../types/infrawatch.ts';

interface AssetFormState {
  assetCode: string;
  assetName: string;
  assetType: AssetType;
  subCategory: string;
  district: string;
  location: string;
  latitude: string;
  longitude: string;
  isDemoLocation: boolean;
  constructionYear: string;
  lastInspectionDate: string;
  lastMaintenanceDate: string;
  currentCondition: 'excellent' | 'good' | 'fair' | 'poor' | 'critical';
  trafficExposure: 'low' | 'moderate' | 'high' | 'severe';
  estimatedDailyUsage: string;
  importanceScore: string;
  description: string;
  imageUrls: string[];
}

const DEFAULT_FORM: AssetFormState = {
  assetCode: '',
  assetName: '',
  assetType: 'road',
  subCategory: 'Bituminous State Highway',
  district: 'Chennai',
  location: '',
  latitude: '13.0827',
  longitude: '80.2707',
  isDemoLocation: false,
  constructionYear: '2012',
  lastInspectionDate: '',
  lastMaintenanceDate: '',
  currentCondition: 'fair',
  trafficExposure: 'moderate',
  estimatedDailyUsage: '12000',
  importanceScore: '7',
  description: '',
  imageUrls: [],
};

export function InfrastructureListPage() {
  const { profile } = useAuth();
  const canEdit =
    profile?.role === 'super_admin' || profile?.role === 'engineer';
  const canDelete = profile?.role === 'super_admin';

  const [assets, setAssets] = useState<InfrastructureAsset[]>([]);
  const [districts, setDistricts] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState(
    () => searchParams.get('assetType') || 'all',
  );
  const [districtFilter, setDistrictFilter] = useState('all');
  const [riskFilter, setRiskFilter] = useState(
    () => searchParams.get('riskCategory') || 'all',
  );
  const [sortBy, setSortBy] = useState('risk_desc');
  const [page, setPage] = useState(1);
  const pageSize = 6;

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<AssetFormState>(DEFAULT_FORM);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deleteTarget, setDeleteTarget] =
    useState<InfrastructureAsset | null>(null);

  const fetchAssets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        search,
        assetType: typeFilter,
        district: districtFilter,
        riskCategory: riskFilter,
        sortBy,
      });
      const data = await apiFetch<{
        assets: InfrastructureAsset[];
        districts: string[];
      }>(`/api/assets?${qs.toString()}`);
      setAssets(data.assets);
      setDistricts(data.districts);
      setPage(1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load assets');
    } finally {
      setLoading(false);
    }
  }, [search, typeFilter, districtFilter, riskFilter, sortBy]);

  useEffect(() => {
    fetchAssets();
  }, [fetchAssets]);

  const openCreateModal = () => {
    setEditingId(null);
    setForm(DEFAULT_FORM);
    setModalOpen(true);
  };

  const openEditModal = (a: InfrastructureAsset) => {
    setEditingId(a.id);
    setForm({
      assetCode: a.assetCode,
      assetName: a.assetName,
      assetType: a.assetType,
      subCategory: a.subCategory,
      district: a.district,
      location: a.location,
      latitude: String(a.latitude),
      longitude: String(a.longitude),
      isDemoLocation: a.isDemoLocation,
      constructionYear: String(a.constructionYear),
      lastInspectionDate: a.lastInspectionDate ?? '',
      lastMaintenanceDate: a.lastMaintenanceDate ?? '',
      currentCondition: a.currentCondition,
      trafficExposure: a.trafficExposure,
      estimatedDailyUsage: String(a.estimatedDailyUsage),
      importanceScore: String(a.importanceScore),
      description: a.description,
      imageUrls: a.imageUrls ?? [],
    });
    setModalOpen(true);
  };

  const handlePhotoUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      const { url } = await uploadImageFile(file);
      setForm((prev) => ({ ...prev, imageUrls: [...prev.imageUrls, url] }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        ...form,
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
        constructionYear: Number(form.constructionYear),
        estimatedDailyUsage: Number(form.estimatedDailyUsage),
        importanceScore: Number(form.importanceScore),
      };

      if (editingId) {
        await apiFetch(`/api/assets/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch('/api/assets', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setModalOpen(false);
      await fetchAssets();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save asset');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiFetch(`/api/assets/${deleteTarget.id}`, { method: 'DELETE' });
      setDeleteTarget(null);
      await fetchAssets();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const totalPages = Math.max(1, Math.ceil(assets.length / pageSize));
  const paginated = assets.slice((page - 1) * pageSize, page * pageSize);

  return (
    <AppShell
      title="Infrastructure Registry"
      subtitle="Manage public roads, bridges, and culverts with geospatial coordinates and condition records."
    >
      <div className="space-y-6">
        {/* Toolbar */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
          <div className="flex flex-col md:flex-row gap-3 justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by asset ID, name, district, or locality..."
                className="w-full min-h-[44px] pl-10 pr-4 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#2675C9]"
              />
            </div>

            {canEdit && (
              <button
                type="button"
                onClick={openCreateModal}
                className="min-h-[44px] px-4 rounded-lg bg-[#142C45] hover:bg-[#1C3D5E] text-white text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                Add Asset
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="min-h-[40px] px-3 rounded-lg border border-slate-300 text-xs bg-white"
            >
              <option value="all">All Categories</option>
              <option value="road">Roads</option>
              <option value="bridge">Bridges</option>
              <option value="culvert">Culverts</option>
            </select>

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
              value={riskFilter}
              onChange={(e) => setRiskFilter(e.target.value)}
              className="min-h-[40px] px-3 rounded-lg border border-slate-300 text-xs bg-white"
            >
              <option value="all">All Risk Tiers</option>
              <option value="critical">Critical Risk</option>
              <option value="high">High Risk</option>
              <option value="moderate">Moderate Risk</option>
              <option value="low">Low Risk</option>
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="min-h-[40px] px-3 rounded-lg border border-slate-300 text-xs bg-white"
            >
              <option value="risk_desc">Sort: Highest Risk</option>
              <option value="risk_asc">Sort: Lowest Risk</option>
              <option value="year_asc">Sort: Oldest Built</option>
              <option value="name_asc">Sort: Name A–Z</option>
            </select>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-[#DC2626]/10 border border-[#DC2626]/30 text-xs text-[#B91C1C]">
            {error}
          </div>
        )}

        {/* Asset Cards Grid */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-72 rounded-xl bg-slate-200 animate-pulse"
              />
            ))}
          </div>
        ) : paginated.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-3">
            <Building2 className="w-10 h-10 text-slate-400 mx-auto" />
            <h3 className="text-base font-bold text-[#142C45]">
              No matching infrastructure assets
            </h3>
            <p className="text-xs text-slate-500">
              Adjust your search filters or register a new infrastructure asset.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {paginated.map((asset) => {
              const risk = asset.latestRisk;
              const pal =
                RISK_COLORS[risk?.riskCategory ?? 'low'] ?? RISK_COLORS.low;
              return (
                <div
                  key={asset.id}
                  className="bg-white rounded-xl border border-slate-200 overflow-hidden flex flex-col hover:border-[#2675C9]/45 hover:shadow-md transition-all"
                >
                  <div className="h-44 overflow-hidden">
                    <ResilientImage
                      src={asset.imageUrls?.[0]}
                      alt={asset.assetName}
                      fallbackLabel={asset.assetCode}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                    <div>
                      <p className="text-xs text-slate-500 font-mono-data">
                        {asset.assetCode} · {asset.assetType.toUpperCase()} ·{' '}
                        {asset.district}
                      </p>
                      <h3 className="text-base font-bold text-[#142C45] mt-1 leading-snug">
                        {asset.assetName}
                      </h3>
                      <p className="text-xs text-slate-600 mt-1">
                        {asset.location} · Built {asset.constructionYear}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                      <div>
                        <p className={`text-sm font-bold tabular-nums ${pal.text}`}>
                          {risk?.riskScore ?? 0}/100 · {pal.label}
                        </p>
                        <p className="text-[11px] text-slate-500 capitalize">
                          Condition: {asset.currentCondition}
                        </p>
                      </div>

                      <div className="flex items-center gap-1">
                        <Link
                          to={`/app/infrastructure/${asset.id}`}
                          aria-label={`View ${asset.assetName}`}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-slate-100 text-[#2675C9]"
                        >
                          <Eye className="w-4 h-4" />
                        </Link>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => openEditModal(asset)}
                            aria-label={`Edit ${asset.assetName}`}
                            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-slate-100 text-slate-600"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(asset)}
                            aria-label={`Delete ${asset.assetName}`}
                            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-[#DC2626]/10 text-[#DC2626]"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between bg-white rounded-xl border border-slate-200 px-4 py-3 text-xs">
            <span className="text-slate-500 tabular-nums">
              Showing page {page} of {totalPages} ({assets.length} assets)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page === 1}
                onClick={() => setPage((p) => p - 1)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page === totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-2xl w-full max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#142C45]">
                {editingId
                  ? 'Update Infrastructure Asset'
                  : 'Register Infrastructure Asset'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSave}
              className="p-6 space-y-4 overflow-y-auto"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Unique Asset ID
                  </label>
                  <input
                    required
                    disabled={Boolean(editingId)}
                    value={form.assetCode}
                    onChange={(e) =>
                      setForm({ ...form, assetCode: e.target.value })
                    }
                    placeholder="INF-RD-410"
                    className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Infrastructure Category
                  </label>
                  <select
                    value={form.assetType}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        assetType: e.target.value as AssetType,
                      })
                    }
                    className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    <option value="road">Road</option>
                    <option value="bridge">Bridge</option>
                    <option value="culvert">Culvert</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Infrastructure Name
                  </label>
                  <input
                    required
                    value={form.assetName}
                    onChange={(e) =>
                      setForm({ ...form, assetName: e.target.value })
                    }
                    placeholder="OMR Corridor Segment 4"
                    className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Road / Bridge Sub-Category
                  </label>
                  <input
                    required
                    value={form.subCategory}
                    onChange={(e) =>
                      setForm({ ...form, subCategory: e.target.value })
                    }
                    className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    District
                  </label>
                  <input
                    required
                    value={form.district}
                    onChange={(e) =>
                      setForm({ ...form, district: e.target.value })
                    }
                    className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    City or Locality
                  </label>
                  <input
                    required
                    value={form.location}
                    onChange={(e) =>
                      setForm({ ...form, location: e.target.value })
                    }
                    className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Latitude
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={form.latitude}
                    onChange={(e) =>
                      setForm({ ...form, latitude: e.target.value })
                    }
                    className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Longitude
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={form.longitude}
                    onChange={(e) =>
                      setForm({ ...form, longitude: e.target.value })
                    }
                    className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Construction Year
                  </label>
                  <input
                    type="number"
                    required
                    value={form.constructionYear}
                    onChange={(e) =>
                      setForm({ ...form, constructionYear: e.target.value })
                    }
                    className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Daily Usage (ADT)
                  </label>
                  <input
                    type="number"
                    required
                    value={form.estimatedDailyUsage}
                    onChange={(e) =>
                      setForm({ ...form, estimatedDailyUsage: e.target.value })
                    }
                    className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Current Condition
                  </label>
                  <select
                    value={form.currentCondition}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        currentCondition: e.target
                          .value as AssetFormState['currentCondition'],
                      })
                    }
                    className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    <option value="excellent">Excellent</option>
                    <option value="good">Good</option>
                    <option value="fair">Fair</option>
                    <option value="poor">Poor</option>
                    <option value="critical">Critical</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Traffic Exposure
                  </label>
                  <select
                    value={form.trafficExposure}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        trafficExposure: e.target
                          .value as AssetFormState['trafficExposure'],
                      })
                    }
                    className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    <option value="low">Low</option>
                    <option value="moderate">Moderate</option>
                    <option value="high">High</option>
                    <option value="severe">Severe</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Last Maintenance Date
                  </label>
                  <input
                    type="date"
                    value={form.lastMaintenanceDate}
                    onChange={(e) =>
                      setForm({ ...form, lastMaintenanceDate: e.target.value })
                    }
                    className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Description &amp; Structural Notes
                </label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) =>
                    setForm({ ...form, description: e.target.value })
                  }
                  className="w-full p-3 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold cursor-pointer hover:bg-slate-50">
                  <Upload className="w-4 h-4 text-[#2675C9]" />
                  <span>{uploading ? 'Uploading...' : 'Upload Asset Photo'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => handlePhotoUpload(e.target.files?.[0])}
                  />
                </label>

                <label className="flex items-center gap-2 text-xs text-slate-600">
                  <input
                    type="checkbox"
                    checked={form.isDemoLocation}
                    onChange={(e) =>
                      setForm({ ...form, isDemoLocation: e.target.checked })
                    }
                  />
                  <span>Mark coordinates as demonstration location</span>
                </label>
              </div>

              {form.imageUrls.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {form.imageUrls.map((url, idx) => (
                    <div
                      key={idx}
                      className="w-20 h-14 rounded-lg overflow-hidden border border-slate-200"
                    >
                      <ResilientImage
                        src={url}
                        alt="Uploaded asset"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-2 flex justify-end gap-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-[#142C45] text-white text-sm font-semibold disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Save Asset'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-bold text-[#142C45]">
              Confirm Asset Removal
            </h3>
            <p className="text-sm text-slate-600">
              Delete <strong>{deleteTarget.assetName}</strong> (
              {deleteTarget.assetCode}) and its associated inspection and risk
              history? This action cannot be undone.
            </p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDelete}
                className="px-4 py-2 rounded-lg bg-[#DC2626] text-white text-sm font-semibold"
              >
                Delete Asset
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
