import { Cron } from 'croner';
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { z, type ZodType } from 'zod';

import { logger } from '@/common/logger/index.js';
import { getDirectusUrl, getSnapshotDir } from '@/configuration/environment.js';

const DATA_FETCH_TIMEOUT_MS = 30_000;

export const fetchJsonFromUrl = async (url: string) => {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(DATA_FETCH_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(
      `Failed to fetch ${url}: ${response.status} ${response.statusText}`,
    );
  }

  return response.text();
};

export const parseContent = (
  content: string,
  fallback: unknown = [],
): unknown => (content.length === 0 ? fallback : JSON.parse(content));

type LoadJsonFromUrlOptions<T> = {
  label: string;
  onLoaded: (data: T) => void;
  schema: ZodType<T>;
  url: string;
};

// The last good response of each URL is kept on disk, so a restart while
// Directus is down still starts with data.
const snapshotFile = (url: string) => {
  const directory = getSnapshotDir();
  return directory === null
    ? null
    : path.join(
        directory,
        `${createHash('sha256').update(url).digest('hex')}.json`,
      );
};

const saveSnapshot = async (url: string, raw: string) => {
  const file = snapshotFile(url);
  if (file === null) {
    return;
  }

  /* eslint-disable security/detect-non-literal-fs-filename -- the file name is a hash of the URL under the configured snapshot directory */
  try {
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(`${file}.tmp`, raw, 'utf8');
    await rename(`${file}.tmp`, file);
  } catch (error) {
    logger.warn(`Failed saving a copy of ${url}\n${String(error)}`);
  }
  /* eslint-enable security/detect-non-literal-fs-filename -- only the writes above */
};

const readSnapshot = async (url: string) => {
  const file = snapshotFile(url);
  if (file === null) {
    return null;
  }

  try {
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- the file name is a hash of the URL under the configured snapshot directory
    return await readFile(file, 'utf8');
  } catch {
    return null;
  }
};

const loadJsonFromUrl = async <T>({
  label,
  onLoaded,
  schema,
  url,
}: LoadJsonFromUrlOptions<T>): Promise<boolean> => {
  let raw: string;
  let fresh = true;
  try {
    raw = await fetchJsonFromUrl(url);
  } catch (error) {
    logger.error(`Failed fetching ${label}\n${String(error)}`);
    const saved = await readSnapshot(url);
    if (saved === null) {
      throw error;
    }

    logger.warn(`Using the saved copy of ${label}`);
    raw = saved;
    fresh = false;
  }

  const data = parseContent(raw);

  let parsed: T;
  try {
    parsed = await schema.parseAsync(data);
  } catch (error) {
    logger.error(`Failed parsing ${label} data\n${String(error)}`);
    throw error;
  }

  onLoaded(parsed);
  if (fresh) {
    await saveSnapshot(url, raw);
    logger.info(`${label} data reloaded`);
  }

  return fresh;
};

type LoadDirectusJsonOptions<T> = {
  label: string;
  onLoaded: (data: T) => void;
  path: string;
  schema: ZodType<T>;
};

// A JSON answer of one of the Directus extension endpoints, such as
// /exam-sessions.
export const loadDirectusJson = async <T>({
  label,
  onLoaded,
  path: endpointPath,
  schema,
}: LoadDirectusJsonOptions<T>): Promise<boolean> =>
  loadJsonFromUrl({
    label,
    onLoaded,
    schema,
    url: `${getDirectusUrl()}${endpointPath}`,
  });

type LoadCatalogFileOptions<T> = {
  file: string;
  label: string;
  onLoaded: (data: T) => void;
  schema: ZodType<T>;
};

// A file Directus builds from several collections, under /catalog.
export const loadCatalogFile = async <T>({
  file,
  label,
  onLoaded,
  schema,
}: LoadCatalogFileOptions<T>): Promise<boolean> =>
  loadJsonFromUrl({
    label,
    onLoaded,
    schema,
    url: `${getDirectusUrl()}/catalog/${file}`,
  });

type LoadDirectusItemsOptions<T> = {
  collection: string;
  fields: readonly string[];
  // A Directus filter rule, for only some of the rows.
  filter?: object;
  label: string;
  onLoaded: (data: T) => void;
  schema: ZodType<T>;
};

// The rows of a public Directus collection, in id order.
export const loadDirectusItems = async <T>({
  collection,
  fields,
  filter,
  label,
  onLoaded,
  schema,
}: LoadDirectusItemsOptions<T>): Promise<boolean> => {
  const query = `fields=${encodeURIComponent(fields.join(','))}&limit=-1&sort=id${
    filter === undefined
      ? ''
      : `&filter=${encodeURIComponent(JSON.stringify(filter))}`
  }`;

  return loadJsonFromUrl({
    label,
    onLoaded,
    schema: z.object({ data: schema }).transform(({ data }) => data),
    url: `${getDirectusUrl()}/items/${collection}?${query}`,
  });
};

type SchedulePeriodicReloadOptions = {
  cronExpression?: string;
  label: string;
  reload: () => Promise<unknown>;
};

export const schedulePeriodicReload = ({
  cronExpression = '0 * * * *',
  label,
  reload,
}: SchedulePeriodicReloadOptions): Cron => {
  const cron = new Cron(cronExpression, async () => {
    logger.info(`Starting scheduled ${label} reload...`);
    try {
      await reload();
    } catch (error) {
      logger.error(`Scheduled ${label} reload failed\n${String(error)}`);
    }
  });

  logger.info(`Periodic ${label} reload scheduled (${cronExpression})`);
  return cron;
};
