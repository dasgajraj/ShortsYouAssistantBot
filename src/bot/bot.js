import { Telegraf } from 'telegraf';
import https from 'https';
import { config } from '../config/env.js';

if (!config.botToken || config.botToken === 'YOUR_BOT_TOKEN_HERE') {
  console.warn('[Telegraf] Warning: BOT_TOKEN is not configured or is a placeholder. Set BOT_TOKEN in .env');
}

// Custom HTTPS Agent with keep-alive to reduce ETIMEDOUT errors
const agent = new https.Agent({
  keepAlive: true,
  keepAliveMsecs: 10000,
  timeout: 30000,
});

export const bot = new Telegraf(config.botToken || 'dummy_token', {
  telegram: { agent },
});

// Global Telegraf error boundary — prevents process crashes on any network timeout
bot.catch((err, ctx) => {
  const updateId = ctx?.update?.update_id;
  console.error(
    `[Telegraf Error] Update ${updateId || 'unknown'} error:`,
    err.message || err,
    err.code ? `(code: ${err.code})` : ''
  );
});

export async function initBot() {
  if (!config.botToken || config.botToken === 'YOUR_BOT_TOKEN_HERE' || config.botToken === 'dummy_token') {
    console.warn('[Telegraf] Bot polling skipped because a valid BOT_TOKEN is not provided in .env.');
    return;
  }

  // Launch bot FIRST — don't let setMyCommands failure block it
  bot.launch(() => {
    console.log('[Telegraf] Bot started and polling for updates...');
  });

  // Register commands separately — non-fatal if it fails
  try {
    await bot.telegram.setMyCommands([
      { command: 'start', description: 'Start bot & link account' },
      { command: 'help', description: 'Help menu & commands' },
      { command: 'generate', description: 'Generate AI short preview' },
      { command: 'download', description: 'Download YouTube video as MP4' },
      { command: 'latest', description: 'View latest generated short' },
      { command: 'status', description: 'Check account connection status' },
    ]);
    console.log('[Telegraf] Bot commands registered with Telegram.');
  } catch (error) {
    console.warn(`[Telegraf] Could not register commands (non-fatal): ${error.message}`);
  }
}
