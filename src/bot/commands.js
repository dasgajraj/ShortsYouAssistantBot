import { User } from '../models/User.js';
import { Short } from '../models/Short.js';
import { createGenerationJob } from '../services/generation.service.js';
import { sendShortReview } from '../services/telegram.service.js';

export function registerCommands(bot) {
  // /start [payload]
  bot.command('start', async (ctx) => {
    const telegramId = ctx.from.id;
    const username = ctx.from.username || ctx.from.first_name || 'User';
    const startPayload = ctx.payload ? ctx.payload.trim() : '';

    try {
      let user = await User.findOne({ telegramId });

      if (startPayload) {
        // Linking account with token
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
          `🎉 *ShortsYou connected successfully!* \n\n` +
          `Welcome, *${username}*. You will now receive short generation & review updates right here.\n\n` +
          `Type /help to see all available commands.`,
          { parse_mode: 'Markdown' }
        );
      }

      // Default start without payload
      if (!user) {
        user = await User.create({
          telegramId,
          username,
          linked: false,
        });
      }

      return ctx.reply(
        `👋 *Welcome to ShortsYou Assistant Bot!*\n\n` +
        `This bot allows you to generate, preview, and approve YouTube Shorts on the fly.\n\n` +
        `📌 *Quick Commands:*\n` +
        `• /generate - Generate a sample dummy Short\n` +
        `• /latest - View your latest Short\n` +
        `• /status - Check account status\n` +
        `• /help - Full commands list\n\n` +
        `💡 _You can also paste any YouTube URL to convert it into a short!_`,
        { parse_mode: 'Markdown' }
      );
    } catch (error) {
      console.error('[Command:start] Error:', error.message);
      return ctx.reply('⚠️ An error occurred while starting the bot. Please try again.');
    }
  });

  // /help
  bot.command('help', (ctx) => {
    return ctx.reply(
      `📖 *ShortsYou Assistant Help Menu*\n\n` +
      `Commands available:\n` +
      `• /start [code] - Connect or restart bot\n` +
      `• /generate - Start dummy video generation\n` +
      `• /latest - Get your most recent Short & review action\n` +
      `• /status - View your connection & generation stats\n` +
      `• /help - Display this menu\n\n` +
      `🎥 *YouTube Link Processing:*\n` +
      `Simply paste any YouTube video link (e.g. \`https://youtube.com/watch?v=...\`) and the bot will initiate processing automatically!`,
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
        `📊 *Account & Bot Status*\n\n` +
        `👤 *Telegram ID:* \`${telegramId}\`\n` +
        `🔗 *ShortsYou Connected:* ${isLinked ? '✅ Yes' : '❌ No (Use /start <code_from_website>)'}\n` +
        `📹 *Total Shorts:* ${totalShorts}\n` +
        `⏳ *In-Progress/Pending Review:* ${pendingShorts}\n` +
        `✅ *Approved Shorts:* ${approvedShorts}`,
        { parse_mode: 'Markdown' }
      );
    } catch (error) {
      console.error('[Command:status] Error:', error.message);
      return ctx.reply('⚠️ Error retrieving status.');
    }
  });

  // /generate
  bot.command('generate', async (ctx) => {
    const telegramId = ctx.from.id;
    const title = 'How To Grow On YouTube';

    try {
      await createGenerationJob({
        telegramId,
        title,
      });

      return ctx.reply(
        `⏳ *Processing Started*\n\n` +
        `📌 *Title:* ${title}\n` +
        `🕒 _Generating video with AI... We'll send you the preview in ~20 seconds._`,
        { parse_mode: 'Markdown' }
      );
    } catch (error) {
      console.error('[Command:generate] Error:', error.message);
      return ctx.reply('⚠️ Could not start generation. Please try again.');
    }
  });

  // /latest
  bot.command('latest', async (ctx) => {
    const telegramId = ctx.from.id;

    try {
      const latestShort = await Short.findOne({ telegramId }).sort({ createdAt: -1 });

      if (!latestShort) {
        return ctx.reply('📭 You have no generated Shorts yet. Try /generate or send a YouTube link!');
      }

      if (['ready', 'pending', 'processing'].includes(latestShort.status)) {
        return sendShortReview(telegramId, latestShort);
      }

      return ctx.reply(
        `🎬 *Latest Short Summary*\n\n` +
        `📌 *Title:* ${latestShort.title}\n` +
        `📊 *Status:* ${latestShort.status.toUpperCase()}\n` +
        `📅 *Created:* ${new Date(latestShort.createdAt).toLocaleString()}\n` +
        `${latestShort.sourceUrl ? `🔗 *Source:* ${latestShort.sourceUrl}\n` : ''}`,
        { parse_mode: 'Markdown' }
      );
    } catch (error) {
      console.error('[Command:latest] Error:', error.message);
      return ctx.reply('⚠️ Error fetching latest short.');
    }
  });
}

