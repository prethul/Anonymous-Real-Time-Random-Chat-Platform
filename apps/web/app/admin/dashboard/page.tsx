"use client";
import { WallReview } from "./wall-review";
import { useEffect, useState } from "react";
type Report = {
  id: string;
  reason: string;
  createdAt: string;
  status: string;
  optionalDescription?: string;
  evidence?: {
    limitedMessageEvidence: { speaker: string; time: number; text: string }[];
  };
};
type Ban = { id: string; reason: string; expiresAt: string };
export default function Dashboard() {
  const [stats, update] = useState<Record<string, number>>({}),
    [reports, list] = useState<Report[]>([]),
    [bans, replace] = useState<Ban[]>([]),
    [detail, view] = useState<Report>(),
    [page, go] = useState(1),
    [error, warn] = useState(""),
    [auth, allow] = useState(false),
    [banPage, goBan] = useState(1);
  async function api(path: string, method = "GET", data?: object) {
    const r = await fetch("/api/admin/" + path, {
      method,
      headers: { "x-ochena": "admin", "content-type": "application/json" },
      body: JSON.stringify(data),
    });
    if (r.status === 401) {
      allow(false);
      view(undefined);
      location.replace("/admin");
    }
    if (!r.ok)
      throw Error(
        r.status === 410
          ? "Session already expired."
          : "Request failed. Refresh and retry.",
      );
    return r.status === 204 ? null : r.json();
  }
  function failure(e: Error) {
    warn(e.message);
  }
  async function refresh() {
    const [s, r, b] = await Promise.all([
      api("stats"),
      api("reports?page=" + page),
      api("bans?page=" + banPage),
    ]);
    allow(true);
    update(s);
    list(r);
    replace(b);
  }
  useEffect(() => {
    refresh().catch(failure);
    const timer = setInterval(() => refresh().catch(failure), 15000);
    return () => clearInterval(timer);
  }, [page, banPage]);
  async function act(path: string, method: string, data?: object) {
    warn("");
    try {
      await api(path, method, data);
      view(undefined);
      await refresh();
    } catch (e) {
      failure(e as Error);
    }
  }
  if (!auth) return <main>{error || "Checking access…"}</main>;
  return (
    <main className="panel prose my-8">
      <button
        className="float-right"
        onClick={() =>
          api("logout", "POST")
            .then(() => location.replace("/admin"))
            .catch(failure)
        }
      >
        Logout
      </button>
      <h1>Moderation</h1>
      <p>Live counts and daily totals • Dhaka</p>
      <div className="grid grid-cols-3 gap-3 mb-6">
        {Object.entries(stats).map(([k, n]) => (
          <div key={k} className="outline rounded-xl p-3 capitalize">
            {k}
            <h2>{n}</h2>
          </div>
        ))}
      </div>
      <p role="alert">{error}</p>
      <WallReview api={api} />
      <h2>Reports</h2>
      {!reports.length && <p>No reports on this page.</p>}
      {reports.map((r) => (
        <button
          key={r.id}
          onClick={() =>
            api("reports/" + r.id)
              .then(view)
              .catch(failure)
          }
        >
          {r.reason} · {r.status} · {new Date(r.createdAt).toLocaleString()}
        </button>
      ))}
      <div className="flex">
        <button disabled={page === 1} onClick={() => go(page - 1)}>
          Previous
        </button>
        <button disabled={reports.length < 20} onClick={() => go(page + 1)}>
          Next
        </button>
      </div>
      {detail && (
        <section className="outline rounded-xl p-4 my-4 wrap-anywhere">
          <h2>{detail.reason}</h2>
          <p>{detail.optionalDescription}</p>
          {detail.evidence?.limitedMessageEvidence.map((m, i) => (
            <p key={i}>
              <b>{m.speaker}</b> · {new Date(m.time).toLocaleTimeString()}
              <br />
              {m.text}
            </p>
          ))}
          <div className="flex flex-wrap gap-2">
            {detail.status === "PENDING" &&
              ["RESOLVED", "DISMISSED"].map((status) => (
                <button
                  key={status}
                  onClick={() =>
                    act("reports/" + detail.id, "PATCH", { status })
                  }
                >
                  {status === "RESOLVED" ? "Resolve" : "Dismiss"}
                </button>
              ))}
            <button
              className="danger"
              onClick={() =>
                act("bans", "POST", { reportId: detail.id, hours: 1 })
              }
            >
              Ban session for 1 hour
            </button>
            <button onClick={() => view(undefined)}>Close</button>
          </div>
        </section>
      )}
      <h2>Temporary bans</h2>
      {!bans.length && <p>No bans on this page.</p>}
      {bans.map((b) => (
        <button key={b.id} onClick={() => act("bans/" + b.id, "DELETE")}>
          Unban · {b.reason} · until {new Date(b.expiresAt).toLocaleString()}
        </button>
      ))}
      <div className="flex">
        <button disabled={banPage === 1} onClick={() => goBan(banPage - 1)}>
          Previous
        </button>
        <button disabled={bans.length < 20} onClick={() => goBan(banPage + 1)}>
          Next
        </button>
      </div>
    </main>
  );
}
