/**
 * Application Gateway Server
 * Entry point for Node.js Express Gateway (Port 5000)
 */

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const config = require('./config/environment');
const { connectDatabase, disconnectDatabase } = require('./config/database');
const healthRoutes = require('./routes/healthRoutes');
const authRoutes = require('./routes/authRoutes');
const orgRoutes = require('./routes/orgRoutes');
const integrationRoutes = require('./routes/integrationRoutes');
const actionRoutes = require('./routes/actionRoutes');
const queryRoutes = require('./routes/queryRoutes');
const mcpRoutes = require('./routes/mcpRoutes');
const documentRoutes = require('./routes/documentRoutes');
const webhookRoutes = require('./routes/webhookRoutes');
const { authenticateGatewayRequest } = require('./middleware/authMiddleware');
const { notFoundHandler, globalErrorHandler } = require('./middleware/errorHandler');

const app = express();

// Security & Parsing Middleware
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cookieParser());
app.use(
  cors({
    origin: config.clientOrigin,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-internal-key', 'X-CSRF-Token'],
  })
);

const captureRawBody = (req, _res, buf) => {
  if (buf && buf.length) {
    req.rawBody = buf.toString('utf8');
  }
};

app.use(express.json({ limit: '10mb', verify: captureRawBody }));
app.use(express.urlencoded({ extended: true, limit: '10mb', verify: captureRawBody }));

// Simple request logger
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    console.log(
      `[${new Date().toISOString()}] ${req.method} ${req.originalUrl} ${res.statusCode} - ${duration}ms`
    );
  });
  next();
});

// Root welcome & liveness route
app.get('/', (req, res) => {
  res.json({
    name: 'Company Intelligence AI Gateway',
    version: '1.0.0',
    status: 'running',
    docs: '/api/health',
  });
});

app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'healthy',
    service: 'gateway',
    timestamp: new Date().toISOString(),
  });
});

// Mount Routes
app.use('/api/health', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/org', orgRoutes);
app.use('/api/integrations', integrationRoutes);
app.use('/api/actions', actionRoutes);
app.use('/api/query', authenticateGatewayRequest, queryRoutes);
app.use('/api/mcp', authenticateGatewayRequest, mcpRoutes);
app.use('/api/documents', authenticateGatewayRequest, documentRoutes);
app.use('/api/webhooks', webhookRoutes);

// Fallthrough 404 & Global Error Handling
app.use(notFoundHandler);
app.use(globalErrorHandler);

// Initialize shared database connection (non-blocking in offline dev mode)
connectDatabase().catch(() => {});

// Start HTTP Server
const server = app.listen(config.port, () => {
  console.log(`========================================================`);
  console.log(`🚀 Gateway Server running on http://localhost:${config.port}`);
  console.log(`   Environment: ${config.nodeEnv}`);
  console.log(`   AI Service Bridge Target: ${config.aiServiceUrl}`);
  console.log(`========================================================`);
});

// Graceful Shutdown Handlers
function handleGracefulShutdown(signal) {
  console.log(`\nReceived ${signal}. Shutting down HTTP server gracefully...`);
  server.close(async () => {
    await disconnectDatabase().catch(() => {});
    console.log('HTTP server closed. Exiting process.');
    process.exit(0);
  });

  // Force exit if close takes too long
  setTimeout(() => {
    console.error('Forcefully exiting after timeout.');
    process.exit(1);
  }, 5000);
}

process.on('SIGINT', () => handleGracefulShutdown('SIGINT'));
process.on('SIGTERM', () => handleGracefulShutdown('SIGTERM'));

module.exports = { app, server };
