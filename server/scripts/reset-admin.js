import bcrypt from 'bcryptjs';
import { readUsers, writeUsers } from '../lib/storage.js';

const password = process.argv[2];
if (!password) {
  console.error('Usage: node scripts/reset-admin.js <new-password>');
  process.exit(1);
}

const data = await readUsers();
const admin = data.users.find((u) => u.id === 'admin');
if (!admin) {
  console.error('admin user not found');
  process.exit(1);
}

admin.passwordHash = await bcrypt.hash(password, 10);
await writeUsers(data);
console.log('admin password updated');
