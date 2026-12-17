// Starts the HTTP server. app.js builds the Express app; this file only wires it to a port.
import http from 'node:http';
import { config } from './config.js';
import { connect, close } from './db.js';
import { createApp } from './app.js';

async function main() {
  console.log('[db] connecting to MongoDB...');
  await connect();
  console.log('[db] connected');

  // Create the HTTP server first, so Apollo can drain it on shutdown, then attach the app.
  const httpServer = http.createServer();
  const app = await createApp({ httpServer });
  httpServer.on('request', app);

  httpServer.listen(config.port, () => {
    console.log(`[server] API on http://localhost:${config.port}  (GraphQL at /graphql)`);
    if (!config.isProd) console.log(`[server] open the app at ${config.appOrigin}`);
    console.log(`[server] GitHub sign-in: ${config.github.enabled ? 'on' : 'OFF (no client id/secret)'}, demo login: ${config.demoEnabled ? 'on' : 'off'}`);
  });

  // Graceful shutdown: stop taking requests, then close the MongoDB pool.
  const shutdown = (signal) => {
    console.log(`[server] ${signal} received, shutting down`);
    httpServer.close(async () => {
      await close();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 5000).unref();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('[server] failed to start:', err.message);
  if (/ENOTFOUND|querySrv|Server selection timed out|ETIMEDOUT/i.test(err.message)) {
    console.error('  Check MONGODB_URI, and that your IP address is allowed in Atlas > Network Access.');
  }
  if (/bad auth|Authentication failed/i.test(err.message)) {
    console.error('  The database user name or password in MONGODB_URI is wrong.');
  }
  process.exit(1);
});
