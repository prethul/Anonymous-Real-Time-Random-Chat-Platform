"use client";
import { useState, useEffect } from "react";
export default function Login() {
  const [hydrated, ready] = useState(false);
  useEffect(() => ready(true), []);
  const [error, show] = useState("");
  return (
    <main className="panel">
      <h1>Moderator sign in</h1>
      <form
        method="post"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            const r = await fetch("/api/admin/login", {
              method: "POST",
              headers: {
                "x-ochena": "admin",
                "Content-Type": "application/json",
              },
              body: JSON.stringify(
                Object.fromEntries(new FormData(e.currentTarget)),
              ),
            });
            if (r.ok) location.replace("/admin/dashboard");
            else
              show(r.status === 429 ? "Try again later." : "Sign in failed.");
          } catch {
            show("Service unavailable.");
          }
        }}
      >
        <input
          type="email"
          required
          placeholder="Admin email"
          name="email"
          autoComplete="username"
        />
        <input
          type="password"
          required
          placeholder="Password"
          name="password"
          autoComplete="current-password"
        />
        <button disabled={!hydrated} className="primary">
          Sign in
        </button>
        <p role="alert">{error}</p>
      </form>
    </main>
  );
}
