# 同期 → Firebase Hosting デプロイ（落語レポート専用プロジェクト）
$ErrorActionPreference = "Stop"

$Root = Split-Path $PSScriptRoot -Parent
& (Join-Path $PSScriptRoot "sync-firebase.ps1")

Push-Location $Root
try {
  npx firebase-tools deploy --only hosting,firestore:rules
  Write-Host ""
  Write-Host "デプロイ完了。Firebase コンソールで Hosting URL を確認してください。"
} finally {
  Pop-Location
}
