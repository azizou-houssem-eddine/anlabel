<#
.SYNOPSIS
    End-to-end release build script for ANLAbel v2.0.0 (Tauri v2 + C# Sidecar).
#>
[CmdletBinding()]
param(
    [string]$Version = '2.0.0'
)

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
Push-Location $repoRoot

try {
    Write-Host "1/5 Publishing C# ANLAbel.PrintEngine sidecar..."
    & "$PSScriptRoot\Build-Sidecar.ps1" -Configuration Release -Runtime win-x64

    Write-Host "2/5 Building & testing frontend..."
    npm --prefix frontend run build
    if ($LASTEXITCODE -ne 0) { throw "Frontend build failed" }
    npm --prefix frontend run test
    if ($LASTEXITCODE -ne 0) { throw "Frontend tests failed" }

    Write-Host "3/5 Running Rust bridge tests..."
    cargo test --manifest-path src-tauri/Cargo.toml
    if ($LASTEXITCODE -ne 0) { throw "Cargo tests failed" }

    Write-Host "4/5 Running real sidecar use-case tests..."
    node scripts/Test-SidecarUseCases.mjs
    if ($LASTEXITCODE -ne 0) { throw "Sidecar use-case tests failed" }

    Write-Host "5/5 Building Tauri NSIS & MSI installers..."
    & "$repoRoot\frontend\node_modules\.bin\tauri.cmd" build
    if ($LASTEXITCODE -ne 0) { throw "Tauri build failed" }

    $outDir = Join-Path $repoRoot "releases\ANLAbel-v$Version"
    New-Item -ItemType Directory -Force -Path $outDir | Out-Null

    $bundles = @(
        Get-ChildItem -Path (Join-Path $repoRoot "src-tauri\target\release\bundle\nsis") -Filter "*.exe" -ErrorAction SilentlyContinue
        Get-ChildItem -Path (Join-Path $repoRoot "src-tauri\target\release\bundle\msi") -Filter "*.msi" -ErrorAction SilentlyContinue
    )
    foreach ($b in $bundles) {
        Copy-Item -Force $b.FullName $outDir
        $hash = (Get-FileHash $b.FullName -Algorithm SHA256).Hash
        Add-Content -Path (Join-Path $outDir "SHA256SUMS.txt") -Value "$hash  $($b.Name)"
    }

    Write-Host "Release artifacts collected in: $outDir"
} finally {
    Pop-Location
}
