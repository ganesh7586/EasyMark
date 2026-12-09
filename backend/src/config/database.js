/**
 * Shared MongoDB (Mongoose) Connection Manager for Express Gateway.
 * Handles resilient connection initialization and health inspection.
 */

const mongoose = require('mongoose');
const config = require('./environment');

let lastConnectionError = null;

async function connectDatabase() {
  const uri = (config.mongodbUri || '').trim();
  const lower = uri.toLowerCase();
  if (!uri || ['mock', 'inmemory', 'none', 'false', '0'].includes(lower)) {
    lastConnectionError = 'No live MONGODB_URI configured; running without persistent Mongoose store.';
    return false;
  }

  try {
    await mongoose.connect(uri, {
      dbName: config.mongodbDbName,
      serverSelectionTimeoutMS: 3000,
      connectTimeoutMS: 3000,
      socketTimeoutMS: 10000,
    });
    lastConnectionError = null;
    console.log(`[DB] Connected Mongoose to database '${config.mongodbDbName}'.`);
    return true;
  } catch (err) {
    lastConnectionError = err.message;
    console.warn(`[DB] MongoDB unavailable (${err.message}); Gateway running in fallback mode.`);
    return false;
  }
}

function isDbConnected() {
  return mongoose.connection.readyState === 1;
}

function getDbStatus() {
  return {
    connected: isDbConnected(),
    readyState: mongoose.connection.readyState,
    dbName: config.mongodbDbName,
    error: lastConnectionError,
  };
}

async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

module.exports = {
  connectDatabase,
  isDbConnected,
  getDbStatus,
  disconnectDatabase,
};
