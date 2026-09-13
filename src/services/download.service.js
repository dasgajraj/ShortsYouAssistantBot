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
 * Downloads a YouTube video as MP4 using yt-dlp, enforcing <=45MB file size limit for Telegram
 * @param {string} url - YouTube URL
 * @returns {Promise<{ filePath: string, title: string, sizeMb: string }>}
 */
export async function downloadYouTubeVideo(url) {
  // Sanitize URL
  const safeUrl = String(url).trim().replace(/(["'$`\\])/g, '\\$1');
  const timestamp = Date.now();
  const outputTemplate = path.join(DOWNLOADS_DIR, `yt_${timestamp}_%(id)s.%(ext)s`);

  // Extra flags to bypass YouTube 403 Forbidden checks and keep file size under Telegram 50MB limit
  const ytDlpFlags = [
    '--no-warnings',
    '--no-playlist',
    `--user-agent "${USER_AGENT}"`,
    '--extractor-args "youtube:player_client=android,web"',
    '--compat-options no-youtube-unavailable-videos',
  ].join(' ');

  // Attempt to get title
  let title = 'YouTube Video';
  try {
    const { stdout } = await execAsync(`yt-dlp ${ytDlpFlags} --get-title "${safeUrl}"`, { timeout: 20000 });
    title = stdout.trim().split('\n')[0] || title;
  } catch (e) {
    // Non-fatal if title fetch fails
  }

  // Format selection favoring mp4 formats <45M, or 480p fallback
  const formatOpt = `-f "b[filesize<45M][ext=mp4]/b[height<=480][ext=mp4]/b[ext=mp4]/best" --merge-output-format mp4`;

  const command = `yt-dlp ${ytDlpFlags} ${formatOpt} -o "${outputTemplate}" "${safeUrl}"`;

  console.log(`[DownloadService] Executing yt-dlp for ${safeUrl}...`);
  
  try {
    await execAsync(command, { timeout: 180000 });
  } catch (err) {
    console.warn(`[DownloadService] Primary format failed, attempting lower resolution fallback...`);
    const fallbackCommand = `yt-dlp ${ytDlpFlags} -f "b[height<=360][ext=mp4]/best[ext=mp4]/best" -o "${outputTemplate}" "${safeUrl}"`;
    await execAsync(fallbackCommand, { timeout: 180000 });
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

    // Check if file size exceeds Telegram's 50MB limit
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
