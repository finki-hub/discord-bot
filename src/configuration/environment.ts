/* eslint-disable n/prefer-global/process -- env is read from node:process in one place for configuration */

import { env } from 'node:process';
import { z } from 'zod';

import { configErrors } from '../translations/errors.js';

export const getToken = () => {
  try {
    return z.string().parse(env['TOKEN']);
  } catch (error) {
    throw new Error(configErrors.noToken, { cause: error });
  }
};

export const getApplicationId = () => {
  try {
    return z.string().parse(env['APPLICATION_ID']);
  } catch (error) {
    throw new Error(configErrors.noApplicationId, { cause: error });
  }
};

export const getChatbotUrl = () => {
  try {
    return z
      .string()
      .transform((url) => (url.endsWith('/') ? url.slice(0, -1) : url))
      .parse(env['CHATBOT_URL']);
  } catch {
    return null;
  }
};

export const getApiKey = () => {
  try {
    return z.string().parse(env['API_KEY']);
  } catch {
    return null;
  }
};

// FINKI Hub's Directus, the source of the bot's data.
export const getDirectusUrl = () => {
  try {
    return z
      .string()
      .min(1)
      .transform((url) => (url.endsWith('/') ? url.slice(0, -1) : url))
      .parse(env['DIRECTUS_URL']);
  } catch {
    return 'https://data.finki-hub.com';
  }
};

// Where the last good Directus reads are kept; empty turns the copies off.
export const getSnapshotDir = () => {
  const directory = env['SNAPSHOT_DIR'] ?? 'data/snapshots';
  return directory === '' ? null : directory;
};

// FINKI Hub's MCP server, read for staff consultations.
export const getMcpUrl = () => {
  try {
    return z.string().min(1).parse(env['MCP_URL']);
  } catch {
    // eslint-disable-next-line sonarjs/no-clear-text-protocols -- the MCP server is reached over the private Docker network
    return 'http://local-mcp:8808/mcp';
  }
};

export const getPostHogKey = () => {
  try {
    return z.string().min(1).parse(env['POSTHOG_KEY']);
  } catch {
    return null;
  }
};

export const getPostHogHost = () => {
  try {
    return z.string().min(1).parse(env['POSTHOG_HOST']);
  } catch {
    return 'https://eu.i.posthog.com';
  }
};

export const getPostHogSalt = () => {
  try {
    return z.string().parse(env['POSTHOG_SALT']);
  } catch {
    return '';
  }
};
