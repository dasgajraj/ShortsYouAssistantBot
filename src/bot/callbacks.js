import { approveShort, rejectShort } from '../services/generation.service.js';
import { Short } from '../models/Short.js';
import { sendShortReview } from '../services/telegram.service.js';
import { createGenerationJob } from '../services/generation.service.js';
import { pendingDownloadUsers } from '../services/download.service.js';
import { createLogger } from '../utils/logger.js';
import { applyTelegramAction } from '../services/shortsyou-api.service.js';

const log = createLogger('Callbacks');

export function registerCallbacks(bot) {
  bot.action(/^platform_(approve|reject)_(.+)$/, async (ctx) => {
    const [, action, clipId] = ctx.match;
    try {
      await applyTelegramAction({ telegramId: ctx.from.id, clipId, action });
      await ctx.answerCbQuery(action === 'approve' ? '✅ Approved' : '❌ Rejected');
      return ctx.editMessageReplyMarkup({ inline_keyboard: [] });
    } catch (error) {
      log.error(`[Platform action] ${action} failed for clip ${clipId}:`, error.message);
      return ctx.answerCbQuery('⚠️ Could not update this Short.', { show_alert: true });
    }
  });

  // Action: approve_<shortId>
  bot.action(/^approve_(.+)$/, async (ctx) => {
    const shortId = ctx.match[1];
    const telegramId = ctx.from?.id;
    log.step(1, 4, `[Processing] Action "approve" triggered for short ${shortId} by user ${telegramId}`);

    try {
      log.step(2, 4, `[Sending Message] Acknowledging callback query in Telegram UI for short ${shortId}...`);
      await ctx.answerCbQuery('✅ Approved! Scheduling upload...', { show_alert: false });

      log.step(3, 4, `[Processing] Persisting approval in database via approveShort(${shortId})...`);
      const short = await approveShort(shortId);

      if (!short) {
        log.warn(`[Processing] Short ${shortId} record not found during approval action.`);
        return ctx.reply('⚠️ Short record not found.');
      }

      log.step(4, 4, `[Updating Message] Updating message card in Telegram chat to 'APPROVED' state...`);
      const updatedCaption =
        `🎬 *SHORTSYOU ASSISTANT* • _AI Studio_\n` +
        `━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
        `📌 *Title:* *${short.title}*\n` +
        `📊 *Status:* \`✅ APPROVED & QUEUED\`\n\n` +
        `🚀 *Success!* This short has been scheduled for publishing to your YouTube channel.`;

      try {
        await ctx.editMessageText(updatedCaption, { parse_mode: 'Markdown' });
      } catch (e) {
        await ctx.reply(updatedCaption, { parse_mode: 'Markdown' });
      }
      log.info(`[Processing] Short ${shortId} approval flow completed.`);
    } catch (error) {
      log.error(`[Processing] Error approving short ${shortId}:`, error.message);
      return ctx.answerCbQuery('⚠️ Failed to approve short.', { show_alert: true });
    }
  });

  // Action: reject_<shortId>
  bot.action(/^reject_(.+)$/, async (ctx) => {
    const shortId = ctx.match[1];
    const telegramId = ctx.from?.id;
    log.step(1, 4, `[Processing] Action "reject" triggered for short ${shortId} by user ${telegramId}`);

    try {
      log.step(2, 4, `[Sending Message] Acknowledging callback query in Telegram UI for short ${shortId}...`);
      await ctx.answerCbQuery('❌ Rejected! Discarding short...', { show_alert: false });

      log.step(3, 4, `[Processing] Persisting rejection in database via rejectShort(${shortId})...`);
      const short = await rejectShort(shortId);

      if (!short) {
        log.warn(`[Processing] Short ${shortId} record not found during rejection action.`);
        return ctx.reply('⚠️ Short record not found.');
      }

      log.step(4, 4, `[Updating Message] Updating message card in Telegram chat to 'REJECTED' state...`);
      const updatedCaption =
        `🎬 *SHORTSYOU ASSISTANT* • _AI Studio_\n` +
        `━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
        `📌 *Title:* *${short.title}*\n` +
        `📊 *Status:* \`❌ REJECTED\`\n\n` +
        `🗑️ This short has been discarded.`;

      try {
        await ctx.editMessageText(updatedCaption, { parse_mode: 'Markdown' });
      } catch (e) {
        await ctx.reply(updatedCaption, { parse_mode: 'Markdown' });
      }
      log.info(`[Processing] Short ${shortId} rejection flow completed.`);
    } catch (error) {
      log.error(`[Processing] Error rejecting short ${shortId}:`, error.message);
      return ctx.answerCbQuery('⚠️ Failed to reject short.', { show_alert: true });
    }
  });

  // Action: cancel_download
  bot.action('cancel_download', async (ctx) => {
    const telegramId = ctx.from.id;
    log.step(1, 3, `[Processing] Action "cancel_download" triggered by user ${telegramId}`);

    log.step(2, 3, `[Processing] Removing user ${telegramId} from pendingDownloadUsers map...`);
    pendingDownloadUsers.delete(telegramId);

    log.step(3, 3, `[Sending Message] Acknowledging callback query and updating message to cancelled...`);
    await ctx.answerCbQuery('Download cancelled.');
    try {
      await ctx.editMessageText('❌ *Download Request Cancelled.*', { parse_mode: 'Markdown' });
    } catch (e) {
      await ctx.reply('❌ *Download Request Cancelled.*', { parse_mode: 'Markdown' });
    }
    log.info(`[Processing] Download cancelled for user ${telegramId}`);
  });

  // Action: refresh_<shortId>
  bot.action(/^refresh_(.+)$/, async (ctx) => {
    const shortId = ctx.match[1];
    const telegramId = ctx.from?.id;
    log.step(1, 3, `[Processing] Action "refresh" triggered for short ${shortId} by user ${telegramId}`);

    try {
      log.step(2, 3, `[Processing] Querying MongoDB for short ${shortId}...`);
      const short = await Short.findById(shortId);
      if (!short) {
        log.warn(`[Processing] Short ${shortId} not found during refresh check.`);
        return ctx.answerCbQuery('⚠️ Short not found.', { show_alert: true });
      }

      log.step(3, 3, `[Sending Message] Returning status popup "${short.status.toUpperCase()}" to user ${telegramId}`);
      await ctx.answerCbQuery(`Status: ${short.status.toUpperCase()}`);
    } catch (e) {
      log.error(`[Processing] Error refreshing short ${shortId}:`, e.message);
      await ctx.answerCbQuery('Error checking status.');
    }
  });

  // Menu action buttons
  bot.action('cmd_generate', async (ctx) => {
    const telegramId = ctx.from.id;
    log.step(1, 3, `[Processing] Menu button "cmd_generate" clicked by user ${telegramId}`);

    await ctx.answerCbQuery('Generating Short...');
    log.step(2, 3, `[Processing] Triggering createGenerationJob for user ${telegramId}...`);
    await createGenerationJob({ telegramId, title: 'How To Scale YouTube Shorts with AI' });

    log.step(3, 3, `[Sending Message] Sent generation started confirmation to user ${telegramId}`);
    return ctx.reply(
      `⚡ *AI SHORT GENERATION STARTED*\n\n📌 *Title:* How To Scale YouTube Shorts with AI\n⏳ Preview ready in ~20s.`,
      { parse_mode: 'Markdown' }
    );
  });

  bot.action('cmd_latest', async (ctx) => {
    const telegramId = ctx.from.id;
    log.step(1, 3, `[Processing] Menu button "cmd_latest" clicked by user ${telegramId}`);

    await ctx.answerCbQuery();
    log.step(2, 3, `[Processing] Querying MongoDB for latest short for user ${telegramId}...`);
    const latestShort = await Short.findOne({ telegramId }).sort({ createdAt: -1 });

    log.step(3, 3, `[Sending Message] Delivering latest short result to user ${telegramId}...`);
    if (latestShort) {
      return sendShortReview(telegramId, latestShort);
    }
    return ctx.reply('📭 No Shorts found yet.');
  });
}
