import { approveShort, rejectShort } from '../services/generation.service.js';
import { Short } from '../models/Short.js';
import { sendShortReview } from '../services/telegram.service.js';
import { createGenerationJob } from '../services/generation.service.js';
import { pendingDownloadUsers } from '../services/download.service.js';

export function registerCallbacks(bot) {
  // Action: approve_<shortId>
  bot.action(/^approve_(.+)$/, async (ctx) => {
    const shortId = ctx.match[1];
    try {
      await ctx.answerCbQuery('✅ Approved! Scheduling upload...', { show_alert: false });
      const short = await approveShort(shortId);

      if (!short) {
        return ctx.reply('⚠️ Short record not found.');
      }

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
    } catch (error) {
      console.error('[Callback:approve] Error:', error.message);
      return ctx.answerCbQuery('⚠️ Failed to approve short.', { show_alert: true });
    }
  });

  // Action: reject_<shortId>
  bot.action(/^reject_(.+)$/, async (ctx) => {
    const shortId = ctx.match[1];
    try {
      await ctx.answerCbQuery('❌ Rejected! Discarding short...', { show_alert: false });
      const short = await rejectShort(shortId);

      if (!short) {
        return ctx.reply('⚠️ Short record not found.');
      }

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
    } catch (error) {
      console.error('[Callback:reject] Error:', error.message);
      return ctx.answerCbQuery('⚠️ Failed to reject short.', { show_alert: true });
    }
  });

  // Action: cancel_download
  bot.action('cancel_download', async (ctx) => {
    const telegramId = ctx.from.id;
    pendingDownloadUsers.delete(telegramId);
    await ctx.answerCbQuery('Download cancelled.');
    try {
      await ctx.editMessageText('❌ *Download Request Cancelled.*', { parse_mode: 'Markdown' });
    } catch (e) {
      await ctx.reply('❌ *Download Request Cancelled.*', { parse_mode: 'Markdown' });
    }
  });

  // Action: refresh_<shortId>
  bot.action(/^refresh_(.+)$/, async (ctx) => {
    const shortId = ctx.match[1];
    try {
      const short = await Short.findById(shortId);
      if (!short) {
        return ctx.answerCbQuery('⚠️ Short not found.', { show_alert: true });
      }
      await ctx.answerCbQuery(`Status: ${short.status.toUpperCase()}`);
    } catch (e) {
      await ctx.answerCbQuery('Error checking status.');
    }
  });

  // Menu action buttons
  bot.action('cmd_generate', async (ctx) => {
    await ctx.answerCbQuery('Generating Short...');
    const telegramId = ctx.from.id;
    await createGenerationJob({ telegramId, title: 'How To Scale YouTube Shorts with AI' });
    return ctx.reply(
      `⚡ *AI SHORT GENERATION STARTED*\n\n📌 *Title:* How To Scale YouTube Shorts with AI\n⏳ Preview ready in ~20s.`,
      { parse_mode: 'Markdown' }
    );
  });

  bot.action('cmd_latest', async (ctx) => {
    await ctx.answerCbQuery();
    const telegramId = ctx.from.id;
    const latestShort = await Short.findOne({ telegramId }).sort({ createdAt: -1 });
    if (latestShort) {
      return sendShortReview(telegramId, latestShort);
    }
    return ctx.reply('📭 No Shorts found yet.');
  });
}
