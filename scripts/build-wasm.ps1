$ErrorActionPreference = 'Stop'

$EmsdkEnv = 'C:\emsdk\emsdk_env.bat'
if (-not (Test-Path $EmsdkEnv)) {
    throw "Khong tim thay Emscripten SDK tai C:\emsdk. Hay cai dat emsdk truoc."
}

$Root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$OutDir = Join-Path $Root 'src\wasm'
if (-not (Test-Path $OutDir)) {
    New-Item -ItemType Directory -Path $OutDir | Out-Null
}

Write-Host "[build-wasm] Dang bien dich C++17 -> WebAssembly bang Emscripten..." -ForegroundColor Cyan

$CmdLine = "call `"$EmsdkEnv`" >nul 2>&1 && em++ -std=c++17 -O2 --bind " +
    "`"$Root\cpp\parser.cpp`" `"$Root\cpp\graph.cpp`" `"$Root\cpp\stats.cpp`" " +
    "`"$Root\cpp\cycle_dfs.cpp`" `"$Root\cpp\max_flow.cpp`" `"$Root\cpp\wasm_bridge.cpp`" " +
    "-I `"$Root\cpp`" " +
    "-s MODULARIZE=1 " +
    "-s EXPORT_ES6=1 " +
    "-s ENVIRONMENT=web,node " +
    "-s ALLOW_MEMORY_GROWTH=1 " +
    "-s EXPORT_NAME=createAlgoModule " +
    "-o `"$OutDir\algo.js`""

cmd /c $CmdLine
if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
}

Get-Item "$OutDir\algo.js", "$OutDir\algo.wasm" | Select-Object Name, Length
Write-Host "[build-wasm] Hoan thanh build src/wasm/algo.js va src/wasm/algo.wasm." -ForegroundColor Green
