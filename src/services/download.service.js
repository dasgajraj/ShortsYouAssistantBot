import { exec } from 'child_process';
import util from 'util';
import fs from 'fs';
import path from 'path';
import { createLogger } from '../utils/logger.js';

const log = createLogger('DownloadService');
const execAsync = util.promisify(exec);

const DOWNLOADS_DIR = path.resolve(process.cwd(), 'downloads');
const MAX_TELEGRAM_FILE_BYTES = 48 * 1024 * 1024; // 48 MB limit for Telegram Bot API

// In-memory state tracking users awaiting a video link for /download
export const pendingDownloadUsers = new Map();

// Ensure downloads folder exists
if (!fs.existsSync(DOWNLOADS_DIR)) {
  fs.mkdirSync(DOWNLOADS_DIR, { recursive: true });
  log.info(`Created downloads directory at: ${DOWNLOADS_DIR}`);
}

const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

/**
 * Detects platform name from URL
 */
export function getPlatformName(url) {
  if (/youtube\.com|youtu\.be/i.test(url)) return 'YouTube';
  if (/instagram\.com/i.test(url)) return 'Instagram';
  if (/facebook\.com|fb\.watch/i.test(url)) return 'Facebook';
  if (/tiktok\.com/i.test(url)) return 'TikTok';
  if (/twitter\.com|x\.com/i.test(url)) return 'Twitter/X';
  if (/reddit\.com/i.test(url)) return 'Reddit';
  return 'Video';
}

/**
 * Helper to run yt-dlp via npm package or system binary across any supported video platform
 */
async function runYtDlp(url, outputTemplate, isFallback = false) {
  const isYouTube = /youtube\.com|youtu\.be/i.test(url);
  let youtubedlModule = null;
  try {
    youtubedlModule = (await import('yt-dlp-exec')).default;
  } catch (e) {
    // Package import fallback
  }

  const format = isFallback
    ? 'b[height<=360][ext=mp4]/best[ext=mp4]/best'
    : 'b[filesize<45M][ext=mp4]/b[ext=mp4]/best[ext=mp4]/best';

  if (youtubedlModule && typeof youtubedlModule === 'function') {
    log.step(1, 2, `Executing yt-dlp via yt-dlp-exec (platform: ${getPlatformName(url)}, fallback: ${isFallback}, format: "${format}") for ${url}...`);

    const options = {
      noWarnings: true,
      noPlaylist: true,
      userAgent: USER_AGENT,
      format,
      mergeOutputFormat: 'mp4',
      output: outputTemplate,
    };

    if (isYouTube) {
      options.extractorArgs = 'youtube:player_client=android,web';
      options.compatOptions = 'no-youtube-unavailable-videos';
    }

    const result = await youtubedlModule(url, options);
    log.step(2, 2, `yt-dlp-exec process completed for ${url}.`);
    return result;
  }

  // Fallback to system command exec if yt-dlp-exec is unavailable
  log.step(1, 2, `Executing system yt-dlp CLI (platform: ${getPlatformName(url)}, fallback: ${isFallback}, format: "${format}") for ${url}...`);
  const flags = [
    '--no-warnings',
    '--no-playlist',
    `--user-agent "${USER_AGENT}"`,
  ];

  if (isYouTube) {
    flags.push('--extractor-args "youtube:player_client=android,web"');
    flags.push('--compat-options no-youtube-unavailable-videos');
  }

  const command = `yt-dlp ${flags.join(' ')} -f "${format}" --merge-output-format mp4 -o "${outputTemplate}" "${url}"`;
  const result = await execAsync(command, { timeout: 180000 });
  log.step(2, 2, `System yt-dlp process completed for ${url}.`);
  return result;
}

/**
 * Downloads any online video (YouTube, Instagram Reel, Facebook Reel, etc.) as MP4 using yt-dlp
 * @param {string} url - Target video URL
 * @returns {Promise<{ filePath: string, title: string, platform: string, sizeBytes: number, sizeMb: string }>}
 */
