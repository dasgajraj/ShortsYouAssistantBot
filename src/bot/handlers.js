import { createGenerationJob } from '../services/generation.service.js';
import { pendingDownloadUsers, executeDownloadProcess } from '../services/download.service.js';
import { Markup } from 'telegraf';

const YOUTUBE_REGEX = /(?:https?:\/\/)?(?:www\.)?(?:youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/;

export function registerHandlers(bot) {
  bot.on('text', async (ctx, next) => {
    const text = ctx.message.text.trim();
    const telegramId = ctx.from.id;

    if (text.startsWith('/')) {
      return next();
    }

    // Check if user is in 2-step interactive /download mode
    if (pendingDownloadUsers.has(telegramId)) {
      const match = text.match(YOUTUBE_REGEX);
      if (match) {
        pendingDownloadUsers.delete(telegramId);
        return executeDownloadProcess(ctx, match[0]);
      } else {
        return ctx.reply(
          `⚠️ *Invalid YouTube URL*\n\n` +
          `Please send a valid YouTube link (e.g. \`https://youtube.com/watch?v=...\`) or cancel below:`,
          {
            parse_mode: 'Markdown',
            ...Markup.inlineKeyboard([
              [Markup.button.callback('❌ Cancel Download', 'cancel_download')],
            ]),
          }
        );
      }
    }

    // Default YouTube link handling for Short generation (Workflow 2)
    const match = text.match(YOUTUBE_REGEX);
    if (match) {
      const videoUrl = match[0];
      const videoId = match[1];

      try {
        const short = await createGenerationJob({
          telegramId,
          title: `YouTube Highlight Short (${videoId})`,
          sourceUrl: videoUrl,
        });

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
        console.error('[Handler:YouTubeLink] Error:', error.message);
        return ctx.reply('⚠️ Failed to start YouTube processing job.');
      }
    }

    // Default text fallback
    return ctx.reply(
      `🤖 *SHORTSYOU AI ASSISTANT*\n` +
      `━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `💡 *Did you know?*\n` +
      `• Paste any YouTube URL to extract a Short\n` +
      `• Use /download to download a YouTube MP4 video\n` +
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
