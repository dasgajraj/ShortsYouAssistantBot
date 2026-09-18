import mongoose from 'mongoose';
import { config } from './env.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('MongoDB');

export async function connectDB() {
  log.step(1, 2, `Initiating connection to MongoDB: ${config.mongoUri.replace(/\/\/[^:]+:[^@]+@/, '//***:***@')}...`);
  try {
    const conn = await mongoose.connect(config.mongoUri);
    log.step(2, 2, `Connected successfully to host: "${conn.connection.host}", database: "${conn.connection.name}"`);
    return conn;
  } catch (error) {
    log.error(`Connection error: ${error.message}`);
    // Don't crash immediately in dev mode if Mongo is unavailable, but log clearly
    return null;
  }
}

export async function disconnectDB() {
  log.info('Initiating database disconnect...');
  try {
    await mongoose.disconnect();
    log.info('Disconnected successfully.');
  } catch (error) {
    log.error(`Disconnect error: ${error.message}`);
  }
}


