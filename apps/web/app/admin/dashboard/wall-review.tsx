"use client";
import { topicLabel } from "../../../lib/copy";
import { useState } from "react";
type Review = {
  entries: {
    id: string;
    body: string;
    created: string;
    category: string | null;
    removed: boolean;
  }[];
  morePosts: boolean;
  stats: Record<string, number>;
  activity: { date: string; posts: number }[];
  categories: { name: string; enabled: boolean; _count: { entries: number } }[];
  reports: {
    id: string;
    reason: string;
    resolved: boolean;
    evidence: string;
    target: null | {
      removed: boolean;
      deleted: boolean;
      body: string;
      post: string | null;
    };
  }[];
  history: {
    id: string;
    created: string;
    admin: string;
    action: string;
    report: string | null;
  }[];
};
export function WallReview({
  api,
}: {
  api: (path: string, method?: string, data?: object) => Promise<Review>;
}) {
  const [data, set] = useState<Review>(),
    [page, go] = useState(1),
    [postPage, goPosts] = useState(1),
    [busy, setBusy] = useState(false),
    [error, warn] = useState("");
  async function load(n = page, body?: object, posts = postPage) {
    if (busy) return;
    setBusy(true);
    try {
      warn("");
      if (body) await api("wall", "POST", body);
      set(await api(`wall?page=${n}&postPage=${posts}`));
      go(n);
      goPosts(posts);
    } catch {
      warn("Could not update moderation. Refresh and retry.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <fieldset className="min-w-0 break-words" disabled={busy}>
      <button className="outline" onClick={() => load()}>
        Anonymous Wall · {data ? "Refresh" : "Review"}
      </button>
      <p role="alert">{error}</p>
      {data && (
        <>
          <div className="grid grid-cols-2 gap-2">
            {Object.entries(data.stats).map(([key, n]) => (
              <b key={key}>
                {key} · {n}
              </b>
            ))}
          </div>
          <h2>Posting days · last week</h2>
          {data.activity.map((d) => (
            <p key={d.date}>
              {d.date} · {d.posts} posts
            </p>
          ))}
          <details className="my-4">
            <summary className="cursor-pointer font-bold">
              Manage Wall posts
            </summary>
            {!data.entries.length && <p>No posts on this page.</p>}
            {data.entries.map(({ id, body, category, created, removed }) => (
              <article key={id} className="outline rounded-xl my-3 p-3">
                <small>
                  {category && topicLabel(category)} ·{" "}
                  {new Date(created).toLocaleString()} ·{" "}
                  {removed ? "Removed" : "Published"}
                </small>
                <p className="whitespace-pre-wrap max-h-48 overflow-auto">
                  {body}
                </p>
                <button
                  className="outline"
                  onClick={() => {
                    if (
                      confirm(
                        removed
                          ? "Restore this post to the Wall?"
                          : "Remove this post from the Wall? You can restore it later.",
                      )
                    )
                      void load(page, {
                        action: "post",
                        id,
                        removed: !removed,
                      });
                  }}
                >
                  {removed ? "Restore post" : "Remove post"}
                </button>
              </article>
            ))}
            <div className="flex flex-wrap items-center gap-2">
              <button
                disabled={postPage === 1}
                onClick={() => load(page, undefined, postPage - 1)}
              >
                Previous posts
              </button>
              <span>Page {postPage}</span>
              <button
                disabled={!data.morePosts}
                onClick={() => load(page, undefined, postPage + 1)}
              >
                Next posts
              </button>
            </div>
          </details>
          <h2>Wall reports</h2>
          {data.reports.map(({ id, target: t, reason, evidence, resolved }) => (
            <section key={id} className="outline p-3 rounded-xl my-3">
              <b>
                {t ? (t.post ? "Comment" : "Post") : "Chat"} · {reason} ·{" "}
                {resolved ? "Reviewed" : "Pending"}
              </b>
              <small className="block">{id}</small>
              <p className="whitespace-pre-wrap">{evidence}</p>
              {t && t.body !== evidence && (
                <p>Current · {t.deleted ? "Deleted" : t.body}</p>
              )}
              <div className="flex flex-wrap">
                {[
                  ...(t && !t.deleted
                    ? [t.removed ? "restore" : "remove"]
                    : []),
                  "suspend",
                  ...(!resolved ? ["resolve"] : []),
                ].map((action) => (
                  <button
                    key={action}
                    onClick={() => {
                      if (
                        confirm(
                          action +
                            " this " +
                            (action === "suspend" ? "identity" : "item") +
                            "?",
                        )
                      )
                        void load(page, { action, id });
                    }}
                  >
                    {action}
                  </button>
                ))}
              </div>
            </section>
          ))}
          <h2>Activity log</h2>
          {data.history.map((h) => (
            <p key={h.id}>
              {new Date(h.created).toLocaleString()} · {h.admin} · {h.action}{" "}
              {h.report}
            </p>
          ))}
          <div className="flex">
            <button disabled={page === 1} onClick={() => load(page - 1)}>
              Previous
            </button>
            <button
              disabled={Math.max(data.reports.length, data.history.length) < 20}
              onClick={() => load(page + 1)}
            >
              Next
            </button>
          </div>
          <h2>Posts by category</h2>
          {data.categories.map((c) => (
            <button
              key={c.name}
              onClick={() =>
                load(page, {
                  action: "category",
                  name: c.name,
                  enabled: !c.enabled,
                })
              }
            >
              {topicLabel(c.name)} ({c._count.entries}) ·{" "}
              {c.enabled ? "Disable" : "Enable"}
            </button>
          ))}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void load(page, {
                action: "category",
                enabled: true,
                name: new FormData(e.currentTarget).get("name"),
              });
            }}
          >
            <input
              name="name"
              placeholder="Category name"
              maxLength={48}
              required
            />
            <button>Add category</button>
          </form>
        </>
      )}
    </fieldset>
  );
}
