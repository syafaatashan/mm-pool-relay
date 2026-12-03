// lib/local-api/upstream.mjs - Panggil endpoint ASLI MiniMax (bukan 9router).
//
// Kontrak diambil dari registry provider MiniMax Code (9router) dan
// dari config.yaml app:
//   chat   : POST https://agent.minimax.io/mavis/api/v1/llm/v1/messages  (format Anthropic)
//   models : GET  https://agent.minimax.io/mavis/api/v1/models?region=en&buildEnv=prod
//   credit : GET  https://agent.minimax.io/minimax-cloud/api/v1/credit/details
import crypto from 'node:crypto';

export const ORIGIN = process.env.MM_MINIMAX_ORIGIN || 'https://agent.minimax.io';
export const MESSAGES_PATH = '/mavis/api/v1/llm/v1/messages';
export const MODELS_PATH = '/mavis/api/v1/models?region=en&buildEnv=prod';
export const CREDIT_PATH = '/minimax-cloud/api/v1/credit/details';
export const USER_AGENT = 'MiniMaxAgent';

export function buildHeaders({ token, sessionId, anthropicVersion = true }) {
  const h = {
    'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream',
    'User-Agent': USER_AGENT,
    'X-Mavis-Agent-Id': 'main',
    'X-Mavis-Session-Id': sessionId || crypto.randomUUID(),
    'X-Mavis-Timezone-Offset': String(new Date().getTimezoneOffset() * -60),
    'x-api-key': 'sk-xxx',
  };
  if (token) h.Authorization = 'Bearer ' + token;
  if (anthropicVersion) h['anthropic-version'] = '2023-06-01';
  return h;
}

export async function postMessages({ token, body, sessionId, signal, timeoutMs = 300000 }) {
  const res = await fetch(ORIGIN + MESSAGES_PATH, {
    method: 'POST',
    headers: buildHeaders({ token, sessionId }),
    body: JSON.stringify(body),
    signal: signal || AbortSignal.timeout(timeoutMs),
  });
  return res;
}

export async function getModels({ token, timeoutMs = 20000 }) {
  const res = await fetch(ORIGIN + MODELS_PATH, {
    method: 'GET',
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/json', 'User-Agent': USER_AGENT },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error('models HTTP ' + res.status);
  return res.json();
}

export async function getCredit({ token, timeoutMs = 20000 }) {
  const res = await fetch(ORIGIN + CREDIT_PATH, {
    method: 'GET',
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/json', 'User-Agent': USER_AGENT },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error('credit HTTP ' + res.status);
  const j = await res.json();
  const details = (j && j.details) || [];
  const remaining = details.reduce((s, d) => s + Number(d.remaining_amount || 0), 0);
  return { remaining, raw: j };
}
