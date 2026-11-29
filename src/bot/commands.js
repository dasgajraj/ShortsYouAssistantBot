import { User } from '../models/User.js';
import { Short } from '../models/Short.js';
import { createGenerationJob } from '../services/generation.service.js';
import { sendShortReview } from '../services/telegram.service.js';
import { downloadVideo, pendingDownloadUsers, executeDownloadProcess, getPlatformName } from '../services/download.service.js';
import { Markup } from 'telegraf';
import { createLogger } from '../utils/logger.js';
import { linkTelegramAccount } from '../services/shortsyou-api.service.js';

const log = createLogger('Commands');
const URL_REGEX = /(https?:\/\/[^\s]+)/i;
export const awaitingLinkCodes = new Map();

export function registerCommands(bot) {
  // Linking deliberately starts with a plain /start. The portal code is sent
  // as the next message, rather than being embedded in a Telegram deep link.
  bot.command('start', async (ctx) => {
    const telegramId = ctx.from.id;
    log.step(1, 3, `Processing plain /start command from user ${telegramId}`);

    try {
      awaitingLinkCodes.set(telegramId, { expiresAt: Date.now() + 10 * 60 * 1000 });
      return ctx.reply(
        `🔗 *Connect your ShortsYou account*\n\n` +
        `Paste the connection code from ShortsYou Settings.`,
        { parse_mode: 'Markdown' },
      );
    } catch (error) {
      log.error(`[Command:start] Error for user ${telegramId}:`, error.message);
      return ctx.reply('⚠️ Error starting bot. Please try again.');
    }
  });

  // /help
  bot.command('help', (ctx) => {
    const telegramId = ctx.from?.id;
    log.step(1, 2, `Processing /help command from user ${telegramId}`);
    log.step(2, 2, `Dispatching help guide to user ${telegramId}...`);
    return ctx.reply(
      `📖 *SHORTSYOU ASSISTANT* • _Help & Guide_\n` +
      `━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 *Available Commands:*\n` +
        `• /start — Begin account linking, then paste the code from Settings\n` +
      `• /generate — Start AI short generation\n` +
      `• /download \`<url>\` — Download MP4 video from YouTube, Instagram Reels, Facebook Reels, TikTok, etc.\n` +
      `• /latest — Fetch your latest Short & review status\n` +
      `• /status — Check connection & workflow stats\n` +
      `• /help — View this guide\n\n` +
      `🎥 *Smart Link Processing:*\n` +
      `> • Paste any **YouTube URL** into the chat to trigger AI short extraction automatically!\n` +
      `> • Paste any **Instagram Reel**, **Facebook Reel**, or **TikTok** link to download it directly!`,
      { parse_mode: 'Markdown' }
    );
  });

  // /status
  bot.command('status', async (ctx) => {
    const telegramId = ctx.from.id;
    log.step(1, 3, `Processing /status command for user ${telegramId}`);
    try {
      log.step(2, 3, `Querying Shorts and User stats for user ${telegramId} from MongoDB...`);
      const user = await User.findOne({ telegramId });
      const totalShorts = await Short.countDocuments({ telegramId });
      const pendingShorts = await Short.countDocuments({ telegramId, status: { $in: ['pending', 'processing', 'ready'] } });
      const approvedShorts = await Short.countDocuments({ telegramId, status: 'approved' });

      const isLinked = Boolean(user && user.linked);
      log.info(`Stats for user ${telegramId}: total=${totalShorts}, pending=${pendingShorts}, approved=${approvedShorts}, linked=${isLinked}`);

      log.step(3, 3, `Delivering status dashboard to user ${telegramId}...`);
      return ctx.reply(
        `📊 *SHORTSYOU DASHBOARD* • _Account Status_\n` +
        `━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
        `👤 *Telegram ID:* \`${telegramId}\`\n` +
        `🔗 *Account Linked:* ${isLinked ? '🟢 YES' : '🔴 NO (Send /start, then paste the code from Settings)'}\n\n` +
        `📈 *Generation Statistics:*\n` +
        `• Total Shorts: \`${totalShorts}\`\n` +
        `• Pending Review: \`${pendingShorts}\`\n` +
        `• Approved Shorts: \`${approvedShorts}\`\n`,
        {
          parse_mode: 'Markdown',
          ...Markup.inlineKeyboard([
            [
              Markup.button.callback('⚡ Generate New Short', 'cmd_generate'),
              Markup.button.callback('🎬 View Latest', 'cmd_latest'),
            ],
          ]),
        }
      );
    } catch (error) {
      log.error(`[Command:status] Error for user ${telegramId}:`, error.message);
      return ctx.reply('⚠️ Error fetching status.');
    }
  });

  // /generate
  bot.command('generate', async (ctx) => {
    const telegramId = ctx.from.id;
    const title = 'How To Scale YouTube Shorts with AI';
    log.step(1, 3, `Processing /generate command for user ${telegramId}`);

    try {
      log.step(2, 3, `Creating dummy generation job: "${title}"...`);
      await createGenerationJob({
        telegramId,
        title,
      });

      log.step(3, 3, `Sending generation initiated card to user ${telegramId}...`);
      return ctx.reply(
        `⚡ *AI SHORT GENERATION STARTED*\n` +
        `━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
        `📌 *Title:* *${title}*\n` +
        `⏳ *Status:* \`PROCESSING\`\n\n` +
        `> _Extracting viral hooks, captions, and editing vertical video..._\n` +
        `🕒 Preview card & review buttons will arrive in ~20s.`,
        { parse_mode: 'Markdown' }
      );
    } catch (error) {
      log.error(`[Command:generate] Error for user ${telegramId}:`, error.message);
      return ctx.reply('⚠️ Failed to start generation.');
    }
  });

  // /download [link]
  bot.command('download', async (ctx) => {
    const telegramId = ctx.from.id;
    const text = ctx.message.text.trim();
    const args = text.split(/\s+/).slice(1);
    const targetUrl = args[0] || '';

    log.step(1, 3, `[Downloading] Processing /download command for user ${telegramId} with input: "${text}"`);
    const match = targetUrl.match(URL_REGEX) || text.match(URL_REGEX);

    // If user passed a link directly in command (e.g. /download https://...)
    if (match) {
      const detectedPlatform = getPlatformName(match[0]);
      log.step(2, 3, `[Downloading] Direct ${detectedPlatform} video link detected: "${match[0]}". Starting download pipeline...`);
      pendingDownloadUsers.delete(telegramId);
      return executeDownloadProcess(ctx, match[0]);
    }

    // Otherwise, set 2-step pending state and ask for link in next chat message
    log.step(2, 3, `[Downloading] No direct URL provided in command. Registering user ${telegramId} in pending download map...`);
    pendingDownloadUsers.set(telegramId, { timestamp: Date.now() });

    log.step(3, 3, `[Sending Message] Prompting user ${telegramId} for a video link...`);
    return ctx.reply(
      `📥 *UNIVERSAL VIDEO DOWNLOADER (yt-dlp)*\n` +
      `━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `👇 *Please send or paste any video link you want to download:* \n\n` +
      `💡 *Supported Platforms:*\n` +
      `• **YouTube** Videos & Shorts (\`youtube.com\`, \`youtu.be\`)\n` +
      `• **Instagram** Reels & Videos (\`instagram.com/reel/...\`)\n` +
      `• **Facebook** Reels & Watch (\`facebook.com/reel/...\`, \`fb.watch/...\`)\n` +
      `• **TikTok**, **Twitter/X**, and more!`,
      {
        parse_mode: 'Markdown',
        ...Markup.inlineKeyboard([
          [Markup.button.callback('❌ Cancel Download', 'cancel_download')],
        ]),
      }
    );
  });

  // /latest
  bot.command('latest', async (ctx) => {
    const telegramId = ctx.from.id;
    log.step(1, 3, `Processing /latest command for user ${telegramId}`);

    try {
      log.step(2, 3, `Querying latest short for user ${telegramId} from MongoDB...`);
      const latestShort = await Short.findOne({ telegramId }).sort({ createdAt: -1 });

      if (!latestShort) {
        log.info(`No existing shorts found for user ${telegramId}`);
        return ctx.reply(
          `📭 *NO SHORTS FOUND*\n\n` +
          `You have not generated any Shorts yet. Use /generate or paste a YouTube link to begin!`,
          { parse_mode: 'Markdown' }
        );
      }

      log.step(3, 3, `Delivering latest short summary (status: "${latestShort.status}") to user ${telegramId}...`);
      if (['ready', 'pending', 'processing'].includes(latestShort.status)) {
        log.info(`Short is in state "${latestShort.status}". Delivering full review card.`);
        return sendShortReview(telegramId, latestShort);
      }

      return ctx.reply(
        `🎬 *LATEST SHORT SUMMARY*\n` +
        `━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
        `📌 *Title:* *${latestShort.title}*\n` +
        `📊 *Status:* \`${latestShort.status.toUpperCase()}\`\n` +
        `📅 *Created:* \`${new Date(latestShort.createdAt).toLocaleString()}\`\n` +
        (latestShort.sourceUrl ? `🔗 *Source:* [Watch Source](${latestShort.sourceUrl})\n` : ''),
        {
          parse_mode: 'Markdown',
          ...Markup.inlineKeyboard([
            [Markup.button.callback('⚡ Generate Another', 'cmd_generate')],
          ]),
        }
      );
    } catch (error) {
      log.error(`[Command:latest] Error for user ${telegramId}:`, error.message);
      return ctx.reply('⚠️ Error fetching latest short.');
    }
  });
}
