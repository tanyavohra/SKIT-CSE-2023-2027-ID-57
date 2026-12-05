// src/pages/Login.jsx
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Lock, Mail, KeyRound, Eye, EyeOff } from "lucide-react";
import Logo from "../components/Logo";
import { useAuth } from "../context/AuthContext";
import ResubmitForm from "../components/ResubmitForm";

/* -------------------------------------------------------------------------
 * Backend contract used here:
 *  - approved   -> 200 { token, user: { status: "approved", ... } }
 *  - otherwise  -> 403 { status, message, statusMessage } and no token, where
 *                  `statusMessage` is the admin's review note (may be empty).
 *  - A 200 with a token and a pending/needs_changes status is also handled.
 *  - A response with no recognised status is an error, never an approval.
 * ---------------------------------------------------------------------- */

// One entry per account status: what happened and what the user should do.
const STATUS_INFO = {
  pending_review: {
    tone: "info",
    title: "Your application is pending admin review",
    next: "You can't use the full app until an administrator approves it. Log in again later to check.",
  },
  needs_changes: {
    tone: "warn",
    title: "Your application needs changes",
    next: "An administrator asked you to update your registration details. Read the note, correct the details and resubmit your application.",
  },
  rejected: {
    tone: "error",
    title: "Your application was not approved",
    next: "You can't log in with this account. Contact the administrator if you think this is a mistake.",
  },
  suspended: {
    tone: "error",
    title: "Your account is suspended",
    next: "You can't log in right now. Contact the administrator to find out why and how to restore access.",
  },
};

const TONE_CLASS = {
  info: "border-[#0051d5]/30 bg-[#eff4ff] text-[#0b1c30]",
  warn: "border-[#b7791f]/40 bg-[#fff4d6] text-[#5c3d00]",
  error: "border-[#ba1a1a]/30 bg-[#ffdad6]/40 text-[#93000a]",
};

