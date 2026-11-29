import { applyTelegramAction } from '../services/shortsyou-api.service.js';
import { awaitingGenerationUrls } from './commands.js';

export function registerCallbacks(bot) {
  bot.action(/^platform_(approve|reject)_(.+)$/, async (ctx) => {
    const [, action, clipId] = ctx.match;
    try {
      await applyTelegramAction({ telegramId: ctx.from.id, clipId, action });
      await ctx.answerCbQuery(action === 'approve' ? '✅ Approved for export' : '🗑 Discarded');
      return ctx.editMessageReplyMarkup({ inline_keyboard: [] });
    } catch (error) { return ctx.answerCbQuery(`⚠️ ${error.message}`, { show_alert: true }); }
  });

  bot.action('cmd_generate', async (ctx) => {
    awaitingGenerationUrls.set(ctx.from.id, { expiresAt: Date.now() + 10 * 60 * 1000 });
    await ctx.answerCbQuery();
    return ctx.reply('🎬 Send the YouTube video link you want to turn into Shorts.');
  });
}
