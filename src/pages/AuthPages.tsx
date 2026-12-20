import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Compass,
  Eye,
  EyeOff,
  HelpCircle,
  Loader2,
  X,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import {
  registerWithEmail,
  resetPassword,
  signInWithEmail,
  signInWithGoogle,
} from '../lib/firebase.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { ResilientImage } from '../components/ui/ResilientImage.tsx';
import type { Department } from '../types/infrawatch.ts';

function GoogleIcon() {
  return (
    <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

function OAuthSetupModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-xl border border-slate-200 max-w-lg w-full p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-[#142C45]">
            Google OAuth &amp; Firebase Auth Setup
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <ol className="text-sm text-slate-600 space-y-2.5 list-decimal pl-5">
          <li>
            <strong>Google Sign-In (Active):</strong> Google OAuth is
            provisioned via Firebase Authentication. Click{' '}
            <em>Continue with Google</em> to authenticate immediately with your
            authorized Google account.
          </li>
          <li>
            <strong>Google Cloud Console OAuth Redirects:</strong> Ensure your
            authorized JavaScript origins include your app URL and Firebase
            authDomain (<code className="text-xs">*.firebaseapp.com/__/auth/handler</code>).
          </li>
          <li>
            <strong>Email/Password Provider (Optional):</strong> To enable
            direct Email &amp; Password sign-in in addition to Google OAuth,
            enable the <em>Email/Password</em> sign-in provider in the Firebase
            Console Authentication tab.
          </li>
        </ol>
        <div className="pt-2 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-[#142C45] text-white text-sm font-medium"
          >
            Close Guide
          </button>
        </div>
      </div>
    </div>
  );
}

export function LoginPage() {
  const { profile } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    if (profile) {
      navigate('/app/dashboard', { replace: true });
    }
  }, [profile, navigate]);

  const handleGoogleLogin = async () => {
    setBusy(true);
    setError(null);
    try {
      await signInWithGoogle(rememberMe);
      navigate('/app/dashboard');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Google authentication failed or was cancelled.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleEmailLogin = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await signInWithEmail(email.trim(), password, rememberMe);
      navigate('/app/dashboard');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign in failed.';
      if (msg.includes('operation-not-allowed')) {
        setError(
          'Email/Password provider is not enabled on this Firebase project yet. Please use Continue with Google or enable Email/Password in Firebase Console.',
        );
      } else {
        setError(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!email.trim()) {
      setError('Enter your official email address first to receive a reset link.');
      return;
    }
    setError(null);
    try {
      await resetPassword(email.trim());
      setNotice('Password reset instructions sent if this email is registered.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send reset email.');
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F7FA] grid grid-cols-1 lg:grid-cols-12">
      {/* Left Photography Column */}
      <div className="hidden lg:flex lg:col-span-6 relative bg-[#142C45] text-white">
        <ResilientImage
          src="/src/assets/images/highway_corridor_aerial_1797096166320.jpg"
          alt="Multi-lane highway interchange monitored by InfraWatch"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div className="relative z-10 p-12 flex flex-col justify-between bg-gradient-to-t from-[#142C45] via-[#142C45]/50 to-transparent w-full">
          <Link to="/" className="flex items-center gap-2.5 text-white">
            <span className="w-9 h-9 rounded-lg bg-[#21A69A] flex items-center justify-center">
              <Compass className="w-5 h-5 text-white" />
            </span>
            <span className="text-xl font-bold">InfraWatch</span>
          </Link>

          <div className="max-w-md space-y-3">
            <p className="text-xs font-semibold text-[#21A69A]">
              Public Infrastructure Intelligence
            </p>
            <h2 className="text-3xl font-bold leading-tight">
              Predict Risks. Protect Infrastructure. Prioritize Maintenance.
            </h2>
            <p className="text-sm text-slate-200 leading-relaxed">
              Role-secured workspace for Super Admins, Infrastructure Engineers,
              Field Inspectors, and Data Analysts.
            </p>
          </div>
        </div>
      </div>

      {/* Right Login Card */}
      <div className="lg:col-span-6 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 p-6 sm:p-8 space-y-6">
          <div className="flex items-center justify-between">
            <Link to="/" className="flex items-center gap-2 text-[#142C45]">
              <span className="w-8 h-8 rounded-lg bg-[#142C45] text-white flex items-center justify-center">
                <Compass className="w-4 h-4 text-[#21A69A]" />
              </span>
              <span className="font-bold text-lg">InfraWatch</span>
            </Link>
            <button
              type="button"
              onClick={() => setShowGuide(true)}
              className="text-xs text-[#2675C9] hover:underline flex items-center gap-1"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              OAuth Setup
            </button>
          </div>

          <div>
            <h1 className="text-2xl font-bold text-[#142C45]">Sign In</h1>
            <p className="text-sm text-slate-500 mt-1">
              Access your department infrastructure command center.
            </p>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-[#DC2626]/10 border border-[#DC2626]/30 text-xs text-[#B91C1C] flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
          {notice && (
            <div className="p-3 rounded-lg bg-[#16A34A]/10 border border-[#16A34A]/30 text-xs text-[#15803D] flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{notice}</span>
            </div>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={handleGoogleLogin}
            className="w-full min-h-[44px] px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[#142C45] font-semibold text-sm flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <GoogleIcon />}
            <span>Continue with Google</span>
          </button>

          <div className="relative flex items-center justify-center">
            <div className="border-t border-slate-200 w-full" />
            <span className="bg-white px-3 text-xs text-slate-400 whitespace-nowrap">
              or sign in with email
            </span>
            <div className="border-t border-slate-200 w-full" />
          </div>

          <form onSubmit={handleEmailLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#142C45] mb-1.5">
                Official Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="officer@publicworks.gov"
                className="w-full min-h-[44px] px-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#2675C9]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#142C45] mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full min-h-[44px] px-3.5 pr-11 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#2675C9]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-1 top-1 min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-500 hover:text-[#142C45]"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs">
              <label className="flex items-center gap-2 text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>Remember me</span>
              </label>
              <button
                type="button"
                onClick={handleForgotPassword}
                className="text-[#2675C9] font-medium hover:underline"
              >
                Forgot password?
              </button>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[44px] rounded-lg bg-[#142C45] hover:bg-[#1C3D5E] text-white font-semibold text-sm transition-colors disabled:opacity-60"
            >
              {busy ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <p className="text-center text-xs text-slate-500">
            Need department access?{' '}
            <Link
              to="/register"
              className="text-[#2675C9] font-semibold hover:underline"
            >
              Register account request
            </Link>
          </p>
        </div>
      </div>

      {showGuide && <OAuthSetupModal onClose={() => setShowGuide(false)} />}
    </div>
  );
}

export function RegisterPage() {
  const navigate = useNavigate();
  const [departments, setDepartments] = useState<Department[]>([]);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [departmentName, setDepartmentName] = useState(
    'State Highways & Bridges Directorate',
  );
  const [designation, setDesignation] = useState('');
  const [requestedRole, setRequestedRole] = useState('inspector');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    fetch('/api/departments')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.departments?.length) {
          setDepartments(d.departments);
          setDepartmentName(d.departments[0].departmentName);
        }
      })
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== confirmPassword) {
      setError('Password and Confirm Password do not match.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setBusy(true);
    try {
      const resp = await fetch('/api/auth/register-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName,
          email,
          departmentName,
          designation,
          requestedRole,
        }),
      });
      if (!resp.ok) {
        const d = await resp.json().catch(() => ({}));
        throw new Error(d.error || 'Failed to submit registration request');
      }

      // Also attempt Firebase email user registration if enabled
      try {
        await registerWithEmail(email.trim(), password);
        navigate('/app/dashboard');
        return;
      } catch {
        // If Email/Password is disabled in Firebase Console, keep the PostgreSQL request recorded
        // and guide the officer to sign in via Google OAuth or await Admin approval.
        setSubmitted(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F7FA] grid grid-cols-1 lg:grid-cols-12">
      <div className="hidden lg:flex lg:col-span-5 relative bg-[#142C45] text-white">
        <ResilientImage
          src="/src/assets/images/road_maintenance_crew_1797096167925.jpg"
          alt="Public works infrastructure engineering team"
          className="absolute inset-0 w-full h-full object-cover opacity-50"
        />
        <div className="relative z-10 p-12 flex flex-col justify-between bg-gradient-to-t from-[#142C45] via-[#142C45]/60 to-transparent w-full">
          <Link to="/" className="flex items-center gap-2.5 text-white">
            <span className="w-9 h-9 rounded-lg bg-[#21A69A] flex items-center justify-center">
              <Compass className="w-5 h-5 text-white" />
            </span>
            <span className="text-xl font-bold">InfraWatch</span>
          </Link>
          <div className="space-y-3 max-w-sm">
            <h2 className="text-2xl font-bold">
              Department Account Registration
            </h2>
            <p className="text-sm text-slate-200 leading-relaxed">
              Submit your official engineering or field inspection credentials
              for Super Admin role verification and department assignment.
            </p>
          </div>
        </div>
      </div>

      <div className="lg:col-span-7 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-lg bg-white rounded-xl border border-slate-200 p-6 sm:p-8 space-y-5">
          <div>
            <h1 className="text-2xl font-bold text-[#142C45]">
              Request Official Account
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Register your department profile or link directly via Google.
            </p>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-[#DC2626]/10 border border-[#DC2626]/30 text-xs text-[#B91C1C]">
              {error}
            </div>
          )}

          {submitted ? (
            <div className="p-5 rounded-xl bg-[#16A34A]/10 border border-[#16A34A]/30 space-y-3">
              <div className="flex items-center gap-2 text-[#15803D] font-bold text-sm">
                <CheckCircle2 className="w-5 h-5" />
                <span>Registration Request Recorded</span>
              </div>
              <p className="text-xs text-slate-700 leading-relaxed">
                Your department credentials have been saved for{' '}
                <strong>{email}</strong>. You can sign in immediately using{' '}
                <strong>Continue with Google</strong> with this email address,
                or wait for Super Admin approval.
              </p>
              <Link
                to="/login"
                className="inline-flex items-center justify-center px-4 py-2.5 rounded-lg bg-[#142C45] text-white text-xs font-semibold"
              >
                Proceed to Sign In
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#142C45] mb-1">
                    Full Name
                  </label>
                  <input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Er. Priya Sundaram"
                    className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#142C45] mb-1">
                    Official Email
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="priya@highways.gov"
                    className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#142C45] mb-1">
                    Department / Organization
                  </label>
                  <select
                    value={departmentName}
                    onChange={(e) => setDepartmentName(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    {departments.length > 0 ? (
                      departments.map((d) => (
                        <option key={d.id} value={d.departmentName}>
                          {d.departmentName}
                        </option>
                      ))
                    ) : (
                      <option value="State Highways & Bridges Directorate">
                        State Highways &amp; Bridges Directorate
                      </option>
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#142C45] mb-1">
                    Designation
                  </label>
                  <input
                    required
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    placeholder="Assistant Executive Engineer"
                    className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#142C45] mb-1">
                  Requested Platform Role
                </label>
                <select
                  value={requestedRole}
                  onChange={(e) => setRequestedRole(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm bg-white"
                >
                  <option value="inspector">Field Inspector</option>
                  <option value="engineer">Infrastructure Engineer</option>
                  <option value="analyst">Data Analyst</option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#142C45] mb-1">
                    Password
                  </label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#142C45] mb-1">
                    Confirm Password
                  </label>
                  <input
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[44px] rounded-lg bg-[#142C45] hover:bg-[#1C3D5E] text-white font-semibold text-sm transition-colors disabled:opacity-60"
              >
                {busy ? 'Submitting Request...' : 'Submit Registration Request'}
              </button>
            </form>
          )}

          <p className="text-center text-xs text-slate-500">
            Already authorized?{' '}
            <Link
              to="/login"
              className="text-[#2675C9] font-semibold hover:underline"
            >
              Sign in here
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
