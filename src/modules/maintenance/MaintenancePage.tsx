import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Plus,
  ShieldAlert,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell.tsx';
import { ResilientImage } from '../../components/ui/ResilientImage.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import {
  apiFetch,
  formatINR,
  RISK_COLORS,
  uploadImageFile,
} from '../../utils/api.ts';
import type {
  MaintenanceTask,
  UserProfile,
} from '../../types/infrawatch.ts';

interface RecommendationItem {
  assetId: number;
  assetCode: string;
  assetName: string;
  assetType: string;
  district: string;
  riskScore: number;
  riskCategory: string;
  importanceScore: number;
  priorityScore: number;
  priorityLevel: 'low' | 'medium' | 'high' | 'urgent';
  suggestedAction: string;
  reason: string;
  requiresHumanReview: boolean;
}

export function MaintenancePage() {
  const { profile } = useAuth();
  const canSchedule =
    profile?.role === 'super_admin' || profile?.role === 'engineer';

  const [tasks, setTasks] = useState<MaintenanceTask[]>([]);
  const [recommendations, setRecommendations] = useState<RecommendationItem[]>(
    [],
  );
  const [engineers, setEngineers] = useState<UserProfile[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [scheduleModal, setScheduleModal] =
    useState<RecommendationItem | null>(null);
  const [assignedTeam, setAssignedTeam] = useState('District Structural Unit');
  const [assignedUserId, setAssignedUserId] = useState('');
  const [estimatedCost, setEstimatedCost] = useState('450000');
  const [dueDate, setDueDate] = useState('2027-01-15');
  const [actionText, setActionText] = useState('');
  const [engineerReviewed, setEngineerReviewed] = useState(true);

  const [updatingTask, setUpdatingTask] = useState<MaintenanceTask | null>(
    null,
  );
  const [nextStatus, setNextStatus] = useState('in_progress');
  const [completionNotes, setCompletionNotes] = useState('');
  const [repairImages, setRepairImages] = useState<string[]>([]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const maintRes = await apiFetch<{
        tasks: MaintenanceTask[];
        recommendations: RecommendationItem[];
      }>(`/api/maintenance?status=${statusFilter}`);
      setTasks(maintRes.tasks);
      setRecommendations(maintRes.recommendations);

      if (canSchedule) {
        const usersRes = await apiFetch<{ users: UserProfile[] }>(
          '/api/admin/users',
        ).catch(() => ({ users: [] }));
        setEngineers(
          usersRes.users.filter(
            (u) => u.role === 'engineer' || u.role === 'super_admin',
          ),
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load maintenance plans',
      );
    } finally {
      setLoading(false);
    }
  }, [statusFilter, canSchedule]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openApproveModal = (rec: RecommendationItem) => {
    setScheduleModal(rec);
    setActionText(rec.suggestedAction);
    setEngineerReviewed(true);
  };

  const handleScheduleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!scheduleModal || !engineerReviewed) return;
    try {
      await apiFetch('/api/maintenance', {
        method: 'POST',
        body: JSON.stringify({
          assetId: scheduleModal.assetId,
          assignedUserId: assignedUserId ? Number(assignedUserId) : null,
          assignedTeam,
          priority: scheduleModal.priorityLevel,
          recommendedAction: actionText,
          reason: scheduleModal.reason,
          estimatedCost: Number(estimatedCost),
          dueDate,
          reviewedByEngineer: engineerReviewed,
        }),
      });
      setScheduleModal(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to schedule task');
    }
  };

  const openTaskUpdate = (t: MaintenanceTask) => {
    setUpdatingTask(t);
    setNextStatus(t.status);
    setCompletionNotes(t.completionNotes || '');
    setRepairImages(t.repairImageUrls || []);
  };

  const handleRepairPhoto = async (file: File | undefined) => {
    if (!file) return;
    try {
      const { url } = await uploadImageFile(file);
      setRepairImages((prev) => [...prev, url]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    }
  };

  const handleTaskUpdateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!updatingTask) return;
    try {
      await apiFetch(`/api/maintenance/${updatingTask.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: nextStatus,
          completionNotes,
          repairImageUrls: repairImages,
        }),
      });
      setUpdatingTask(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update task');
    }
  };

  return (
    <AppShell
      title="Predictive Maintenance Planner & Tracking"
      subtitle="Engineer-reviewed repair prioritization, crew assignment, and lifecycle verification."
    >
      <div className="space-y-6">
        {error && (
          <div className="p-3 rounded-lg bg-[#DC2626]/10 border border-[#DC2626]/30 text-xs text-[#B91C1C]">
            {error}
          </div>
        )}

        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3 text-xs text-slate-600">
          <ShieldAlert className="w-4 h-4 text-[#D97706] shrink-0" />
          <span>
            <strong>Engineering Authorization Policy:</strong> AI priority
            recommendations never auto-authorize structural repairs. Qualified
            engineers must review and schedule every work order.
          </span>
        </div>

        {/* Predictive Priority Recommendations */}
        {canSchedule && recommendations.length > 0 && (
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <h2 className="text-base font-bold text-[#142C45]">
              AI-Ranked Maintenance Recommendations ({recommendations.length})
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {recommendations.slice(0, 4).map((rec) => {
                const pal =
                  RISK_COLORS[rec.riskCategory] ?? RISK_COLORS.low;
                return (
                  <div
                    key={rec.assetId}
                    className="p-4 rounded-xl border border-slate-200 space-y-2.5 flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono-data text-slate-500">
                          {rec.assetCode} · {rec.district}
                        </span>
                        <span className={`font-bold tabular-nums ${pal.text}`}>
                          Risk {rec.riskScore}/100 · Priority {rec.priorityScore}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-[#142C45] mt-1">
                        {rec.assetName}
                      </h3>
                      <p className="text-xs font-semibold text-[#2675C9] mt-1">
                        Suggested: {rec.suggestedAction}
                      </p>
                      <p className="text-xs text-slate-500 mt-1 line-clamp-2">
                        {rec.reason}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openApproveModal(rec)}
                      className="min-h-[40px] px-3 rounded-lg bg-[#142C45] hover:bg-[#1C3D5E] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Review &amp; Schedule Task
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Maintenance Lifecycle Tracker */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Wrench className="w-4 h-4 text-[#2675C9]" />
              <h2 className="text-base font-bold text-[#142C45]">
                Maintenance Task Lifecycle ({tasks.length})
              </h2>
            </div>

            <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg">
              {[
                { key: 'all', label: 'All' },
                { key: 'pending', label: 'Pending' },
                { key: 'assigned', label: 'Assigned' },
                { key: 'in_progress', label: 'In Progress' },
                { key: 'completed', label: 'Completed' },
                { key: 'verified', label: 'Verified' },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setStatusFilter(tab.key)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${
                    statusFilter === tab.key
                      ? 'bg-white text-[#142C45] shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="h-48 rounded-lg bg-slate-100 animate-pulse" />
          ) : tasks.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">
              No maintenance tasks in this lifecycle stage.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {tasks.map((t) => (
                <div
                  key={t.id}
                  className="py-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono-data text-slate-500">
                        #{t.id} · {t.assetCode}
                      </span>
                      <span className="font-semibold text-[#142C45] capitalize">
                        Status: {t.status.replace('_', ' ')}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="capitalize font-medium text-[#EA580C]">
                        {t.priority} priority
                      </span>
                      {t.reviewedByEngineer && (
                        <span className="text-[#16A34A] inline-flex items-center gap-1 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Engineer Reviewed
                        </span>
                      )}
                    </div>
                    <Link
                      to={`/app/infrastructure/${t.assetId}`}
                      className="text-sm font-bold text-[#142C45] hover:text-[#2675C9] block"
                    >
                      {t.assetName}
                    </Link>
                    <p className="text-xs text-slate-700">
                      {t.recommendedAction}
                    </p>
                    <p className="text-xs text-slate-500">
                      Team: {t.assignedTeam}
                      {t.assignedUserName ? ` (${t.assignedUserName})` : ''} ·
                      Due: {t.dueDate} · Est. Cost:{' '}
                      <span className="font-mono-data">
                        {formatINR(t.estimatedCost)}
                      </span>
                    </p>
                    {t.completionNotes && (
                      <p className="text-xs text-[#15803D]">
                        Completion Notes: {t.completionNotes}
                      </p>
                    )}
                    {t.repairImageUrls?.length > 0 && (
                      <div className="flex gap-2 pt-1">
                        {t.repairImageUrls.map((url, idx) => (
                          <div
                            key={idx}
                            className="w-20 h-14 rounded-lg overflow-hidden border border-slate-200"
                          >
                            <ResilientImage
                              src={url}
                              alt="Repair photo"
                              className="w-full h-full object-cover"
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => openTaskUpdate(t)}
                    className="min-h-[40px] px-4 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold whitespace-nowrap shrink-0"
                  >
                    Update Lifecycle
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Engineer Review & Schedule Modal */}
      {scheduleModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#142C45]">
                Schedule Reviewed Maintenance Task
              </h3>
              <button
                type="button"
                onClick={() => setScheduleModal(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleScheduleSubmit} className="space-y-3">
              <p className="text-xs text-slate-600">
                Asset: <strong>{scheduleModal.assetName}</strong> (
                {scheduleModal.assetCode})
              </p>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Recommended Action
                </label>
                <input
                  required
                  value={actionText}
                  onChange={(e) => setActionText(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Assigned Team
                  </label>
                  <input
                    required
                    value={assignedTeam}
                    onChange={(e) => setAssignedTeam(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Assign Engineer
                  </label>
                  <select
                    value={assignedUserId}
                    onChange={(e) => setAssignedUserId(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    <option value="">Unassigned (Team Queue)</option>
                    {engineers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.fullName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Estimated Cost (INR)
                  </label>
                  <input
                    type="number"
                    required
                    value={estimatedCost}
                    onChange={(e) => setEstimatedCost(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Target Due Date
                  </label>
                  <input
                    type="date"
                    required
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              </div>
              <label className="flex items-start gap-2 text-xs text-[#142C45] font-medium pt-1">
                <input
                  type="checkbox"
                  required
                  checked={engineerReviewed}
                  onChange={(e) => setEngineerReviewed(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  Confirmed: Technical priority reviewed by authorized personnel
                  prior to work order creation.
                </span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setScheduleModal(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#142C45] text-white text-xs font-semibold"
                >
                  Create Task
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Update Lifecycle Modal */}
      {updatingTask && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#142C45]">
                Update Maintenance Task #{updatingTask.id}
              </h3>
              <button
                type="button"
                onClick={() => setUpdatingTask(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleTaskUpdateSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Lifecycle Status
                </label>
                <select
                  value={nextStatus}
                  onChange={(e) => setNextStatus(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 text-sm bg-white"
                >
                  <option value="pending">Pending</option>
                  <option value="assigned">Assigned</option>
                  <option value="in_progress">In Progress</option>
                  <option value="completed">Completed</option>
                  {canSchedule && <option value="verified">Verified</option>}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Completion &amp; Repair Notes
                </label>
                <textarea
                  rows={3}
                  value={completionNotes}
                  onChange={(e) => setCompletionNotes(e.target.value)}
                  placeholder="Document materials used, QA checks, and site closure..."
                  className="w-full p-3 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold cursor-pointer">
                <Upload className="w-4 h-4 text-[#2675C9]" />
                <span>Upload Repair Photograph</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => handleRepairPhoto(e.target.files?.[0])}
                />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setUpdatingTask(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#142C45] text-white text-xs font-semibold"
                >
                  Save Update
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
