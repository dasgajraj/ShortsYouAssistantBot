import { Short } from '../models/Short.js';
import { sendShortReview } from '../services/telegram.service.js';
import { config } from '../config/env.js';

/**
 * Simulates background AI video generation job with a timer delay
 */
export function scheduleDummyProcessing(shortId, telegramId) {
  const delay = config.processingDelayMs;
  console.log(`[JobProcessor] Scheduled dummy video generation for short ${shortId} (${delay / 1000}s delay)`);

  setTimeout(async () => {
    try {
      const short = await Short.findById(shortId);
      if (!short) {
        console.warn(`[JobProcessor] Short ${shortId} not found upon timer trigger.`);
        return;
      }

      // If user already approved or rejected in the meantime, do nothing
      if (['approved', 'rejected'].includes(short.status)) {
        return;
      }

      short.status = 'ready';
      short.videoPath = config.demoVideoPath;
      await short.save();

      console.log(`[JobProcessor] Short ${shortId} generation finished. Notifying user ${telegramId}...`);
      await sendShortReview(telegramId, short);
    } catch (error) {
      console.error(`[JobProcessor] Error processing dummy job for short ${shortId}:`, error.message);
    }
  }, delay);
}

