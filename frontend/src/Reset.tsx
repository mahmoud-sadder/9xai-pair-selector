import { useEffect, useState } from "react";
import { api } from "./api";

type State =
  | { kind: "loading" }
  | { kind: "unauth" }
  | { kind: "ready" }
  | { kind: "working" }
  | { kind: "done" }
  | { kind: "error"; message: string };

export default function Reset() {
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    api
      .me()
      .then((r) => setState({ kind: r.authenticated ? "ready" : "unauth" }))
      .catch((e) =>
        setState({ kind: "error", message: e instanceof Error ? e.message : String(e) }),
      );
  }, []);

  async function handleReset() {
    setState({ kind: "working" });
    try {
      await api.reset();
      setState({ kind: "done" });
    } catch (e) {
      setState({ kind: "error", message: e instanceof Error ? e.message : String(e) });
    }
  }

  return (
    <div className="flex min-h-full items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">Reset cycle</h1>
        <p className="mt-2 text-sm text-slate-600">
          This clears every day and every pair that has been drawn.
          Participants are kept. Use this only when you want to start a
          fresh Monday–Thursday cycle.
        </p>

        {state.kind === "loading" && (
          <p className="mt-6 text-sm text-slate-500">Checking sign-in…</p>
        )}

        {state.kind === "unauth" && (
          <div className="mt-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            You need to sign in first.{" "}
            <a href="/admin" className="font-medium underline">
              Go to /admin
            </a>
            .
          </div>
        )}

        {(state.kind === "ready" || state.kind === "working") && (
          <button
            onClick={handleReset}
            disabled={state.kind === "working"}
            className="mt-6 w-full rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-50"
          >
            {state.kind === "working" ? "Resetting…" : "Reset the cycle"}
          </button>
        )}

        {state.kind === "done" && (
          <div className="mt-6 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            Cycle reset.{" "}
            <a href="/" className="font-medium underline">
              Back to dashboard
            </a>
            .
          </div>
        )}

        {state.kind === "error" && (
          <div className="mt-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {state.message}
          </div>
        )}

        <div className="mt-6 text-center">
          <a href="/" className="text-xs text-slate-500 hover:text-slate-700">
            ← Back to dashboard
          </a>
        </div>
      </div>
    </div>
  );
}
