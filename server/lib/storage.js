import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = path.resolve(__dirname, '../../data');
export const USERS_FILE = path.join(DATA_DIR, 'users.json');
export const VENUES_DIR = path.join(DATA_DIR, 'venues');

const locks = new Map();

async function withLock(key, fn) {
  while (locks.has(key)) {
    await locks.get(key);
  }
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  locks.set(key, gate);
  try {
    return await fn();
  } finally {
    locks.delete(key);
    release();
  }
}

export async function ensureDataDirs() {
  await fs.mkdir(VENUES_DIR, { recursive: true });
}

export async function readJson(filePath, { fallbackOnMissing = false, fallback = null } = {}) {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    if (err.code === 'ENOENT' && fallbackOnMissing) return fallback;
    throw err;
  }
}

export async function writeJson(filePath, data) {
  const dir = path.dirname(filePath);
  await fs.mkdir(dir, { recursive: true });
  const tmp = filePath + '.tmp';
  await fs.writeFile(tmp, JSON.stringify(data, null, 2), 'utf8');
  await fs.rename(tmp, filePath);
}

export async function readUsers() {
  return withLock('users', () => readJson(USERS_FILE, { fallbackOnMissing: true, fallback: { users: [] } }));
}

export async function writeUsers(data) {
  return withLock('users', () => writeJson(USERS_FILE, data));
}

export async function readVenue(venueId) {
  const filePath = path.join(VENUES_DIR, `${venueId}.json`);
  return withLock(`venue:${venueId}`, () => readJson(filePath, { fallbackOnMissing: true, fallback: null }));
}

export async function writeVenue(venueId, data) {
  const filePath = path.join(VENUES_DIR, `${venueId}.json`);
  return withLock(`venue:${venueId}`, () => writeJson(filePath, data));
}

export async function listVenues() {
  await ensureDataDirs();
  const files = await fs.readdir(VENUES_DIR);
  const venues = [];
  for (const file of files.filter((f) => f.endsWith('.json'))) {
    const venue = await readVenue(path.basename(file, '.json'));
    if (venue) {
      venues.push({
        id: venue.id,
        name: venue.name,
        updatedAt: venue.updatedAt,
        updatedBy: venue.updatedBy,
      });
    }
  }
  return venues;
}
