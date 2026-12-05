. (Join-Path $PSScriptRoot 'campusjob-local.ps1')
$initialPreference = $ErrorActionPreference
$fixture = Join-Path $PSScriptRoot 'test-fixtures/native-process.cjs'
$output = Invoke-CampusJob node @($fixture, '0') 2>&1
if (($output | Out-String) -notmatch 'native progress') { throw 'Expected captured native stderr.' }
if ($ErrorActionPreference -ne $initialPreference) { throw 'Error preference was not restored.' }
$nonzeroFailed = $false
try { Invoke-CampusJob node @($fixture, '7') 2>&1 | Out-Null }
catch { $nonzeroFailed = $_.Exception.Message -match 'exit 7' }
if (!$nonzeroFailed) { throw 'Nonzero native exit must fail verification.' }
$missingFailed = $false
try { Invoke-CampusJob 'campusjob-command-that-does-not-exist' @() 2>&1 | Out-Null }
catch { $missingFailed = $true }
if (!$missingFailed) { throw 'Missing commands must fail verification.' }
Write-Output 'PASS: captured stderr with exit 0, nonzero exit, missing command, restored error preference.'
