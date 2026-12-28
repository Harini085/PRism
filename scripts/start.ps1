$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
foreach($folder in @("client","server","analyzer")) {
    if (-not (Test-Path (Join-Path $Root "$folder/.env"))) {
        throw "Missing $folder/.env. Run scripts/setup.ps1."
    }
}
$analyzer = Join-Path $Root "analyzer"
$server = Join-Path $Root "server"
$client = Join-Path $Root "client"
Start-Process powershell.exe -WorkingDirectory $analyzer -ArgumentList '-NoExit','-Command','& ".venv/Scripts/python.exe" -m uvicorn main:app --host 127.0.0.1 --port 8000'
Start-Process powershell.exe -WorkingDirectory $server -ArgumentList '-NoExit','-Command','npm.cmd start'
Start-Process powershell.exe -WorkingDirectory $client -ArgumentList '-NoExit','-Command','npm.cmd run dev'
Write-Host "Wait for all three services to start, then open http://localhost:5173"
