import { createGenerationJob } from '../services/generation.service.js';

// Regex patterns to detect YouTube URLs
const YOUTUBE_REGEX = /(?:https?:\/\/)?(?:www\.)?(?:youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/;

export function registerHandlers(bot) {
  bot.on('text', async (ctx, next) => {
    const text = ctx.message.text.trim();

    // If it's a command, let command handlers take care of it
    if (text.startsWith('/')) {
      return next();
    }

    const match = text.match(YOUTUBE_REGEX);
    if (match) {
      const videoUrl = match[0];
      const videoId = match[1];
      const telegramId = ctx.from.id;

      try {
        const short = await createGenerationJob({
          telegramId,
          title: `YouTube Short (${videoId})`,
          sourceUrl: videoUrl,
        });

        return ctx.reply(
          `🚀 *YouTube Video Detected & Processing Started!*\n\n` +
          `🔗 *Source:* \`${videoUrl}\`\n` +
          `📌 *Job ID:* \`${short._id}\`\n\n` +
          `⏳ We're extracting highlights and building your short. You'll receive the video preview here shortly for review.`,
          { parse_mode: 'Markdown' }
        );
      } catch (error) {
        console.error('[Handler:YouTubeLink] Error:', error.message);
        return ctx.reply('⚠️ Failed to start YouTube processing job.');
      }
    }

    // Default unhandled text fallback
    return ctx.reply(
      `💡 Send a YouTube link or use /generate to create a Short! Use /help to see all commands.`
    );
  });
}

