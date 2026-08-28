import { Router } from 'express';
import { requireAuth, requireRole, hashPassword, ROLES } from '../lib/auth.js';
import { readUsers, writeUsers } from '../lib/storage.js';

const router = Router();

router.get('/', requireAuth, requireRole('admin'), async (_req, res) => {
  const data = await readUsers();
  res.json({
    users: data.users.map(({ id, role, displayName, createdAt }) => ({
      id,
      role,
      displayName,
      createdAt,
    })),
  });
});

router.post('/', requireAuth, requireRole('admin'), async (req, res) => {
  const { id, password, role, displayName } = req.body || {};
  if (!id || !password || !role) {
    return res.status(400).json({ error: 'ID・パスワード・ロールは必須です' });
  }
  if (!ROLES.includes(role)) {
    return res.status(400).json({ error: '無効なロールです' });
  }

  const data = await readUsers();
  if (data.users.some((u) => u.id === id)) {
    return res.status(409).json({ error: 'このIDは既に登録されています' });
  }

  const user = {
    id: String(id).trim(),
    passwordHash: await hashPassword(String(password)),
    role,
    displayName: displayName || id,
    createdAt: new Date().toISOString(),
  };
  data.users.push(user);
  await writeUsers(data);
  res.status(201).json({ id: user.id, role: user.role, displayName: user.displayName });
});

router.put('/:id', requireAuth, requireRole('admin'), async (req, res) => {
  const { id } = req.params;
  const { password, role, displayName } = req.body || {};
  const data = await readUsers();
  const user = data.users.find((u) => u.id === id);
  if (!user) return res.status(404).json({ error: 'ユーザーが見つかりません' });

  if (role) {
    if (!ROLES.includes(role)) return res.status(400).json({ error: '無効なロールです' });
    user.role = role;
  }
  if (displayName !== undefined) user.displayName = displayName;
  if (password) user.passwordHash = await hashPassword(String(password));

  await writeUsers(data);
  res.json({ id: user.id, role: user.role, displayName: user.displayName });
});

router.delete('/:id', requireAuth, requireRole('admin'), async (req, res) => {
  const { id } = req.params;
  if (id === req.session.user.id) {
    return res.status(400).json({ error: '自分自身は削除できません' });
  }

  const data = await readUsers();
  const before = data.users.length;
  data.users = data.users.filter((u) => u.id !== id);
  if (data.users.length === before) {
    return res.status(404).json({ error: 'ユーザーが見つかりません' });
  }

  await writeUsers(data);
  res.json({ ok: true });
});

export default router;
