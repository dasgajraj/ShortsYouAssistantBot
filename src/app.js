import express from 'express';
import cors from 'cors';
import { config } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { bot, initBot } from './bot/bot.js';
import { registerCommands } from './bot/commands.js';
import { registerCallbacks } from './bot/callbacks.js';
import { registerHandlers } from './bot/handlers.js';
import simulateRoutes from './routes/simulate.routes.js';
import notificationRoutes from './routes/notifications.routes.js';
import { createLogger } from './utils/logger.js';

const appLog = createLogger('App');
const httpLog = createLogger('Express');

const app = express();

// Middlewares
app.use(cors());
app.use(express.json());

// HTTP Request logging middleware
app.use((req, res, next) => {
  const startTime = Date.now();
  httpLog.info(`--> Incoming ${req.method} ${req.originalUrl} from ${req.ip || 'unknown'}`);
  res.on('finish', () => {
    const duration = Date.now() - startTime;
    httpLog.info(`<-- Finished ${req.method} ${req.originalUrl} with status ${res.statusCode} (${duration}ms)`);
  });
  next();
});

// API Routes
app.get('/health', (req, res) => {
  httpLog.info('Health probe executed successfully.');
  res.json({ status: 'ok', service: 'ShortsYou Assistant Bot', timestamp: new Date() });
});

app.use('/simulate', simulateRoutes);
app.use('/internal', notificationRoutes);

// Register Bot Handlers
appLog.info('Registering Telegraf bot handlers, callbacks, and commands...');
registerCommands(bot);
registerCallbacks(bot);
registerHandlers(bot);

// Server startup
async function start() {
  appLog.info('Starting ShortsYou Assistant Bot backend service...');

  appLog.step(1, 3, 'Connecting to MongoDB...');
  await connectDB();

  appLog.step(2, 3, 'Initializing Telegram Bot...');
  await initBot();

  appLog.step(3, 3, `Starting Express server on port ${config.port}...`);
  app.listen(config.port, () => {
    httpLog.info(`Server ready and listening on http://localhost:${config.port}`);
  });
}

// Graceful shutdown
process.once('SIGINT', async () => {
  appLog.info('Received SIGINT. Initiating graceful shutdown...');
  try {
    bot.stop('SIGINT');
  } catch (e) {}
  await disconnectDB();
  appLog.info('Graceful shutdown completed. Exiting.');
  process.exit(0);
});

process.once('SIGTERM', async () => {
  appLog.info('Received SIGTERM. Initiating graceful shutdown...');
  try {
    bot.stop('SIGTERM');
  } catch (e) {}
  await disconnectDB();
  appLog.info('Graceful shutdown completed. Exiting.');
  process.exit(0);
});

start().catch((err) => {
  appLog.error('Fatal error during application startup:', err);
});

