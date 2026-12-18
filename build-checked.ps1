# Run from a short project path. The Feishu CLI has trouble with spaces.
$ErrorActionPreference = 'Stop'
$stage = Join-Path ([IO.Path]::GetTempPath()) ('CoBuild-Quantity-' + [guid]::NewGuid().ToString('N'))
if ($stage -match '\s') { throw 'Use a staging directory without spaces by setting TEMP.' }
New-Item -Path (Join-Path $stage 'src') -ItemType Directory -Force | Out-Null
foreach ($name in 'package.json', 'tsconfig.json') {
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot $name) -Destination $stage
}
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'config.example.json') -Destination (Join-Path $stage 'config.json')
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'src/index.ts') -Destination (Join-Path $stage 'src')
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'src/quantity.ts') -Destination (Join-Path $stage 'src')
$lock = Join-Path $PSScriptRoot 'package-lock.json'
Push-Location -LiteralPath $stage
try {
    if (Test-Path -LiteralPath $lock) {
        Copy-Item -LiteralPath $lock -Destination $stage
        npm.cmd ci --ignore-scripts --no-fund --no-audit --prefer-offline
    } else {
        npm.cmd install --ignore-scripts --no-fund --no-audit
    }
    if ($LASTEXITCODE -ne 0) { throw 'npm install failed' }
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'test') -Destination $stage -Recurse
    npm.cmd test
    if ($LASTEXITCODE -ne 0) { throw 'Tests failed' }
    'n' | npm.cmd run pack
    if ($LASTEXITCODE -ne 0) { throw 'Feishu packaging failed' }
    node test/package.cjs
    if ($LASTEXITCODE -ne 0) { throw 'Package validation failed' }
    $packages = @(Get-ChildItem -LiteralPath 'dist/field' -Filter '*.zip' -File)
    if ($packages.Count -ne 1) { throw 'Expected one Feishu ZIP' }
    $meta = Get-Content -LiteralPath 'dist/field/private/meta.json' -Raw -Encoding utf8 | ConvertFrom-Json
    if ($meta.fields.Count -ne 1 -or $meta.fields[0].fieldType -ne 1) { throw 'Expected one text receipt' }
    $outputDir = Join-Path $PSScriptRoot 'dist'
    New-Item -ItemType Directory -Force -Path $outputDir | Out-Null
    $file = Join-Path $outputDir ('CoBuild-Quantity-v' + (Get-Content -LiteralPath package.json -Raw -Encoding utf8 | ConvertFrom-Json).version + '.zip')
    Copy-Item -LiteralPath $packages[0].FullName -Destination $file
    Get-FileHash -LiteralPath $file
} finally {
    Pop-Location
}
