import { connectLambda, getStore } from '@netlify/blobs';
import serverless from 'serverless-http';
import {
  createApiApp,
  type ServerSecurityState,
  type StorageAdapter,
} from '../../src/server/createApiApp.ts';
import type { SugirtextilDatabase } from '../../src/types.ts';

const STORE_NAME = 'surgitextil-db';
const DB_BLOB_KEY = 'database';
const SECURITY_BLOB_KEY = 'security';

const netlifyBlobStorage: StorageAdapter = {
  async readRawDb(): Promise<SugirtextilDatabase | null> {
    const store = getStore(STORE_NAME);
    const data = await store.get(DB_BLOB_KEY, { type: 'json' });
    return (data as SugirtextilDatabase | null) ?? null;
  },
  async writeDb(db: SugirtextilDatabase): Promise<void> {
    const store = getStore(STORE_NAME);
    await store.setJSON(DB_BLOB_KEY, db);
  },
  async readSecurityState(): Promise<ServerSecurityState> {
    const store = getStore(STORE_NAME);
    const data = await store.get(SECURITY_BLOB_KEY, { type: 'json' });
    return (data as ServerSecurityState | null) ?? {};
  },
  async writeSecurityState(state: ServerSecurityState): Promise<void> {
    const store = getStore(STORE_NAME);
    await store.setJSON(SECURITY_BLOB_KEY, state);
  },
};

const app = createApiApp(netlifyBlobStorage);
const serverlessHandler = serverless(app);

export const handler = async (event: unknown, context: unknown) => {
  connectLambda(event as Parameters<typeof connectLambda>[0]);
  return serverlessHandler(event as Record<string, unknown>, context as Record<string, unknown>);
};
