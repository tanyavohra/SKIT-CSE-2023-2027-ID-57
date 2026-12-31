import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getNotifications, markAllNotificationsRead } from "../api/notificationApi";
import {
  CONNECTION_STATUS,
  acceptConnectionRequest,
  declineConnectionRequest,
  getConnectionStatus,
} from "../api/connectionApi";

const TEXT = {
  connection_request: "sent you a connection request.",
  connection_accepted: "accepted your connection request.",
  message: "sent you a message.",
};

export default function Notifications() {
  const [items, setItems] = useState([]);
  const [pending, setPending] = useState({}); // senderId -> true while the request is unanswered
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const list = await getNotifications();

        // Only show Accept/Decline for requests that are still waiting.
        const senderIds = [
          ...new Set(
            list.filter((n) => n.type === "connection_request" && n.sender).map((n) => n.sender._id)
          ),
        ];
        const entries = await Promise.all(
          senderIds.map(async (id) => {
            const status = await getConnectionStatus(id).catch(() => CONNECTION_STATUS.NONE);
            return [id, status === CONNECTION_STATUS.PENDING_RECEIVED];
          })
        );

        if (cancelled) return;
        setItems(list);
        setPending(Object.fromEntries(entries));
        markAllNotificationsRead().catch(() => {});
      } catch {
        if (!cancelled) setError("Could not load notifications.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const respond = async (senderId, action) => {
    setBusyId(senderId);
    setError("");
    try {
      await action(senderId);
      setPending((prev) => ({ ...prev, [senderId]: false }));
    } catch (err) {
      setError(err?.response?.data?.message || "Something went wrong. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  // One row per sender for requests, so a re-sent request doesn't show two sets of buttons.
  const seen = new Set();
  const rows = items.filter((n) => {
    if (n.type !== "connection_request" || !n.sender) return true;
    if (seen.has(n.sender._id)) return false;
    seen.add(n.sender._id);
    return true;
  });

  return (
    <div className="mx-auto w-full max-w-[720px] space-y-4 px-4 py-8">
      <h1 className="text-2xl font-bold tracking-tight text-[#0b1c30]">Notifications</h1>

      {error && <p className="text-sm text-[#ba1a1a]">{error}</p>}
      {loading && <p className="text-sm text-[#45464d]">Loading…</p>}
      {!loading && !error && rows.length === 0 && (
        <p className="text-sm text-[#45464d]">You have no notifications yet.</p>
      )}

      {rows.map((n) => (
        <div
          key={n._id}
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 shadow-sm ${
            n.isRead ? "border-[#c6c6cd]/40 bg-white" : "border-[#0051d5]/20 bg-[#eff4ff]"
          }`}
        >
          <div>
            <p className="text-sm text-[#0b1c30]">
              {n.sender ? (
                <>
                  <Link to={`/profile/${n.sender._id}`} className="font-bold hover:underline">
                    {n.sender.fullName}
                  </Link>{" "}
                  {TEXT[n.type] || n.message}
                </>
              ) : (
                n.message
              )}
            </p>
            <p className="mt-0.5 text-xs text-[#45464d]">{new Date(n.createdAt).toLocaleString()}</p>
          </div>

          {n.type === "connection_request" && pending[n.sender?._id] && (
            <div className="flex gap-2">
              <button
                type="button"
                disabled={busyId !== null}
                onClick={() => respond(n.sender._id, acceptConnectionRequest)}
                className="rounded-xl bg-black px-4 py-2 text-sm font-semibold text-white hover:bg-[#131b2e] disabled:opacity-60"
              >
                Accept
              </button>
              <button
                type="button"
                disabled={busyId !== null}
                onClick={() => respond(n.sender._id, declineConnectionRequest)}
                className="rounded-xl border border-[#c6c6cd] bg-[#eff4ff] px-4 py-2 text-sm font-semibold text-[#0b1c30] hover:bg-[#e5eeff] disabled:opacity-60"
              >
                Decline
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}