export async function downloadVideo(url) {
  const safeUrl = String(url).trim().replace(/(["'$`\\])/g, '\\$1');
  const platform = getPlatformName(safeUrl);
  const timestamp = Date.now();
  const outputTemplate = path.join(DOWNLOADS_DIR, `media_${timestamp}_%(id)s.%(ext)s`);

  log.step(1, 4, `[Downloading] Preparing ${platform} video download pipeline for: ${safeUrl}`);

  let title = `${platform} Video`;
  log.step(2, 4, `[Downloading] Querying video title metadata via yt-dlp...`);
  try {
    const { stdout } = await execAsync(`yt-dlp --no-warnings --get-title "${safeUrl}"`, { timeout: 15000 });
    title = stdout.trim().split('\n')[0] || title;
    log.info(`[Downloading] Detected video title: "${title}"`);
  } catch (e) {
    log.warn(`[Downloading] Non-fatal title extraction failed, using default: "${title}"`);
  }

  log.step(3, 4, `[Downloading] Running yt-dlp stream extraction to template: ${outputTemplate}...`);
  try {
    await runYtDlp(safeUrl, outputTemplate, false);
  } catch (err) {
    log.warn(`[Downloading] Primary format failed (${err.message}). Attempting fallback format...`);
    await runYtDlp(safeUrl, outputTemplate, true);
  }

  log.step(4, 4, `[Downloading] Locating and verifying downloaded file on disk...`);
  const files = fs.readdirSync(DOWNLOADS_DIR);
  const targetFile = files.find((f) => f.startsWith(`media_${timestamp}_`));

  if (!targetFile) {
    throw new Error(`Downloaded ${platform} video file could not be located on disk.`);
  }

  const filePath = path.join(DOWNLOADS_DIR, targetFile);
  const stats = fs.statSync(filePath);

  if (stats.size === 0) {
    fs.unlinkSync(filePath);
    throw new Error('Downloaded video file is empty (0 bytes).');
  }

  const sizeMb = (stats.size / (1024 * 1024)).toFixed(2);
  log.info(`[Downloading] Verified file "${targetFile}" on disk (${sizeMb} MB)`);

  return {
    filePath,
    title,
    platform,
    sizeBytes: stats.size,
    sizeMb,
  };
}

// Backwards compatibility alias
export const downloadYouTubeVideo = downloadVideo;

/**
 * Executes full download process for any video URL, checks file size, sends video to Telegram user, and cleans up
 */
export async function executeDownloadProcess(ctx, videoUrl) {
  const telegramId = ctx.from?.id;
  const platform = getPlatformName(videoUrl);
  log.step(1, 6, `[Downloading] Initiating video download process for user ${telegramId} | Platform: ${platform} | URL: ${videoUrl}`);

  log.step(2, 6, `[Sending Message] Dispatching download progress banner to user ${telegramId}...`);
  const statusMsg = await ctx.reply(
    `📥 *DOWNLOADING ${platform.toUpperCase()} VIDEO*\n` +
    `━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
    `📌 *Platform:* \`${platform}\`\n` +
    `🔗 *Source:* \`${videoUrl}\`\n` +
    `⏳ *Status:* \`Fetching & formatting media via yt-dlp...\`\n\n` +
    `> _Please wait a moment while the MP4 file is downloaded..._`,
    { parse_mode: 'Markdown' }
  );

  let resultFilePath = null;
  try {
    log.step(3, 6, `[Downloading] Executing yt-dlp download pipeline...`);
    const { filePath, title, sizeBytes, sizeMb } = await downloadVideo(videoUrl);
    resultFilePath = filePath;

    log.step(4, 6, `[Processing] Checking file size (${sizeMb} MB) against Telegram 48MB limit...`);
    if (sizeBytes > MAX_TELEGRAM_FILE_BYTES) {
      log.warn(`[Processing] File size ${sizeMb} MB exceeds Telegram limit for user ${telegramId}.`);
      return ctx.reply(
        `⚠️ *FILE SIZE LIMIT EXCEEDED*\n` +
        `━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
        `📌 *Title:* *${title}*\n` +
        `💾 *File Size:* \`${sizeMb} MB\`\n\n` +
        `> Telegram Bot API strictly limits video uploads to **50 MB** maximum.\n\n` +
        `💡 *Tip:* Try downloading a shorter video or clip!`,
        { parse_mode: 'Markdown' }
      );
    }

    log.step(5, 6, `[Sending Message] Uploading ${platform} video "${title}" (${sizeMb} MB) to user ${telegramId}...`);
    await ctx.replyWithVideo(
      { source: fs.createReadStream(filePath) },
      {
        caption:
          `📹 *DOWNLOAD COMPLETE*\n` +
          `━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
          `📌 *Title:* *${title}*\n` +
          `📱 *Platform:* \`${platform}\`\n` +
          `💾 *Size:* \`${sizeMb} MB\`\n` +
          `🔗 *Source:* [Original Link](${videoUrl})`,
        parse_mode: 'Markdown',
      }
    );
    log.info(`[Sending Message] Video successfully delivered to user ${telegramId}`);

    log.step(6, 6, `[Processing] Cleaning up progress status message and temporary file...`);
    try {
      await ctx.deleteMessage(statusMsg.message_id);
      log.info(`[Processing] Status banner message removed.`);
    } catch (e) {}

  } catch (err) {
    log.error(`[Downloading] Download failed for user ${telegramId}:`, err.message);
    return ctx.reply(
      `❌ *DOWNLOAD FAILED*\n\n` +
      `Unable to download video from \`${platform}\`.\n` +
      `Details: \`${err.message || 'Unknown error'}\``,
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
      log.info(`[Processing] Cleaned up temporary file: ${filePath}`);
    }
  } catch (e) {
    log.warn(`[Processing] Failed to cleanup temporary file ${filePath}:`, e.message);
  }
}


