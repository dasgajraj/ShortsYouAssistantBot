import { config } from '../config/env.js';

async function request(path, body, apiKey = config.internalApiKey) {
  if (!apiKey) {
    throw new Error('The required service key is not configured');
  }

  const response = await fetch(`${config.shortsyouApiUrl}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Internal-API-Key': apiKey,
    },
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.success) {
    throw new Error(payload.error || `ShortsYou API request failed (${response.status})`);
  }
  return payload.data;
}

export function linkTelegramAccount({ token, telegramId, username }) {
  if (!config.telegramServiceKey) {
    throw new Error('TELEGRAM_SERVICE_KEY is not configured');
  }
  return request(
    '/api/internal/telegram/link',
    { token, telegramId, username },
    config.telegramServiceKey,
  );
}

export function applyTelegramAction({ telegramId, clipId, action }) {
  return request(
    '/api/internal/telegram/action',
    { telegramId, clipId, action },
    config.telegramServiceKey,
  );
}
