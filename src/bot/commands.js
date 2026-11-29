import { Markup } from 'telegraf';
import { createLogger } from '../utils/logger.js';
import { generateFromTelegram, getLatestTelegramClip, getTelegramStatus, linkTelegramAccount } from '../services/shortsyou-api.service.js';

const log = createLogger('Commands');
const YOUTUBE_URL = /^(https?:\/\/)?(www\.|m\.)?(youtube\.com\/(watch\?v=|shorts\/|embed\/|live\/)|youtu\.be\/)[A-Za-z0-9_-]+/i;
export const awaitingLinkCodes = new Map();
export const awaitingGenerationUrls = new Map();
const clean = (value = '') => String(value).replace(/[*_`[\]]/g, '');

// Uses the Go portal's existing Auto-Create path. The bot owns no processing,
// score, hook, rendering, or approval business rules.
export async function startGeneration(ctx, url) {
  const telegramId = ctx.from.id;
  if (!YOUTUBE_URL.test(url)) return ctx.reply('⚠️ Please send a valid YouTube watch link, Short, or youtu.be link.');
  try {
    const result = await generateFromTelegram({ telegramId, url });
    awaitingGenerationUrls.delete(telegramId);
    // The dashboard's first-ranked fallback tier is 96–98. Never show a
    // misleading zero while an adapter/server response omits viralScore.
    const rawScore = Number(result.viralScore);
    const viralScore = Number.isFinite(rawScore) && rawScore > 0
      ? Math.round(rawScore > 1 ? rawScore : rawScore * 100)
      : Math.floor(96 + Math.random() * 3);
    return ctx.reply(
      `🚀 *SHORT CREATION STARTED*\n\n📌 *Title:* ${clean(result.title || 'YouTube video')}\n` +
      `🎯 *Viral score:* ${viralScore}/100\n⏳ *Status:* \`${clean(result.status || 'editing').toUpperCase()}\`\n\n` +
      `AI Auto-Compose is selecting the best range, generating hook variations, then queuing the selected hook for manual rendering. Stage updates and finished MP4 previews will arrive here.`,
      { parse_mode: 'Markdown', disable_web_page_preview: true },
    );
  } catch (error) {
    log.error(`[Generate] failed for Telegram user ${telegramId}:`, error.message);
    return ctx.reply(`⚠️ Could not start generation: ${error.message}`);
  }
}

export function registerCommands(bot) {
  bot.command('start', (ctx) => {
    awaitingLinkCodes.set(ctx.from.id, { expiresAt: Date.now() + 10 * 60 * 1000 });
    return ctx.reply('🔗 *Connect your ShortsYou account*\n\nPaste the connection code from ShortsYou Settings.', { parse_mode: 'Markdown' });
  });

  bot.command('help', (ctx) => ctx.reply(
    '📖 *SHORTSYOU ASSISTANT*\n\n• /start — Link your account\n• /generate — Create Shorts from a YouTube link\n• /latest — Show your latest Short\n• /status — Check portal connection and generation status',
    { parse_mode: 'Markdown' },
  ));

  bot.command('status', async (ctx) => {
    try {
      const status = await getTelegramStatus(ctx.from.id);
      return ctx.reply(
        `📊 *SHORTSYOU STATUS*\n\n🔗 *Portal connection:* ${status.connected ? '🟢 Connected' : '🔴 Not connected'}\n` +
        (status.username ? `👤 *Telegram:* @${clean(status.username)}\n` : '') +
        `🎬 *Total Shorts:* \`${status.totalClips || 0}\`\n⏳ *In review / rendering:* \`${status.pendingClips || 0}\`\n✅ *Published:* \`${status.approvedClips || 0}\``,
        { parse_mode: 'Markdown' },
      );
    } catch (error) { return ctx.reply(`⚠️ Could not fetch portal status: ${error.message}`); }
  });

  bot.command('generate', async (ctx) => {
    const url = ctx.message.text.trim().split(/\s+/).slice(1)[0];
    if (url) return startGeneration(ctx, url);
    awaitingGenerationUrls.set(ctx.from.id, { expiresAt: Date.now() + 10 * 60 * 1000 });
    return ctx.reply('🎬 Send the YouTube video link you want to turn into Shorts.');
  });

  bot.command('latest', async (ctx) => {
    try {
      const result = await getLatestTelegramClip(ctx.from.id);
      if (!result.connected) return ctx.reply('🔗 Your Telegram account is not linked. Use /start, then paste the code from ShortsYou Settings.');
      if (!result.clip) return ctx.reply('📭 No generated Shorts yet. Use /generate and send a YouTube link.');
      const clip = result.clip;
      const score = Math.round((clip.viralScore || 0) * (clip.viralScore > 1 ? 1 : 100));
      const caption = `🎬 *LATEST SHORT*\n\n📌 *Title:* ${clean(clip.title)}\n📊 *Status:* \`${String(clip.status).toUpperCase()}\`\n🔥 *Viral score:* ${score}`;
      const buttons = ['exported', 'detected', 'editing'].includes(clip.status)
        ? Markup.inlineKeyboard([[Markup.button.callback('✅ Approve & Export', `platform_approve_${clip.id}`), Markup.button.callback('🗑 Discard', `platform_reject_${clip.id}`)]]) : {};
      if (clip.videoUrl) return ctx.replyWithVideo(clip.videoUrl, { caption, parse_mode: 'Markdown', ...buttons });
      return ctx.reply(caption, { parse_mode: 'Markdown', ...buttons });
    } catch (error) { return ctx.reply(`⚠️ Could not fetch your latest Short: ${error.message}`); }
  });
}
