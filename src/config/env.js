import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

export const config = {
  botToken: process.env.BOT_TOKEN || '',
  port: parseInt(process.env.PORT || '3000', 10),
  mongoUri: process.env.MONGO_URI || 'mongodb://localhost:27017/shortsyou_bot',
  demoVideoPath: process.env.DEMO_VIDEO_PATH || path.resolve(process.cwd(), 'videos/demo.mp4'),
  processingDelayMs: parseInt(process.env.PROCESSING_DELAY_MS || '20000', 10),
};

