import { User } from '../models/User.js';
import { Short } from '../models/Short.js';
import { createGenerationJob } from '../services/generation.service.js';
import { sendShortReview } from '../services/telegram.service.js';
import { downloadYouTubeVideo, cleanupDownloadedFile, pendingDownloadUsers, executeDownloadProcess } from '../services/download.service.js';
import { Markup } from 'telegraf';
import fs from 'fs';

const YOUTUBE_REGEX = /(?:https?:\/\/)?(?:www\.)?(?:youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/;

export function registerCommands(bot) {
  // /start [payload]
  bot.command('start', async (ctx) => {
    const telegramId = ctx.from.id;
    const username = ctx.from.username || ctx.from.first_name || 'Creator';
    const startPayload = ctx.payload ? ctx.payload.trim() : '';

    try {
      let user = await User.findOne({ telegramId });

      if (startPayload) {
        if (!user) {
          user = await User.create({
            telegramId,
            username,
            authCode: startPayload,
            linked: true,
          });
        } else {
          user.authCode = startPayload;
          user.linked = true;
          user.username = username;
          await user.save();
        }

        return ctx.reply(
          `🚀 *SHORTSYOU ASSISTANT* • _Connected_\n` +
          `━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
          `🎉 *Account Linked Successfully!*\n` +
          `Welcome, *${username}*. Your Telegram is now paired with your ShortsYou account.\n\n` +
          `> You will receive automated video previews & instant approval prompts right here.\n\n` +
          `👇 Tap below or type /help to explore features:`,
          {
            parse_mode: 'Markdown',
            ...Markup.inlineKeyboard([
              [
                Markup.button.callback('⚡ Generate Short', 'cmd_generate'),
                Markup.button.callback('📊 Account Status', 'cmd_status'),
              ],
            ]),
          }
        );
      }

      if (!user) {
        user = await User.create({ telegramId, username, linked: false });
      }

      return ctx.reply(
        `🤖 *WELCOME TO SHORTSYOU AI ASSISTANT*\n` +
        `━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
        `Transform long videos into viral **YouTube Shorts** with automated AI clips, hooks, and captions.\n\n` +
        `⚡ *Quick Commands:*\n` +
        `• /generate — Generate AI Short preview\n` +
        `• /download \`<link>\` — Download YouTube video as MP4\n` +
        `• /latest — View most recent Short\n` +
        `• /status — Account & generation stats\n` +
        `• /help — Full features guide\n\n` +
        `💡 *Pro-Tip:* Paste any YouTube URL directly to convert it into a Short!`,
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
    } catch (error) {
      console.error('[Command:start] Error:', error.message);
      return ctx.reply('⚠️ Error starting bot. Please try again.');
    }
  });

  // /help
  bot.command('help', (ctx) => {
    return ctx.reply(
      `📖 *SHORTSYOU ASSISTANT* • _Help & Guide_\n` +
      `━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `📌 *Available Commands:*\n` +
      `• /start \`[code]\` — Connect account via website deep-link\n` +
      `• /generate — Start AI short generation\n` +
      `• /download \`<url>\` — Download high quality MP4 video\n` +
      `• /latest — Fetch your latest Short & review status\n` +
      `• /status — Check connection & workflow stats\n` +
      `• /help — View this guide\n\n` +
      `🎥 *YouTube Link Processing:*\n` +
      `> Paste any YouTube video URL into the chat to trigger AI short extraction automatically!`,
      { parse_mode: 'Markdown' }
    );
  });

  // /status
  bot.command('status', async (ctx) => {
    const telegramId = ctx.from.id;
    try {
      const user = await User.findOne({ telegramId });
      const totalShorts = await Short.countDocuments({ telegramId });
      const pendingShorts = await Short.countDocuments({ telegramId, status: { $in: ['pending', 'processing', 'ready'] } });
      const approvedShorts = await Short.countDocuments({ telegramId, status: 'approved' });

      const isLinked = user && user.linked;
      return ctx.reply(
        `📊 *SHORTSYOU DASHBOARD* • _Account Status_\n` +
        `━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
        `👤 *Telegram ID:* \`${telegramId}\`\n` +
        `🔗 *Account Linked:* ${isLinked ? '🟢 YES' : '🔴 NO (Use /start <code_from_website>)'}\n\n` +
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
      console.error('[Command:status] Error:', error.message);
      return ctx.reply('⚠️ Error fetching status.');
    }
  });

  // /generate
  bot.command('generate', async (ctx) => {
    const telegramId = ctx.from.id;
    const title = 'How To Scale YouTube Shorts with AI';

    try {
      await createGenerationJob({
        telegramId,
        title,
      });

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
      console.error('[Command:generate] Error:', error.message);
      return ctx.reply('⚠️ Failed to start generation.');
    }
  });

  // /download [link]
  bot.command('download', async (ctx) => {
    const telegramId = ctx.from.id;
    const text = ctx.message.text.trim();
    const args = text.split(/\s+/).slice(1);
    const targetUrl = args[0] || '';

    const match = targetUrl.match(YOUTUBE_REGEX) || text.match(YOUTUBE_REGEX);

    // If user passed a link directly in command (e.g. /download https://...)
    if (match) {
      pendingDownloadUsers.delete(telegramId);
      return executeDownloadProcess(ctx, match[0]);
    }

    // Otherwise, set 2-step pending state and ask for link in next chat message
    pendingDownloadUsers.set(telegramId, { timestamp: Date.now() });

    return ctx.reply(
      `📥 *YOUTUBE MP4 DOWNLOADER*\n` +
      `━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
      `👇 *Please send or paste the YouTube link you want to download:* \n\n` +
      `💡 *Supported Formats:*\n` +
      `• \`https://youtube.com/watch?v=...\` \n` +
      `• \`https://youtu.be/...\` \n` +
      `• \`https://youtube.com/shorts/...\``,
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

    try {
      const latestShort = await Short.findOne({ telegramId }).sort({ createdAt: -1 });

      if (!latestShort) {
        return ctx.reply(
          `📭 *NO SHORTS FOUND*\n\n` +
          `You have not generated any Shorts yet. Use /generate or paste a YouTube link to begin!`,
          { parse_mode: 'Markdown' }
        );
      }

      if (['ready', 'pending', 'processing'].includes(latestShort.status)) {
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
      console.error('[Command:latest] Error:', error.message);
      return ctx.reply('⚠️ Error fetching latest short.');
    }
  });
}