// Only follow same-site paths, never an external URL or the auth pages.
function safeReturnPath(from) {
  const path = typeof from === "string" ? from : from?.pathname;
  if (!path || !path.startsWith("/") || path.startsWith("//")) return null;
  if (path === "/login" || path === "/register" || path === "/") return null;
  return `${path}${from?.search || ""}${from?.hash || ""}`;
}

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth(); // login(email, password) -> { user, status, message }

  const [form, setForm] = useState({ email: "", password: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(""); // plain failure (bad password, network...)
  const [notice, setNotice] = useState(null); // { status, message } for account statuses
  const [loading, setLoading] = useState(false);
  const [showResubmit, setShowResubmit] = useState(false);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setNotice(null);
    setShowResubmit(false);
    setLoading(true);
    try {
      const result = await login(form.email.trim(), form.password);

      if (result.status === "approved") {
        navigate(safeReturnPath(location.state?.from) || "/dashboard", { replace: true });
      } else if (result.status === "pending_review" || result.status === "needs_changes") {
        // Session is kept; ProtectedRoute shows the application status screen.
        navigate("/dashboard", { replace: true });
      } else {
        if (STATUS_INFO[result.status]) {
          // rejected / suspended answered with 200: no session was created.
          setNotice({ status: result.status, message: result.message });
        } else {
          setError("We couldn't confirm your account status. Please try again or contact the administrator.");
        }
      }
    } catch (err) {
      const res = err?.response;
      const data = res?.data || {};
      if (!res) {
        setError("Can't reach the server. Check your connection and try again.");
      } else if (STATUS_INFO[data.status]) {
        setNotice({ status: data.status, message: data.statusMessage || "", role: data.role });
      } else if (res.status >= 500) {
        setError("The server ran into a problem. Please try again in a few minutes.");
      } else {
        setError(data.message || "Invalid email or password.");
      }
    } finally {
      setLoading(false);
    }
  };

  const info = notice ? STATUS_INFO[notice.status] : null;

  return (
    <div className="min-h-screen flex flex-col bg-[#f8f9ff]">
      {/* Header */}
      <header className="w-full bg-white border-b border-[#c6c6cd]/40 sticky top-0 z-50">
        <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-2 hover:opacity-90 transition-opacity">
            <Logo size={32} />
            <span className="font-bold tracking-tight text-[#0b1c30] text-base">Alumni Connect</span>
          </Link>
          <div className="flex items-center gap-3">
            <span className="text-sm text-[#45464d] hidden sm:inline">Don&apos;t have an account?</span>
            <Link
              to="/register"
              className="inline-flex items-center justify-center px-4 py-1.5 text-sm font-semibold text-[#0051d5] bg-[#eff4ff] hover:bg-[#e5eeff] transition-colors rounded-xl border border-[#c6c6cd]/30 active:scale-[0.99]"
            >
              Apply for an account
            </Link>
          </div>
        </div>
      </header>

      {/* Main */}
      <main className="flex-1 flex items-center justify-center px-4 py-12 md:py-20 relative">
        <div
          className="absolute inset-0 pointer-events-none opacity-40"
          style={{
            backgroundImage: "radial-gradient(#d3e4fe 1px, transparent 1px)",
            backgroundSize: "24px 24px",
          }}
        />

        <div className="relative w-full max-w-[460px] bg-white rounded-2xl border border-[#c6c6cd]/50 shadow-sm p-6 sm:p-10">
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-[#eff4ff] border border-[#c6c6cd]/30 mb-3 text-[#0051d5]">
              <Lock size={20} />
            </div>
            <h1 className="text-2xl font-bold text-[#0b1c30] tracking-tight">Log in to your account</h1>
            <p className="text-sm text-[#45464d] mt-1">Enter your credentials to access your workspace.</p>
          </div>

          {info && !showResubmit && (
            <div role="alert" className={`mb-4 rounded-xl border px-3.5 py-3 text-sm ${TONE_CLASS[info.tone]}`}>
              <p className="font-semibold">{info.title}</p>
              {notice.message && <p className="mt-1">{notice.message}</p>}
              <p className="mt-1">{info.next}</p>
              {notice.status === "needs_changes" && !showResubmit && (
                <button
                  type="button"
                  onClick={() => setShowResubmit(true)}
                  className="mt-3 inline-flex h-9 items-center rounded-lg bg-black px-3.5 text-sm font-semibold text-white hover:bg-[#131b2e]"
                >
                  Update and resubmit
                </button>
              )}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-[#ba1a1a]/30 bg-[#ffdad6]/40 px-3.5 py-2.5 text-sm text-[#93000a]"
            >
              {error}
            </div>
          )}

          {showResubmit ? (
            <ResubmitForm
              email={form.email.trim()}
              password={form.password}
              role={notice?.role}
              note={notice?.message}
              onCancel={() => setShowResubmit(false)}
              onSubmitted={(message) => {
                setShowResubmit(false);
                setNotice({ status: "pending_review", message });
              }}
            />
          ) : (
          <form className="space-y-4" onSubmit={handleSubmit}>
            {/* Email */}
            <div>
              <label className="block text-sm font-semibold text-[#0b1c30] mb-1.5" htmlFor="email">
                Email
              </label>
              <div className="relative rounded-xl">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#76777d]">
                  <Mail size={18} />
                </div>
                <input
                  id="email"
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="jane@company.com"
                  value={form.email}
                  onChange={handleChange}
                  className="w-full h-11 pl-10 pr-3.5 bg-white border border-[#c6c6cd] rounded-xl text-[#0b1c30] text-sm placeholder:text-[#76777d]/70 outline-none focus:border-[#0051d5] focus:ring-4 focus:ring-[#0051d5]/15 transition-shadow"
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <label className="block text-sm font-semibold text-[#0b1c30] mb-1.5" htmlFor="password">
                Password
              </label>
              <div className="relative rounded-xl">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#76777d]">
                  <KeyRound size={18} />
                </div>
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={form.password}
                  onChange={handleChange}
                  className="w-full h-11 pl-10 pr-10 bg-white border border-[#c6c6cd] rounded-xl text-[#0b1c30] text-sm placeholder:text-[#76777d]/70 outline-none focus:border-[#0051d5] focus:ring-4 focus:ring-[#0051d5]/15 transition-shadow"
                />
                <button
                  type="button"
                  aria-label="Toggle password visibility"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-[#76777d] hover:text-[#0b1c30] transition-colors"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 mt-1 inline-flex items-center justify-center text-sm font-semibold text-white bg-black hover:bg-[#131b2e] transition-all rounded-xl shadow-sm active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {loading ? "Logging in..." : "Log In"}
            </button>
          </form>
          )}
        </div>
      </main>
    </div>
  );
}