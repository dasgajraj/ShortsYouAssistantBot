import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

export const config = {
  botToken: process.env.BOT_TOKEN || '',
  // Next.js uses 3000 locally; reserve 3001 for the standalone bot service.
  port: parseInt(process.env.PORT || '3001', 10),
  mongoUri: process.env.MONGO_URI || 'mongodb://localhost:27017/shortsyou_bot',
  demoVideoPath: process.env.DEMO_VIDEO_PATH || path.resolve(process.cwd(), 'videos/demo.mp4'),
  processingDelayMs: parseInt(process.env.PROCESSING_DELAY_MS || '20000', 10),
  // The Go API is the source of truth for ShortsYou accounts and Telegram links.
  shortsyouApiUrl: (process.env.SHORTSYOU_API_URL || 'http://localhost:5050').replace(/\/$/, ''),
  // INTERNAL_API_KEY authenticates general bot -> Go API calls. The dedicated
  // Telegram key authorizes both account linking and Go -> bot notifications.
  internalApiKey: process.env.INTERNAL_API_KEY || '',
  telegramServiceKey: process.env.TELEGRAM_SERVICE_KEY || process.env.INTERNAL_API_KEY || '',
};
