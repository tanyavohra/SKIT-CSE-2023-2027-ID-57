// src/pages/AdminReview.jsx
//
// Admin-only review of registration applications: approve, ask for changes, or reject.
// Page content only; the header/footer come from AppLayout.
//
// Wiring (needs whoever owns App.jsx / AppLayout.jsx):
//   <Route path="/admin" element={<ProtectedRoute roles={["admin"]}><AdminReview /></ProtectedRoute>} />
//   plus an "Admin" nav item shown only when user.role === "admin".
// The server enforces admin-only access; the check here only decides what is shown.

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Inbox,
  Loader2,
  Pencil,
  RefreshCw,
  ShieldAlert,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { approveUser, getPendingUsers, rejectUser, requestChanges } from "../api/adminApi";

const MAX_NOTE = 500;

const errMsg = (err, fallback) => {
  if (!err?.response) return "Can't reach the server. Check your connection and try again.";
  const message = err.response?.data?.message;
  return typeof message === "string" && message ? message : fallback;
};

const ROLE_LABEL = { student: "Student", alumni: "Alumni", faculty: "Faculty" };

function detailRows(u) {
  const rows = [];
  if (u.branch) rows.push(["Branch", u.branch]);
  if (u.batchYear) rows.push(["Batch year", u.batchYear]);
  if (u.graduationYear) rows.push(["Graduation year", u.graduationYear]);
  if (u.department) rows.push(["Department", u.department]);
  return rows;
}

function formatDate(value) {
  const d = value ? new Date(value) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "";
}

const btn =
  "inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60";

function ApplicationCard({ user, busy, error, onApprove, onSubmitNote }) {
  const [mode, setMode] = useState(null); // null | "changes" | "reject"
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState("");

  const rows = detailRows(user);
  const applied = formatDate(user.createdAt);

  const openMode = (next) => {
    setMode(next);
    setNote("");
    setNoteError("");
  };

  const submitNote = (e) => {
    e.preventDefault();
    if (!note.trim()) {
      setNoteError(
        mode === "reject" ? "Write the reason for rejecting this application." : "Write what the applicant needs to change."
      );
      return;
    }
    setNoteError("");
    onSubmitNote(mode, note.trim());
  };

  return (
    <li className="rounded-xl border border-[#c6c6cd]/50 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="break-words text-base font-bold text-[#0b1c30]">{user.fullName || "Unnamed applicant"}</h2>
          <p className="break-all text-sm text-[#45464d]">{user.email}</p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <span className="rounded-full border border-[#b4c5ff] bg-[#dbe1ff] px-3 py-1 text-xs font-semibold text-[#00174b]">
            {ROLE_LABEL[user.role] || user.role}
          </span>
          {applied && <span className="text-xs text-[#76777d]">Applied {applied}</span>}
        </div>
      </div>

      {rows.length > 0 && (
        <dl className="mt-4 grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-3">
          {rows.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-[#45464d]">{label}</dt>
              <dd className="mt-0.5 break-words text-sm font-medium text-[#0b1c30]">{value}</dd>
            </div>
          ))}
        </dl>
      )}

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-[#ba1a1a]/30 bg-[#ffdad6]/40 px-3.5 py-2.5 text-sm text-[#93000a]"
        >
          {error}
        </div>
      )}

      {mode ? (
        <form onSubmit={submitNote} className="mt-4 space-y-2" noValidate>
          <label htmlFor={`note-${user._id}`} className="block text-sm font-semibold text-[#0b1c30]">
            {mode === "reject" ? "Reason for rejecting (shown to the applicant)" : "What should the applicant change? (shown to them)"}
          </label>
          <textarea
            id={`note-${user._id}`}
            rows={3}
            maxLength={MAX_NOTE}
            value={note}
            onChange={(e) => {
              setNote(e.target.value);
              if (noteError) setNoteError("");
            }}
            aria-invalid={!!noteError}
            className={`w-full resize-y rounded-xl border bg-white px-3.5 py-2.5 text-sm leading-6 text-[#0b1c30] outline-none focus:ring-4 ${
              noteError
                ? "border-[#ba1a1a] focus:border-[#ba1a1a] focus:ring-[#ba1a1a]/15"
                : "border-[#c6c6cd] focus:border-[#0051d5] focus:ring-[#0051d5]/15"
            }`}
          />
          <div className="flex items-start justify-between gap-3">
            {noteError ? <p className="text-xs text-[#93000a]">{noteError}</p> : <span />}
            <span className="text-[11px] text-[#76777d]">
              {note.length}/{MAX_NOTE}
            </span>
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => openMode(null)}
              disabled={busy}
              className={`${btn} border border-[#c6c6cd] bg-white text-[#0b1c30] hover:bg-[#eff4ff]`}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className={`${btn} text-white ${mode === "reject" ? "bg-[#ba1a1a] hover:bg-[#93000a]" : "bg-black hover:bg-[#131b2e]"}`}
            >
              {busy && <Loader2 size={16} className="animate-spin" />}
              {mode === "reject" ? "Reject application" : "Request changes"}
            </button>
          </div>
        </form>
      ) : (
        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          <button type="button" onClick={onApprove} disabled={busy} className={`${btn} bg-[#0051d5] text-white hover:bg-[#316bf3]`}>
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
            Approve
          </button>
          <button
            type="button"
            onClick={() => openMode("changes")}
            disabled={busy}
            className={`${btn} border border-[#c6c6cd] bg-[#eff4ff] text-[#0b1c30] hover:bg-[#e5eeff]`}
          >
            <Pencil size={16} />
            Request changes
          </button>
          <button
            type="button"
            onClick={() => openMode("reject")}
            disabled={busy}
            className={`${btn} border border-[#ba1a1a]/40 bg-white text-[#ba1a1a] hover:bg-[#ffdad6]/50`}
          >
            <X size={16} />
            Reject
          </button>
        </div>
      )}
    </li>
  );
}

