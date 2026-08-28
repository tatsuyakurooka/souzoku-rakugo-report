import express from 'express';
import session from 'express-session';
import path from 'path';
import { fileURLToPath } from 'url';
import authRoutes from './routes/auth.js';
import userRoutes from './routes/users.js';
import venueRoutes from './routes/venues.js';
import { initializeData } from './lib/migrate.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PORT = process.env.PORT || 3000;

const app = express();

app.use(express.json({ limit: '2mb' }));
app.use(session({
  secret: process.env.SESSION_SECRET || 'souzoku-rakugo-dev-secret-change-in-production',
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 24 * 60 * 60 * 1000,
  },
}));

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/venues', venueRoutes);

app.use('/image', express.static(path.join(ROOT, 'image')));
app.use('/js', express.static(path.join(ROOT, 'js')));
app.get('/favicon.svg', (_req, res) => {
  res.sendFile(path.join(ROOT, 'image', 'favicon.svg'));
});

const htmlFile = path.join(ROOT, '相続落語_会場視察チェックリスト.html');
app.get('/', (_req, res) => {
  res.sendFile(htmlFile);
});

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: 'サーバーエラーが発生しました' });
});

const adminSeed = await initializeData();
if (adminSeed) {
  console.log('========================================');
  console.log('初回起動: 管理者アカウントを作成しました');
  console.log(`  ID: ${adminSeed.id}`);
  console.log(`  初期パスワード: ${adminSeed.password}`);
  console.log('  ログイン後にパスワードを変更してください');
  console.log('========================================');
}

app.listen(PORT, () => {
  console.log(`相続落語 会場視察ツール: http://localhost:${PORT}`);
});
