import fs from 'fs';
import path from 'path';
import { Markup } from 'telegraf';
import { bot } from '../bot/bot.js';
import { config } from '../config/env.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('TelegramService');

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
  log.step(1, 4, `[Processing] Preparing review payload for short ${short._id} (user ${telegramId})...`);
  const caption = buildShortReviewCard(short);
  const keyboard = buildShortReviewKeyboard(short);

  // Step 2 — Send text message with buttons
  log.step(2, 4, `[Sending Message] Dispatching formatted review card with inline buttons to user ${telegramId}...`);
  try {
    const sentMsg = await bot.telegram.sendMessage(telegramId, caption, {
      parse_mode: 'Markdown',
      disable_web_page_preview: true,
      ...keyboard,
    });
    log.info(`[Sending Message] Review card message delivered to user ${telegramId} (messageId: ${sentMsg?.message_id})`);
  } catch (err) {
    log.error(`[Sending Message] Failed to send review card to user ${telegramId}:`, err.message);
    return;
  }

  // Step 3 — Check video preview file
  const videoFilePath = short.videoPath || config.demoVideoPath;
  const resolvedPath = path.resolve(process.cwd(), videoFilePath);
  log.step(3, 4, `[Processing] Checking video preview file at: "${resolvedPath}"...`);

  if (!fs.existsSync(resolvedPath)) {
    log.warn(`[Processing] Video file not found at "${resolvedPath}". Delivered text-only review card to user ${telegramId}.`);
    return;
  }

  // Step 4 — Send video preview
  log.step(4, 4, `[Sending Video] Streaming video preview to user ${telegramId}...`);
  try {
    const sentVideo = await bot.telegram.sendVideo(
      telegramId,
      { source: fs.createReadStream(resolvedPath), filename: path.basename(resolvedPath) },
      {
        caption: `🎬 *${escapeMarkdown(short.title)}* — Video Preview`,
        parse_mode: 'Markdown',
      }
    );
    log.info(`[Sending Video] Video preview successfully delivered to user ${telegramId} (messageId: ${sentVideo?.message_id})`);
  } catch (videoErr) {
    log.warn(`[Sending Video] Video upload skipped or failed for user ${telegramId}:`, videoErr.message);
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
  log.info(`[Sending Message] Sending Telegram text message to user ${telegramId}...`);
  try {
    const result = await bot.telegram.sendMessage(telegramId, text, {
      parse_mode: 'Markdown',
      ...extra,
    });
    log.info(`[Sending Message] Message sent to user ${telegramId} (messageId: ${result?.message_id})`);
    return result;
  } catch (error) {
    log.error(`[Sending Message] Failed to send message to user ${telegramId}:`, error.message);
  }
}

