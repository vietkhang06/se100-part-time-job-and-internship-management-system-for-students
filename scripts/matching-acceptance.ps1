param([ValidateSet('prepare', 'test', 'api', 'inspect', 'pagination-prepare', 'pagination-cleanup')][string]$Action = 'test')
. (Join-Path $PSScriptRoot 'campusjob-local.ps1')

if ($Action -in @('api', 'inspect')) {
    Set-CampusJobEnvironment
    if ($Action -eq 'api') { Invoke-CampusJob pnpm @('infra:up'); Invoke-CampusJob pnpm @('dev:api') }
    else { Invoke-CampusJob pnpm @('--filter', '@campusjob/api', 'exec', 'ts-node', '--transpile-only', 'test/database-demo-inspect.ts') }
    exit
}

Set-CampusJobTestEnvironment
switch ($Action) {
    'prepare' {
        Initialize-CampusJobTestDatabase
        Invoke-CampusJob pnpm @('--filter', '@campusjob/contracts', 'build')
        Invoke-CampusJob pnpm @('--filter', '@campusjob/api', 'exec', 'prisma', 'generate')
        Invoke-CampusJob pnpm @('--filter', '@campusjob/api', 'exec', 'prisma', 'migrate', 'deploy')
        Invoke-CampusJob pnpm @('--filter', '@campusjob/api', 'exec', 'ts-node', '--transpile-only', 'test/database-acceptance-fixture.ts')
        Invoke-CampusJob pnpm @('--filter', '@campusjob/api', 'exec', 'ts-node', '--transpile-only', 'test/matching-demo-fixture.ts')
    }
    'test' {
        if (!$env:MATCHING_EMBEDDING_URL) { throw 'Configure MATCHING_EMBEDDING_URL in the root .env for the real embedding test.' }
        # A cold model can exceed the worker's timeout; check readiness before asserting final scores.
        $model = if ($env:MATCHING_EMBEDDING_MODEL) { $env:MATCHING_EMBEDDING_MODEL } else { 'bge-m3:latest' }
        $body = @{ model = $model; input = @('CampusJob Java backend matching readiness') } | ConvertTo-Json
        $ready = Invoke-RestMethod -Uri ($env:MATCHING_EMBEDDING_URL.TrimEnd('/') + '/api/embed') -Method Post -ContentType 'application/json' -Body $body -TimeoutSec 120
        if ($ready.embeddings.Count -ne 1 -or $ready.embeddings[0].Count -ne 1024) { throw 'Embedding readiness check must return one 1024-dimensional vector.' }
        Invoke-CampusJob pnpm @('--filter', '@campusjob/api', 'exec', 'jest', '--config', 'test/jest-matching.json', '--runInBand')
    }
    'pagination-prepare' { Invoke-CampusJob pnpm @('--filter', '@campusjob/api', 'exec', 'ts-node', '--transpile-only', 'test/m04-qa-pagination-fixture.ts', 'prepare') }
    'pagination-cleanup' { Invoke-CampusJob pnpm @('--filter', '@campusjob/api', 'exec', 'ts-node', '--transpile-only', 'test/m04-qa-pagination-fixture.ts', 'cleanup') }
}
