/**
 * AI command bridge — calls the FastAPI /api/ai/command endpoint
 * which proxies Gemini 2.5 Flash via the Emergent LLM key.
 */
import type { AiCommandResult } from './types';

const BACKEND = process.env.EXPO_PUBLIC_BACKEND_URL as string;

export async function parseAiCommand(text: string, sessionId?: string): Promise<AiCommandResult> {
  const res = await fetch(`${BACKEND}/api/ai/command`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, session_id: sessionId }),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`AI ${res.status}: ${txt || 'failed'}`);
  }
  return (await res.json()) as AiCommandResult;
}
