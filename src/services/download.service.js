import { exec } from 'child_process';
import util from 'util';
import fs from 'fs';
import path from 'path';

const execAsync = util.promisify(exec);

const DOWNLOADS_DIR = path.resolve(process.cwd(), 'downloads');
const MAX_TELEGRAM_FILE_BYTES = 48 * 1024 * 1024; // 48 MB limit for Telegram Bot API

// In-memory state tracking users awaiting a YouTube link for /download
export const pendingDownloadUsers = new Map();

// Ensure downloads folder exists
if (!fs.existsSync(DOWNLOADS_DIR)) {
  fs.mkdirSync(DOWNLOADS_DIR, { recursive: true });
}

const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

/**
 * Helper to run yt-dlp via npm package or system binary
 */
async function runYtDlp(url, outputTemplate, isFallback = false) {
  let youtubedlModule = null;
  try {
    youtubedlModule = (await import('yt-dlp-exec')).default;
  } catch (e) {
    // Package import fallback
  }

  const format = isFallback
    ? 'b[height<=360][ext=mp4]/best[ext=mp4]/best'
    : 'b[filesize<45M][ext=mp4]/b[height<=480][ext=mp4]/b[ext=mp4]/best';

  if (youtubedlModule && typeof youtubedlModule === 'function') {
    console.log(`[DownloadService] Executing yt-dlp via yt-dlp-exec for ${url}...`);
    return await youtubedlModule(url, {
      noWarnings: true,
      noPlaylist: true,
      userAgent: USER_AGENT,
      extractorArgs: 'youtube:player_client=android,web',
      compatOptions: 'no-youtube-unavailable-videos',
      format,
      mergeOutputFormat: 'mp4',
      output: outputTemplate,
    });
  }

  // Fallback to system command exec if yt-dlp-exec is unavailable
  console.log(`[DownloadService] Executing system yt-dlp CLI for ${url}...`);
  const ytDlpFlags = [
    '--no-warnings',
    '--no-playlist',
    `--user-agent "${USER_AGENT}"`,
    '--extractor-args "youtube:player_client=android,web"',
    '--compat-options no-youtube-unavailable-videos',
  ].join(' ');

  const command = `yt-dlp ${ytDlpFlags} -f "${format}" --merge-output-format mp4 -o "${outputTemplate}" "${url}"`;
  return await execAsync(command, { timeout: 180000 });
}

/**
 * Downloads a YouTube video as MP4 using yt-dlp / yt-dlp-exec
 * @param {string} url - YouTube URL
 * @returns {Promise<{ filePath: string, title: string, sizeBytes: number, sizeMb: string }>}
 */
export async function downloadYouTubeVideo(url) {
  const safeUrl = String(url).trim().replace(/(["'$`\\])/g, '\\$1');
  const timestamp = Date.now();
  const outputTemplate = path.join(DOWNLOADS_DIR, `yt_${timestamp}_%(id)s.%(ext)s`);

  let title = 'YouTube Video';
  try {
    const { stdout } = await execAsync(`yt-dlp --no-warnings --get-title "${safeUrl}"`, { timeout: 15000 });
    title = stdout.trim().split('\n')[0] || title;
  } catch (e) {
    // Non-fatal title check
  }

  try {
    await runYtDlp(safeUrl, outputTemplate, false);
  } catch (err) {
    console.warn(`[DownloadService] Primary format failed, attempting fallback...`);
    await runYtDlp(safeUrl, outputTemplate, true);
  }

  // Locate the output file
  const files = fs.readdirSync(DOWNLOADS_DIR);
  const targetFile = files.find((f) => f.startsWith(`yt_${timestamp}_`));

  if (!targetFile) {
    throw new Error('Downloaded video file could not be located on disk.');
  }

  const filePath = path.join(DOWNLOADS_DIR, targetFile);
  const stats = fs.statSync(filePath);

  if (stats.size === 0) {
    fs.unlinkSync(filePath);
    throw new Error('Downloaded video file is empty.');
  }

  return {
    filePath,
    title,
    sizeBytes: stats.size,
    sizeMb: (stats.size / (1024 * 1024)).toFixed(2),
  };
}

/**
 * Executes full download process, checks file size, sends video to Telegram user, and cleans up
 */
export async function executeDownloadProcess(ctx, videoUrl) {
  const statusMsg = await ctx.reply(
    `📥 *DOWNLOADING YOUTUBE VIDEO*\n` +
    `━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `🔗 *Source:* \`${videoUrl}\`\n` +
    `⏳ *Status:* \`Fetching & formatting video via yt-dlp...\`\n\n` +
    `> _Please wait a moment while the MP4 file is processed..._`,
    { parse_mode: 'Markdown' }
  );

  let resultFilePath = null;
  try {
    const { filePath, title, sizeBytes, sizeMb } = await downloadYouTubeVideo(videoUrl);
    resultFilePath = filePath;

    if (sizeBytes > MAX_TELEGRAM_FILE_BYTES) {
      return ctx.reply(
        `⚠️ *FILE SIZE LIMIT EXCEEDED*\n` +
        `━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
        `📌 *Title:* *${title}*\n` +
        `💾 *File Size:* \`${sizeMb} MB\`\n\n` +
        `> Telegram Bot API strictly limits video uploads to **50 MB** maximum.\n\n` +
        `💡 *Tip:* Try downloading a shorter video or YouTube Short!`,
        { parse_mode: 'Markdown' }
      );
    }

    await ctx.replyWithVideo(
      { source: fs.createReadStream(filePath) },
      {
        caption:
          `📹 *DOWNLOAD COMPLETE*\n` +
          `━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
          `📌 *Title:* *${title}*\n` +
          `💾 *Size:* \`${sizeMb} MB\`\n` +
          `🔗 *Source:* [YouTube Link](${videoUrl})`,
        parse_mode: 'Markdown',
      }
    );

    try {
      await ctx.deleteMessage(statusMsg.message_id);
    } catch (e) {}

  } catch (err) {
    console.error('[DownloadService] Download Error:', err.message);
    return ctx.reply(
      `❌ *DOWNLOAD FAILED*\n\n` +
      `Unable to download video. Details: \`${err.message || 'Unknown error'}\``,
      { parse_mode: 'Markdown' }
    );
  } finally {
    if (resultFilePath) {
      cleanupDownloadedFile(resultFilePath);
    }
  }
}

/**
 * Cleans up temporary downloaded file
 */
export function cleanupDownloadedFile(filePath) {
  try {
    if (filePath && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
      console.log(`[DownloadService] Cleaned up temporary file: ${filePath}`);
    }
  } catch (e) {
    console.warn(`[DownloadService] Failed to cleanup file ${filePath}:`, e.message);
  }
}
