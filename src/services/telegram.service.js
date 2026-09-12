import fs from 'fs';
import path from 'path';
import { Markup } from 'telegraf';
import { bot } from '../bot/bot.js';
import { config } from '../config/env.js';

/**
 * Send short video review to a user.
 * Strategy:
 *  1. ALWAYS send the text message + Approve/Reject buttons first (guaranteed delivery).
 *  2. THEN attempt to send the video separately. If it fails, the user still has the buttons.
 */
export async function sendShortReview(telegramId, short) {
  const caption =
    `🎬 *Short Ready For Review*\n\n` +
    `📌 *Title:* ${short.title}\n` +
    `📊 *Status:* ${short.status.toUpperCase()}\n` +
    (short.sourceUrl ? `🔗 *Source:* ${short.sourceUrl}\n` : '') +
    `\nReview and select an action below before publishing:`;

  const keyboard = Markup.inlineKeyboard([
    [
      Markup.button.callback('✅ Approve', `approve_${short._id}`),
      Markup.button.callback('❌ Reject', `reject_${short._id}`),
    ],
  ]);

  // Step 1 — Send text message with buttons. This always works as long as polling works.
  try {
    await bot.telegram.sendMessage(telegramId, caption, {
      parse_mode: 'Markdown',
      ...keyboard,
    });
    console.log(`[TelegramService] Review message with buttons sent to ${telegramId}`);
  } catch (err) {
    console.error(`[TelegramService] Failed to send review message to ${telegramId}:`, err.message);
    return; // Can't do anything if even sendMessage fails
  }

  // Step 2 — Try sending the video file separately (best-effort, non-blocking)
  const videoFilePath = short.videoPath || config.demoVideoPath;
  const resolvedPath = path.resolve(process.cwd(), videoFilePath);

  if (!fs.existsSync(resolvedPath)) {
    console.warn(`[TelegramService] Video file not found at ${resolvedPath}, skipping video send.`);
    return;
  }

  try {
    await bot.telegram.sendVideo(
      telegramId,
      { source: fs.createReadStream(resolvedPath), filename: path.basename(resolvedPath) },
      {
        caption: `🎬 *${short.title}* — preview`,
        parse_mode: 'Markdown',
      }
    );
    console.log(`[TelegramService] Video sent to ${telegramId}`);
  } catch (videoErr) {
    // Non-fatal — the user already received the buttons above
    console.warn(
      `[TelegramService] Video upload failed for ${telegramId} (buttons already sent):`,
      videoErr.message,
      videoErr.code ? `(${videoErr.code})` : ''
    );
  }
}

/**
 * Send a plain text message to a Telegram user
 */
export async function sendTelegramMessage(telegramId, text, extra = {}) {
  try {
    return await bot.telegram.sendMessage(telegramId, text, {
      parse_mode: 'Markdown',
      ...extra,
    });
  } catch (error) {
    console.error(`[TelegramService] Failed to send message to ${telegramId}:`, error.message);
  }
}
