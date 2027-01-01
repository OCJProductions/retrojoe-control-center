[CmdletBinding()]
param(
    [Parameter(Mandatory)][ValidatePattern('^[1-9][0-9]{16,19}$')][string] $ApplicationId,
    [Parameter(Mandatory)][ValidatePattern('^[1-9][0-9]{16,19}$')][string] $GuildId,
    [ValidatePattern('^[1-9][0-9]{16,19}$')][string[]] $DeleteChannelId = @(),
    [ValidateRange(1024,65535)][int] $Port = 4321
)

$ErrorActionPreference = 'Stop'
Push-Location -LiteralPath $PSScriptRoot
try {
    npm.cmd run build
    if ($LASTEXITCODE -ne 0) { throw 'Build failed. Run npm.cmd ci and try again.' }

    $launch = [System.Diagnostics.ProcessStartInfo]::new()
    $launch.FileName = (Get-Command node.exe -ErrorAction Stop).Source
    $launch.Arguments = '--experimental-strip-types src/server/index.ts'
    $launch.WorkingDirectory = $PSScriptRoot
    $launch.UseShellExecute = $false
    $launch.EnvironmentVariables['JOE_PROVIDER'] = 'discord'
    $launch.EnvironmentVariables['JOE_HOST'] = '127.0.0.1'
    $launch.EnvironmentVariables['JOE_PORT'] = [string]$Port
    $launch.EnvironmentVariables['JOE_DATA_DIR'] = [IO.Path]::Combine($PSScriptRoot, '.data', 'retrojoe')
    $launch.EnvironmentVariables['JOE_DISCORD_BOT_ID'] = $ApplicationId
    $launch.EnvironmentVariables['JOE_DISCORD_GUILD_ID'] = $GuildId
    $launch.EnvironmentVariables['JOE_DISCORD_DELETE_CHANNELS'] = $DeleteChannelId -join ','
    $launch.EnvironmentVariables['JOE_DISCORD_WRITE_MODE'] = if ($DeleteChannelId.Count) { 'owner-confirmed' } else { 'disabled' }

    $secureToken = Read-Host 'Enter the existing RetroJoe bot token locally' -AsSecureString
    $tokenBuffer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureToken)
    try {
        $launch.EnvironmentVariables['JOE_DISCORD_TOKEN'] = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($tokenBuffer).Trim()
        $retroJoeProcess = [System.Diagnostics.Process]::Start($launch)
    } finally {
        $launch.EnvironmentVariables.Remove('JOE_DISCORD_TOKEN')
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($tokenBuffer)
        $secureToken.Dispose()
    }
    try {
        $retroJoeProcess.WaitForExit()
        if ($retroJoeProcess.ExitCode -ne 0) { throw 'RetroJoe did not start. Review the local error shown above.' }
    } finally {
        $retroJoeProcess.Dispose()
    }
} finally {
    Pop-Location
}
