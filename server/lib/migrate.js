import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { ensureDataDirs, readUsers, writeUsers, readVenue, writeVenue } from './storage.js';
import { extractDataFromHtml } from './extract-data.js';

const DEFAULT_VENUE_ID = 'kiriyaga';

export async function initializeData() {
  await ensureDataDirs();
  await seedUsers();
  await seedVenue();
}

async function seedUsers() {
  const existing = await readUsers();
  if (existing.users && existing.users.length > 0) return null;

  const initialPassword = crypto.randomBytes(4).toString('hex');
  const passwordHash = await bcrypt.hash(initialPassword, 10);
  await writeUsers({
    users: [
      {
        id: 'admin',
        passwordHash,
        role: 'admin',
        displayName: '管理者',
        createdAt: new Date().toISOString(),
      },
    ],
  });

  return { id: 'admin', password: initialPassword };
}

async function seedVenue() {
  const existing = await readVenue(DEFAULT_VENUE_ID);
  if (existing) return;

  const master = await extractDataFromHtml();
  await writeVenue(DEFAULT_VENUE_ID, {
    id: DEFAULT_VENUE_ID,
    name: '桐ヶ谷斎場',
    master,
    state: {
      meta: {
        inspector: '',
        inspectDate: '2026-09-07',
        globalMemo: '',
      },
      items: {},
    },
    updatedAt: new Date().toISOString(),
    updatedBy: 'system',
  });
}
