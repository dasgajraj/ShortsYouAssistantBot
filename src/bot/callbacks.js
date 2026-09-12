import { approveShort, rejectShort } from '../services/generation.service.js';

export function registerCallbacks(bot) {
  // Action: approve_<shortId>
  bot.action(/^approve_(.+)$/, async (ctx) => {
    const shortId = ctx.match[1];
    try {
      await ctx.answerCbQuery('Processing approval...');
      const short = await approveShort(shortId);

      if (!short) {
        return ctx.reply('⚠️ Short not found.');
      }

      // Try editing message text or caption if possible, otherwise send message
      try {
        await ctx.editMessageCaption(
          `🎬 *${short.title}*\n\n` +
          `✅ *Approved Successfully!*\n` +
          `🚀 The short has been scheduled for publishing to your YouTube channel.`,
          { parse_mode: 'Markdown' }
        );
      } catch (e) {
        await ctx.reply(
          `✅ *Short Approved!*\n\n` +
          `📌 *Title:* ${short.title}\n` +
          `🚀 Scheduled for publishing.`,
          { parse_mode: 'Markdown' }
        );
      }
    } catch (error) {
      console.error('[Callback:approve] Error:', error.message);
      return ctx.reply('⚠️ Failed to approve short.');
    }
  });

  // Action: reject_<shortId>
  bot.action(/^reject_(.+)$/, async (ctx) => {
    const shortId = ctx.match[1];
    try {
      await ctx.answerCbQuery('Processing rejection...');
      const short = await rejectShort(shortId);

      if (!short) {
        return ctx.reply('⚠️ Short not found.');
      }

      try {
        await ctx.editMessageCaption(
          `🎬 *${short.title}*\n\n` +
          `❌ *Rejected Successfully.*\n` +
          `🗑️ The short has been discarded.`,
          { parse_mode: 'Markdown' }
        );
      } catch (e) {
        await ctx.reply(
          `❌ *Short Rejected.*\n\n` +
          `📌 *Title:* ${short.title}\n` +
          `🗑️ Discarded.`,
          { parse_mode: 'Markdown' }
        );
      }
    } catch (error) {
      console.error('[Callback:reject] Error:', error.message);
      return ctx.reply('⚠️ Failed to reject short.');
    }
  });
}

