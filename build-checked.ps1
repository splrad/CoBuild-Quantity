# Run the Feishu CLI from a short, isolated path, even if the source path contains spaces.
$ErrorActionPreference = 'Stop'
$tempRoot = (Resolve-Path -LiteralPath ([IO.Path]::GetTempPath())).ProviderPath.TrimEnd('\', '/')
$leaf = 'CoBuild-Quantity-' + [guid]::NewGuid().ToString('N')
$stage = Join-Path $tempRoot $leaf
if ($stage -match '\s') { throw 'Use a staging directory without spaces by setting TEMP.' }
$entered = $false
New-Item -Path $stage -ItemType Directory | Out-Null
try {
    New-Item -Path (Join-Path $stage 'src') -ItemType Directory | Out-Null
    foreach ($name in 'package.json', 'tsconfig.json') {
        Copy-Item -LiteralPath (Join-Path $PSScriptRoot $name) -Destination $stage
    }
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'config.example.json') -Destination (Join-Path $stage 'config.json')
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'src/index.ts') -Destination (Join-Path $stage 'src')
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'src/quantity.ts') -Destination (Join-Path $stage 'src')
    $lock = Join-Path $PSScriptRoot 'package-lock.json'
    Push-Location -LiteralPath $stage
    $entered = $true
    if (Test-Path -LiteralPath $lock) {
        Copy-Item -LiteralPath $lock -Destination $stage
        npm.cmd ci --ignore-scripts --no-fund --no-audit --prefer-offline
    } else {
        npm.cmd install --ignore-scripts --no-fund --no-audit
    }
    if ($LASTEXITCODE -ne 0) { throw 'npm install failed' }
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'test') -Destination $stage -Recurse
    New-Item -ItemType Directory -Path (Join-Path $stage 'formula') | Out-Null
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'formula/effective-quantity.json') -Destination (Join-Path $stage 'formula')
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
    if ($entered) { Pop-Location }
    if (Test-Path -LiteralPath $stage) {
        $item = Get-Item -LiteralPath $stage -Force
        $resolved = (Resolve-Path -LiteralPath $stage).ProviderPath
        if ($item.PSIsContainer -and $item.Parent.FullName -eq $tempRoot -and
            $item.Name -eq $leaf -and $resolved -eq $stage -and
            !($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
            Remove-Item -LiteralPath $resolved -Recurse -Force
        } else {
            Write-Warning 'Staging directory changed. Cleanup skipped.'
        }
    }
}
