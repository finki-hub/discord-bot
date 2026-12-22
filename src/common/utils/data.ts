import { Cron } from 'croner';
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { z, type ZodType } from 'zod';

import { logger } from '@/common/logger/index.js';
import { trackDataReloadFailed } from '@/common/services/analytics.js';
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

// The URLs whose data is in memory, so only the first load of each starts from
// its saved copy.
const loadedUrls = new Set<string>();

const useContent = async <T>(
  raw: string,
  { label, onLoaded, schema, url }: LoadJsonFromUrlOptions<T>,
) => {
  let parsed: T;
  try {
    parsed = await schema.parseAsync(parseContent(raw));
  } catch (error) {
    logger.error(`Failed parsing ${label} data\n${String(error)}`);
    throw error;
  }

  onLoaded(parsed);
  loadedUrls.add(url);
};

const useFetched = async <T>(
  raw: string,
  options: LoadJsonFromUrlOptions<T>,
) => {
  try {
    await useContent(raw, options);
  } catch (error) {
    trackDataReloadFailed(options.label, 'parse');
    throw error;
  }

  await saveSnapshot(options.url, raw);
  logger.info(`${options.label} data reloaded`);
};

const fetchContent = async ({
  label,
  url,
}: Pick<LoadJsonFromUrlOptions<unknown>, 'label' | 'url'>) => {
  try {
    return await fetchJsonFromUrl(url);
  } catch (error) {
    logger.error(`Failed fetching ${label}\n${String(error)}`);
    trackDataReloadFailed(label, 'fetch');
    throw error;
  }
};

// Whether the first load of the URL could start from its saved copy.
const startFromSnapshot = async <T>(options: LoadJsonFromUrlOptions<T>) => {
  if (loadedUrls.has(options.url)) {
    return false;
  }

  const saved = await readSnapshot(options.url);
  if (saved === null) {
    return false;
  }

  try {
    await useContent(saved, options);
    return true;
  } catch {
    // Such as a copy of an older version. Already logged.
    return false;
  }
};

const refreshInBackground = async <T>(options: LoadJsonFromUrlOptions<T>) => {
  try {
    await useFetched(await fetchContent(options), options);
  } catch {
    // Already logged. The saved copy stays in use until the next reload.
  }
};

// Resolves to whether the data is fresh. The first load does not wait for
// Directus when there is a saved copy, so a slow Directus does not keep the
// bot offline after a restart.
const loadJsonFromUrl = async <T>(
  options: LoadJsonFromUrlOptions<T>,
): Promise<boolean> => {
  if (await startFromSnapshot(options)) {
    logger.info(`Using the saved copy of ${options.label} until it is read`);
    void refreshInBackground(options);

    return false;
  }

  let raw: string;
  try {
    raw = await fetchContent(options);
  } catch (error) {
    const saved = await readSnapshot(options.url);
    if (saved === null) {
      throw error;
    }

    logger.warn(`Using the saved copy of ${options.label}`);
    await useContent(saved, options);

    return false;
  }

  await useFetched(raw, options);

  return true;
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
