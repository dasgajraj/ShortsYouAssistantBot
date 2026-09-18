import { Router } from 'express';
import { Short } from '../models/Short.js';
import { User } from '../models/User.js';
import { sendShortReview } from '../services/telegram.service.js';
import { config } from '../config/env.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('SimulateAPI');
const router = Router();

/**
 * POST /simulate/video-ready
 * Simulates external ShortsYou website/backend notifying Telegram bot that a short is ready
 */
router.post('/video-ready', async (req, res) => {
  const { telegramId, title, videoPath, sourceUrl } = req.body;
  log.step(1, 5, `[Processing] Received /simulate/video-ready webhook payload: telegramId=${telegramId}, title="${title || ''}"`);

  log.step(2, 5, '[Processing] Validating request payload parameters...');
  if (!telegramId) {
    log.warn('[Processing] Validation failed: Missing required field "telegramId".');
    return res.status(400).json({
      success: false,
      error: 'Missing required field: telegramId',
    });
  }

  try {
    log.step(3, 5, `[Processing] Checking MongoDB for user ${telegramId}...`);
    let user = await User.findOne({ telegramId });
    if (!user) {
      user = await User.create({ telegramId, linked: false });
      log.info(`[Processing] Created new user record for telegramId ${telegramId}`);
    } else {
      log.info(`[Processing] Found existing user record: ${user._id}`);
    }

    log.step(4, 5, `[Processing] Creating ready Short document in MongoDB...`);
    const short = await Short.create({
      userId: user._id,
      telegramId,
      title: title || 'Simulated Video Ready',
      sourceUrl: sourceUrl || null,
      status: 'ready',
      videoPath: videoPath || config.demoVideoPath,
    });
    log.info(`[Processing] Short document created with ID: ${short._id}`);

    log.step(5, 5, `[Sending Message] Dispatching short review and video preview to Telegram user ${telegramId}...`);
    await sendShortReview(telegramId, short);

    log.info(`[Processing] Simulation completed successfully for short ${short._id}`);
    return res.status(200).json({
      success: true,
      message: 'Video review sent to Telegram user',
      short,
    });
  } catch (error) {
    log.error('[Processing] Error during video-ready simulation:', error.message);
    return res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

export default router;


