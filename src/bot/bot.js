import { Telegraf } from 'telegraf';
import https from 'https';
import { config } from '../config/env.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('Telegraf');

if (!config.botToken || config.botToken === 'YOUR_BOT_TOKEN_HERE') {
  log.warn('BOT_TOKEN is not configured or is a placeholder. Set BOT_TOKEN in .env');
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

// Incoming Telegraf update & message logging middleware
bot.use(async (ctx, next) => {
  const startTime = Date.now();
  const updateId = ctx.update?.update_id || 'N/A';
  const updateType = ctx.updateType || 'unknown';
  const sender = ctx.from
    ? `${ctx.from.username ? '@' + ctx.from.username : ctx.from.first_name || 'User'} (ID: ${ctx.from.id})`
    : 'Unknown Sender';

  let detail = '';
  if (ctx.message?.text) {
    const cleanText = ctx.message.text.replace(/\n/g, ' ');
    detail = `| Text: "${cleanText.length > 60 ? cleanText.substring(0, 57) + '...' : cleanText}"`;
  } else if (ctx.callbackQuery?.data) {
    detail = `| CallbackData: "${ctx.callbackQuery.data}"`;
  }

  log.info(`[Getting Message] Update #${updateId} | From: ${sender} | Type: ${updateType} ${detail}`);

  // Intercept sending messages to log all outgoing bot responses
  const originalReply = ctx.reply.bind(ctx);
  ctx.reply = async (...args) => {
    const preview = typeof args[0] === 'string' ? args[0].replace(/\n/g, ' ').substring(0, 60) + '...' : 'Media/Options';
    log.info(`[Sending Message] Replying to user ${ctx.from?.id}: "${preview}"`);
    try {
      const res = await originalReply(...args);
      log.info(`[Message Sent] Delivered message ID ${res?.message_id} to user ${ctx.from?.id}`);
      return res;
    } catch (sendErr) {
      log.error(`[Sending Message] Failed to reply to user ${ctx.from?.id}:`, sendErr.message);
      throw sendErr;
    }
  };

  const originalReplyWithVideo = ctx.replyWithVideo.bind(ctx);
  ctx.replyWithVideo = async (...args) => {
    log.info(`[Sending Video] Streaming video upload to user ${ctx.from?.id}...`);
    try {
      const res = await originalReplyWithVideo(...args);
      log.info(`[Video Sent] Video delivered successfully (message ID: ${res?.message_id}) to user ${ctx.from?.id}`);
      return res;
    } catch (videoErr) {
      log.error(`[Sending Video] Failed video upload to user ${ctx.from?.id}:`, videoErr.message);
      throw videoErr;
    }
  };

  if (ctx.editMessageText) {
    const originalEditMessageText = ctx.editMessageText.bind(ctx);
    ctx.editMessageText = async (...args) => {
      const preview = typeof args[0] === 'string' ? args[0].replace(/\n/g, ' ').substring(0, 60) + '...' : 'Text';
      log.info(`[Updating Message] Editing message for user ${ctx.from?.id}: "${preview}"`);
      try {
        const res = await originalEditMessageText(...args);
        log.info(`[Message Updated] Successfully edited message for user ${ctx.from?.id}`);
        return res;
      } catch (editErr) {
        log.warn(`[Updating Message] Non-fatal edit warning for user ${ctx.from?.id}:`, editErr.message);
        throw editErr;
      }
    };
  }

  try {
    await next();
    const duration = Date.now() - startTime;
    log.info(`[Task Completed] Finished processing Update #${updateId} (${duration}ms)`);
  } catch (err) {
    const duration = Date.now() - startTime;
    log.error(`[Task Error] Update #${updateId} failed after ${duration}ms:`, err.message);
    throw err;
  }
});

// Global Telegraf error boundary — prevents process crashes on any network timeout
bot.catch((err, ctx) => {
  const updateId = ctx?.update?.update_id;
  log.error(
    `Update ${updateId || 'unknown'} encountered unhandled error:`,
    err.message || err,
    err.code ? `(code: ${err.code})` : ''
  );
});

export async function initBot() {
  log.step(1, 3, 'Checking bot token validity...');
  if (!config.botToken || config.botToken === 'YOUR_BOT_TOKEN_HERE' || config.botToken === 'dummy_token') {
    log.warn('Bot polling skipped: valid BOT_TOKEN not found in .env.');
    return;
  }

  log.step(2, 3, 'Launching bot polling listener...');
  bot.launch(() => {
    log.info('Telegraf bot started and actively polling for updates.');
  });

  log.step(3, 3, 'Registering bot commands menu with Telegram API...');
  try {
    await bot.telegram.setMyCommands([
      { command: 'start', description: 'Start bot & link account' },
      { command: 'help', description: 'Help menu & commands' },
      { command: 'generate', description: 'Generate AI short preview' },
      { command: 'download', description: 'Download video (YouTube, Insta, FB, etc.)' },
      { command: 'latest', description: 'View latest generated short' },
      { command: 'status', description: 'Check account connection status' },
    ]);
    log.info('Bot commands registered successfully with Telegram API.');
  } catch (error) {
    log.warn(`Could not register commands (non-fatal): ${error.message}`);
  }
}


