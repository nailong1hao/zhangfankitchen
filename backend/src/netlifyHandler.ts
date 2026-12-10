import { connectLambda } from '@netlify/blobs';
import serverless from 'serverless-http';
import { createApp } from './app.js';
import { flushDatabaseToPersistence, initDatabase } from './db/database.js';

const app = createApp();
const expressHandler = serverless(app);

export const handler = async (
  event: Parameters<typeof connectLambda>[0],
  context: Record<string, unknown>
) => {
  connectLambda(event);
  await initDatabase();
  try {
    return await expressHandler(event as never, context as never);
  } finally {
    await flushDatabaseToPersistence();
  }
};
