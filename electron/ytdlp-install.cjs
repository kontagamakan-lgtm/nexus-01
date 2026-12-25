/**
 * Installation et mise à jour manuelles de yt-dlp.
 * Source officielle GitHub en HTTPS, empreinte SHA-256 vérifiée avant tout
 * remplacement du binaire. Aucun binaire embarqué, aucune mise à jour -U.
 */
'use strict';

const { ValidationError } = require('./errors.cjs');

const YTDLP_EXE_URL = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe';
const YTDLP_SUMS_URL = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/SHA2-256SUMS';
const YTDLP_RELEASE_PAGE = 'https://github.com/yt-dlp/yt-dlp/releases';
const SHA256_RE = /^[a-f0-9]{64}$/;
const MAX_SUMS_CHARS = 256 * 1024;

/** Extrait l’empreinte SHA-256 de yt-dlp.exe depuis SHA2-256SUMS officiel. */
function parseYtdlpSum(text) {
  const raw = String(text || '');
  if (!raw.trim() || raw.length > MAX_SUMS_CHARS) {
    throw new ValidationError('Liste des empreintes SHA-256 invalide ou trop volumineuse.');
  }
  for (const line of raw.split(/\r?\n/)) {
    const match = line.trim().match(/^([a-fA-F0-9]{64})\s+\*?(.+)$/);
    if (!match) continue;
    const name = match[2].trim().replace(/^\.\//, '');
    if (name === 'yt-dlp.exe') return match[1].toLowerCase();
  }
  throw new ValidationError('Empreinte SHA-256 de yt-dlp.exe introuvable dans SHA2-256SUMS.');
}

/**
 * Construit le script PowerShell d’installation ou de mise à jour.
 * L’URL et l’empreinte attendue sont des constantes validées, jamais du renderer.
 */
function buildYtdlpScript(expectedSha256) {
  const expected = String(expectedSha256 || '').trim().toLowerCase();
  if (!SHA256_RE.test(expected)) throw new ValidationError('Empreinte SHA-256 yt-dlp invalide.');
  return String.raw`$ErrorActionPreference = 'Stop'
$url = '${YTDLP_EXE_URL}'
$expected = '${expected}'
$dir = Join-Path $env:USERPROFILE 'NEXUS-01-ytdlp'
$target = Join-Path $dir 'yt-dlp.exe'
$temp = Join-Path $env:TEMP ('nexus-yt-dlp-' + [Guid]::NewGuid().ToString('N') + '.exe')
New-Item -ItemType Directory -Force -Path $dir | Out-Null
try {
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  $old = $ProgressPreference
  $ProgressPreference = 'SilentlyContinue'
  try {
    Invoke-WebRequest -Uri $url -OutFile $temp -UseBasicParsing -MaximumRedirection 5 -TimeoutSec 600
  } finally {
    $ProgressPreference = $old
  }
  if (-not (Test-Path $temp)) { throw 'Telechargement de yt-dlp.exe impossible.' }
  $hash = (Get-FileHash -Algorithm SHA256 -Path $temp).Hash.ToLowerInvariant()
  if ($hash -ne $expected) {
    Remove-Item -Force -ErrorAction SilentlyContinue $temp
    throw ('Empreinte SHA-256 differente : attendue ' + $expected + ', obtenue ' + $hash)
  }
  Move-Item -Force -Path $temp -Destination $target
} finally {
  if (Test-Path $temp) { Remove-Item -Force -ErrorAction SilentlyContinue $temp }
}
if (-not (Test-Path $target)) { throw 'yt-dlp.exe introuvable apres installation.' }
[Environment]::SetEnvironmentVariable('NEXUS_YTDLP_BIN', $target, 'User')
Write-Output ('yt-dlp installe et verifie : ' + $target + ' (SHA-256 ' + $expected + ')')
`;
}

module.exports = {
  YTDLP_EXE_URL,
  YTDLP_SUMS_URL,
  YTDLP_RELEASE_PAGE,
  SHA256_RE,
  parseYtdlpSum,
  buildYtdlpScript,
};
