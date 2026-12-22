<#
.SYNOPSIS
    Publishes the C# ANLAbel.PrintEngine sidecar as a self-contained single-file win-x64 binary
    for Tauri's externalBin packaging.

.DESCRIPTION
    Tauri expects an external binary next to tauri.conf.json named with the Rust target triple
    suffix: binaries/ANLAbel.PrintEngine-x86_64-pc-windows-msvc.exe. The build is self-contained
    so clean Windows machines need no .NET runtime prerequisite (plan D7).

.PARAMETER Configuration
    Publish configuration (default Release).

.PARAMETER Runtime
    .NET RID (default win-x64).

.PARAMETER Root
    Repository root override (used by tests / CI); defaults to the parent of this script folder.
#>
[CmdletBinding()]
param(
    [string]$Configuration = 'Release',
    [string]$Runtime = 'win-x64',
    [string]$Root
)

$ErrorActionPreference = 'Stop'
$repoRoot = if ([string]::IsNullOrWhiteSpace($Root)) { Split-Path -Parent $PSScriptRoot } else { [IO.Path]::GetFullPath($Root) }
$project = Join-Path $repoRoot 'src/ANLAbel.PrintEngine/ANLAbel.PrintEngine.csproj'
$publishDir = Join-Path $repoRoot 'src-tauri/binaries'
$targetTriple = if ($Runtime -eq 'win-x64') { 'x86_64-pc-windows-msvc' } else { throw "Unsupported sidecar runtime '$Runtime'. Expected win-x64." }
$publishedExe = Join-Path $publishDir 'ANLAbel.PrintEngine.exe'
$finalExe = Join-Path $publishDir "ANLAbel.PrintEngine-$targetTriple.exe"

if (-not (Test-Path $project)) {
    throw "PrintEngine project not found: $project"
}

New-Item -ItemType Directory -Force -Path $publishDir | Out-Null
if (Test-Path $publishedExe) { Remove-Item -Force $publishedExe }
if (Test-Path $finalExe) { Remove-Item -Force $finalExe }

& dotnet publish $project `
    -c $Configuration `
    -r $Runtime `
    --self-contained true `
    -p:PublishSingleFile=true `
    -p:IncludeNativeLibrariesForSelfExtract=true `
    -p:DebugType=none `
    -p:DebugSymbols=false `
    -o $publishDir

if ($LASTEXITCODE -ne 0) {
    throw "dotnet publish failed with exit code $LASTEXITCODE"
}

if (-not (Test-Path $publishedExe)) {
    throw "Published sidecar executable was not produced: $publishedExe"
}

Move-Item -Force $publishedExe $finalExe

$sizeMb = [Math]::Round((Get-Item $finalExe).Length / 1MB, 2)
Write-Host "Published sidecar: $finalExe ($sizeMb MB)"
