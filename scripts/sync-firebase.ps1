# HTML・画像 → public/ に同期（Firebase Hosting 用）
$ErrorActionPreference = "Stop"

$Root = Split-Path $PSScriptRoot -Parent
$Public = Join-Path $Root "public"
$ImageDir = Join-Path $Public "image"

New-Item -ItemType Directory -Force -Path $ImageDir | Out-Null

# ルート直下のチェックリスト HTML（public 以外）
$htmlFile = Get-ChildItem -Path $Root -File -Filter "*.html" |
  Where-Object { $_.DirectoryName -eq $Root } |
  Select-Object -First 1

if (-not $htmlFile) {
  throw "HTML file not found in $Root"
}

Copy-Item $htmlFile.FullName (Join-Path $Public "index.html") -Force
Copy-Item (Join-Path $Root "image\*") $ImageDir -Force

$JsDir = Join-Path $Public "js"
New-Item -ItemType Directory -Force -Path $JsDir | Out-Null
Copy-Item (Join-Path $Root "js\*") $JsDir -Force

$favicon = Join-Path $Root "image\favicon.svg"
if (Test-Path $favicon) {
  Copy-Item $favicon (Join-Path $Public "favicon.svg") -Force
}

Write-Host "Synced: $($htmlFile.Name) -> public/index.html"
