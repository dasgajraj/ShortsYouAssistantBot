import express from 'express';
import cors from 'cors';
import { config } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { bot, initBot } from './bot/bot.js';
import { registerCommands } from './bot/commands.js';
import { registerCallbacks } from './bot/callbacks.js';
import { registerHandlers } from './bot/handlers.js';
import simulateRoutes from './routes/simulate.routes.js';

const app = express();

// Middlewares
app.use(cors());
app.use(express.json());

// API Routes
app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'ShortsYou Assistant Bot', timestamp: new Date() });
});

app.use('/simulate', simulateRoutes);

// Register Bot Handlers
registerCommands(bot);
registerCallbacks(bot);
registerHandlers(bot);

// Server startup
async function start() {
  await connectDB();
  await initBot();

  app.listen(config.port, () => {
    console.log(`[Express] Server running on http://localhost:${config.port}`);
  });
}

// Graceful shutdown
process.once('SIGINT', async () => {
  console.log('Received SIGINT. Shutting down gracefully...');
  try {
    bot.stop('SIGINT');
  } catch (e) {}
  await disconnectDB();
  process.exit(0);
});

process.once('SIGTERM', async () => {
  console.log('Received SIGTERM. Shutting down gracefully...');
  try {
    bot.stop('SIGTERM');
  } catch (e) {}
  await disconnectDB();
  process.exit(0);
});

start().catch((err) => {
  console.error('Fatal error during application startup:', err);
});

