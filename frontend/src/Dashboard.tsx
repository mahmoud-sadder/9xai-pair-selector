import { useCallback, useEffect, useState } from "react";
import { api, Day, Participant } from "./api";

const DAY_ORDER = ["Monday", "Tuesday", "Wednesday", "Thursday"];

const DAY_COLORS: Record<string, string> = {
  Monday: "from-sky-500 to-sky-600",
  Tuesday: "from-emerald-500 to-emerald-600",
  Wednesday: "from-amber-500 to-amber-600",
  Thursday: "from-violet-500 to-violet-600",
};

const REPO_URL = "https://github.com/mahmoud-sadder/9xai-pair-selector";

function formatTime(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export default function Dashboard() {
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [days, setDays] = useState<Day[]>([]);
  const [nextDay, setNextDay] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [newName, setNewName] = useState("");
  const [openDays, setOpenDays] = useState<Record<number, boolean>>({});

  const refresh = useCallback(async () => {
    try {
      setError(null);
      const [p, d, n, me] = await Promise.all([
        api.listParticipants(),
        api.listDays(),
        api.nextDay(),
        api.me(),
      ]);
      setParticipants(p);
      setDays(d);
      setNextDay(n.next_day);
      setIsAdmin(me.authenticated);
      setOpenDays((prev) => {
        const next = { ...prev };
        for (const day of d) if (!(day.id in next)) next[day.id] = true;
        return next;
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  async function handleGenerate() {
    setLoading(true);
    try {
      await api.generate();
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  async function handleLogout() {
    try {
      await api.logout();
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  async function handleAdd() {
    const trimmed = newName.trim();
    if (!trimmed) return;
    try {
      await api.addParticipant(trimmed);
      setNewName("");
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  async function handleDeleteParticipant(id: number) {
    if (!confirm("Remove this participant?")) return;
    try {
      await api.deleteParticipant(id);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  const cycleComplete = nextDay === null;
  const canEdit = days.length === 0 && isAdmin;

  return (
    <div className="min-h-full">
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
        <header className="mb-8 flex items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900">
              9xai Pair Selector
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Random pairs, Monday through Thursday. No pair repeats across the cycle.
            </p>
          </div>
          {isAdmin && (
            <button
              onClick={handleLogout}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Sign out
            </button>
          )}
        </header>

        {error && (
          <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
            <button
              className="ml-3 underline"
              onClick={() => setError(null)}
              type="button"
            >
              dismiss
            </button>
          </div>
        )}

        <section className="mb-8 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900">
              Participants{" "}
              <span className="text-slate-400 font-normal">
                ({participants.length})
              </span>
            </h2>
            {isAdmin && days.length === 0 && (
              <button
                onClick={() => setEditMode((v) => !v)}
                className="text-sm font-medium text-sky-600 hover:text-sky-700"
              >
                {editMode ? "Done" : "Edit"}
              </button>
            )}
          </div>

          {isAdmin && days.length > 0 && (
            <p className="mb-3 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
              Participants are locked while a cycle is in progress.
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            {participants.map((p, idx) => (
              <div
                key={p.id}
                className="group flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm text-slate-700"
              >
                <span className="text-xs font-medium text-slate-400">
                  {idx + 1}
                </span>
                <span>{p.name}</span>
                {editMode && canEdit && (
                  <button
                    onClick={() => handleDeleteParticipant(p.id)}
                    className="ml-1 rounded-full text-slate-400 hover:text-red-600"
                    aria-label={`Remove ${p.name}`}
                  >
                    ×
                  </button>
                )}
              </div>
            ))}
          </div>

          {editMode && canEdit && (
            <div className="mt-4 flex gap-2">
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleAdd()}
                placeholder="New participant name"
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
              />
              <button
                onClick={handleAdd}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
              >
                Add
              </button>
            </div>
          )}
        </section>

        {isAdmin && (
          <section className="mb-8">
            {cycleComplete ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-6 py-5 text-center">
                <p className="text-sm font-medium text-emerald-800">
                  All 4 days generated for this cycle.
                </p>
              </div>
            ) : (
              <button
                onClick={handleGenerate}
                disabled={loading || participants.length < 2}
                className="block w-full rounded-xl bg-gradient-to-br from-slate-900 to-slate-700 px-6 py-5 text-lg font-semibold text-white shadow-lg transition hover:from-slate-800 hover:to-slate-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading ? "Generating…" : `Generate pairs for ${nextDay}`}
              </button>
            )}
          </section>
        )}

        <section className="space-y-4">
          {DAY_ORDER.map((dayName) => {
            const day = days.find((d) => d.day_name === dayName);
            if (!day) return null;
            const open = openDays[day.id] ?? true;
            const gradient = DAY_COLORS[dayName] ?? "from-slate-500 to-slate-600";
            return (
              <div
                key={day.id}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
              >
                <button
                  onClick={() =>
                    setOpenDays((prev) => ({ ...prev, [day.id]: !open }))
                  }
                  className="flex w-full items-center justify-between px-6 py-4 text-left"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`inline-block h-10 w-10 rounded-lg bg-gradient-to-br ${gradient}`}
                      aria-hidden
                    />
                    <div>
                      <div className="text-base font-semibold text-slate-900">
                        {day.day_name}
                      </div>
                      <div className="text-xs text-slate-500">
                        {day.pairs.length} pairs · generated{" "}
                        {formatTime(day.generated_at)}
                      </div>
                    </div>
                  </div>
                  <span className="text-slate-400">{open ? "▾" : "▸"}</span>
                </button>

                {open && (
                  <div className="border-t border-slate-100 bg-slate-50/50 px-6 py-4">
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {day.pairs.map((pair, idx) => (
                        <div
                          key={pair.id}
                          className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm"
                        >
                          <span className="inline-flex h-6 w-6 flex-none items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white">
                            {idx + 1}
                          </span>
                          <span className="flex-1 font-medium text-slate-800">
                            {pair.person_a.name}
                          </span>
                          <span className="text-slate-400">↔</span>
                          <span className="flex-1 text-right font-medium text-slate-800">
                            {pair.person_b.name}
                          </span>
                        </div>
                      ))}
                    </div>
                    {day.sit_out && (
                      <div className="mt-3 rounded-lg border border-dashed border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-600">
                        Sitting out today:{" "}
                        <span className="font-medium text-slate-800">
                          {day.sit_out.name}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
          {days.length === 0 && (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white/60 px-6 py-12 text-center text-sm text-slate-500">
              {isAdmin
                ? "No days generated yet. Click the button above to generate Monday."
                : "The first day hasn't been drawn yet. Check back soon."}
            </div>
          )}
        </section>

        <footer className="mt-12 flex flex-col items-center gap-3 text-center text-xs text-slate-400">
          <img
            src="/qr.svg"
            alt="QR code for this site"
            className="h-36 w-36 rounded-lg border border-slate-200 bg-white p-2 shadow-sm"
          />
          <div className="text-slate-500">Scan to open this site</div>
          <div>9xai · Pair Selector</div>
          <a
            href={REPO_URL}
            target="_blank"
            rel="noreferrer noopener"
            className="text-slate-500 underline hover:text-slate-700"
          >
            View the source code on GitHub — verify the draw is unbiased
          </a>
        </footer>
      </div>
    </div>
  );
}
