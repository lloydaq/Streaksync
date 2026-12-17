// Mounts Apollo Server at /graphql. Single endpoint, strongly typed, introspection on in development
// so Apollo Sandbox (open http://localhost:3000/graphql in a browser) can explore the schema.
import { readFileSync } from 'node:fs';
import express from 'express';
import { ApolloServer } from '@apollo/server';
import { ApolloServerPluginDrainHttpServer } from '@apollo/server/plugin/drainHttpServer';
import { expressMiddleware } from '@as-integrations/express5';
import { config } from '../config.js';
import { resolvers } from './resolvers/index.js';
import { userFromRequest } from '../services/session.js';

// Module 5 (file system): the schema lives in its own file and is read from disk.
export const typeDefs = readFileSync(new URL('./schema.graphql', import.meta.url), 'utf8');

export async function mountGraphQL(app, httpServer) {
  const server = new ApolloServer({
    typeDefs,
    resolvers,
    introspection: !config.isProd,
    plugins: httpServer ? [ApolloServerPluginDrainHttpServer({ httpServer })] : [],
    formatError(formatted, error) {
      // Log real crashes on the server; send the client the message and code only.
      if (!formatted.extensions?.code || formatted.extensions.code === 'INTERNAL_SERVER_ERROR') console.error('[graphql]', error);
      return formatted;
    },
  });
  await server.start(); // must finish before expressMiddleware
  app.use(
    '/graphql',
    express.json({ limit: '100kb' }),
    expressMiddleware(server, {
      // Runs once per request: who is calling, plus a small per-request cache for the resolvers.
      context: async ({ req }) => ({ user: await userFromRequest(req), cache: new Map() }),
    }),
  );
  return server;
}
