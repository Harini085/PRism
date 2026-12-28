$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
function Check-Exit { if ($LASTEXITCODE -ne 0) { throw "Command failed ($LASTEXITCODE)." } }

Write-Host "Setting up PR Sentinel..."
node --version; Check-Exit
npm.cmd --version; Check-Exit
$PythonVersion = $null
foreach($candidate in @("-3.11","-3.12")) {
    & py $candidate --version 2>$null
    if ($LASTEXITCODE -eq 0) { $PythonVersion = $candidate; break }
}
if (-not $PythonVersion) { throw "Install Python 3.11 or 3.12 and the Windows Python launcher." }

foreach ($folder in @("client","server","analyzer")) {
    $envPath = Join-Path $Root "$folder/.env"
    if (-not (Test-Path $envPath)) {
        Copy-Item (Join-Path $Root "$folder/.env.example") $envPath
    }
}
# Use a fresh matching shared key when both files still contain the example value.
$serverEnv = Join-Path $Root "server/.env"
$analyzerEnv = Join-Path $Root "analyzer/.env"
$s = Get-Content $serverEnv -Raw
$a = Get-Content $analyzerEnv -Raw
if ($s.Contains("ANALYZER_API_KEY=change-this-local-shared-key") -and $a.Contains("ANALYZER_API_KEY=change-this-local-shared-key")) {
    $key = [guid]::NewGuid().ToString("N") + [guid]::NewGuid().ToString("N")
    [IO.File]::WriteAllText($serverEnv,$s.Replace("change-this-local-shared-key",$key))
    [IO.File]::WriteAllText($analyzerEnv,$a.Replace("change-this-local-shared-key",$key))
}
try {
    Set-Location (Join-Path $Root "client")
    npm.cmd ci; Check-Exit
    Set-Location (Join-Path $Root "server")
    npm.cmd ci; Check-Exit
    Set-Location (Join-Path $Root "analyzer")
    if (-not (Test-Path ".venv/Scripts/python.exe")) { & py $PythonVersion -m venv .venv; Check-Exit }
    & ".venv/Scripts/python.exe" -m pip install -r requirements.txt; Check-Exit
    Write-Host "Setup complete. Run scripts/start.ps1."
} finally { Set-Location $Root }

