import { Short } from '../models/Short.js';
import { User } from '../models/User.js';
import { scheduleDummyProcessing } from '../jobs/dummyProcessor.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('GenerationService');

/**
 * Creates a new generation job for a user
 */
export async function createGenerationJob({ telegramId, title, sourceUrl = null }) {
  log.step(1, 4, `[Processing] Initiating generation job for user ${telegramId} | Title: "${title || 'Default'}" | Source: ${sourceUrl || 'None'}`);

  log.step(2, 4, `[Processing] Querying or creating user record for telegramId ${telegramId}...`);
  let user = await User.findOne({ telegramId });
  if (!user) {
    user = await User.create({ telegramId, linked: false });
    log.info(`[Processing] Created new unlinked user record with ID: ${user._id}`);
  } else {
    log.info(`[Processing] Existing user resolved with ID: ${user._id} (linked: ${user.linked})`);
  }

  log.step(3, 4, `[Processing] Creating Short document in MongoDB with status: 'pending'...`);
  const short = await Short.create({
    userId: user._id,
    telegramId,
    title: title || 'How To Grow On YouTube',
    sourceUrl,
    status: 'pending',
  });
  log.info(`[Processing] Short record saved with ID: ${short._id}`);

  log.step(4, 4, `[Processing] Scheduling background video processing for short ${short._id}...`);
  scheduleDummyProcessing(short._id, telegramId);

  return short;
}

/**
 * Updates a short status to approved
 */
export async function approveShort(shortId) {
  log.step(1, 2, `[Processing] Updating short ${shortId} status to 'approved' in MongoDB...`);
  const short = await Short.findByIdAndUpdate(
    shortId,
    { status: 'approved' },
    { returnDocument: 'after' }
  );

  if (!short) {
    log.warn(`[Processing] Short ${shortId} not found in database for approval.`);
    return null;
  }

  log.step(2, 2, `[Processing] Short ${shortId} successfully approved in database.`);

  // TODO: Phase 9 -> Forward approval to real Go backend:
  // await axios.post(`${GO_BACKEND_URL}/api/v1/shorts/${shortId}/approve`)

  return short;
}

/**
 * Updates a short status to rejected
 */
export async function rejectShort(shortId) {
  log.step(1, 2, `[Processing] Updating short ${shortId} status to 'rejected' in MongoDB...`);
  const short = await Short.findByIdAndUpdate(
    shortId,
    { status: 'rejected' },
    { returnDocument: 'after' }
  );

  if (!short) {
    log.warn(`[Processing] Short ${shortId} not found in database for rejection.`);
    return null;
  }

  log.step(2, 2, `[Processing] Short ${shortId} successfully rejected in database.`);

  // TODO: Phase 9 -> Forward rejection to real Go backend:
  // await axios.post(`${GO_BACKEND_URL}/api/v1/shorts/${shortId}/reject`)

  return short;
}


