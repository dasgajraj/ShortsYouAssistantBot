/**
 * Centralized application logger
 * Provides structured, timestamped logs with module names, log levels, and step tracking.
 */
function getTimestamp() {
  return new Date().toISOString();
}

export function createLogger(moduleName = 'App') {
  return {
    info: (msg, ...args) => {
      console.log(`[${getTimestamp()}] [INFO] [${moduleName}] ${msg}`, ...args);
    },
    warn: (msg, ...args) => {
      console.warn(`[${getTimestamp()}] [WARN] [${moduleName}] ${msg}`, ...args);
    },
    error: (msg, ...args) => {
      console.error(`[${getTimestamp()}] [ERROR] [${moduleName}] ${msg}`, ...args);
    },
    debug: (msg, ...args) => {
      console.debug(`[${getTimestamp()}] [DEBUG] [${moduleName}] ${msg}`, ...args);
    },
    step: (currentStep, totalSteps, msg, ...args) => {
      console.log(`[${getTimestamp()}] [INFO] [${moduleName}] [Step ${currentStep}/${totalSteps}] ${msg}`, ...args);
    },
  };
}

export default createLogger;
