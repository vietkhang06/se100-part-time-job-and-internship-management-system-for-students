$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)

function Invoke-CampusJob([string]$Program, [string[]]$Arguments) {
    $command = Get-Command $Program -ErrorAction Stop
    $previousPreference = $ErrorActionPreference
    try {
        # Native progress on stderr is not a failure when collecting verification logs.
        $ErrorActionPreference = 'Continue'
        & $command @Arguments
        $commandExit = $LASTEXITCODE
    } finally { $ErrorActionPreference = $previousPreference }
    if ($commandExit -ne 0) { throw "$Program failed (exit $commandExit)." }
}

function Set-CampusJobEnvironment {
    if (!(Test-Path -LiteralPath '.env')) { throw 'Create the root .env from .env.example first.' }
    # Use the installed dotenv parser, including quoted values and comments.
    $readEnv = "const fs=require('fs');const r=require('module').createRequire(require.resolve('dotenv-cli/package.json'));process.stdout.write(JSON.stringify(r('dotenv').parse(fs.readFileSync('.env'))));"
    $json = & node -e $readEnv
    if ($LASTEXITCODE -ne 0) { throw 'Could not read the root .env.' }
    ($json | ConvertFrom-Json).PSObject.Properties | ForEach-Object { Set-Item -LiteralPath "Env:$($_.Name)" -Value $_.Value }
    $target = [Uri]$env:DATABASE_URL
    if ($target.Host -notin @('localhost', '127.0.0.1') -or $target.AbsolutePath -ne '/campusjob') {
        throw 'Local commands require the official local campusjob database.'
    }
}

function Set-CampusJobTestEnvironment {
    param([ValidatePattern('^campusjob_m04(?:_[a-z0-9]+)*_test$')][string]$DatabaseName = 'campusjob_m04_test')
    Set-CampusJobEnvironment
    $configPath = Join-Path $env:LOCALAPPDATA 'CampusJob/acceptance-local.json'
    if (!(Test-Path -LiteralPath $configPath)) {
        New-Item -ItemType Directory -Force -Path (Split-Path -Parent $configPath) | Out-Null
        @{ dbPassword = [Guid]::NewGuid().ToString('N'); jwtSecret = [Guid]::NewGuid().ToString('N'); fixturePassword = ('CampusJob-' + [Guid]::NewGuid().ToString('N')) } |
            ConvertTo-Json | Set-Content -LiteralPath $configPath -Encoding utf8
    }
    $script:CampusJobTestConfig = Get-Content -LiteralPath $configPath -Raw | ConvertFrom-Json
    $target = [UriBuilder]$env:DATABASE_URL
    $target.UserName = 'campusjob_test'
    $target.Password = [Uri]::EscapeDataString($script:CampusJobTestConfig.dbPassword)
    $target.Path = '/' + $DatabaseName
    $target.Query = 'schema=public'
    $env:M04_TEST_DATABASE_URL = $target.Uri.AbsoluteUri
    $env:DATABASE_URL = $env:M04_TEST_DATABASE_URL
    $env:SCRATCH_DATABASE_URL = $env:M04_TEST_DATABASE_URL
    $env:REQUIRE_SCRATCH_DATABASE = 'true'
    $env:NODE_ENV = 'test'
    $env:JWT_ACCESS_SECRET = $script:CampusJobTestConfig.jwtSecret
    $env:UAT_LOGIN_PASSWORD = $script:CampusJobTestConfig.fixturePassword
    $env:VIEW_HASH_SALT = $script:CampusJobTestConfig.jwtSecret
    $env:LOCAL_STORAGE_PATH = Join-Path $env:LOCALAPPDATA 'CampusJob/acceptance-uploads'
}

function Initialize-CampusJobTestDatabase {
    param([switch]$AllowRunningApi)
    $testTarget = [Uri]$env:M04_TEST_DATABASE_URL
    $databaseName = $testTarget.AbsolutePath.TrimStart('/')
    if ($testTarget.Host -notin @('localhost', '127.0.0.1') -or $databaseName -notmatch '^campusjob_m04(?:_[a-z0-9]+)*_test$') {
        throw 'Initialization requires an explicit isolated local M04 test database.'
    }
    if (!$AllowRunningApi -and (Get-NetTCPConnection -LocalPort ([int]$env:API_PORT) -State Listen -ErrorAction SilentlyContinue)) {
        throw 'Stop CampusJob dev before prepare; Prisma generation cannot replace the engine used by the running API on Windows.'
    }
    Invoke-CampusJob pnpm @('infra:up')
    $password = $script:CampusJobTestConfig.dbPassword.Replace("'", "''")
    $sql = @"
DO `$`$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'campusjob_test') THEN
    CREATE ROLE campusjob_test LOGIN PASSWORD '$password';
  END IF;
END `$`$;
SELECT 'CREATE DATABASE "$databaseName" OWNER campusjob_test'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = '$databaseName') \gexec
"@
    $sql | docker exec -i campusjob-official-postgres-1 psql -X -U $env:POSTGRES_USER -d postgres -v ON_ERROR_STOP=1
    if ($LASTEXITCODE -ne 0) { throw 'Could not initialize the official test database.' }
    Invoke-CampusJob docker @('exec', 'campusjob-official-postgres-1', 'psql', '-X', '-U', $env:POSTGRES_USER, '-d', $databaseName, '-v', 'ON_ERROR_STOP=1', '-c', 'CREATE EXTENSION IF NOT EXISTS vector;')
}
