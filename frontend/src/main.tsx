import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import type { Endpoint, Result, Summary, User } from "./types";
import { api } from "./lib/api";

const fmt = (value?: string | null) =>
  value ? new Date(value).toLocaleString() : "Never";
function Auth({ onLogin }: { onLogin: (user: User) => void }) {
  const [register, setRegister] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState("");
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (register && password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    try {
      const result = await api<{ user: User }>(
        `/api/auth/${register ? "register" : "login"}`,
        { method: "POST", body: JSON.stringify({ email, password }) },
      );
      if (register) {
        setRegister(false);
        setError("Account created. Please log in.");
      } else onLogin(result.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to authenticate.");
    }
  };
  return (
    <main className="min-h-screen grid place-items-center px-4">
      <form
        onSubmit={submit}
        className="w-full max-w-md rounded-2xl bg-white p-8 shadow-xl dark:bg-slate-800"
      >
        <div className="mb-8">
          <span className="text-2xl font-black text-emerald-500">
            ● pingbot
          </span>
          <h1 className="mt-8 text-3xl font-bold">
            {register ? "Create your account" : "Welcome back"}
          </h1>
          <p className="mt-2 text-slate-500">
            Simple, reliable uptime monitoring.
          </p>
        </div>
        {error && (
          <p
            role="alert"
            className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700"
          >
            {error}
          </p>
        )}
        <label className="mb-4 block text-sm font-semibold">
          Email
          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-2 w-full rounded-lg border p-3"
          />
        </label>
        <label className="mb-4 block text-sm font-semibold">
          Password
          <div className="relative mt-2">
            <input
              required
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border p-3 pr-20"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute inset-y-0 right-3 text-sm font-medium text-slate-500 hover:text-emerald-600"
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>
          <span className="mt-1 block text-xs text-slate-500">
            At least 8 characters with upper, lower, and number.
          </span>
        </label>
        {register && (
          <label className="mb-6 block text-sm font-semibold">
            Confirm password
            <div className="relative mt-2">
              <input
                required
                type={showConfirmPassword ? "text" : "password"}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full rounded-lg border p-3 pr-20"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                aria-label={
                  showConfirmPassword
                    ? "Hide confirm password"
                    : "Show confirm password"
                }
                className="absolute inset-y-0 right-3 text-sm font-medium text-slate-500 hover:text-emerald-600"
              >
                {showConfirmPassword ? "Hide" : "Show"}
              </button>
            </div>
          </label>
        )}
        <button className="w-full rounded-lg bg-emerald-500 px-4 py-3 font-bold text-white hover:bg-emerald-600">
          {register ? "Create account" : "Log in"}
        </button>
        <button
          type="button"
          onClick={() => {
            setRegister(!register);
            setError("");
          }}
          className="mt-4 w-full text-sm text-slate-500 hover:text-emerald-600"
        >
          {register
            ? "Already have an account? Log in"
            : "Need an account? Register"}
        </button>
      </form>
    </main>
  );
}
function Modal({
  initial,
  owner = false,
  onClose,
  onSaved,
}: {
  initial?: Endpoint;
  owner?: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState({
    name: initial?.name ?? "",
    url: initial?.url ?? "",
    method: initial?.method ?? "GET",
    expected_status: initial?.expected_status?.toString() ?? "",
    interval_minutes: initial?.interval_minutes ?? 15,
  });
  const [error, setError] = useState("");
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api(`/api/endpoints${initial ? `/${initial.id}` : ""}`, {
        method: initial ? "PUT" : "POST",
        body: JSON.stringify({
          ...form,
          expected_status: form.expected_status
            ? Number(form.expected_status)
            : null,
          interval_minutes: Number(form.interval_minutes),
        }),
      });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save endpoint.");
    }
  };
  return (
    <div className="fixed inset-0 z-10 grid place-items-center bg-slate-900/50 p-4">
      <form
        onSubmit={submit}
        className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"
      >
        <div className="flex justify-between">
          <h2 className="text-xl font-bold">
            {initial ? "Edit endpoint" : "Add endpoint"}
          </h2>
          <button type="button" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        {error && (
          <p className="mt-3 rounded bg-red-50 p-2 text-sm text-red-700">
            {error}
          </p>
        )}
        <label className="mt-5 block text-sm font-semibold">
          Name
          <input
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="mt-1 w-full rounded border p-2"
          />
        </label>
        <label className="mt-3 block text-sm font-semibold">
          URL
          <input
            required
            type="url"
            placeholder="https://example.com"
            value={form.url}
            onChange={(e) => setForm({ ...form, url: e.target.value })}
            className="mt-1 w-full rounded border p-2"
          />
        </label>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <label className="text-sm font-semibold">
            Method
            <select
              value={form.method}
              onChange={(e) =>
                setForm({ ...form, method: e.target.value as "GET" | "HEAD" })
              }
              className="mt-1 w-full rounded border p-2"
            >
              <option>GET</option>
              <option>HEAD</option>
            </select>
          </label>
          <label className="text-sm font-semibold">
            Interval
            {owner ? (
              <input
                required
                type="number"
                min="1"
                max="1440"
                value={form.interval_minutes}
                onChange={(e) =>
                  setForm({ ...form, interval_minutes: Number(e.target.value) })
                }
                className="mt-1 w-full rounded border p-2"
              />
            ) : (
              <select
                value={form.interval_minutes}
                onChange={(e) =>
                  setForm({ ...form, interval_minutes: Number(e.target.value) })
                }
                className="mt-1 w-full rounded border p-2"
              >
                {[1, 5, 15, 60].map((x) => (
                  <option key={x} value={x}>
                    {x} minute{x > 1 ? "s" : ""}
                  </option>
                ))}
              </select>
            )}
            {owner && (
              <span className="mt-1 block text-xs text-slate-500">
                Custom range: 1–1440 minutes.
              </span>
            )}
          </label>
        </div>
        <label className="mt-3 block text-sm font-semibold">
          Expected status (optional)
          <input
            type="number"
            min="100"
            max="599"
            value={form.expected_status}
            onChange={(e) =>
              setForm({ ...form, expected_status: e.target.value })
            }
            className="mt-1 w-full rounded border p-2"
          />
        </label>
        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-4 py-2"
          >
            Cancel
          </button>
          <button className="rounded-lg bg-emerald-500 px-4 py-2 font-bold text-white">
            Save endpoint
          </button>
        </div>
      </form>
    </div>
  );
}
function App({ user, onLogout }: { user: User; onLogout: () => void }) {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [endpoints, setEndpoints] = useState<Endpoint[]>([]);
  const [selected, setSelected] = useState<Endpoint | null>(null);
  const [results, setResults] = useState<Result[]>([]);
  const [modal, setModal] = useState<Endpoint | true | false>(false);
  const [error, setError] = useState("");
  const refresh = async () => {
    try {
      const [s, e] = await Promise.all([
        api<Summary>("/api/dashboard/summary"),
        api<{ endpoints: Endpoint[] }>("/api/endpoints"),
      ]);
      setSummary(s);
      setEndpoints(e.endpoints);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load dashboard.",
      );
    }
  };
  useEffect(() => {
    refresh();
  }, []);
  const act = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed.");
    }
  };
  const openDetails = async (endpoint: Endpoint) => {
    setSelected(endpoint);
    const r = await api<{ results: Result[] }>(
      `/api/endpoints/${endpoint.id}/results`,
    );
    setResults(r.results);
  };
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <header className="border-b bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4">
          <span className="text-xl font-black text-emerald-500">● pingbot</span>
          <div className="flex items-center gap-4 text-sm">
            <span className="hidden text-slate-500 sm:block">{user.email}</span>
            <button
              onClick={async () => {
                await api("/api/auth/logout", { method: "POST" });
                onLogout();
              }}
              className="rounded-lg border px-3 py-2"
            >
              Log out
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-8">
        {error && (
          <div
            role="alert"
            className="mb-5 rounded-lg bg-red-50 p-3 text-red-700"
          >
            {error}
          </div>
        )}
        <div className="mb-8 flex items-end justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wider text-emerald-600">
              Overview
            </p>
            <h1 className="mt-1 text-3xl font-black">Your monitors</h1>
          </div>
          <button
            onClick={() => setModal(true)}
            className="rounded-lg bg-emerald-500 px-4 py-3 font-bold text-white shadow hover:bg-emerald-600"
          >
            + Add endpoint
          </button>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {[
            ["Total", summary?.total ?? 0, "text-slate-700"],
            ["Healthy", summary?.healthy ?? 0, "text-emerald-600"],
            ["Down", summary?.down ?? 0, "text-red-600"],
            ["Paused", summary?.paused ?? 0, "text-slate-500"],
            [
              "30-day uptime",
              `${(summary?.uptime_percentage ?? 0).toFixed(1)}%`,
              "text-indigo-600",
            ],
          ].map(([label, value, color]) => (
            <div
              key={String(label)}
              className="rounded-xl bg-white p-5 shadow-sm dark:bg-slate-900"
            >
              <p className="text-sm text-slate-500">{label}</p>
              <p className={`mt-2 text-3xl font-black ${color}`}>{value}</p>
            </div>
          ))}
        </div>
        <section className="mt-8 overflow-hidden rounded-xl bg-white shadow-sm dark:bg-slate-900">
          <div className="border-b p-5">
            <h2 className="font-bold">Endpoints</h2>
          </div>
          {endpoints.length === 0 ? (
            <div className="p-12 text-center text-slate-500">
              <p className="text-lg font-semibold">No endpoints yet</p>
              <p className="mt-1">
                Add your first website or API to start monitoring.
              </p>
            </div>
          ) : (
            <div className="divide-y">
              {endpoints.map((e) => (
                <div
                  key={e.id}
                  className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <button
                    className="min-w-0 text-left"
                    onClick={() => openDetails(e)}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${!e.enabled ? "bg-slate-400" : e.last_is_up === 1 ? "bg-emerald-500" : e.last_is_up === 0 ? "bg-red-500" : "bg-amber-400"}`}
                      />
                      <span className="font-bold">{e.name}</span>
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-xs">
                        {!e.enabled
                          ? "Paused"
                          : e.last_is_up === 1
                            ? "Healthy"
                            : e.last_is_up === 0
                              ? "Down"
                              : "Pending"}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-sm text-slate-500">
                      {e.url}
                    </p>
                  </button>
                  <div className="flex items-center gap-5 text-sm text-slate-500">
                    <span>
                      {e.last_response_time_ms
                        ? `${e.last_response_time_ms} ms`
                        : "—"}
                    </span>
                    <span>
                      {e.uptime_percentage != null
                        ? `${Number(e.uptime_percentage).toFixed(1)}%`
                        : "—"}
                    </span>
                    <button
                      onClick={() =>
                        act(() =>
                          api(
                            `/api/endpoints/${e.id}/${e.enabled ? "pause" : "resume"}`,
                            { method: "POST" },
                          ),
                        )
                      }
                      className="rounded border px-3 py-2 text-slate-700"
                    >
                      {e.enabled ? "Pause" : "Resume"}
                    </button>
                    <button
                      onClick={() => setModal(e)}
                      className="rounded border px-3 py-2"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => {
                        if (confirm(`Delete ${e.name}?`))
                          act(() =>
                            api(`/api/endpoints/${e.id}`, { method: "DELETE" }),
                          );
                      }}
                      className="rounded border border-red-200 px-3 py-2 text-red-600"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
        {selected && (
          <div
            className="fixed inset-0 z-10 overflow-auto bg-slate-900/50 p-4"
            onClick={() => setSelected(null)}
          >
            <div
              className="mx-auto mt-12 max-w-2xl rounded-2xl bg-white p-6"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex justify-between">
                <div>
                  <h2 className="text-2xl font-bold">{selected.name}</h2>
                  <p className="text-sm text-slate-500">{selected.url}</p>
                </div>
                <button onClick={() => setSelected(null)}>✕</button>
              </div>
              <h3 className="mt-8 font-bold">Recent checks</h3>
              <div className="mt-3 divide-y">
                {results.length === 0 ? (
                  <p className="py-5 text-slate-500">No checks recorded yet.</p>
                ) : (
                  results.map((r) => (
                    <div
                      key={r.id}
                      className="flex justify-between py-3 text-sm"
                    >
                      <span
                        className={
                          r.is_up ? "text-emerald-600" : "text-red-600"
                        }
                      >
                        {r.is_up ? "Healthy" : "Down"} {r.status_code ?? ""}
                      </span>
                      <span>{r.response_time_ms ?? "—"} ms</span>
                      <span className="text-slate-500">
                        {fmt(r.checked_at)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
        {modal && (
          <Modal
            initial={modal === true ? undefined : modal}
            owner={user.is_owner}
            onClose={() => setModal(false)}
            onSaved={() => {
              setModal(false);
              refresh();
            }}
          />
        )}
      </main>
    </div>
  );
}
function Root() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    api<{ user: User }>("/api/auth/me")
      .then((x) => setUser(x.user))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);
  if (loading)
    return <div className="grid min-h-screen place-items-center">Loading…</div>;
  return user ? (
    <App user={user} onLogout={() => setUser(null)} />
  ) : (
    <Auth onLogin={setUser} />
  );
}
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>,
);
