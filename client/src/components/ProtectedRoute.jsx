// src/components/ProtectedRoute.jsx
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { Clock, FileWarning, Ban, ShieldAlert } from "lucide-react";
import { useAuth, getAccountStatus } from "../context/AuthContext";

/**
 * Usage:
 *   <ProtectedRoute>                          any approved user
 *   <ProtectedRoute roles={["admin"]}>        approved users with one of these roles
 *   <ProtectedRoute roles={["student", "alumni"]}>
 *
 * Order of checks:
 *   1. still restoring the session  -> loading screen
 *   2. no user                      -> /login (remembers the page for after login)
 *   3. account not approved         -> application status screen (never the page)
 *   4. role not allowed             -> "no access" screen
 *   5. otherwise                    -> children
 *
 * The backend must enforce the same rules; this only decides what the UI shows.
 */

// What an unapproved user sees, per status (same wording as the login page).
const STATUS_SCREENS = {
  pending_review: {
    Icon: Clock,
    title: "Your application is pending admin review",
    body: "An administrator is reviewing your details. You'll get access to Alumni Connect once it's approved.",
    next: "Log in again later to check. There's nothing else you need to do.",
  },
  needs_changes: {
    Icon: FileWarning,
    title: "Your application needs changes",
    body: "An administrator asked for more information before approving your account.",
    next: "Follow the note below. If you can't update your application, contact the administrator.",
  },
  rejected: {
    Icon: Ban,
    title: "Your application was not approved",
    body: "This account can't be used to access Alumni Connect.",
    next: "Contact the administrator if you think this is a mistake.",
  },
  suspended: {
    Icon: Ban,
    title: "Your account is suspended",
    body: "Access to Alumni Connect is currently turned off for this account.",
    next: "Contact the administrator to find out why and how to restore access.",
  },
};

// Shown when the backend sent no recognised status. Never treated as approved.
const UNKNOWN_SCREEN = {
  Icon: ShieldAlert,
  title: "We couldn't confirm your account status",
  body: "Your account can't be opened right now because its approval status is missing or unrecognised.",
  next: "Log out and log in again. If this keeps happening, contact the administrator.",
};

function Screen({ icon: Icon, title, children, actions }) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#f8f9ff] px-4">
      <div
        role="status"
        className="w-full max-w-[460px] bg-white rounded-2xl border border-[#c6c6cd]/50 shadow-sm p-6 sm:p-10 text-center"
      >
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-[#eff4ff] border border-[#c6c6cd]/30 mb-3 text-[#0051d5]">
          <Icon size={20} />
        </div>
        <h1 className="text-xl font-bold text-[#0b1c30] tracking-tight">{title}</h1>
        <div className="text-sm text-[#45464d] mt-2 space-y-2">{children}</div>
        <div className="mt-6 flex flex-col gap-2">{actions}</div>
      </div>
    </div>
  );
}

const PRIMARY_BTN =
  "w-full h-11 inline-flex items-center justify-center text-sm font-semibold text-white bg-black hover:bg-[#131b2e] transition-all rounded-xl shadow-sm active:scale-[0.99]";

function ApplicationStatus({ user, status }) {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const screen = STATUS_SCREENS[status] || UNKNOWN_SCREEN;

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  // Optional note from the admin, if the API sends one with the user.
  const note = user.statusMessage || user.reviewNote || user.adminNote;

  return (
    <Screen
      icon={screen.Icon}
      title={screen.title}
      actions={
        <button type="button" onClick={handleLogout} className={PRIMARY_BTN}>
          Log out
        </button>
      }
    >
      <p>{screen.body}</p>
      {note && (
        <p className="rounded-xl bg-[#eff4ff] border border-[#c6c6cd]/40 px-3.5 py-2.5 text-[#0b1c30] text-left">
          <span className="font-semibold">Note from admin: </span>
          {note}
        </p>
      )}
      <p>{screen.next}</p>
      {user.email && (
        <p className="text-xs text-[#76777d]">
          Signed in as <span className="font-semibold">{user.email}</span>
        </p>
      )}
    </Screen>
  );
}

export default function ProtectedRoute({ children, roles }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    // Still checking localStorage/token validity — avoid flashing a redirect.
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f8f9ff]">
        <span className="text-sm text-[#45464d]">Loading...</span>
      </div>
    );
  }

  if (!user) {
    // Remember where the user was going so Login can send them back.
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  const status = getAccountStatus({ user });
  if (status !== "approved") {
    return <ApplicationStatus user={user} status={status} />;
  }

  if (roles && roles.length > 0 && !roles.includes(user.role)) {
    return (
      <Screen
        icon={ShieldAlert}
        title="You don't have access to this page"
        actions={
          <a href="/dashboard" className={PRIMARY_BTN}>
            Back to dashboard
          </a>
        }
      >
        <p>Your account type doesn&apos;t include this page.</p>
      </Screen>
    );
  }

  return children;
}