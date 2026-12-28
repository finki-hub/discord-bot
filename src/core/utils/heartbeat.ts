import { writeFile } from 'node:fs/promises';

// The health check in the Dockerfile reads the age of this file.
// eslint-disable-next-line sonarjs/publicly-writable-directories -- the container has only this process
const HEARTBEAT_FILE = '/tmp/heartbeat';
const HEARTBEAT_INTERVAL_MS = 30_000;

const beat = async (): Promise<void> => {
  try {
    await writeFile(HEARTBEAT_FILE, '');
  } catch {
    // Without a new heartbeat, the health check fails.
  }
};

export const startHeartbeat = (isConnected: () => boolean): void => {
  setInterval(() => {
    if (isConnected()) void beat();
  }, HEARTBEAT_INTERVAL_MS).unref();
};
