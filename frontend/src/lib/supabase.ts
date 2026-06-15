/**
 * Lightweight Supabase REST + Auth client built on fetch.
 * Avoids the @supabase/supabase-js polyfill burden in Expo.
 *
 * Auth: stores session via @/src/utils/storage (AsyncStorage + SecureStore).
 * REST: calls PostgREST endpoints with apikey + bearer token headers.
 */
import { storage } from '@/src/utils/storage';

export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL as string;
export const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY as string;

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  // Don't crash module init — surfaced in UI when calls fire.
  console.warn('[supabase] Missing EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_ANON_KEY');
}

const SESSION_KEY = 'afs.session.v1';

export interface SupabaseSession {
  access_token: string;
  refresh_token: string;
  expires_at: number; // epoch seconds
  user: { id: string; email?: string };
}

let cachedSession: SupabaseSession | null = null;
let listeners: ((s: SupabaseSession | null) => void)[] = [];

export function onAuthChange(cb: (s: SupabaseSession | null) => void): () => void {
  listeners.push(cb);
  return () => {
    listeners = listeners.filter((l) => l !== cb);
  };
}

function emit() {
  for (const l of listeners) l(cachedSession);
}

export async function loadSession(): Promise<SupabaseSession | null> {
  if (cachedSession) return cachedSession;
  const raw = await storage.secureGet<string>(SESSION_KEY, '');
  if (!raw) return null;
  try {
    cachedSession = JSON.parse(raw) as SupabaseSession;
    return cachedSession;
  } catch {
    return null;
  }
}

async function saveSession(s: SupabaseSession | null) {
  cachedSession = s;
  if (s) {
    await storage.secureSet(SESSION_KEY, JSON.stringify(s));
  } else {
    await storage.secureRemove(SESSION_KEY);
  }
  emit();
}

function buildSessionFromAuthResponse(data: any): SupabaseSession {
  const expiresIn = data.expires_in ?? 3600;
  return {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: Math.floor(Date.now() / 1000) + expiresIn,
    user: { id: data.user?.id, email: data.user?.email },
  };
}

export async function signIn(email: string, password: string): Promise<SupabaseSession> {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error_description || data?.msg || data?.error || 'Sign-in failed');
  }
  const session = buildSessionFromAuthResponse(data);
  await saveSession(session);
  return session;
}

export async function signUp(email: string, password: string, fullName?: string): Promise<SupabaseSession | null> {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/signup`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email,
      password,
      data: fullName ? { full_name: fullName } : undefined,
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error_description || data?.msg || data?.error || 'Sign-up failed');
  }
  // If email confirmation is disabled this returns a session; otherwise just a user.
  if (data?.access_token) {
    const session = buildSessionFromAuthResponse(data);
    await saveSession(session);
    return session;
  }
  return null;
}

export async function signOut(): Promise<void> {
  if (cachedSession) {
    try {
      await fetch(`${SUPABASE_URL}/auth/v1/logout`, {
        method: 'POST',
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${cachedSession.access_token}`,
        },
      });
    } catch {
      // ignore — clear local anyway
    }
  }
  await saveSession(null);
}

async function refreshIfNeeded(): Promise<void> {
  if (!cachedSession) return;
  const now = Math.floor(Date.now() / 1000);
  if (cachedSession.expires_at - 60 > now) return;
  const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ refresh_token: cachedSession.refresh_token }),
  });
  if (!res.ok) {
    await saveSession(null);
    return;
  }
  const data = await res.json();
  await saveSession(buildSessionFromAuthResponse(data));
}

/** Get auth headers — uses access token if logged in, falls back to anon. */
async function authHeaders(): Promise<Record<string, string>> {
  await refreshIfNeeded();
  const token = cachedSession?.access_token || SUPABASE_ANON_KEY;
  return {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${token}`,
  };
}

export interface QueryOptions {
  select?: string;
  filter?: Record<string, string | number | boolean>; // simple eq filters: { farm_id: 'xxx' }
  in?: { column: string; values: (string | number)[] };
  order?: { column: string; ascending?: boolean };
  limit?: number;
}

function buildQS(opts: QueryOptions): string {
  const params: string[] = [];
  if (opts.select) params.push(`select=${encodeURIComponent(opts.select)}`);
  if (opts.filter) {
    for (const [k, v] of Object.entries(opts.filter)) {
      params.push(`${encodeURIComponent(k)}=eq.${encodeURIComponent(String(v))}`);
    }
  }
  if (opts.in) {
    const inVals = opts.in.values.map((v) => `"${String(v).replace(/"/g, '\\"')}"`).join(',');
    params.push(`${encodeURIComponent(opts.in.column)}=in.(${inVals})`);
  }
  if (opts.order) {
    const dir = opts.order.ascending === false ? 'desc' : 'asc';
    params.push(`order=${encodeURIComponent(opts.order.column)}.${dir}`);
  }
  if (opts.limit) params.push(`limit=${opts.limit}`);
  return params.length ? `?${params.join('&')}` : '';
}

export async function select<T = any>(table: string, opts: QueryOptions = {}): Promise<T[]> {
  const qs = buildQS({ select: '*', ...opts });
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}${qs}`, {
    headers: await authHeaders(),
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`[supabase select ${table}] ${res.status} ${txt}`);
  }
  return res.json();
}

export async function insert<T = any>(table: string, row: Partial<T> | Partial<T>[]): Promise<T[]> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}`, {
    method: 'POST',
    headers: {
      ...(await authHeaders()),
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: JSON.stringify(row),
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`[supabase insert ${table}] ${res.status} ${txt}`);
  }
  return res.json();
}

export async function update<T = any>(
  table: string,
  patch: Partial<T>,
  filter: Record<string, string | number | boolean>
): Promise<T[]> {
  const qs = buildQS({ filter });
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}${qs}`, {
    method: 'PATCH',
    headers: {
      ...(await authHeaders()),
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: JSON.stringify(patch),
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`[supabase update ${table}] ${res.status} ${txt}`);
  }
  return res.json();
}

export async function upsert<T = any>(table: string, row: Partial<T> | Partial<T>[]): Promise<T[]> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}`, {
    method: 'POST',
    headers: {
      ...(await authHeaders()),
      'Content-Type': 'application/json',
      Prefer: 'return=representation,resolution=merge-duplicates',
    },
    body: JSON.stringify(row),
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`[supabase upsert ${table}] ${res.status} ${txt}`);
  }
  return res.json();
}

export async function remove(table: string, filter: Record<string, string | number | boolean>): Promise<void> {
  const qs = buildQS({ filter });
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}${qs}`, {
    method: 'DELETE',
    headers: await authHeaders(),
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`[supabase delete ${table}] ${res.status} ${txt}`);
  }
}

export function getSessionSync(): SupabaseSession | null {
  return cachedSession;
}
