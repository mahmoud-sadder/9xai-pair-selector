export type Participant = { id: number; name: string };

export type Pair = {
  id: number;
  person_a: Participant;
  person_b: Participant;
};

export type Day = {
  id: number;
  day_name: string;
  generated_at: string;
  pairs: Pair[];
  sit_out: Participant | null;
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(body.detail || `Request failed: ${res.status}`);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

export const api = {
  me: () => request<{ authenticated: boolean }>("/api/auth/me"),
  login: (password: string) =>
    request<{ authenticated: boolean }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ password }),
    }),
  logout: () =>
    request<{ authenticated: boolean }>("/api/auth/logout", { method: "POST" }),

  listParticipants: () => request<Participant[]>("/api/participants"),
  addParticipant: (name: string) =>
    request<Participant>("/api/participants", {
      method: "POST",
      body: JSON.stringify({ name }),
    }),
  deleteParticipant: (id: number) =>
    request<{ ok: true }>(`/api/participants/${id}`, { method: "DELETE" }),
  listDays: () => request<Day[]>("/api/days"),
  nextDay: () => request<{ next_day: string | null }>("/api/next-day"),
  generate: () => request<Day>("/api/days/generate", { method: "POST" }),
  reset: () => request<{ ok: true }>("/api/reset", { method: "POST" }),
};
