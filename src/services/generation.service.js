import { Short } from '../models/Short.js';
import { User } from '../models/User.js';
import { scheduleDummyProcessing } from '../jobs/dummyProcessor.js';

/**
 * Creates a new generation job for a user
 */
export async function createGenerationJob({ telegramId, title, sourceUrl = null }) {
  let user = await User.findOne({ telegramId });
  if (!user) {
    user = await User.create({ telegramId, linked: false });
  }

  const short = await Short.create({
    userId: user._id,
    telegramId,
    title: title || 'How To Grow On YouTube',
    sourceUrl,
    status: 'pending',
  });

  // Schedule background processing
  scheduleDummyProcessing(short._id, telegramId);

  return short;
}

/**
 * Updates a short status to approved
 */
export async function approveShort(shortId) {
  const short = await Short.findByIdAndUpdate(
    shortId,
    { status: 'approved' },
    { returnDocument: 'after' }
  );

  // TODO: Phase 9 -> Forward approval to real Go backend:
  // await axios.post(`${GO_BACKEND_URL}/api/v1/shorts/${shortId}/approve`)

  return short;
}

/**
 * Updates a short status to rejected
 */
export async function rejectShort(shortId) {
  const short = await Short.findByIdAndUpdate(
    shortId,
    { status: 'rejected' },
    { returnDocument: 'after' }
  );

  // TODO: Phase 9 -> Forward rejection to real Go backend:
  // await axios.post(`${GO_BACKEND_URL}/api/v1/shorts/${shortId}/reject`)

  return short;
}

