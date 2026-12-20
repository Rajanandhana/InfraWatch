import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  Loader2,
  Sparkles,
  Upload,
} from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell.tsx';
import { ResilientImage } from '../../components/ui/ResilientImage.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiFetch, uploadImageFile } from '../../utils/api.ts';
import type {
  AssetType,
  InfrastructureAsset,
  InspectionRecord,
  VisionAnalysisResult,
} from '../../types/infrawatch.ts';

const DAMAGE_CATEGORIES: Record<AssetType, string[]> = {
  road: [
    'Potholes',
    'Surface cracks',
    'Road deformation',
    'Waterlogging',
    'Surface deterioration',
  ],
  bridge: [
    'Concrete cracks',
    'Corrosion',
    'Structural deterioration',
    'Water damage',
    'Visible deformation',
  ],
  culvert: [
    'Blockage',
    'Erosion',
    'Cracks',
    'Drainage obstruction',
    'Water damage',
  ],
};

export function InspectionsPage() {
  const { profile } = useAuth();
  const canSubmit =
    profile?.role === 'super_admin' ||
    profile?.role === 'engineer' ||
    profile?.role === 'inspector';

  const [assets, setAssets] = useState<InfrastructureAsset[]>([]);
  const [inspections, setInspections] = useState<InspectionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [severityFilter, setSeverityFilter] = useState('all');

  const [selectedAssetId, setSelectedAssetId] = useState<number>(0);
  const [inspectionDate, setInspectionDate] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [inspectionType, setInspectionType] = useState('routine');
  const [damageCategory, setDamageCategory] = useState('Potholes');
  const [severity, setSeverity] = useState<
    'low' | 'moderate' | 'high' | 'critical'
  >('moderate');
  const [description, setDescription] = useState('');
  const [locationNotes, setLocationNotes] = useState('');
  const [recommendedAction, setRecommendedAction] = useState(
    'Schedule preventive maintenance',
  );
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [lastUploadedPreview, setLastUploadedPreview] = useState<{
    dataUrl: string;
    mimeType: string;
  } | null>(null);
  const [visionResult, setVisionResult] = useState<VisionAnalysisResult | null>(
    null,
  );
  const [visionBusy, setVisionBusy] = useState(false);
  const [visionError, setVisionError] = useState<string | null>(null);
  const [verifiedManual, setVerifiedManual] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [assetsRes, insRes] = await Promise.all([
        apiFetch<{ assets: InfrastructureAsset[] }>('/api/assets'),
        apiFetch<{ inspections: InspectionRecord[] }>(
          `/api/inspections?severity=${severityFilter}`,
        ),
      ]);
      setAssets(assetsRes.assets);
      setInspections(insRes.inspections);
      if (assetsRes.assets.length > 0 && selectedAssetId === 0) {
        const first = assetsRes.assets[0];
        setSelectedAssetId(first.id);
        setDamageCategory(DAMAGE_CATEGORIES[first.assetType][0]);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load inspections',
      );
    } finally {
      setLoading(false);
    }
  }, [severityFilter, selectedAssetId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const selectedAsset = assets.find((a) => a.id === selectedAssetId) ?? null;
  const availableCategories =
    DAMAGE_CATEGORIES[selectedAsset?.assetType ?? 'road'];

  const handleAssetChange = (id: number) => {
    setSelectedAssetId(id);
    const found = assets.find((a) => a.id === id);
    if (found) {
      setDamageCategory(DAMAGE_CATEGORIES[found.assetType][0]);
    }
  };

  const handlePhotoUpload = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setVisionError(null);
    try {
      const { url, dataUrl } = await uploadImageFile(file);
      setImageUrls((prev) => [...prev, url]);
      setLastUploadedPreview({ dataUrl, mimeType: file.type });
      setVisionResult(null);
      setVerifiedManual(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Photo upload failed');
    }
  };

  const handleAnalyzePhoto = async () => {
    if (!lastUploadedPreview || !selectedAsset) return;
    setVisionBusy(true);
    setVisionError(null);
    try {
      const res = await apiFetch<{ analysis: VisionAnalysisResult }>(
        '/api/inspections/analyze-photo',
        {
          method: 'POST',
          body: JSON.stringify({
            imageDataUrl: lastUploadedPreview.dataUrl,
            mimeType: lastUploadedPreview.mimeType,
            assetType: selectedAsset.assetType,
          }),
        },
      );
      setVisionResult(res.analysis);
      setSeverity(res.analysis.observedSeverity);
      if (availableCategories.includes(res.analysis.observedCategory)) {
        setDamageCategory(res.analysis.observedCategory);
      }
      if (!description.trim()) {
        setDescription(res.analysis.summary);
      }
    } catch (err) {
      setVisionError(
        err instanceof Error
          ? err.message
          : 'AI visual screening unavailable. Please enter verified observations manually.',
      );
    } finally {
      setVisionBusy(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (visionResult && !verifiedManual) {
      setError(
        'Please confirm manual inspector verification of the AI visual screening notes before submitting.',
      );
      return;
    }
    setSubmitting(true);
    setError(null);
    setSuccessMsg(null);
    try {
      await apiFetch('/api/inspections', {
        method: 'POST',
        body: JSON.stringify({
          assetId: selectedAssetId,
          inspectorName: profile?.fullName,
          inspectionDate,
          inspectionType,
          damageCategory,
          severity,
          description,
          locationNotes,
          recommendedAction,
          imageUrls,
          aiVisionAnalysis: visionResult
            ? { ...visionResult, verifiedByInspector: verifiedManual }
            : null,
        }),
      });
      setDescription('');
      setLocationNotes('');
      setImageUrls([]);
      setLastUploadedPreview(null);
      setVisionResult(null);
      setVerifiedManual(false);
      setSuccessMsg(
        'Inspection report saved and asset risk index recalculated.',
      );
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  const allPhotos = inspections.flatMap((ins) =>
    (ins.imageUrls ?? []).map((url) => ({
      url,
      assetCode: ins.assetCode,
      assetName: ins.assetName,
      damageCategory: ins.damageCategory,
      severity: ins.severity,
      date: ins.inspectionDate,
    })),
  );

  return (
    <AppShell
      title="Field Inspections & Damage Reports"
      subtitle="Submit verified damage observations, upload site photographs, and update asset risk telemetry."
    >
      <div className="space-y-6">
        {error && (
          <div className="p-3 rounded-lg bg-[#DC2626]/10 border border-[#DC2626]/30 text-xs text-[#B91C1C]">
            {error}
          </div>
        )}
        {successMsg && (
          <div className="p-3 rounded-lg bg-[#16A34A]/10 border border-[#16A34A]/30 text-xs text-[#15803D] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>{successMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Submission Form */}
          {canSubmit && (
            <form
              onSubmit={handleSubmit}
              className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-6 space-y-4 h-fit"
            >
              <div className="flex items-center gap-2">
                <ClipboardCheck className="w-5 h-5 text-[#2675C9]" />
                <h2 className="text-base font-bold text-[#142C45]">
                  Log Field Inspection
                </h2>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Infrastructure Asset
                </label>
                <select
                  value={selectedAssetId}
                  onChange={(e) => handleAssetChange(Number(e.target.value))}
                  className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm bg-white"
                >
                  {assets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.assetCode} — {a.assetName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Inspection Date
                  </label>
                  <input
                    type="date"
                    required
                    value={inspectionDate}
                    onChange={(e) => setInspectionDate(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Inspection Type
                  </label>
                  <select
                    value={inspectionType}
                    onChange={(e) => setInspectionType(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    <option value="routine">Routine Inspection</option>
                    <option value="post_monsoon">Post-Monsoon Audit</option>
                    <option value="structural_audit">Structural Audit</option>
                    <option value="emergency">Emergency Assessment</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Damage Category
                  </label>
                  <select
                    value={damageCategory}
                    onChange={(e) => setDamageCategory(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    {availableCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Severity
                  </label>
                  <select
                    value={severity}
                    onChange={(e) =>
                      setSeverity(
                        e.target.value as
                          | 'low'
                          | 'moderate'
                          | 'high'
                          | 'critical',
                      )
                    }
                    className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    <option value="low">Low</option>
                    <option value="moderate">Moderate</option>
                    <option value="high">High</option>
                    <option value="critical">Critical</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Exact Span / Chainage Location
                </label>
                <input
                  value={locationNotes}
                  onChange={(e) => setLocationNotes(e.target.value)}
                  placeholder="e.g. Pier P3 Northbound / KM 34+200"
                  className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Damage Observation Description
                </label>
                <textarea
                  required
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe visible surface defects, crack dimensions, drainage flow..."
                  className="w-full p-3 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Recommended Field Action
                </label>
                <input
                  value={recommendedAction}
                  onChange={(e) => setRecommendedAction(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              {/* Photo Upload + Optional Vision Screening */}
              <div className="p-3.5 rounded-lg bg-[#F4F7FA] border border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs font-semibold cursor-pointer hover:bg-slate-50">
                    <Upload className="w-4 h-4 text-[#2675C9]" />
                    <span>Upload Photograph</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => handlePhotoUpload(e.target.files?.[0])}
                    />
                  </label>

                  {lastUploadedPreview && (
                    <button
                      type="button"
                      disabled={visionBusy}
                      onClick={handleAnalyzePhoto}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#21A69A] hover:bg-[#1B8E83] text-white text-xs font-semibold disabled:opacity-60"
                    >
                      {visionBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      <span>Screen Photo with AI Vision</span>
                    </button>
                  )}
                </div>

                {imageUrls.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {imageUrls.map((url, idx) => (
                      <div
                        key={idx}
                        className="w-20 h-14 rounded-lg overflow-hidden border border-slate-200"
                      >
                        <ResilientImage
                          src={url}
                          alt="Inspection attachment"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {visionError && (
                  <p className="text-xs text-[#B91C1C]">{visionError}</p>
                )}

                {visionResult && (
                  <div className="p-3 rounded-lg bg-white border border-slate-200 space-y-2 text-xs">
                    <p className="font-bold text-[#142C45]">
                      AI Visual Screening Draft (Verification Required)
                    </p>
                    <p className="text-slate-600">
                      Detected: <strong>{visionResult.observedCategory}</strong>{' '}
                      ({visionResult.observedSeverity})
                    </p>
                    <p className="text-slate-500">
                      {visionResult.confidenceNote}
                    </p>
                    <label className="flex items-start gap-2 pt-1 cursor-pointer font-medium text-[#142C45]">
                      <input
                        type="checkbox"
                        checked={verifiedManual}
                        onChange={(e) => setVerifiedManual(e.target.checked)}
                        className="mt-0.5"
                      />
                      <span>
                        I have inspected the image and verified these
                        observations manually.
                      </span>
                    </label>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[44px] rounded-lg bg-[#142C45] hover:bg-[#1C3D5E] text-white font-semibold text-sm disabled:opacity-60"
              >
                {submitting ? 'Submitting Report...' : 'Submit Inspection Report'}
              </button>
            </form>
          )}

          {/* Inspection History & Photo Gallery */}
          <div
            className={`${canSubmit ? 'lg:col-span-7' : 'lg:col-span-12'} space-y-6`}
          >
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-base font-bold text-[#142C45]">
                  Submitted Inspection Records ({inspections.length})
                </h2>
                <select
                  value={severityFilter}
                  onChange={(e) => setSeverityFilter(e.target.value)}
                  className="min-h-[38px] px-3 rounded-lg border border-slate-300 text-xs bg-white"
                >
                  <option value="all">All Severities</option>
                  <option value="critical">Critical</option>
                  <option value="high">High</option>
                  <option value="moderate">Moderate</option>
                  <option value="low">Low</option>
                </select>
              </div>

              {loading ? (
                <div className="h-48 rounded-lg bg-slate-100 animate-pulse" />
              ) : inspections.length === 0 ? (
                <p className="text-sm text-slate-500 py-6 text-center">
                  No inspection reports match the current filter.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {inspections.map((ins) => (
                    <div key={ins.id} className="py-4 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <Link
                            to={`/app/infrastructure/${ins.assetId}`}
                            className="text-sm font-bold text-[#142C45] hover:text-[#2675C9]"
                          >
                            {ins.assetCode} · {ins.assetName}
                          </Link>
                          <p className="text-xs text-slate-500">
                            {ins.damageCategory} ·{' '}
                            <span className="capitalize font-semibold">
                              {ins.severity}
                            </span>{' '}
                            · {ins.inspectorName}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 text-xs text-slate-400 tabular-nums">
                          <span>{ins.inspectionDate}</span>
                          <Link
                            to={`/app/infrastructure/${ins.assetId}`}
                            className="text-[#2675C9] p-1"
                            aria-label="Inspect asset"
                          >
                            <Eye className="w-4 h-4" />
                          </Link>
                        </div>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {ins.description}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Recommended Action: {ins.recommendedAction}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Inspection Photograph Gallery */}
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Camera className="w-4 h-4 text-[#2675C9]" />
                <h3 className="text-sm font-bold text-[#142C45]">
                  Inspection Photograph Gallery
                </h3>
              </div>
              {allPhotos.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No field inspection photographs uploaded yet.
                </p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {allPhotos.slice(0, 9).map((p, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg overflow-hidden border border-slate-200 bg-[#F4F7FA]"
                    >
                      <div className="h-28 overflow-hidden">
                        <ResilientImage
                          src={p.url}
                          alt={`${p.assetCode} ${p.damageCategory}`}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="p-2 text-[11px]">
                        <p className="font-semibold text-[#142C45] truncate">
                          {p.assetCode} · {p.damageCategory}
                        </p>
                        <p className="text-slate-500 capitalize">
                          {p.severity} · {p.date}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
