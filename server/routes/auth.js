import { Router } from 'express';
import { authenticateUser } from '../lib/auth.js';

const router = Router();

router.post('/login', async (req, res) => {
  const { id, password } = req.body || {};
  if (!id || !password) {
    return res.status(400).json({ error: 'IDとパスワードを入力してください' });
  }

  const user = await authenticateUser(String(id).trim(), String(password));
  if (!user) {
    return res.status(401).json({ error: 'IDまたはパスワードが正しくありません' });
  }

  req.session.user = user;
  res.json({ user });
});

router.post('/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) return res.status(500).json({ error: 'ログアウトに失敗しました' });
    res.clearCookie('connect.sid');
    res.json({ ok: true });
  });
});

router.get('/me', (req, res) => {
  if (!req.session?.user) {
    return res.status(401).json({ error: '未認証' });
  }
  res.json({ user: req.session.user });
});

export default router;
