import { Router } from 'express';
import { Markup } from 'telegraf';
import { config } from '../config/env.js';
import { bot } from '../bot/bot.js';

const router = Router();

router.post('/notifications', async (req, res) => {
  if (!config.telegramServiceKey || req.get('X-Internal-API-Key') !== config.telegramServiceKey) {
    return res.status(401).json({ success: false, error: 'unauthorized' });
  }

  const { telegramId, type, title, message, clipId, videoUrl } = req.body;
  if (!telegramId || !title || !message) {
    return res.status(400).json({ success: false, error: 'telegramId, title, and message are required' });
  }

  const buttons = [];
  if (clipId && (type === 'clip_exported' || type === 'processing_completed')) {
    buttons.push([
      Markup.button.callback('✅ Approve & Export', `platform_approve_${clipId}`),
      Markup.button.callback('🗑 Discard', `platform_reject_${clipId}`),
    ]);
  }

  try {
    const extra = { parse_mode: 'Markdown', ...(buttons.length ? Markup.inlineKeyboard(buttons) : {}) };
    if (videoUrl) {
      await bot.telegram.sendVideo(telegramId, videoUrl, {
        ...extra,
        caption: `🎬 *${title}*\n\n${message}`,
      });
    } else {
      await bot.telegram.sendMessage(telegramId, `🎬 *${title}*\n\n${message}`, extra);
    }
    return res.json({ success: true, data: { delivered: true } });
  } catch (error) {
    return res.status(502).json({ success: false, error: error.message });
  }
});

export default router;
