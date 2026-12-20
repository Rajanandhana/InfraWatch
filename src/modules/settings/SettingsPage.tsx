import { useEffect, useState, type FormEvent } from 'react';
import { motion } from 'motion/react';
import {
  Bell,
  Building2,
  Camera,
  CheckCircle2,
  KeyRound,
  Mail,
  Phone,
  Save,
  Shield,
  Sliders,
  User as UserIcon,
} from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell.tsx';
import { ResilientImage } from '../../components/ui/ResilientImage.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import { resetPassword } from '../../lib/firebase.ts';
import { apiFetch, ROLE_LABELS, uploadImageFile } from '../../utils/api.ts';
import type { Department } from '../../types/infrawatch.ts';

interface WorkspacePreferences {
  defaultMapHeatmap: boolean;
  compactTables: boolean;
  emailDigestAlerts: boolean;
  criticalRiskThreshold: number;
}

const PREFS_STORAGE_KEY = 'infrawatch_user_preferences';

const DEFAULT_PREFS: WorkspacePreferences = {
  defaultMapHeatmap: true,
  compactTables: false,
  emailDigestAlerts: true,
  criticalRiskThreshold: 75,
};

export function SettingsPage() {
  const { profile, actualRole, department, refreshProfile } = useAuth();
  const [departments, setDepartments] = useState<Department[]>([]);

  const [fullName, setFullName] = useState(profile?.fullName ?? '');
  const [designation, setDesignation] = useState(profile?.designation ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [departmentId, setDepartmentId] = useState<string>(
    profile?.departmentId ? String(profile.departmentId) : '',
  );
  const [profileImage, setProfileImage] = useState<string>(
    profile?.profileImage ?? '',
  );

  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [resetSending, setResetSending] = useState(false);
  const [resetStatus, setResetStatus] = useState<string | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);

  const [prefs, setPrefs] = useState<WorkspacePreferences>(() => {
    try {
      const saved = localStorage.getItem(PREFS_STORAGE_KEY);
      if (saved) {
        return { ...DEFAULT_PREFS, ...JSON.parse(saved) };
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_PREFS;
  });
  const [prefsSaved, setPrefsSaved] = useState(false);

  useEffect(() => {
    if (profile) {
      setFullName(profile.fullName ?? '');
      setDesignation(profile.designation ?? '');
      setPhone(profile.phone ?? '');
      setDepartmentId(profile.departmentId ? String(profile.departmentId) : '');
      setProfileImage(profile.profileImage ?? '');
    }
  }, [profile]);

  useEffect(() => {
    fetch('/api/departments')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.departments) setDepartments(d.departments);
      })
      .catch(() => {});
  }, []);

  const handleAvatarUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadingPhoto(true);
    setSaveError(null);
    try {
      const { url } = await uploadImageFile(file);
      setProfileImage(url);
      await apiFetch('/api/user/profile', {
        method: 'PATCH',
        body: JSON.stringify({ profileImage: url }),
      });
      await refreshProfile();
      setSaveSuccess('Profile picture updated.');
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Unable to upload avatar image',
      );
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleProfileSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveError(null);
    setSaveSuccess(null);

    if (fullName.trim().length < 2) {
      setSaveError('Full name must be at least 2 characters.');
      setSaving(false);
      return;
    }

    try {
      await apiFetch('/api/user/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: fullName.trim(),
          designation: designation.trim(),
          phone: phone.trim(),
          departmentId: departmentId ? Number(departmentId) : null,
          profileImage: profileImage || undefined,
        }),
      });
      await refreshProfile();
      setSaveSuccess('Your profile and department settings have been saved.');
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Failed to save profile changes',
      );
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordReset = async () => {
    if (!profile?.email) return;
    setResetSending(true);
    setResetStatus(null);
    setResetError(null);
    try {
      await resetPassword(profile.email);
      setResetStatus(
        `Password reset link sent to ${profile.email}. Check your inbox.`,
      );
    } catch (err) {
      setResetError(
        err instanceof Error
          ? err.message
          : 'Unable to send password reset email.',
      );
    } finally {
      setResetSending(false);
    }
  };

  const handleSavePrefs = () => {
    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
      setPrefsSaved(true);
      setTimeout(() => setPrefsSaved(false), 2500);
    } catch {
      // ignore storage quota errors
    }
  };

  const activeDept =
    departments.find((d) => String(d.id) === departmentId) ?? department;

  return (
    <AppShell
      title="User Profile & Account Settings"
      subtitle="Manage your personal identity, department assignment, credentials, and workspace preferences."
    >
      <div className="space-y-6 max-w-5xl">
        {/* Identity Hero Header */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28 }}
          className="bg-[#142C45] text-white rounded-xl p-6 sm:p-8 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-6"
        >
          <div className="flex items-center gap-5">
            <div className="relative shrink-0">
              <div className="w-20 h-20 rounded-xl overflow-hidden bg-[#2675C9]/40 border border-white/20 flex items-center justify-center text-xl font-bold text-white">
                {profileImage ? (
                  <ResilientImage
                    src={profileImage}
                    alt={profile?.fullName ?? 'User profile'}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  (profile?.fullName ?? 'U').slice(0, 2).toUpperCase()
                )}
              </div>
              <label
                title="Change profile photo"
                className="absolute -bottom-2 -right-2 w-8 h-8 rounded-lg bg-[#21A69A] hover:bg-[#1B8E83] text-white flex items-center justify-center cursor-pointer shadow-sm transition-colors"
              >
                <Camera className="w-4 h-4" />
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => handleAvatarUpload(e.target.files?.[0])}
                />
              </label>
            </div>

            <div className="min-w-0 space-y-1">
              <p className="text-xs font-semibold text-[#21A69A]">
                {ROLE_LABELS[actualRole ?? profile?.role ?? 'inspector']}
              </p>
              <h2 className="text-xl sm:text-2xl font-bold truncate">
                {profile?.fullName || 'InfraWatch User'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 truncate">
                {profile?.designation || 'Infrastructure Specialist'} ·{' '}
                {activeDept?.departmentName ?? 'Public Works Directorate'}
              </p>
              <p className="text-xs text-slate-400 font-mono-data truncate">
                {profile?.email}
              </p>
            </div>
          </div>

          <div className="text-xs text-slate-300 sm:text-right space-y-1 shrink-0">
            <p>
              Account Status:{' '}
              <span className="font-semibold text-[#21A69A] capitalize">
                {profile?.status ?? 'active'}
              </span>
            </p>
            <p className="font-mono-data text-slate-400">
              Jurisdiction: {activeDept?.jurisdictionCode ?? 'TN-PWD'}
            </p>
            {uploadingPhoto && (
              <p className="text-[#21A69A] font-medium">Uploading photo...</p>
            )}
          </div>
        </motion.div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Personal & Department Profile Form */}
          <motion.form
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.05 }}
            onSubmit={handleProfileSave}
            className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-6 space-y-5"
          >
            <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
              <UserIcon className="w-5 h-5 text-[#2675C9]" />
              <div>
                <h3 className="text-base font-bold text-[#142C45]">
                  Personal &amp; Department Details
                </h3>
                <p className="text-xs text-slate-500">
                  Update your display name, role title, contact number, and
                  assigned department.
                </p>
              </div>
            </div>

            {saveError && (
              <div className="p-3 rounded-lg bg-[#DC2626]/10 border border-[#DC2626]/30 text-xs text-[#B91C1C]">
                {saveError}
              </div>
            )}

            {saveSuccess && (
              <div className="p-3 rounded-lg bg-[#16A34A]/10 border border-[#16A34A]/30 text-xs text-[#15803D] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{saveSuccess}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#142C45] mb-1.5">
                  Full Name
                </label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full min-h-[44px] px-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#2675C9]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#142C45] mb-1.5">
                  Official Designation
                </label>
                <input
                  required
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  placeholder="e.g. Executive Structural Engineer"
                  className="w-full min-h-[44px] px-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#2675C9]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#142C45] mb-1.5">
                  Phone Number
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full min-h-[44px] pl-10 pr-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#2675C9]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#142C45] mb-1.5">
                  Department / Division
                </label>
                <div className="relative">
                  <Building2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value)}
                    className="w-full min-h-[44px] pl-10 pr-3.5 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:border-[#2675C9]"
                  >
                    <option value="">Select department</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.departmentName} ({d.location})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#142C45] mb-1.5">
                Official Email (Authentication Identity)
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  disabled
                  value={profile?.email ?? ''}
                  className="w-full min-h-[44px] pl-10 pr-3.5 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-500"
                />
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                Email and RBAC role are managed by your authentication provider
                and Super Admin.
              </p>
            </div>

            <div className="pt-3 border-t border-slate-100 flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] px-5 rounded-lg bg-[#142C45] hover:bg-[#1C3D5E] text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Saving Changes...' : 'Save Profile Changes'}
              </button>
            </div>
          </motion.form>

          {/* Right Column: Security & Workspace Preferences */}
          <div className="lg:col-span-5 space-y-6">
            {/* Credentials & Security */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.1 }}
              className="bg-white rounded-xl border border-slate-200 p-6 space-y-4"
            >
              <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
                <Shield className="w-5 h-5 text-[#21A69A]" />
                <div>
                  <h3 className="text-base font-bold text-[#142C45]">
                    Account Security
                  </h3>
                  <p className="text-xs text-slate-500">
                    Role permissions &amp; password recovery
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs bg-[#F4F7FA] p-3.5 rounded-lg">
                <div>
                  <span className="text-slate-500 block">Assigned Role</span>
                  <span className="font-semibold text-[#142C45]">
                    {ROLE_LABELS[actualRole ?? profile?.role ?? 'inspector']}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Member Since</span>
                  <span className="font-semibold text-[#142C45] tabular-nums">
                    {profile?.createdAt
                      ? new Date(profile.createdAt).toLocaleDateString()
                      : 'Active'}
                  </span>
                </div>
              </div>

              {resetStatus && (
                <div className="p-3 rounded-lg bg-[#16A34A]/10 border border-[#16A34A]/30 text-xs text-[#15803D]">
                  {resetStatus}
                </div>
              )}
              {resetError && (
                <div className="p-3 rounded-lg bg-[#DC2626]/10 border border-[#DC2626]/30 text-xs text-[#B91C1C]">
                  {resetError}
                </div>
              )}

              <button
                type="button"
                disabled={resetSending}
                onClick={handlePasswordReset}
                className="w-full min-h-[44px] px-4 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-[#142C45] inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                <KeyRound className="w-4 h-4 text-[#2675C9]" />
                {resetSending
                  ? 'Sending Reset Link...'
                  : 'Send Password Reset Email'}
              </button>
            </motion.div>

            {/* Workspace Preferences */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.15 }}
              className="bg-white rounded-xl border border-slate-200 p-6 space-y-4"
            >
              <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
                <Sliders className="w-5 h-5 text-[#2675C9]" />
                <div>
                  <h3 className="text-base font-bold text-[#142C45]">
                    Workspace Preferences
                  </h3>
                  <p className="text-xs text-slate-500">
                    Customize GIS defaults and alert thresholds
                  </p>
                </div>
              </div>

              <div className="space-y-3 text-xs">
                <label className="flex items-center justify-between gap-3 cursor-pointer py-1">
                  <span className="text-slate-700 font-medium">
                    Enable GIS risk heatmap layer by default
                  </span>
                  <input
                    type="checkbox"
                    checked={prefs.defaultMapHeatmap}
                    onChange={(e) =>
                      setPrefs({ ...prefs, defaultMapHeatmap: e.target.checked })
                    }
                    className="w-4 h-4 accent-[#2675C9]"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 cursor-pointer py-1">
                  <span className="text-slate-700 font-medium flex items-center gap-1.5">
                    <Bell className="w-3.5 h-3.5 text-[#21A69A]" />
                    Receive high-priority inspection notifications
                  </span>
                  <input
                    type="checkbox"
                    checked={prefs.emailDigestAlerts}
                    onChange={(e) =>
                      setPrefs({ ...prefs, emailDigestAlerts: e.target.checked })
                    }
                    className="w-4 h-4 accent-[#2675C9]"
                  />
                </label>

                <div className="pt-1">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-slate-700 font-medium">
                      Critical Alert Threshold Score
                    </span>
                    <span className="font-mono-data font-bold text-[#DC2626]">
                      {prefs.criticalRiskThreshold}+
                    </span>
                  </div>
                  <input
                    type="range"
                    min={65}
                    max={90}
                    step={5}
                    value={prefs.criticalRiskThreshold}
                    onChange={(e) =>
                      setPrefs({
                        ...prefs,
                        criticalRiskThreshold: Number(e.target.value),
                      })
                    }
                    className="w-full accent-[#2675C9]"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-between">
                {prefsSaved ? (
                  <span className="text-xs text-[#15803D] font-medium">
                    Preferences saved locally
                  </span>
                ) : (
                  <span className="text-[11px] text-slate-400">
                    Stored in your browser
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleSavePrefs}
                  className="px-4 min-h-[38px] rounded-lg bg-[#2675C9] hover:bg-[#1E5FA6] text-white text-xs font-semibold transition-colors"
                >
                  Save Preferences
                </button>
              </div>
            </motion.div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
