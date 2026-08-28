import bcrypt from 'bcryptjs';
import { readUsers } from './storage.js';

export const ROLES = ['admin', 'inputter', 'viewer'];

export function requireAuth(req, res, next) {
  if (!req.session?.user) {
    return res.status(401).json({ error: '認証が必要です' });
  }
  next();
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.session?.user) {
      return res.status(401).json({ error: '認証が必要です' });
    }
    if (!roles.includes(req.session.user.role)) {
      return res.status(403).json({ error: '権限がありません' });
    }
    next();
  };
}

export function canEdit(role) {
  return role === 'admin' || role === 'inputter';
}

export async function authenticateUser(id, password) {
  const data = await readUsers();
  const user = data.users.find((u) => u.id === id);
  if (!user) return null;
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) return null;
  return {
    id: user.id,
    role: user.role,
    displayName: user.displayName || user.id,
  };
}

export async function hashPassword(password) {
  return bcrypt.hash(password, 10);
}
