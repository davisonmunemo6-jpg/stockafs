/**
 * Lightweight Supabase Realtime client built on the official @supabase/realtime-js
 * (which @supabase/supabase-js bundles).
 *
 * We *don't* use the full @supabase/supabase-js because we already have a thin
 * REST/auth wrapper; we only want change subscriptions.
 */
import 'react-native-url-polyfill/auto';
import { RealtimeClient, type RealtimeChannel } from '@supabase/realtime-js';

import { SUPABASE_URL, SUPABASE_ANON_KEY, getSessionSync } from './supabase';

let client: RealtimeClient | null = null;

function getClient(): RealtimeClient {
  if (client) return client;
  const wsUrl = SUPABASE_URL.replace(/^http/, 'ws') + '/realtime/v1';
  client = new RealtimeClient(wsUrl, {
    params: { apikey: SUPABASE_ANON_KEY, eventsPerSecond: 10 },
  });
  // Update token whenever we have a fresh session
  const session = getSessionSync();
  if (session?.access_token) {
    client.setAuth(session.access_token);
  }
  return client;
}

export interface SubscriptionOptions {
  stockDayId: string;
  onChange: () => void;
}

/**
 * Subscribe to all balance-affecting tables for a given stock day.
 * Returns an unsubscribe function.
 */
export function subscribeToStockDay({ stockDayId, onChange }: SubscriptionOptions): () => void {
  const c = getClient();
  // refresh JWT in case session changed
  const session = getSessionSync();
  if (session?.access_token) c.setAuth(session.access_token);

  const channelName = `afs:day:${stockDayId}:${Math.random().toString(36).slice(2, 8)}`;
  const ch: RealtimeChannel = c.channel(channelName);

  const tables = ['loads', 'soft_bins', 'rebins', 'stock_days', 'transactions'];
  for (const table of tables) {
    ch.on(
      'postgres_changes' as any,
      {
        event: '*',
        schema: 'public',
        table,
        // server-side filter — only events that mention this stock_day_id
        filter: table === 'stock_days' ? `id=eq.${stockDayId}` : `stock_day_id=eq.${stockDayId}`,
      },
      () => {
        onChange();
      }
    );
  }

  ch.subscribe();

  return () => {
    try {
      c.removeChannel(ch);
    } catch {
      // ignore
    }
  };
}
