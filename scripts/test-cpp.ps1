$ErrorActionPreference = 'Stop'

$Gpp = 'C:\msys64\ucrt64\bin\g++.exe'
if (-not (Test-Path $Gpp)) {
    throw "Khong tim thay g++ tai $Gpp"
}

$BuildDir = Join-Path $PSScriptRoot '..\build'
if (-not (Test-Path $BuildDir)) {
    New-Item -ItemType Directory -Path $BuildDir | Out-Null
}

$OutExe = Join-Path $BuildDir 'test_core.exe'
$Root = Resolve-Path (Join-Path $PSScriptRoot '..')

$Sources = @(
    "$Root\cpp\parser.cpp",
    "$Root\cpp\graph.cpp",
    "$Root\cpp\stats.cpp",
    "$Root\cpp\cycle_dfs.cpp",
    "$Root\cpp\max_flow.cpp",
    "$Root\cpp\tests\test_core.cpp"
)

Write-Host "[test-cpp] Dang bien dich C++17 bang g++..." -ForegroundColor Cyan
& $Gpp -std=c++17 -O2 -Wall -Wextra -I "$Root\cpp" @Sources -o $OutExe
if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
}

Write-Host "[test-cpp] Dang chay unit test C++ native..." -ForegroundColor Cyan
& $OutExe
exit $LASTEXITCODE
