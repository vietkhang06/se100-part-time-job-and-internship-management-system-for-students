param([ValidateSet('prepare', 'verify', 'verify-clean', 'verify-all', 'verify-cv', 'verify-reports', 'api', 'web', 'stop', 'pagination-prepare', 'pagination-cleanup')][string]$Action = 'verify')
. (Join-Path $PSScriptRoot 'campusjob-local.ps1')

if ($Action -in @('api', 'web', 'stop')) {
    Set-CampusJobEnvironment
    switch ($Action) {
        'api' { Invoke-CampusJob pnpm @('infra:up'); Invoke-CampusJob pnpm @('dev:api') }
        'web' { Invoke-CampusJob pnpm @('dev:web') }
        'stop' { Invoke-CampusJob docker @('compose', '--env-file', '.env', '-f', 'infra/docker-compose.yml', 'stop') }
    }
    exit
}

# Tests use a separate database inside the official PostgreSQL container.
if ($Action -eq 'verify-clean') {
    $cleanDatabaseName = 'campusjob_m04_clean_' + [DateTime]::UtcNow.ToString('yyyyMMddHHmmssfff') + '_test'
    Set-CampusJobTestEnvironment -DatabaseName $cleanDatabaseName
} else { Set-CampusJobTestEnvironment }
$env:MATCHING_EMBEDDING_URL = '' # Real provider calls belong to matching-acceptance.ps1.
if ($Action -in @('verify', 'verify-clean', 'verify-all')) {
    Invoke-CampusJob node @('--test', 'apps/api/test/local-test-database.spec.cjs')
    Invoke-CampusJob node @('--test', 'apps/api/test/m04-test-database.spec.cjs')
}
if ($Action -eq 'verify-clean') {
    # The client is already generated; no engine DLL is replaced while the API runs.
    Initialize-CampusJobTestDatabase -AllowRunningApi
    $tableCount = Invoke-CampusJob docker @('exec', 'campusjob-official-postgres-1', 'psql', '-XAt', '-U', $env:POSTGRES_USER, '-d', $cleanDatabaseName, '-v', 'ON_ERROR_STOP=1', '-c', "SELECT count(*) FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE';")
    if ([int]$tableCount -ne 0) { throw 'Clean verification requires zero existing public tables.' }
    Write-Output "Empty local test DB verified: $cleanDatabaseName (0 public tables)."
    Invoke-CampusJob pnpm @('--filter', '@campusjob/contracts', 'build')
    Invoke-CampusJob pnpm @('--filter', '@campusjob/api', 'exec', 'prisma', 'validate', '--schema', 'prisma/schema.prisma')
    Invoke-CampusJob pnpm @('--filter', '@campusjob/api', 'exec', 'prisma', 'migrate', 'deploy')
    Invoke-CampusJob pnpm @('--filter', '@campusjob/api', 'exec', 'ts-node', '--transpile-only', 'test/database-acceptance-fixture.ts')
    Invoke-CampusJob pnpm @('--filter', '@campusjob/api', 'exec', 'ts-node', '--transpile-only', 'test/database-acceptance-fixture.ts')
    $Action = 'verify'
}
switch ($Action) {
    'prepare' {
        Initialize-CampusJobTestDatabase
        Invoke-CampusJob pnpm @('--filter', '@campusjob/contracts', 'build')
        Invoke-CampusJob pnpm @('--filter', '@campusjob/api', 'exec', 'prisma', 'validate', '--schema', 'prisma/schema.prisma')
        Invoke-CampusJob pnpm @('--filter', '@campusjob/api', 'exec', 'prisma', 'generate')
        Invoke-CampusJob pnpm @('--filter', '@campusjob/api', 'exec', 'prisma', 'migrate', 'deploy')
        Invoke-CampusJob pnpm @('--filter', '@campusjob/api', 'exec', 'ts-node', '--transpile-only', 'test/database-acceptance-fixture.ts')
    }
    'verify' {
        Invoke-CampusJob pnpm @('--filter', '@campusjob/api', 'exec', 'prisma', 'migrate', 'status')
        Invoke-CampusJob pnpm @('--filter', '@campusjob/api', 'exec', 'prisma', 'migrate', 'diff', '--from-schema-datasource', 'prisma/schema.prisma', '--to-schema-datamodel', 'prisma/schema.prisma', '--exit-code')
        foreach ($config in @('jest-m04-postgres.json', 'jest-m04-production-e2e.json', 'jest-database-acceptance.json')) {
            Invoke-CampusJob pnpm @('--filter', '@campusjob/api', 'exec', 'jest', '--config', "test/$config", '--runInBand')
        }
        Invoke-CampusJob pnpm @('--filter', '@campusjob/api', 'exec', 'jest', '--config', 'jest.config.js', '--runInBand', '--testPathPattern', 'prisma-(public-read|repositories|saved-jobs-and-scheduler)\.integration\.spec\.ts$')
    }
    'verify-all' { Invoke-CampusJob pnpm @('--filter', '@campusjob/api', 'exec', 'jest', '--config', 'test/jest-e2e.json', '--runInBand', '--forceExit', '--testPathIgnorePatterns', 'matching.e2e-spec.ts') }
    'verify-cv' { Invoke-CampusJob pnpm @('--filter', '@campusjob/api', 'exec', 'jest', '--config', 'test/jest-database-acceptance.json', '--runInBand', '--testRegex', 'cv-fileasset-lifecycle\.e2e-spec\.ts$') }
    'verify-reports' { Invoke-CampusJob pnpm @('--filter', '@campusjob/api', 'exec', 'jest', '--config', 'test/jest-database-acceptance.json', '--runInBand') }
    'pagination-prepare' { Invoke-CampusJob pnpm @('--filter', '@campusjob/api', 'exec', 'ts-node', '--transpile-only', 'test/m04-qa-pagination-fixture.ts', 'prepare') }
    'pagination-cleanup' { Invoke-CampusJob pnpm @('--filter', '@campusjob/api', 'exec', 'ts-node', '--transpile-only', 'test/m04-qa-pagination-fixture.ts', 'cleanup') }
}
