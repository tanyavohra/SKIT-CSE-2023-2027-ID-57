// src/context/AuthContext.jsx
import { createContext, useContext, useState, useEffect } from "react";
import { loginUser, getCurrentUser, logoutUser } from "../api/authApi";

const AuthContext = createContext(null);

/* -------------------------------------------------------------------------
 * API CONTRACT ASSUMPTIONS: confirm with Tamanna.
 *  - /auth/login and /auth/me return the account status as `user.status`
 *    (or top-level `status`): approved | pending_review | needs_changes |
 *    rejected | suspended.
 *  - An account with NO status (the current backend) is treated as approved
 *    so existing users can still log in. Remove LEGACY_DEFAULT_STATUS once the
 *    backend always sends a status.
 * ---------------------------------------------------------------------- */
const LEGACY_DEFAULT_STATUS = "approved";

// Statuses that may hold a session. Pending / needs-changes users are signed
// in only so the app can show them their application status; rejected and
// suspended accounts never get a session.
const SESSION_STATUSES = ["approved", "pending_review", "needs_changes"];

export function getAccountStatus(source) {
  return source?.user?.status ?? source?.status ?? LEGACY_DEFAULT_STATUS;
}

function clearSession() {
  localStorage.removeItem("token");
  localStorage.removeItem("user");
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true); // true while we check for an existing session

  // On first load, if a token exists, try to restore the session.
  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) {
      setLoading(false);
      return;
    }

    getCurrentUser()
      .then((data) => {
        const status = getAccountStatus(data);
        if (!SESSION_STATUSES.includes(status)) {
          // Account was rejected/suspended since the last visit.
          clearSession();
          setUser(null);
          return;
        }
        // /auth/me doesn't return the profile picture, so keep the cached one.
        let cachedPicture = "";
        try {
          cachedPicture = JSON.parse(localStorage.getItem("user") || "{}").profilePicture || "";
        } catch {
          // ignore a corrupted cache
        }
        setUser({
          ...data.user,
          status,
          profilePicture: data.user.profilePicture ?? cachedPicture,
        });
      })
      .catch(() => {
        clearSession();
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  // login(email, password) -> { user, status, message }
  // Throws on HTTP errors (wrong password, a 403 for a blocked account, network
  // errors); the caller reads err.response.data. There is no "remember me":
  // the server issues one fixed-length session and we don't pretend otherwise.
  const login = async (email, password) => {
    const data = await loginUser(email, password);
    const status = getAccountStatus(data);
    const loggedInUser = data.user ? { ...data.user, status } : null;

    if (data.token && loggedInUser && SESSION_STATUSES.includes(status)) {
      localStorage.setItem("token", data.token);
      localStorage.setItem("user", JSON.stringify(loggedInUser));
      setUser(loggedInUser);
    }
    return { user: loggedInUser, status, message: data.message || "" };
  };

  // Merge changes (name, profile picture, ...) into the logged-in user and the
  // cached copy, so the header updates right after a profile edit.
  const updateUser = (patch) => {
    setUser((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...patch };
      localStorage.setItem("user", JSON.stringify(next));
      return next;
    });
  };

  const logout = async () => {
    try {
      await logoutUser();
    } catch {
      // ignore network errors on logout — clear local state regardless
    } finally {
      clearSession();
      setUser(null);
    }
  };

  // Registration is intentionally NOT here: new accounts wait for admin review
  // and must never be signed in by the register call (see pages/Register.jsx).
  return (
    <AuthContext.Provider value={{ user, loading, login, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}