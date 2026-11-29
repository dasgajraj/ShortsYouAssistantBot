import { createGenerationJob } from '../services/generation.service.js';
import { pendingDownloadUsers, executeDownloadProcess, getPlatformName } from '../services/download.service.js';
import { Markup } from 'telegraf';
import { createLogger } from '../utils/logger.js';
import { awaitingLinkCodes } from './commands.js';
import { linkTelegramAccount } from '../services/shortsyou-api.service.js';

const log = createLogger('Handlers');
const URL_REGEX = /(https?:\/\/[^\s]+)/i;
const YOUTUBE_REGEX = /(?:https?:\/\/)?(?:www\.)?(?:youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/i;
const SOCIAL_VIDEO_REGEX = /(?:https?:\/\/)?(?:www\.)?(?:instagram\.com\/(?:reel|reels|p|tv)\/|facebook\.com\/(?:reel|watch|.*\/videos\/)|fb\.watch\/|tiktok\.com\/|twitter\.com\/.*\/status\/|x\.com\/.*\/status\/|reddit\.com\/)/i;

export function registerHandlers(bot) {
  bot.on('text', async (ctx, next) => {
    const text = ctx.message.text.trim();
    const telegramId = ctx.from.id;

    log.step(1, 4, `[Getting Message] Received text from user ${telegramId}: "${text.length > 60 ? text.substring(0, 57) + '...' : text}"`);

    if (text.startsWith('/')) {
      log.info(`[Processing] Detected leading slash command. Delegating to command handlers.`);
      return next();
    }

    // A plain /start opens a short-lived window for the one-time portal code.
    const awaitingCode = awaitingLinkCodes.get(telegramId);
    if (awaitingCode) {
      if (awaitingCode.expiresAt < Date.now()) {
        awaitingLinkCodes.delete(telegramId);
        return ctx.reply('That connection request expired. Run /start and paste a new code from ShortsYou Settings.');
      }
      if (!/^[A-Za-z0-9_-]{20,}$/.test(text)) {
        return ctx.reply('That does not look like a connection code. Copy the code from ShortsYou Settings and paste it here.');
      }
      log.info(`[Linking] Received portal code from Telegram user ${telegramId}`);
      try {
        await linkTelegramAccount({
          token: text,
          telegramId,
          username: ctx.from.username || ctx.from.first_name || '',
        });
        awaitingLinkCodes.delete(telegramId);
        return ctx.reply('✅ *Telegram connected!* You will now receive Short creation updates and review links here.', { parse_mode: 'Markdown' });
      } catch (error) {
        log.error(`[Linking] Failed to link Telegram ${telegramId}:`, error.message);
        return ctx.reply(`⚠️ Could not link this account: ${error.message}`);
      }
    }

    // Check if user is in 2-step interactive /download mode
    if (pendingDownloadUsers.has(telegramId)) {
      log.info(`[Downloading] User ${telegramId} is in interactive download mode. Evaluating input URL...`);
      const match = text.match(URL_REGEX);
      if (match) {
        const platform = getPlatformName(match[0]);
        log.info(`[Downloading] Valid ${platform} link provided: "${match[0]}". Clearing pending state and initiating download.`);
        pendingDownloadUsers.delete(telegramId);
        return executeDownloadProcess(ctx, match[0]);
      } else {
        log.warn(`[Downloading] User ${telegramId} provided an invalid URL: "${text}".`);
        return ctx.reply(
          `⚠️ *Invalid Video URL*\n\n` +
          `Please send a valid video link (e.g. YouTube, Instagram Reel, Facebook, TikTok, etc.) or cancel below:`,
          {
            parse_mode: 'Markdown',
            ...Markup.inlineKeyboard([
              [Markup.button.callback('❌ Cancel Download', 'cancel_download')],
            ]),
          }
        );
      }
    }

    // Direct Social Reel / Video link detection (Instagram Reels, Facebook Reels, TikTok, Twitter/X)
    const socialMatch = text.match(SOCIAL_VIDEO_REGEX);
    if (socialMatch) {
      const videoUrl = text.match(URL_REGEX)?.[0] || socialMatch[0];
      const platform = getPlatformName(videoUrl);
      log.step(2, 4, `[Downloading] Direct ${platform} link pasted in chat: ${videoUrl}. Initiating auto-download...`);
      return executeDownloadProcess(ctx, videoUrl);
    }

    // YouTube link handling for Short generation (Workflow 2)
    const ytMatch = text.match(YOUTUBE_REGEX);
    if (ytMatch) {
      const videoUrl = ytMatch[0];
      const videoId = ytMatch[1];

      log.step(2, 4, `[Processing] YouTube link detected for Short extraction (Workflow 2): ${videoUrl} (ID: ${videoId})`);

      try {
        log.step(3, 4, `[Processing] Initiating Workflow 2 generation job for video ID: ${videoId}...`);
        const short = await createGenerationJob({
          telegramId,
          title: `YouTube Highlight Short (${videoId})`,
          sourceUrl: videoUrl,
        });

        log.step(4, 4, `[Sending Message] Delivering Workflow 2 confirmation card to user ${telegramId}...`);
        return ctx.reply(
          `🚀 *YOUTUBE LINK DETECTED* • _Workflow 2_\n` +
          `━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
          `🔗 *Source:* [${videoUrl}](${videoUrl})\n` +
          `🆔 *Job ID:* \`${short._id}\`\n` +
          `⏳ *Status:* \`PROCESSING\`\n\n` +
          `> _Extracting viral moments, writing hook, generating captions..._\n` +
          `Preview card & video will arrive in ~20 seconds.`,
          {
            parse_mode: 'Markdown',
            disable_web_page_preview: true,
          }
        );
      } catch (error) {
        log.error(`[Processing] Error creating YouTube processing job for user ${telegramId}:`, error.message);
        return ctx.reply('⚠️ Failed to start YouTube processing job.');
      }
    }

    // Default text fallback
    log.info(`[Sending Message] General text from user ${telegramId}. Delivering helper menu.`);
    return ctx.reply(
      `🤖 *SHORTSYOU AI ASSISTANT*\n` +
      `━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `💡 *Did you know?*\n` +
      `• Paste any **YouTube URL** to extract an AI Short\n` +
      `• Paste any **Instagram Reel** or **Facebook Reel** to download it\n` +
      `• Use /download to download any online MP4 video\n` +
      `• Use /generate to test dummy Short rendering\n` +
      `• Use /help to see all features`,
      {
        parse_mode: 'Markdown',
        ...Markup.inlineKeyboard([
          [
            Markup.button.callback('⚡ Generate Short', 'cmd_generate'),
            Markup.button.callback('📖 Help Menu', 'cmd_help'),
          ],
        ]),
      }
    );
  });
}
