$ErrorActionPreference = "Stop"

Push-Location $PSScriptRoot

try {
    if (-not (Test-Path ".env.development.local")) {
        throw "Test Firebase configuration is missing."
    }

    $env:PF_TEST_OWNER_EMAIL = Read-Host "Test owner email"
    $env:PF_TEST_OWNER_PASSWORD = Read-Host "Test owner password" -MaskInput

    $env:PF_TEST_MEMBER_EMAIL = Read-Host "Test member email"
    $env:PF_TEST_MEMBER_PASSWORD = Read-Host "Test member password" -MaskInput

    node --env-file=.env.development.local feature-security.test.cjs

    if ($LASTEXITCODE -ne 0) {
        throw "Feature security verification failed."
    }
}
finally {
    Remove-Item Env:PF_TEST_OWNER_EMAIL -ErrorAction SilentlyContinue
    Remove-Item Env:PF_TEST_OWNER_PASSWORD -ErrorAction SilentlyContinue
    Remove-Item Env:PF_TEST_MEMBER_EMAIL -ErrorAction SilentlyContinue
    Remove-Item Env:PF_TEST_MEMBER_PASSWORD -ErrorAction SilentlyContinue

    Pop-Location
}