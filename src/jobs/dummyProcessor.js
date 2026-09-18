import { Short } from '../models/Short.js';
import { sendShortReview } from '../services/telegram.service.js';
import { config } from '../config/env.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('JobProcessor');

/**
 * Simulates background AI video generation job with a timer delay
 */
export function scheduleDummyProcessing(shortId, telegramId) {
  const delay = config.processingDelayMs;
  log.step(1, 5, `[Processing] Scheduled dummy AI video processing for short ${shortId} (${delay / 1000}s delay, user ${telegramId})`);

  setTimeout(async () => {
    try {
      log.step(2, 5, `[Processing] Timer triggered for short ${shortId}. Querying MongoDB record...`);
      const short = await Short.findById(shortId);
      if (!short) {
        log.warn(`[Processing] Short ${shortId} not found upon timer trigger.`);
        return;
      }

      log.step(3, 5, `[Processing] Checking short status (current: "${short.status}")...`);
      // If user already approved or rejected in the meantime, do nothing
      if (['approved', 'rejected'].includes(short.status)) {
        log.info(`[Processing] Short ${shortId} already transitioned to "${short.status}". Skipping further processing.`);
        return;
      }

      log.step(4, 5, `[Processing] Updating short ${shortId} status to 'ready' with videoPath: "${config.demoVideoPath}"...`);
      short.status = 'ready';
      short.videoPath = config.demoVideoPath;
      await short.save();

      log.step(5, 5, `[Sending Message] Short ${shortId} generation complete. Dispatching review card & preview to user ${telegramId}...`);
      await sendShortReview(telegramId, short);
      log.info(`[Processing] Dummy job successfully processed and delivered for short ${shortId}`);
    } catch (error) {
      log.error(`[Processing] Error processing dummy job for short ${shortId}:`, error.message);
    }
  }, delay);
}


