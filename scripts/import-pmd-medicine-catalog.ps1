param(
  [Parameter(Mandatory = $true)]
  [string]$CsvPath
)
$ErrorActionPreference = 'Stop'
$scriptDirectory = Split-Path -Parent $MyInvocation.MyCommand.Path
$projectRoot = Split-Path -Parent $scriptDirectory
$resolvedCsv = (Resolve-Path -LiteralPath $CsvPath).Path
Push-Location $projectRoot
try {
  $sqlPath = Join-Path $projectRoot 'medicine-catalog-import.generated.sql'
  Write-Host "PMD CSV: $resolvedCsv"
  & node (Join-Path $scriptDirectory 'build-medicine-catalog-sql.mjs') $resolvedCsv $sqlPath
  if ($LASTEXITCODE -ne 0) { throw 'CSV-ээс D1 SQL үүсгэх үед алдаа гарлаа.' }
  & npx wrangler d1 execute gobimed-db --remote "--file=$sqlPath"
  if ($LASTEXITCODE -ne 0) { throw 'Эмийн жагсаалтыг D1-д импортлох үед алдаа гарлаа.' }
  Write-Host 'Эмийн лавлах D1 санд амжилттай импортлогдлоо.' -ForegroundColor Green
}
finally {
  Pop-Location
}
