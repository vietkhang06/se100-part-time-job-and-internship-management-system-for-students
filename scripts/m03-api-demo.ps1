#requires -Version 7.0
<#
.SYNOPSIS
  W-QA-03: exercise M03's HTTP contract using unique, retained demo fixtures.
.DESCRIPTION
  Requires a running disposable/local API, two fresh verified EMPLOYER accounts
  without companies, an ACTIVE ADMIN, an ACTIVE STUDENT, and a PDF/PNG/JPEG fixture.
  Credentials come from M03_{EMPLOYER_A,EMPLOYER_B,ADMIN,STUDENT}_{EMAIL,PASSWORD}.
  No SQL, migration, seed, reset, or test runner is invoked. Only a newly created
  unused branch is deleted; companies, documents, jobs, and history are retained.
  Any unexpected status, code, payload, sync failure, or visibility fails the run.
  See docs/M03_API_DEMO_RUNBOOK.md before running. Never use production accounts.
.EXAMPLE
  pwsh -NoProfile -File ./scripts/m03-api-demo.ps1 -LegalDocumentPath ./sample-license.pdf
#>
[CmdletBinding()]
param(
    [string]$BaseUrl = 'http://localhost:8080/api/v1',
    [Parameter(Mandatory)][string]$LegalDocumentPath,
    [ValidateRange(15, 60)][int]$ExpirySeconds = 45
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$BaseUrl = $BaseUrl.TrimEnd('/')
$script:RunId = [DateTime]::UtcNow.ToString('yyyyMMddTHHmmssfffZ') + '-' + [guid]::NewGuid().ToString('N').Substring(0, 8)
$script:RequestCount = 0
$script:AssertionCount = 0
$script:Fixtures = [ordered]@{ runId = $script:RunId; baseUrl = $BaseUrl }

function Assert-True {
    param([bool]$Condition, [string]$Message)
    $script:AssertionCount++
    if (-not $Condition) { throw "ASSERTION FAILED: $Message" }
}

function Invoke-DemoApi {
    param(
        [Parameter(Mandatory)][ValidateSet('GET', 'POST', 'PATCH', 'DELETE')][string]$Method,
        [Parameter(Mandatory)][string]$Path,
        [string]$Token,
        [object]$Body = $null,
        [System.Collections.IDictionary]$Form = $null,
        [int]$ExpectedStatus = 200,
        [string]$ExpectedCode
    )
    $script:RequestCount++
    $headers = @{
        Accept = 'application/json'
        'x-correlation-id' = "m03-$($script:RunId)-$($script:RequestCount)"
    }
    if ($Token) { $headers.Authorization = "Bearer $Token" }
    $request = @{
        Method = $Method; Uri = "$BaseUrl$Path"; Headers = $headers
        SkipHttpErrorCheck = $true; TimeoutSec = 30
    }
    if ($null -ne $Form) { $request.Form = $Form }
    elseif ($null -ne $Body) {
        $request.ContentType = 'application/json; charset=utf-8'
        $request.Body = $Body | ConvertTo-Json -Depth 20 -Compress
    }
    # Transport errors remain terminating errors; do not reinterpret them as an HTTP failure.
    $response = Invoke-WebRequest @request
    $status = [int]$response.StatusCode
    try { $data = $response.Content | ConvertFrom-Json -AsHashtable -Depth 30 }
    catch { throw "$Method $Path returned HTTP $status with non-JSON content." }
    Assert-True ($status -eq $ExpectedStatus) "$Method $Path expected HTTP $ExpectedStatus, got $status (code=$($data['code']); message=$($data['message']))."
    if ($ExpectedStatus -ge 400) {
        Assert-True ($data['statusCode'] -eq $ExpectedStatus) "$Method $Path error.statusCode did not match HTTP status."
        if ($ExpectedCode) {
            Assert-True ($data['code'] -ceq $ExpectedCode) "$Method $Path expected code $ExpectedCode, got $($data['code'])."
        }
    }
    Write-Host ("PASS {0} {1} -> {2}" -f $Method, $Path, $status)
    return $data
}

function Connect-DemoActor {
    param([string]$Prefix, [string]$ExpectedRole)
    $email = [Environment]::GetEnvironmentVariable("M03_${Prefix}_EMAIL")
    $password = [Environment]::GetEnvironmentVariable("M03_${Prefix}_PASSWORD")
    Assert-True (-not [string]::IsNullOrWhiteSpace($email)) "Set M03_${Prefix}_EMAIL."
    Assert-True (-not [string]::IsNullOrWhiteSpace($password)) "Set M03_${Prefix}_PASSWORD."
    $login = Invoke-DemoApi -Method POST -Path '/auth/login' -Body @{ email = $email; password = $password }
    Assert-True (-not [string]::IsNullOrWhiteSpace($login['accessToken'])) "$Prefix login has no accessToken."
    Assert-True ($login['user']['role'] -ceq $ExpectedRole) "$Prefix must have role $ExpectedRole."
    Assert-True ($login['user']['status'] -ceq 'ACTIVE') "$Prefix must be ACTIVE."
    Assert-True ($login['user']['emailVerified'] -eq $true) "$Prefix email must be verified."
    $me = Invoke-DemoApi -Method GET -Path '/auth/me' -Token $login['accessToken']
    Assert-True ($me['user']['id'] -eq $login['user']['id']) "$Prefix /auth/me identity mismatch."
    return @{ token = $login['accessToken']; id = $login['user']['id'] }
}

function Assert-JobVisibility {
    param([string]$JobId, [string]$Title, [bool]$Visible, [string]$StudentToken)
    $keyword = [Uri]::EscapeDataString($Title)
    foreach ($viewer in @(@{ label = 'anonymous'; token = '' }, @{ label = 'student'; token = $StudentToken })) {
        $list = Invoke-DemoApi -Method GET -Path "/jobs?keyword=$keyword&page=1&limit=50" -Token $viewer.token
        Assert-True ($list['jobs'] -is [array]) "$($viewer.label) list.jobs must be an array."
        $matches = @($list['jobs'] | Where-Object { $_['id'] -eq $JobId })
        $expectedCount = if ($Visible) { 1 } else { 0 }
        Assert-True ($matches.Count -eq $expectedCount) "$($viewer.label) list visibility expected $expectedCount occurrence(s) for $JobId; found $($matches.Count)."
        if ($Visible) {
            $detail = Invoke-DemoApi -Method GET -Path "/jobs/$JobId" -Token $viewer.token
            Assert-True ($detail['job']['id'] -eq $JobId) "$($viewer.label) detail ID mismatch."
            Assert-True ($detail['job']['status'] -ceq 'OPEN') "$($viewer.label) detail must be OPEN."
            Assert-True (-not $detail['job'].ContainsKey('rejectionReason')) 'Public job DTO leaked rejectionReason.'
        }
        else {
            $null = Invoke-DemoApi -Method GET -Path "/jobs/$JobId" -Token $viewer.token -ExpectedStatus 404 -ExpectedCode 'JOB_NOT_FOUND'
        }
    }
}

function Submit-DemoJob {
    param([string]$JobId, [string]$Token)
    $result = Invoke-DemoApi -Method POST -Path "/employer/jobs/$JobId/submit" -Token $Token
    Assert-True (-not [string]::IsNullOrWhiteSpace($result['moderation']['itemId'])) 'Submit must return moderation.itemId.'
    Assert-True ($result['moderation']['round'] -ge 1) 'Submit must return a positive moderation.round.'
    return $result
}

function Decide-DemoJob {
    param([string]$ItemId, [string]$Decision, [string]$AdminToken, [string]$Reason)
    $body = @{ decision = $Decision }
    if ($Reason) { $body.reason = $Reason }
    $result = Invoke-DemoApi -Method POST -Path "/moderation/items/$ItemId/decision" -Token $AdminToken -Body $body
    Assert-True ($result['item']['id'] -eq $ItemId) 'Decision item ID mismatch.'
    Assert-True ($result['decision']['decision'] -ceq $Decision) 'Decision type mismatch.'
    # HTTP 200 alone is insufficient: M05 persists a decision even if M03 sync fails.
    Assert-True ($result['decision']['targetSynced'] -eq $true) 'Moderation decision persisted but M03 target sync failed; inspect item and API logs.'
    return $result
}

function New-DemoJob {
    param([string]$BranchId, [string]$Title, [string]$Deadline, [string]$Token)
    $result = Invoke-DemoApi -Method POST -Path '/employer/jobs' -Token $Token -ExpectedStatus 201 -Body @{
        branchId = $BranchId; title = $Title
        description = "W-QA-03 synthetic fixture $($script:RunId): assist the campus software team."
        industry = 'Software'; type = 'INTERNSHIP'; skills = @('TypeScript', 'Communication')
        quantity = 2; salary = '3000000-5000000 VND/month'; salaryMin = 3000000; salaryMax = 5000000
        isSalaryNegotiable = $false; schedule = 'Monday-Friday mornings'; benefits = 'Mentoring'
        deadline = $Deadline
    }
    Assert-True ($result['job']['status'] -ceq 'PENDING_APPROVAL') 'Create must produce PENDING_APPROVAL, never DRAFT or OPEN.'
    return $result['job']
}

try {
    $baseUri = [Uri]$BaseUrl
    Assert-True ($baseUri.IsAbsoluteUri -and $baseUri.Scheme -in @('http', 'https')) 'BaseUrl must be an absolute HTTP(S) API URL.'
    $legalFile = Get-Item -LiteralPath $LegalDocumentPath
    Assert-True (-not $legalFile.PSIsContainer) 'LegalDocumentPath must be a regular file.'
    Assert-True ($legalFile.Extension.ToLowerInvariant() -in @('.pdf', '.png', '.jpg', '.jpeg')) 'Use a PDF, PNG, or JPEG non-sensitive demo document.'
    Assert-True ($legalFile.Length -gt 0 -and $legalFile.Length -le 10MB) 'Document must be nonempty and at most 10 MiB.'
    Write-Host "W-QA-03 run $($script:RunId); API $BaseUrl. Fixtures are retained."

    $a = Connect-DemoActor 'EMPLOYER_A' 'EMPLOYER'
    $b = Connect-DemoActor 'EMPLOYER_B' 'EMPLOYER'
    $admin = Connect-DemoActor 'ADMIN' 'ADMIN'
    $student = Connect-DemoActor 'STUDENT' 'STUDENT'
    Assert-True (@(@($a.id, $b.id, $admin.id, $student.id) | Select-Object -Unique).Count -eq 4) 'All four accounts must be distinct.'
    # Fail before writing fixtures if either employer is already linked to a company.
    $null = Invoke-DemoApi -Method GET -Path '/companies/profile' -Token $a.token -ExpectedStatus 404 -ExpectedCode 'EMPLOYER_HAS_NO_COMPANY'
    $null = Invoke-DemoApi -Method GET -Path '/companies/profile' -Token $b.token -ExpectedStatus 404 -ExpectedCode 'EMPLOYER_HAS_NO_COMPANY'
    $null = Invoke-DemoApi -Method GET -Path '/employer/jobs' -ExpectedStatus 401 -ExpectedCode 'UNAUTHORIZED'
    $null = Invoke-DemoApi -Method GET -Path '/employer/jobs' -Token $student.token -ExpectedStatus 403 -ExpectedCode 'FORBIDDEN'

    $asset = Invoke-DemoApi -Method POST -Path '/companies/upload-document' -Token $a.token -Form @{ file = $legalFile } -ExpectedStatus 201
    Assert-True ($asset['ownerUserId'] -eq $a.id) 'Uploaded asset ownership mismatch.'
    $script:Fixtures.fileAssetId = $asset['id']
    $companyA = Invoke-DemoApi -Method POST -Path '/companies' -Token $a.token -ExpectedStatus 201 -Body @{
        name = "M03 Demo A $($script:RunId)"; legalName = "M03 Synthetic A $($script:RunId)"
        taxId = "M03-A-$($script:RunId)"; industry = 'Software'; description = 'Synthetic local W-QA-03 fixture'
        documents = @(@{ fileAssetId = $asset['id']; documentType = 'BUSINESS_LICENSE' })
    }
    $companyAId = $companyA['company']['id']; $script:Fixtures.companyAId = $companyAId
    Assert-True ($companyA['company']['verificationStatus'] -ceq 'PENDING_REVIEW') 'Company A initial status mismatch.'
    $companyB = Invoke-DemoApi -Method POST -Path '/companies' -Token $b.token -ExpectedStatus 201 -Body @{
        name = "M03 Demo B $($script:RunId)"; taxId = "M03-B-$($script:RunId)"
    }
    $companyBId = $companyB['company']['id']; $script:Fixtures.companyBId = $companyBId
    Assert-True ($companyB['company']['verificationStatus'] -ceq 'PENDING_REVIEW') 'Company B initial status mismatch.'
    $null = Invoke-DemoApi -Method PATCH -Path "/companies/$companyBId/verification-status" -Token $admin.token -Body @{ status = 'VERIFIED' } -ExpectedStatus 400 -ExpectedCode 'DOCUMENTS_REQUIRED'
    $null = Invoke-DemoApi -Method PATCH -Path "/companies/$companyAId/verification-status" -Token $a.token -Body @{ status = 'VERIFIED' } -ExpectedStatus 403 -ExpectedCode 'FORBIDDEN'
    $null = Invoke-DemoApi -Method PATCH -Path "/companies/$companyAId/verification-status" -Token $admin.token -Body @{ status = 'REJECTED' } -ExpectedStatus 400 -ExpectedCode 'REJECTION_REASON_REQUIRED'
    $null = Invoke-DemoApi -Method GET -Path "/companies/$companyAId" -ExpectedStatus 404 -ExpectedCode 'COMPANY_NOT_FOUND'

    # Company rejection + resubmission preserve history and carry forward documents.
    $companyReason = "Synthetic license review correction $($script:RunId)"
    $rejectedCompany = Invoke-DemoApi -Method PATCH -Path "/companies/$companyAId/verification-status" -Token $admin.token -Body @{ status = 'REJECTED'; rejectionReason = $companyReason }
    Assert-True ($rejectedCompany['company']['verificationStatus'] -ceq 'REJECTED') 'Company rejection did not apply.'
    $historyBefore = Invoke-DemoApi -Method GET -Path '/companies/verification-history' -Token $a.token
    $rejectedRecord = @($historyBefore['data'] | Where-Object { $_['status'] -eq 'REJECTED' -and $_['rejectionReason'] -eq $companyReason })
    Assert-True ($rejectedRecord.Count -eq 1) 'Missing original rejected company history.'
    $resubmittedCompany = Invoke-DemoApi -Method POST -Path '/companies/resubmit-verification' -Token $a.token -Body @{}
    Assert-True ($resubmittedCompany['company']['verificationStatus'] -ceq 'PENDING_REVIEW') 'Company resubmit status mismatch.'
    $historyAfter = Invoke-DemoApi -Method GET -Path '/companies/verification-history' -Token $a.token
    Assert-True (@($historyAfter['data']).Count -eq (@($historyBefore['data']).Count + 1)) 'Company resubmit must append exactly one history record.'
    Assert-True (@($historyAfter['data'] | Where-Object { $_['id'] -eq $rejectedRecord[0]['id'] -and $_['rejectionReason'] -eq $companyReason }).Count -eq 1) 'Company resubmit erased old rejection history.'
    $pendingRecords = @($historyAfter['data'] | Where-Object { $_['status'] -eq 'PENDING_REVIEW' })
    Assert-True ($pendingRecords.Count -eq 1 -and @($pendingRecords[0]['documents'] | Where-Object { $_['fileAssetId'] -eq $asset['id'] }).Count -eq 1) 'Company resubmit did not carry forward the uploaded document.'
    $verified = Invoke-DemoApi -Method PATCH -Path "/companies/$companyAId/verification-status" -Token $admin.token -Body @{ status = 'VERIFIED' }
    Assert-True ($verified['company']['verificationStatus'] -ceq 'VERIFIED') 'Company verification did not apply.'
    $null = Invoke-DemoApi -Method PATCH -Path "/companies/$companyAId/verification-status" -Token $admin.token -Body @{ status = 'VERIFIED' } -ExpectedStatus 400 -ExpectedCode 'INVALID_VERIFICATION_STATE'
    $workspace = Invoke-DemoApi -Method GET -Path "/admin/companies/$companyAId" -Token $admin.token
    Assert-True ($workspace['company']['id'] -eq $companyAId) 'Admin detail ID mismatch.'
    $publicCompany = Invoke-DemoApi -Method GET -Path "/companies/$companyAId"
    Assert-True (-not $publicCompany['company'].ContainsKey('taxId')) 'Public company DTO leaked taxId.'

    $branchName = "M03 Branch $($script:RunId)"
    $branch = Invoke-DemoApi -Method POST -Path '/companies/branches' -Token $a.token -ExpectedStatus 201 -Body @{
        branchName = $branchName; addressLine = '1 Synthetic Campus Road'; city = 'Ho Chi Minh City'
        country = 'Vietnam'; latitude = 10.7769; longitude = 106.7009; isHeadquarter = $true
    }
    $branchId = $branch['branch']['id']; $script:Fixtures.branchId = $branchId
    Assert-True ($branch['branch']['companyId'] -eq $companyAId) 'Branch company ownership mismatch.'
    $null = Invoke-DemoApi -Method PATCH -Path "/companies/$companyAId" -Token $b.token -Body @{ name = 'UNAUTHORIZED CHANGE' } -ExpectedStatus 403 -ExpectedCode 'FORBIDDEN'
    $null = Invoke-DemoApi -Method PATCH -Path "/companies/branches/$branchId" -Token $b.token -Body @{ branchName = 'UNAUTHORIZED CHANGE' } -ExpectedStatus 403 -ExpectedCode 'FORBIDDEN'
    $null = Invoke-DemoApi -Method DELETE -Path "/companies/branches/$branchId" -Token $b.token -ExpectedStatus 403 -ExpectedCode 'FORBIDDEN'
    $missingBranchId = [guid]::NewGuid().ToString()
    $null = Invoke-DemoApi -Method PATCH -Path "/companies/branches/$missingBranchId" -Token $b.token -Body @{ branchName = 'Missing branch' } -ExpectedStatus 404 -ExpectedCode 'BRANCH_NOT_FOUND'
    $null = Invoke-DemoApi -Method DELETE -Path "/companies/branches/$missingBranchId" -Token $b.token -ExpectedStatus 404 -ExpectedCode 'BRANCH_NOT_FOUND'
    $branchRead = Invoke-DemoApi -Method GET -Path "/companies/branches/$branchId" -Token $a.token
    Assert-True ($branchRead['branch']['branchName'] -ceq $branchName) 'Denied B edit/delete mutated or removed A branch.'
    $companyRead = Invoke-DemoApi -Method GET -Path '/companies/profile' -Token $a.token
    Assert-True ($companyRead['company']['name'] -ceq $companyA['company']['name']) 'Denied B company edit mutated A company.'

    # A successful delete is limited to an unused branch created by this run.
    $unused = Invoke-DemoApi -Method POST -Path '/companies/branches' -Token $a.token -ExpectedStatus 201 -Body @{
        branchName = "M03 disposable $($script:RunId)"; addressLine = '2 Synthetic Campus Road'; city = 'Ho Chi Minh City'
    }
    $unusedId = $unused['branch']['id']; $script:Fixtures.deletedUnusedBranchId = $unusedId
    $deleted = Invoke-DemoApi -Method DELETE -Path "/companies/branches/$unusedId" -Token $a.token
    Assert-True ($deleted['deletedBranchId'] -eq $unusedId) 'Delete response ID mismatch.'
    $null = Invoke-DemoApi -Method GET -Path "/companies/branches/$unusedId" -Token $a.token -ExpectedStatus 404 -ExpectedCode 'BRANCH_NOT_FOUND'

    $title = "M03 Job $($script:RunId)"
    $job = New-DemoJob -BranchId $branchId -Title $title -Deadline ([DateTime]::UtcNow.AddDays(7).ToString('o')) -Token $a.token
    $jobId = $job['id']; $script:Fixtures.jobId = $jobId
    Assert-JobVisibility $jobId $title $false $student.token
    $null = Invoke-DemoApi -Method PATCH -Path "/employer/jobs/$jobId" -Token $b.token -Body @{ title = 'UNAUTHORIZED CHANGE' } -ExpectedStatus 403 -ExpectedCode 'JOB_NOT_OWNED'
    $null = Invoke-DemoApi -Method GET -Path "/employer/jobs/$jobId" -Token $b.token -ExpectedStatus 403 -ExpectedCode 'JOB_NOT_OWNED'
    $null = Invoke-DemoApi -Method PATCH -Path "/employer/jobs/$([guid]::NewGuid())" -Token $b.token -Body @{ title = 'Missing job' } -ExpectedStatus 404 -ExpectedCode 'JOB_NOT_FOUND'
    $unchangedJob = Invoke-DemoApi -Method GET -Path "/employer/jobs/$jobId" -Token $a.token
    Assert-True ($unchangedJob['job']['title'] -ceq $title) 'Denied B job edit mutated A job.'
    $null = Invoke-DemoApi -Method DELETE -Path "/companies/branches/$branchId" -Token $a.token -ExpectedStatus 409 -ExpectedCode 'BRANCH_IN_USE_CANNOT_DELETE'

    $firstSubmit = Submit-DemoJob $jobId $a.token
    Assert-True ($firstSubmit['moderation']['outcome'] -ceq 'CREATED') 'First submit must create a moderation round.'
    $itemId = $firstSubmit['moderation']['itemId']; $script:Fixtures.firstModerationItemId = $itemId
    $duplicateSubmit = Submit-DemoJob $jobId $a.token
    Assert-True ($duplicateSubmit['moderation']['outcome'] -ceq 'ALREADY_PENDING' -and $duplicateSubmit['moderation']['itemId'] -eq $itemId -and $duplicateSubmit['moderation']['round'] -eq $firstSubmit['moderation']['round']) 'Duplicate submit must reuse the pending item and round.'
    $null = Invoke-DemoApi -Method POST -Path "/moderation/items/$itemId/decision" -Token $admin.token -Body @{ decision = 'REJECT' } -ExpectedStatus 400 -ExpectedCode 'MODERATION_REASON_REQUIRED'
    $jobReason = "Clarify responsibilities $($script:RunId)"
    $rejection = Decide-DemoJob $itemId 'REJECT' $admin.token $jobReason
    Assert-True ($rejection['item']['status'] -ceq 'REJECTED') 'Moderation item rejection status mismatch.'
    $rejectedJob = Invoke-DemoApi -Method GET -Path "/employer/jobs/$jobId" -Token $a.token
    Assert-True ($rejectedJob['job']['status'] -ceq 'PENDING_APPROVAL' -and $rejectedJob['job']['rejectionReason'] -eq $jobReason -and $null -ne $rejectedJob['job']['rejectedAt']) 'Job rejection metadata/status mismatch.'
    Assert-JobVisibility $jobId $title $false $student.token
    $null = Invoke-DemoApi -Method PATCH -Path "/employer/jobs/$jobId" -Token $a.token -Body @{ description = "Revised synthetic responsibilities $($script:RunId): build TypeScript components with mentoring." }
    $secondSubmit = Submit-DemoJob $jobId $a.token
    Assert-True ($secondSubmit['moderation']['itemId'] -ne $itemId -and $secondSubmit['moderation']['round'] -eq ($firstSubmit['moderation']['round'] + 1)) 'Resubmit must create the next moderation round.'
    Assert-True ($null -eq $secondSubmit['job']['rejectionReason'] -and $null -eq $secondSubmit['job']['rejectedAt']) 'Resubmit must clear rejection metadata.'
    $oldItem = Invoke-DemoApi -Method GET -Path "/moderation/items/$itemId" -Token $admin.token
    Assert-True (@($oldItem['decisions'] | Where-Object { $_['reason'] -eq $jobReason }).Count -eq 1) 'Resubmit erased old moderation decision.'
    $approvedItemId = $secondSubmit['moderation']['itemId']
    $approved = Decide-DemoJob $approvedItemId 'APPROVE' $admin.token
    Assert-True ($approved['item']['status'] -ceq 'APPROVED') 'Moderation item approval status mismatch.'
    $null = Invoke-DemoApi -Method POST -Path "/moderation/items/$approvedItemId/decision" -Token $admin.token -Body @{ decision = 'APPROVE' } -ExpectedStatus 409 -ExpectedCode 'MODERATION_ALREADY_DECIDED'
    Assert-JobVisibility $jobId $title $true $student.token
    $null = Invoke-DemoApi -Method POST -Path "/employer/jobs/$jobId/submit" -Token $a.token -ExpectedStatus 400 -ExpectedCode 'JOB_INVALID_STATE_TRANSITION'

    $paused = Invoke-DemoApi -Method PATCH -Path "/employer/jobs/$jobId/pause" -Token $a.token
    Assert-True ($paused['job']['status'] -ceq 'PAUSED') 'Pause must set PAUSED.'
    Assert-JobVisibility $jobId $title $false $student.token
    $resumed = Invoke-DemoApi -Method PATCH -Path "/employer/jobs/$jobId/resume" -Token $a.token
    Assert-True ($resumed['job']['status'] -ceq 'OPEN') 'Resume must set OPEN.'
    Assert-JobVisibility $jobId $title $true $student.token

    # Re-enter moderation from PAUSED; HIDE cannot be bypassed with employer resume.
    $null = Invoke-DemoApi -Method PATCH -Path "/employer/jobs/$jobId/pause" -Token $a.token
    $hideSubmit = Submit-DemoJob $jobId $a.token
    $null = Decide-DemoJob $hideSubmit['moderation']['itemId'] 'HIDE' $admin.token 'Synthetic visibility gate check'
    $hidden = Invoke-DemoApi -Method GET -Path "/employer/jobs/$jobId" -Token $a.token
    Assert-True ($hidden['job']['status'] -ceq 'PAUSED' -and $hidden['job']['hiddenByModeration'] -eq $true) 'HIDE must persist PAUSED + hiddenByModeration.'
    Assert-JobVisibility $jobId $title $false $student.token
    $null = Invoke-DemoApi -Method PATCH -Path "/employer/jobs/$jobId/resume" -Token $a.token -ExpectedStatus 403 -ExpectedCode 'JOB_HIDDEN_BY_MODERATION'
    $unhideSubmit = Submit-DemoJob $jobId $a.token
    $null = Decide-DemoJob $unhideSubmit['moderation']['itemId'] 'APPROVE' $admin.token
    Assert-JobVisibility $jobId $title $true $student.token

    # Isolate the company gate: the job stays OPEN while company eligibility is revoked.
    $null = Invoke-DemoApi -Method PATCH -Path "/companies/$companyAId/verification-status" -Token $admin.token -Body @{ status = 'REJECTED'; rejectionReason = 'Synthetic company visibility gate check' }
    $stillOpen = Invoke-DemoApi -Method GET -Path "/employer/jobs/$jobId" -Token $a.token
    Assert-True ($stillOpen['job']['status'] -ceq 'OPEN') 'Company gate fixture must still have job status OPEN.'
    Assert-JobVisibility $jobId $title $false $student.token
    $null = Invoke-DemoApi -Method GET -Path "/companies/$companyAId" -ExpectedStatus 404 -ExpectedCode 'COMPANY_NOT_FOUND'
    $null = Invoke-DemoApi -Method POST -Path '/companies/resubmit-verification' -Token $a.token -Body @{}
    $null = Invoke-DemoApi -Method PATCH -Path "/companies/$companyAId/verification-status" -Token $admin.token -Body @{ status = 'VERIFIED' }
    Assert-JobVisibility $jobId $title $true $student.token

    # Expiry uses a real future deadline + bounded wait, never a direct database update.
    $expiryTitle = "M03 Expiry $($script:RunId)"
    $expiryDeadline = [DateTime]::UtcNow.AddSeconds($ExpirySeconds)
    $expiryJob = New-DemoJob $branchId $expiryTitle $expiryDeadline.ToString('o') $a.token
    $expiryJobId = $expiryJob['id']; $script:Fixtures.expiryJobId = $expiryJobId
    $expirySubmit = Submit-DemoJob $expiryJobId $a.token
    $null = Decide-DemoJob $expirySubmit['moderation']['itemId'] 'APPROVE' $admin.token
    Assert-JobVisibility $expiryJobId $expiryTitle $true $student.token
    $waitSeconds = [int][Math]::Ceiling(($expiryDeadline - [DateTime]::UtcNow).TotalSeconds) + 1
    if ($waitSeconds -gt 0) {
        Write-Host "Waiting $waitSeconds seconds for the expiry fixture deadline."
        Start-Sleep -Seconds $waitSeconds
    }
    Assert-JobVisibility $expiryJobId $expiryTitle $false $student.token

    $closed = Invoke-DemoApi -Method PATCH -Path "/employer/jobs/$jobId/close" -Token $a.token
    Assert-True ($closed['job']['status'] -ceq 'CLOSED') 'Close must set CLOSED.'
    Assert-JobVisibility $jobId $title $false $student.token
    $null = Invoke-DemoApi -Method PATCH -Path "/employer/jobs/$jobId" -Token $a.token -Body @{ title = 'Closed job edit' } -ExpectedStatus 400 -ExpectedCode 'JOB_INVALID_STATE_TRANSITION'
    $null = Invoke-DemoApi -Method POST -Path "/employer/jobs/$jobId/submit" -Token $a.token -ExpectedStatus 400 -ExpectedCode 'JOB_INVALID_STATE_TRANSITION'
    $null = Invoke-DemoApi -Method PATCH -Path "/employer/jobs/$jobId/resume" -Token $a.token -ExpectedStatus 400 -ExpectedCode 'JOB_INVALID_STATE_TRANSITION'

    Write-Host "W-QA-03 PASS: $($script:AssertionCount) assertions across $($script:RequestCount) HTTP requests."
    [ordered]@{ result = 'PASS'; fixtures = $script:Fixtures; assertions = $script:AssertionCount; requests = $script:RequestCount } | ConvertTo-Json -Depth 8
}
catch {
    # No automatic cleanup: partial state and moderation history remain inspectable.
    Write-Host 'W-QA-03 FAILED. Retained fixture IDs (may be partial):'
    $script:Fixtures | ConvertTo-Json -Depth 8 | Write-Host
    Write-Error -Message $_.Exception.Message -ErrorAction Continue
    exit 1
}