export default function AdminReview() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [users, setUsers] = useState(null); // null while loading
  const [loadError, setLoadError] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [cardError, setCardError] = useState({}); // { [userId]: message }
  const [toast, setToast] = useState("");
  const toastTimer = useRef(null);

  const showToast = useCallback((message) => {
    clearTimeout(toastTimer.current);
    setToast(message);
    toastTimer.current = setTimeout(() => setToast(""), 3500);
  }, []);
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const load = useCallback(async () => {
    setUsers(null);
    setLoadError("");
    try {
      setUsers(await getPendingUsers());
    } catch (err) {
      setUsers([]);
      setLoadError(errMsg(err, "We couldn't load the pending applications."));
    }
  }, []);

  useEffect(() => {
    if (isAdmin) load();
  }, [isAdmin, load]);

  const act = async (u, request, doneText) => {
    if (busyId) return;
    setBusyId(u._id);
    setCardError((prev) => ({ ...prev, [u._id]: "" }));
    try {
      await request();
      setUsers((prev) => (prev || []).filter((x) => x._id !== u._id));
      showToast(`${u.fullName || u.email}: ${doneText}`);
    } catch (err) {
      setCardError((prev) => ({ ...prev, [u._id]: errMsg(err, "That action failed. Please try again.") }));
    } finally {
      setBusyId(null);
    }
  };

  const handleNote = (u, mode, note) =>
    mode === "reject"
      ? act(u, () => rejectUser(u._id, note), "application rejected")
      : act(u, () => requestChanges(u._id, note), "changes requested");

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-lg bg-[#ffdad6] text-[#ba1a1a]">
          <ShieldAlert size={24} />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-[#0b1c30]">Admins only</h1>
        <p className="mt-2 text-sm text-[#45464d]">You don&apos;t have access to the application review page.</p>
      </div>
    );
  }

  const loading = users === null;

  return (
    <div className="mx-auto w-full max-w-[960px] space-y-6 px-4 py-8 md:px-6 md:py-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0b1c30]">Registration review</h1>
          <p className="mt-1 text-sm text-[#45464d]">
            {loading ? "Loading applications…" : `${users.length} application${users.length === 1 ? "" : "s"} waiting for review.`}
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          disabled={loading || Boolean(busyId)}
          className={`${btn} self-start border border-[#c6c6cd] bg-[#eff4ff] text-[#0b1c30] hover:bg-[#e5eeff]`}
        >
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
          Refresh
        </button>
      </div>

      {loadError && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-[#ba1a1a]/30 bg-[#ffdad6]/40 p-4 text-sm text-[#93000a] sm:flex-row sm:items-center sm:justify-between"
        >
          <span className="flex items-start gap-2">
            <AlertCircle size={18} className="mt-0.5 shrink-0" />
            {loadError}
          </span>
          <button type="button" onClick={load} className={`${btn} bg-black text-white hover:bg-[#131b2e]`}>
            Try again
          </button>
        </div>
      )}

      {loading ? (
        <div className="animate-pulse space-y-4" aria-busy="true" aria-label="Loading applications">
          <div className="h-36 rounded-xl border border-[#c6c6cd]/40 bg-white" />
          <div className="h-36 rounded-xl border border-[#c6c6cd]/40 bg-white" />
        </div>
      ) : users.length === 0 && !loadError ? (
        <div className="rounded-xl border border-[#c6c6cd]/50 bg-white p-10 text-center shadow-sm">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#eff4ff] text-[#0051d5]">
            <Inbox size={22} />
          </div>
          <h2 className="text-base font-bold text-[#0b1c30]">Nothing to review</h2>
          <p className="mt-1 text-sm text-[#45464d]">New applications will appear here.</p>
        </div>
      ) : (
        <ul className="space-y-4">
          {users.map((u) => (
            <ApplicationCard
              key={u._id}
              user={u}
              busy={busyId === u._id}
              error={cardError[u._id]}
              onApprove={() => act(u, () => approveUser(u._id), "approved")}
              onSubmitNote={(mode, note) => handleNote(u, mode, note)}
            />
          ))}
        </ul>
      )}

      {toast && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 z-[80] flex max-w-[90vw] -translate-x-1/2 items-center gap-2 rounded-xl bg-[#131b2e] px-4 py-3 text-sm font-medium text-white shadow-lg"
        >
          <CheckCircle2 size={16} />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}