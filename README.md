# 相続落語 会場視察ツール

桐ヶ谷斎場の視察チェックリストと、第41回アルスくらしき寄席の視察レポートをまとめたツールです。

**Firebase Hosting + Auth + Firestore（無料枠 Spark プラン）** で動作します。

## 初回セットアップ

### 1. Firebase コンソールで有効化

[Firebase コンソール](https://console.firebase.google.com/project/souzoku-rakugo) で以下を有効にしてください。

1. **Authentication** → ログイン方法 → **メール/パスワード** を有効化
2. **Firestore Database** → データベースを作成（本番モードでOK、後でルールをデプロイ）

### 2. Web アプリの設定をコピー

プロジェクト設定 → マイアプリ → Web アプリ の SDK 設定を [`js/firebase-config.js`](js/firebase-config.js) に貼り付けます。

```javascript
export const firebaseConfig = {
  apiKey: '...',
  authDomain: 'souzoku-rakugo.firebaseapp.com',
  projectId: 'souzoku-rakugo',
  // ...
};
```

### 3. デプロイ

```powershell
.\scripts\deploy-firebase.ps1
```

Hosting と Firestore セキュリティルールがデプロイされます。

### 4. 初回管理者の作成

Firebase コンソール → **Authentication** → ユーザーを追加

- メール: `admin@souzoku-rakugo.internal`（任意のID + `@souzoku-rakugo.internal`）
- パスワード: 社内で決めた推測しにくいもの

**ログイン画面では `@` より前の部分だけ入力**（例: ID `admin`、パスワードは上記）

初回ログイン時、Firestore にユーザーがいなければ **自動的に管理者** になります。

## ログイン

| 画面の入力 | 実際の値 |
|-----------|---------|
| ID | 例: `admin` |
| パスワード | Firebase Auth に登録したパスワード |

内部では `admin@souzoku-rakugo.internal` 形式のメールとして認証されます。

## ロール

| ロール | できること |
|--------|-----------|
| 管理者 | 全タブ閲覧、ユーザー登録、チェックリスト・マスタ編集 |
| 入力者 | チェックリスト系タブのみ、入力・会場情報・項目マスタ編集 |
| 閲覧者 | チェックリスト系タブのみ、閲覧のみ |

管理者はアプリ内の「ユーザー管理」タブから入力者・閲覧者を登録できます。

## データ保存（Firestore）

```
users/{uid}       … ロール・表示名
venues/kiriyaga   … 会場マスタ＋チェックリスト入力
```

無料枠（Spark）の目安: 読み取り 5万/日、書き込み 2万/日 → 社内数名の利用なら十分です。

## 社内運用のヒント

- パスワードは Firebase Console またはアプリの「PWリセットメール」で管理
- ユーザー削除時は Firestore プロファイル削除後、Console の Authentication からも削除
- バックアップ: JSON エクスポート / CSV エクスポート / Firestore コンソール

## ローカルプレビュー

```powershell
.\scripts\sync-firebase.ps1
npx firebase-tools emulators:start --only hosting
```

または `public/index.html` をローカルサーバーで開く（Firestore には本番/エミュレータに接続）。

## 旧 Node.js サーバー版について

`server/` ディレクトリはローカル JSON ファイル版の実装です。Firebase 版が標準です。不要であれば削除して構いません。

## 環境変数（CI）

GitHub Actions デプロイには既存の `FIREBASE_SERVICE_ACCOUNT_SOUZOKU` シークレットを使用します。
