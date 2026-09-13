import fs from 'fs';
import path from 'path';
import { Markup } from 'telegraf';
import { bot } from '../bot/bot.js';
import { config } from '../config/env.js';

/**
 * Renders a premium formatted card text for Short reviews
 */
export function buildShortReviewCard(short) {
  const statusBadge =
    short.status === 'approved' ? '✅ APPROVED' :
    short.status === 'rejected' ? '❌ REJECTED' :
    short.status === 'ready' ? '🟢 READY FOR REVIEW' :
    '⚡ PROCESSING';

  return (
    `🎬 *SHORTSYOU ASSISTANT* • _AI Studio_\n` +
    `━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `📌 *Title:* *${escapeMarkdown(short.title)}*\n` +
    `📊 *Status:* \`${statusBadge}\`\n` +
    (short.sourceUrl ? `🔗 *Source:* [Watch Original Video](${short.sourceUrl})\n` : '') +
    `🆔 *Job ID:* \`${short._id}\`\n\n` +
    `> _AI generated viral short with auto-hook detection, dynamic captions, and vertical 9:16 re-framing._\n\n` +
    `👇 *Select an action below to proceed:*`
  );
}

/**
 * Builds a multi-tier premium inline keyboard for short reviews
 */
export function buildShortReviewKeyboard(short) {
  const buttons = [];

  // Tier 1: Primary Decision Buttons
  buttons.push([
    Markup.button.callback('🟢 Approve & Schedule', `approve_${short._id}`),
    Markup.button.callback('🔴 Reject', `reject_${short._id}`),
  ]);

  // Tier 2: Quick Tools
  const row2 = [];
  if (short.sourceUrl) {
    row2.push(Markup.button.url('🔗 Source Video', short.sourceUrl));
  }
  row2.push(Markup.button.callback('🔄 Refresh Status', `refresh_${short._id}`));
  buttons.push(row2);

  return Markup.inlineKeyboard(buttons);
}

/**
 * Send short video review to a user.
 * Strategy:
 *  1. ALWAYS send the text message + multi-tier buttons first (guaranteed delivery).
 *  2. THEN attempt to send the video separately.
 */
export async function sendShortReview(telegramId, short) {
  const caption = buildShortReviewCard(short);
  const keyboard = buildShortReviewKeyboard(short);

  // Step 1 — Send text message with buttons
  try {
    await bot.telegram.sendMessage(telegramId, caption, {
      parse_mode: 'Markdown',
      disable_web_page_preview: true,
      ...keyboard,
    });
    console.log(`[TelegramService] Premium review card sent to ${telegramId}`);
  } catch (err) {
    console.error(`[TelegramService] Failed to send review card to ${telegramId}:`, err.message);
    return;
  }

  // Step 2 — Send video preview if available
  const videoFilePath = short.videoPath || config.demoVideoPath;
  const resolvedPath = path.resolve(process.cwd(), videoFilePath);

  if (!fs.existsSync(resolvedPath)) {
    return;
  }

  try {
    await bot.telegram.sendVideo(
      telegramId,
      { source: fs.createReadStream(resolvedPath), filename: path.basename(resolvedPath) },
      {
        caption: `🎬 *${escapeMarkdown(short.title)}* — Video Preview`,
        parse_mode: 'Markdown',
      }
    );
    console.log(`[TelegramService] Video preview sent to ${telegramId}`);
  } catch (videoErr) {
    console.warn(`[TelegramService] Video upload skipped for ${telegramId}:`, videoErr.message);
  }
}

/**
 * Helper to escape Markdown reserved characters safely
 */
function escapeMarkdown(text) {
  return String(text || '').replace(/[*_`\[\]]/g, '');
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
