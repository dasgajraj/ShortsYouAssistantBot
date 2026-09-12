import { Router } from 'express';
import { Short } from '../models/Short.js';
import { User } from '../models/User.js';
import { sendShortReview } from '../services/telegram.service.js';
import { config } from '../config/env.js';

const router = Router();

/**
 * POST /simulate/video-ready
 * Simulates external ShortsYou website/backend notifying Telegram bot that a short is ready
 */
router.post('/video-ready', async (req, res) => {
  const { telegramId, title, videoPath, sourceUrl } = req.body;

  if (!telegramId) {
    return res.status(400).json({
      success: false,
      error: 'Missing required field: telegramId',
    });
  }

  try {
    let user = await User.findOne({ telegramId });
    if (!user) {
      user = await User.create({ telegramId, linked: false });
    }

    const short = await Short.create({
      userId: user._id,
      telegramId,
      title: title || 'Simulated Video Ready',
      sourceUrl: sourceUrl || null,
      status: 'ready',
      videoPath: videoPath || config.demoVideoPath,
    });

    console.log(`[SimulateAPI] Video-ready event received for telegramId ${telegramId}. Dispatching review...`);
    await sendShortReview(telegramId, short);

    return res.status(200).json({
      success: true,
      message: 'Video review sent to Telegram user',
      short,
    });
  } catch (error) {
    console.error('[SimulateAPI] Error:', error.message);
    return res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

export default router;

