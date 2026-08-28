// Firebase コンソール → プロジェクト設定 → マイアプリ → SDK の設定 から値をコピーしてください
// https://console.firebase.google.com/project/souzoku-rakugo/settings/general

export const firebaseConfig = {
  apiKey: 'YOUR_API_KEY',
  authDomain: 'souzoku-rakugo.firebaseapp.com',
  projectId: 'souzoku-rakugo',
  storageBucket: 'souzoku-rakugo.firebasestorage.app',
  messagingSenderId: 'YOUR_SENDER_ID',
  appId: 'YOUR_APP_ID',
};

// ログインIDをメール形式に変換する内部ドメイン（実在不要）
export const AUTH_EMAIL_DOMAIN = 'souzoku-rakugo.internal';

export function loginIdToEmail(loginId) {
  return `${String(loginId).trim().toLowerCase()}@${AUTH_EMAIL_DOMAIN}`;
}

export function emailToLoginId(email) {
  return String(email || '').split('@')[0];
}
