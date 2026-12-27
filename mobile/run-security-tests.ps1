$ErrorActionPreference = "Stop"
$exitCode = 1

try {
    $env:PF_OWNER_EMAIL = Read-Host "Owner email"
    $env:PF_OWNER_PASSWORD = [System.Net.NetworkCredential]::new(
        "",
        (Read-Host "Owner password" -AsSecureString)
    ).Password

    $env:PF_MEMBER_EMAIL = Read-Host "Family member email"
    $env:PF_MEMBER_PASSWORD = [System.Net.NetworkCredential]::new(
        "",
        (Read-Host "Family member password" -AsSecureString)
    ).Password

    node (Join-Path $PSScriptRoot "security.test.cjs")

    $exitCode = $LASTEXITCODE
}
finally {
    Remove-Item Env:PF_OWNER_EMAIL,
                Env:PF_OWNER_PASSWORD,
                Env:PF_MEMBER_EMAIL,
                Env:PF_MEMBER_PASSWORD -ErrorAction SilentlyContinue
}

exit $exitCode