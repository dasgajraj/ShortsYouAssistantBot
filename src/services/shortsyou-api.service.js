import { config } from '../config/env.js';

async function request(path, body, apiKey = config.internalApiKey, method = 'POST') {
  if (!apiKey) {
    throw new Error('The required service key is not configured');
  }

  const response = await fetch(`${config.shortsyouApiUrl}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-Internal-API-Key': apiKey,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.success) {
    throw new Error(payload.error || `ShortsYou API request failed (${response.status})`);
  }
  return payload.data;
}

function telegramRequest(path, body, method = 'POST') {
  if (!config.telegramServiceKey) {
    throw new Error('TELEGRAM_SERVICE_KEY is not configured');
  }
  return request(path, body, config.telegramServiceKey, method);
}

export function linkTelegramAccount({ token, telegramId, username }) {
  return telegramRequest(
    '/api/internal/telegram/link',
    { token, telegramId, username },
  );
}

export function applyTelegramAction({ telegramId, clipId, action }) {
  return telegramRequest(
    '/api/internal/telegram/action',
    { telegramId, clipId, action },
  );
}

export function getTelegramStatus(telegramId) {
  return telegramRequest(`/api/internal/telegram/status/${encodeURIComponent(telegramId)}`, undefined, 'GET');
}

export function getLatestTelegramClip(telegramId) {
  return telegramRequest(`/api/internal/telegram/latest/${encodeURIComponent(telegramId)}`, undefined, 'GET');
}

// This invokes the same portal Auto-Create path: ingest, transcription,
// analysis, hook generation, scoring, render/export and Telegram callbacks.
export function generateFromTelegram({ telegramId, url }) {
  return telegramRequest('/api/internal/telegram/generate', { telegramId, url });
}
