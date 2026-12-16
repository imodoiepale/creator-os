# One-time Windows install of the Kinetic Lyric Video engine into %USERPROFILE%\.lyricstudio\venv
# (the Windows twin of setup.sh). Needs Python 3.12:  winget install Python.Python.3.12 --scope user
$ErrorActionPreference = 'Stop'
$Here = Split-Path -Parent $MyInvocation.MyCommand.Path
$HomeDir = Join-Path $env:USERPROFILE '.lyricstudio'
New-Item -ItemType Directory -Force (Join-Path $HomeDir 'cache') | Out-Null

$Py = Join-Path $env:LOCALAPPDATA 'Programs\Python\Python312\python.exe'
if (-not (Test-Path $Py)) { throw "Python 3.12 not found at $Py" }
$Venv = Join-Path $HomeDir 'venv'
if (-not (Test-Path (Join-Path $Venv 'Scripts\python.exe'))) { & $Py -m venv $Venv }
$VPy = Join-Path $Venv 'Scripts\python.exe'
& $VPy -m pip install -U pip
# torch/torchaudio 2.8 CPU: torchaudio 2.9 removed the save backend demucs relies on
& $VPy -m pip install "torch==2.8.*" "torchaudio==2.8.*" --index-url https://download.pytorch.org/whl/cpu
& $VPy -m pip install -r (Join-Path $Here 'requirements.txt') yt-dlp

# optional Intel GPU (Arc / Xe) venv: demucs stem separation ~1.8x faster than CPU on an Arc 140T.
# align.py uses it automatically when present (LVS_DEMUCS_DEVICE=cpu turns it off).
$HasIntelGpu = Get-CimInstance Win32_VideoController | Where-Object { $_.Name -match 'Intel.*(Arc|Xe)' }
if ($HasIntelGpu) {
    $XVenv = Join-Path $HomeDir 'venv-xpu'
    if (-not (Test-Path (Join-Path $XVenv 'Scripts\python.exe'))) { & $Py -m venv $XVenv }
    $XPy = Join-Path $XVenv 'Scripts\python.exe'
    & $XPy -m pip install -U pip
    & $XPy -m pip install "torch==2.8.*" "torchaudio==2.8.*" --index-url https://download.pytorch.org/whl/xpu
    & $XPy -m pip install -r (Join-Path $Here 'requirements.txt')
    & $XPy -c "import torch; print('xpu available:', torch.xpu.is_available())"
}

# an `lvs` launcher so the engine runs from anywhere
$Launcher = Join-Path $HomeDir 'lvs.cmd'
@"
@echo off
set PYTHONPATH=$Here\engine
set PYTHONUTF8=1
"$VPy" -m lvs %*
"@ | Set-Content -Encoding ascii $Launcher
Write-Host "ready: $Launcher"
