import { type Client, Status } from 'discord.js';
import { rm, writeFile } from 'node:fs/promises';

// The health check in the Dockerfile reads the age of this file.
// eslint-disable-next-line sonarjs/publicly-writable-directories -- the container has only this process
const HEARTBEAT_FILE = '/tmp/heartbeat';
const HEARTBEAT_INTERVAL_MS = 30_000;

// The client itself stays ready when a shard loses its connection.
const isConnected = (client: Client): boolean =>
  client.isReady() &&
  client.ws.shards.every((shard) => shard.status === Status.Ready);

const beat = async (): Promise<void> => {
  try {
    await writeFile(HEARTBEAT_FILE, '');
  } catch {
    // Without a new heartbeat, the health check fails.
  }
};

export const startHeartbeat = async (client: Client): Promise<void> => {
  // The file of the previous process survives a restart of the container.
  await rm(HEARTBEAT_FILE, { force: true });

  setInterval(() => {
    if (isConnected(client)) void beat();
  }, HEARTBEAT_INTERVAL_MS).unref();
};
