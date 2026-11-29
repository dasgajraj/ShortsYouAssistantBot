import { awaitingGenerationUrls, awaitingLinkCodes, startGeneration } from './commands.js';
import { linkTelegramAccount } from '../services/shortsyou-api.service.js';

export function registerHandlers(bot) {
  bot.on('text', async (ctx, next) => {
    const text = ctx.message.text.trim();
    const telegramId = ctx.from.id;
    if (text.startsWith('/')) return next();

    const awaitingCode = awaitingLinkCodes.get(telegramId);
    if (awaitingCode) {
      if (awaitingCode.expiresAt < Date.now()) {
        awaitingLinkCodes.delete(telegramId);
        return ctx.reply('That connection request expired. Run /start and paste a new code from ShortsYou Settings.');
      }
      if (!/^[A-Za-z0-9_-]{20,}$/.test(text)) return ctx.reply('That does not look like a connection code. Copy the code from ShortsYou Settings and paste it here.');
      try {
        await linkTelegramAccount({ token: text, telegramId, username: ctx.from.username || ctx.from.first_name || '' });
        awaitingLinkCodes.delete(telegramId);
        return ctx.reply('✅ *Telegram connected!* Generation updates, MP4 previews, and approval controls will arrive here.', { parse_mode: 'Markdown' });
      } catch (error) { return ctx.reply(`⚠️ Could not link this account: ${error.message}`); }
    }

    const pending = awaitingGenerationUrls.get(telegramId);
    if (pending) {
      if (pending.expiresAt < Date.now()) {
        awaitingGenerationUrls.delete(telegramId);
        return ctx.reply('That generation request expired. Run /generate again.');
      }
      return startGeneration(ctx, text);
    }

    return ctx.reply('Use /generate to create Shorts from a YouTube link, /latest to view the most recent one, or /help for commands.');
  });
}
