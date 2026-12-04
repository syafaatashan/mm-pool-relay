# start-relay.ps1 - pastikan Pool Relay + tunnel publik hidup.
# Idempoten: aman dipanggil tiap 10 menit oleh task terjadwal / watchdog.
param(
  [int]$Port = 20260,
  [switch]$NoClipboard
)
$ErrorActionPreference = 'Continue'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$node = 'C:\Program Files\nodejs\node.exe'
$logDir = Join-Path $here 'logs'
New-Item -ItemType Directory -Force -Path $logDir | Out-Null

function Test-Relay([int]$p) {
  try { $r = Invoke-RestMethod "http://127.0.0.1:$p/health" -TimeoutSec 5; return ($r.ok -eq $true) } catch { return $false }
}
function Test-Watchdog {
  return @(Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -like '*watchdog.mjs*' }).Count -gt 0
}
function Start-Detached([string]$exe, [string[]]$argList, [string]$outLog, [string]$errLog) {
  # PENTING: Start-Process -WindowStyle Hidden membuat console BARU -> proses
  # kebal CTRL_C dari process group pemanggil. Invoke-CimMethod mewarisi
  # process group sehingga ikut mati saat shell pemanggil berakhir (symptom: log berakhir '^C').
  try {
    $p = Start-Process -FilePath $exe -ArgumentList $argList -WindowStyle Hidden -PassThru -RedirectStandardOutput $outLog -RedirectStandardError $errLog
    return $p.Id
  } catch {
    Write-Output ('Start-Process gagal (' + $_.Exception.Message + '), fallback Invoke-CimMethod')
    $cmd = 'cmd.exe /c ""' + $exe + '" ' + ($argList -join ' ') + ' >> "' + $outLog + '" 2>> "' + $errLog + '""'
    return (Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = $cmd }).ProcessId
  }
}

# --- 1) relay ---
if (-not (Test-Relay $Port)) {
  $log = Join-Path $logDir 'relay.log'
  $errLog = Join-Path $logDir 'relay.err'
  $pid1 = Start-Detached -exe $node -argList @(('"' + (Join-Path $here 'pool-relay.mjs') + '"')) -outLog $log -errLog $errLog
  Write-Output "relay: dijalankan (pid $pid1, port $Port)"
  for ($i = 0; $i -lt 40; $i++) { Start-Sleep -Milliseconds 500; if (Test-Relay $Port) { break } }
} else {
  Write-Output "relay: sudah jalan (port $Port)"
}
if (-not (Test-Relay $Port)) { Write-Output 'relay: GAGAL start - cek logs\relay.log'; exit 1 }

# --- 2) watchdog (pemilik tunggal tunnel + self-heal) ---
if (-not (Test-Watchdog)) {
  $wlog = Join-Path $logDir 'watchdog.out'
  $werr = Join-Path $logDir 'watchdog.err'
  $pid2 = Start-Detached -exe $node -argList @(('"' + (Join-Path $here 'watchdog.mjs') + '"')) -outLog $wlog -errLog $werr
  Write-Output "watchdog: dijalankan (pid $pid2)"
  Start-Sleep -Seconds 8
} else {
  Write-Output 'watchdog: sudah jalan'
}

# --- 3) tunggu URL publik siap (tunnel dibuat oleh watchdog) ---
$urlFile = Join-Path $here 'PUBLIC-URL.txt'
$url = ''
for ($i = 0; $i -lt 30; $i++) {
  Start-Sleep -Seconds 3
  if (Test-Path $urlFile) { $u = (Get-Content $urlFile -Raw).Trim(); if ($u) { $url = $u; break } }
}
if ($url -ne '') {
  $ready = $false
  for ($i = 0; $i -lt 15; $i++) {
    try { $h = Invoke-WebRequest ($url + '/health') -UseBasicParsing -TimeoutSec 12; if ($h.StatusCode -eq 200) { $ready = $true; break } } catch { }
    if ($ready) { break }
    Start-Sleep -Seconds 6
  }
  Write-Output ''
  Write-Output 'URL publik (buka di device mana pun):'
  Write-Output ('  ' + $url)
  if ($ready) {
    $share = $url + '/?key=' + ((Get-Content (Join-Path $env:USERPROFILE '.minimax-code-rotate\api-key.txt') -Raw).Trim())
    Set-Content -Path (Join-Path $here 'share-url.txt') -Value $share -Encoding UTF8
    if (-not $NoClipboard) { try { Set-Clipboard -Value $share } catch { } }
    Write-Output 'URL siap bagikan (punya ?key=...) disalin ke clipboard.'
  } else {
    Write-Output 'PERINGATAN: URL belum bisa diakses, tunggu 1-2 menit lalu cek lagi.'
  }
} else {
  Write-Output 'URL belum tersedia (cek logs\watchdog.log)'
}
Write-Output ''
Write-Output ('cek cepat: Invoke-RestMethod "http://127.0.0.1:' + $Port + '/app-status"')
