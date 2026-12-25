<#
    enable-replicaset-27017.ps1

    Converts the EXISTING local MongoDB Windows service (port 27017) into a
    SINGLE-NODE replica set named "rs0". This is required because the HRMS leave
    engine uses multi-document transactions, and MongoDB only allows transactions
    on a replica set.

    This change is DATA-SAFE and REVERSIBLE:
      - it does NOT delete or move any data (dbPath is unchanged);
      - it only adds a `replication.replSetName` line to mongod.cfg and restarts
        the service, then runs the one-time rs.initiate();
      - the original mongod.cfg is backed up next to it before any edit.

    A single-node replica set still behaves like a standalone for ordinary reads
    and writes, so your other apps that connect to mongodb://localhost:27017 keep
    working unchanged.

    HOW TO RUN:
      1. Right-click Windows PowerShell  ->  "Run as administrator".
      2. cd "C:\Users\ASUS\Desktop\HRMS"
      3. powershell -ExecutionPolicy Bypass -File .\scripts\enable-replicaset-27017.ps1

    TO REVERT later (admin PowerShell):
      Copy-Item "<the .hrms-bak file printed below>" "<mongod.cfg>" -Force
      Restart-Service MongoDB
#>

$ErrorActionPreference = 'Stop'

function Write-Step($m) { Write-Host "[enable-rs] $m" -ForegroundColor Cyan }
function Write-Ok($m)   { Write-Host "[enable-rs] $m" -ForegroundColor Green }
function Write-Err($m)  { Write-Host "[enable-rs] $m" -ForegroundColor Red }

# --- 1. Must be elevated ------------------------------------------------------
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
    Write-Err "This script must be run as Administrator."
    Write-Err "Right-click PowerShell -> 'Run as administrator', then run it again."
    exit 1
}

# --- 2. Locate the MongoDB service and its config -----------------------------
$svc = Get-Service -Name 'MongoDB' -ErrorAction SilentlyContinue
if (-not $svc) {
    Write-Err "No Windows service named 'MongoDB' found. Is MongoDB installed as a service?"
    exit 1
}

$cfg = $null
foreach ($p in (Get-ChildItem 'C:\Program Files\MongoDB\Server' -Directory -ErrorAction SilentlyContinue | Sort-Object Name -Descending)) {
    $candidate = Join-Path $p.FullName 'bin\mongod.cfg'
    if (Test-Path $candidate) { $cfg = $candidate; break }
}
if (-not $cfg) {
    Write-Err "Could not find mongod.cfg under C:\Program Files\MongoDB\Server\*\bin."
    exit 1
}
Write-Step "Using config: $cfg"

# --- 3. Back up the config ----------------------------------------------------
$stamp  = Get-Date -Format 'yyyyMMdd-HHmmss'
$backup = "$cfg.hrms-bak-$stamp"
Copy-Item $cfg $backup -Force
Write-Ok "Backed up original config to: $backup"

# --- 4. Add replication.replSetName (idempotent) ------------------------------
$content = Get-Content $cfg -Raw
if ($content -match '(?m)^\s*replSetName\s*:') {
    Write-Ok "replication.replSetName is already configured. Leaving config as-is."
} else {
    $block = "replication:`n  replSetName: rs0"
    if ($content -match '(?m)^\s*#\s*replication:\s*$') {
        $content = [regex]::Replace($content, '(?m)^\s*#\s*replication:\s*$', $block)
    } else {
        if (-not $content.EndsWith("`n")) { $content += "`n" }
        $content += "`n$block`n"
    }
    # Write UTF-8 WITHOUT BOM so the YAML parser is happy.
    [System.IO.File]::WriteAllText($cfg, $content, (New-Object System.Text.UTF8Encoding($false)))
    Write-Ok "Enabled replication (replSetName: rs0) in mongod.cfg."
}

# --- 5. Restart the service; roll back the config if it fails to start --------
Write-Step "Restarting the MongoDB service..."
try {
    Restart-Service -Name $svc.Name -Force
    Start-Sleep -Seconds 2
    (Get-Service -Name $svc.Name).WaitForStatus('Running', '00:00:30')
    Write-Ok "MongoDB service is running."
} catch {
    Write-Err "Service failed to restart. Restoring the original config..."
    Copy-Item $backup $cfg -Force
    try { Restart-Service -Name $svc.Name -Force } catch {}
    Write-Err "Original config restored. No changes remain in effect."
    Write-Err "Error was: $($_.Exception.Message)"
    exit 1
}

# --- 6. Initiate the single-node replica set (one-time) -----------------------
Write-Step "Initiating the single-node replica set (rs0) on 127.0.0.1:27017..."
$root = Split-Path $PSScriptRoot -Parent
Push-Location $root
try {
    & node (Join-Path $PSScriptRoot 'rs-initiate.mjs') '127.0.0.1:27017' 'rs0'
    if ($LASTEXITCODE -ne 0) { throw "rs-initiate.mjs exited with code $LASTEXITCODE" }
} catch {
    Write-Err "Replica set initiate step failed: $($_.Exception.Message)"
    Write-Err "The service is running with replication enabled; you can retry with:"
    Write-Err "    node scripts\rs-initiate.mjs 127.0.0.1:27017 rs0"
    Pop-Location
    exit 1
}
Pop-Location

Write-Ok "Done! MongoDB on 127.0.0.1:27017 is now a single-node replica set (rs0)."
Write-Ok "Transactions are enabled. You can now run:  npm run seed   then   npm run dev"
