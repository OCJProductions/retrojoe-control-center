[CmdletBinding()]
param([switch] $Stop, [switch] $Configure, [switch] $SaveOnly, [switch] $ReadOnly, [switch] $NoBrowser,
    [ValidateRange(1024, 65535)] [int] $Port = 4321)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$workspace = $PSScriptRoot
$base = 'http://127.0.0.1:' + $Port
$dataDir = Join-Path $workspace '.data\retrojoe'
$profilePath = Join-Path $dataDir 'desktop-profile.json'
$credentialPath = Join-Path $dataDir 'desktop-credential.xml'
$keyPath = Join-Path $dataDir 'local-access.txt'
$portableNode = Join-Path $workspace 'runtime\node.exe'

function Show-Notice([string] $Message, [string] $Icon = 'Information') {
    $null = [System.Windows.Forms.MessageBox]::Show($Message, 'RetroJoe', 'OK', $Icon)
}

function Show-Setup($Profile) {
    $form = [System.Windows.Forms.Form]::new()
    $form.Text = 'Set up RetroJoe'
    $form.Size = [System.Drawing.Size]::new(490, 315)
    $form.StartPosition = 'CenterScreen'
    $form.FormBorderStyle = 'FixedDialog'
    $form.MaximizeBox = $false
    $form.MinimizeBox = $false
    $form.ShowInTaskbar = $true
    $labels = @('Discord Application ID', 'Discord Server ID', 'Current RetroJoe bot token')
    $fields = @()
    for ($index = 0; $index -lt $labels.Count; $index++) {
        $label = [System.Windows.Forms.Label]::new()
        $label.Text = $labels[$index]
        $label.SetBounds(20, (20 + 54 * $index), 432, 18)
        $form.Controls.Add($label)
        $entry = [System.Windows.Forms.TextBox]::new()
        $entry.SetBounds(20, (39 + 54 * $index), 432, 24)
        $entry.AccessibleName = $labels[$index]
        $form.Controls.Add($entry)
        $fields += $entry
    }
    $fields[0].Text = [string]$Profile.ApplicationId
    $fields[1].Text = [string]$Profile.GuildId
    $fields[0].ReadOnly = [bool]$Profile.ApplicationId
    $fields[1].ReadOnly = [bool]$Profile.GuildId
    $fields[2].UseSystemPasswordChar = $true
    $fields[2].MaxLength = 250
    $tip = [System.Windows.Forms.Label]::new()
    $tip.Text = 'Windows encrypts the saved token for this account and computer.'
    $tip.SetBounds(20, 193, 432, 30)
    $form.Controls.Add($tip)
    $save = [System.Windows.Forms.Button]::new()
    $save.Text = if ($SaveOnly) { 'Save token' } else { 'Save and open' }
    $save.SetBounds(226, 229, 127, 30)
    $save.DialogResult = 'OK'
    $cancel = [System.Windows.Forms.Button]::new()
    $cancel.Text = 'Cancel'
    $cancel.SetBounds(363, 229, 89, 30)
    $cancel.DialogResult = 'Cancel'
    $form.Controls.Add($save)
    $form.Controls.Add($cancel)
    $form.AcceptButton = $save
    $form.CancelButton = $cancel
    $form.ActiveControl = if ($fields[0].ReadOnly) { $fields[2] } else { $fields[0] }

    try {
        while ($form.ShowDialog() -eq 'OK') {
            $applicationId = $fields[0].Text.Trim()
            $guildId = $fields[1].Text.Trim()
            if ($applicationId -notmatch '^[1-9][0-9]{16,19}$' -or $guildId -notmatch '^[1-9][0-9]{16,19}$') {
                Show-Notice 'Enter the numeric Application ID and Server ID from Discord.' 'Warning'
                continue
            }
            if ($fields[2].Text.Trim() -notmatch '^[A-Za-z0-9_.-]{35,250}$') {
                Show-Notice 'Enter the current RetroJoe bot token in the masked field.' 'Warning'
                continue
            }
            $profile = [pscustomobject]@{ ApplicationId = $applicationId; GuildId = $guildId }
            $secret = ConvertTo-SecureString -String $fields[2].Text.Trim() -AsPlainText -Force
            $fields[2].Clear()
            $temp = Join-Path $dataDir ('credential-' + [guid]::NewGuid().ToString('N') + '.tmp')
            try {
                [System.Management.Automation.PSCredential]::new('RetroJoe', $secret) | Export-Clixml -LiteralPath $temp
                Move-Item -LiteralPath $temp -Destination $credentialPath -Force
                $profile | ConvertTo-Json | Set-Content -LiteralPath $profilePath -Encoding UTF8
            } finally {
                $secret.Dispose()
                if (Test-Path -LiteralPath $temp) { Remove-Item -LiteralPath $temp }
            }
            return $profile
        }
    } finally {
        $form.Dispose()
    }
}

function Read-Health {
    try { Invoke-RestMethod -Uri ($base + '/api/health') -TimeoutSec 2 } catch { $null }
}

function Get-VerifiedStatus($Profile, $Health) {
    if ($Health.mode -ne 'discord' -or !(Test-Path -LiteralPath $keyPath)) {
        throw "Port $Port is in use by a different application. Use an available loopback port."
    }
    $key = [IO.File]::ReadAllText($keyPath).Trim()
    $web = [Microsoft.PowerShell.Commands.WebRequestSession]::new()
    $session = Invoke-RestMethod -Uri ($base + '/api/v1/session') -Method Post -WebSession $web -Headers @{Origin=$base} -ContentType 'application/json' -Body (@{key=$key} | ConvertTo-Json -Compress) -TimeoutSec 10
    try {
        $status = Invoke-RestMethod -Uri ($base + '/api/v1/status') -WebSession $web -TimeoutSec 10
        if ($status.bot.id -ne $Profile.ApplicationId -or $status.bot.guildId -ne $Profile.GuildId) {
            throw "The instance on port $Port uses a different Discord application or server."
        }
        return $status
    } finally {
        try { $null = Invoke-RestMethod -Uri ($base + '/api/v1/logout') -Method Post -WebSession $web -Headers @{Origin=$base; 'x-joe-csrf'=$session.csrf} -ContentType 'application/json' -Body '{}' -TimeoutSec 4 } catch {}
        $key = $null
    }
}

function Ensure-Build {
    if (Test-Path -LiteralPath $portableNode) {
        if (!(Test-Path -LiteralPath 'dist\index.html') -or !(Test-Path -LiteralPath 'node_modules\fastify\package.json')) {
            throw 'Extract the entire RetroJoe release ZIP to a writable folder before opening it.'
        }
        return
    }
    if (!(Get-Command node.exe -ErrorAction SilentlyContinue)) { throw 'Install a supported Node.js LTS (22.17 or newer) and open RetroJoe again.' }
    $lockHash = (Get-FileHash -LiteralPath (Join-Path $workspace 'package-lock.json')).Hash
    $stamp = Join-Path $dataDir 'desktop-build.txt'
    $lastBuild = if (Test-Path -LiteralPath $stamp) { (Get-Content -LiteralPath $stamp -Raw).Trim() } else { '' }
    if ($lastBuild -ne $lockHash -or !(Test-Path -LiteralPath 'node_modules\vite\package.json')) {
        Write-Host 'Installing the locked RetroJoe dependencies...'
        npm.cmd ci --no-fund --no-audit
        if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed. Check the internet connection and try Open RetroJoe again.' }
    }
    $built = Get-Item -LiteralPath 'dist\index.html' -ErrorAction SilentlyContinue
    $latest = Get-ChildItem -LiteralPath 'src' -File -Recurse | Sort-Object LastWriteTimeUtc -Descending | Select-Object -First 1
    if (!$built -or $lastBuild -ne $lockHash -or $built.LastWriteTimeUtc -lt $latest.LastWriteTimeUtc) {
        Write-Host 'Building the local dashboard...'
        npm.cmd run build
        if ($LASTEXITCODE -ne 0) { throw 'The RetroJoe dashboard build failed. The error is shown in this window.' }
        Set-Content -LiteralPath $stamp -Value $lockHash
    }
}

function Start-DesktopServer($Profile) {
    try { $stored = Import-Clixml -LiteralPath $credentialPath } catch {
        throw 'The saved token could not be opened by this Windows account. Double-click Set up RetroJoe to save it again.'
    }
    if ($stored -isnot [System.Management.Automation.PSCredential]) {
        throw 'The saved token is invalid. Double-click Set up RetroJoe to replace it.'
    }
    $launch = [System.Diagnostics.ProcessStartInfo]::new()
    $launch.FileName = if (Test-Path -LiteralPath $portableNode) { $portableNode } else { (Get-Command node.exe).Source }
    $launch.Arguments = '--experimental-strip-types src/server/index.ts'
    $launch.WorkingDirectory = $workspace
    $launch.UseShellExecute = $false
    $launch.CreateNoWindow = $true
    $launch.RedirectStandardError = $true
    $launch.EnvironmentVariables['JOE_PROVIDER'] = 'discord'
    $launch.EnvironmentVariables['JOE_HOST'] = '127.0.0.1'
    $launch.EnvironmentVariables['JOE_PORT'] = [string]$Port
    $launch.EnvironmentVariables['JOE_DATA_DIR'] = $dataDir
    $launch.EnvironmentVariables['JOE_DESKTOP'] = '1'
    $launch.EnvironmentVariables['JOE_DISCORD_BOT_ID'] = $Profile.ApplicationId
    $launch.EnvironmentVariables['JOE_DISCORD_GUILD_ID'] = $Profile.GuildId
    $launch.EnvironmentVariables['JOE_DISCORD_DELETE_CHANNELS'] = ''
    $launch.EnvironmentVariables['JOE_DISCORD_WRITE_MODE'] = if ($ReadOnly) { 'disabled' } else { 'owner-confirmed-guild' }
    $launch.EnvironmentVariables['JOE_DISCORD_SCAN_LIMIT'] = '20000'
    $buffer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($stored.Password)
    try {
        $launch.EnvironmentVariables['JOE_DISCORD_TOKEN'] = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($buffer)
        $child = [System.Diagnostics.Process]::Start($launch)
    } finally {
        $launch.EnvironmentVariables.Remove('JOE_DISCORD_TOKEN')
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($buffer)
        $stored.Password.Dispose()
    }
    try {
        for ($attempt = 0; $attempt -lt 32; $attempt++) {
            if ($child.HasExited) {
                $errorText = $child.StandardError.ReadToEnd().Trim()
                if ($errorText -match 'credential|token|authentication') {
                    throw 'Discord did not accept the saved credential. Verify it in Discord and use Set up RetroJoe to save the current token.'
                }
                if ($errorText) { throw $errorText }
                throw 'RetroJoe stopped before the dashboard was ready.'
            }
            $health = Read-Health
            if ($health) { return $health }
            Start-Sleep -Milliseconds 450
        }
        throw 'RetroJoe is taking longer than expected to connect. Check the internet connection and open it again.'
    } finally {
        $child.Dispose()
    }
}

function Open-Dashboard($Health) {
    if (!$Health.desktop) {
        Start-Process -FilePath ($base + '/') -WindowStyle Normal
        return
    }
    $key = [IO.File]::ReadAllText($keyPath).Trim()
    try {
        $entry = Invoke-RestMethod -Uri ($base + '/api/v1/desktop/ticket') -Method Post -Headers @{Origin=$base} -ContentType 'application/json' -Body (@{key=$key} | ConvertTo-Json -Compress) -TimeoutSec 10
        if ($entry.ticket -notmatch '^[A-Za-z0-9_-]{43}$') { throw 'The dashboard did not supply a valid one-time launch link.' }
        Start-Process -FilePath ($base + '/#open=' + $entry.ticket) -WindowStyle Normal
    } finally {
        $key = $null
    }
}

function Stop-Dashboard {
    $health = Read-Health
    if (!$health) { Show-Notice 'RetroJoe is already stopped.'; return }
    $profile = if (Test-Path -LiteralPath $profilePath) { Get-Content -LiteralPath $profilePath -Raw | ConvertFrom-Json }
    if (!$profile) { throw 'Run Open RetroJoe to configure this Windows workspace first.' }
    $null = Get-VerifiedStatus $profile $health
    $key = [IO.File]::ReadAllText($keyPath).Trim()
    $web = [Microsoft.PowerShell.Commands.WebRequestSession]::new()
    $session = Invoke-RestMethod -Uri ($base + '/api/v1/session') -Method Post -Headers @{Origin=$base} -WebSession $web -ContentType 'application/json' -Body (@{key=$key} | ConvertTo-Json -Compress) -TimeoutSec 10
    try {
        if (!$health.desktop) {
            $jobs = Invoke-RestMethod -Uri ($base + '/api/v1/jobs') -WebSession $web -TimeoutSec 10
            if (@($jobs) | Where-Object state -In @('queued', 'running', 'rate_limited', 'cancelling')) {
                throw 'A delete job is still active. Cancel it in the dashboard or wait for it to finish before stopping RetroJoe.'
            }
            $listeners = @(Get-NetTCPConnection -LocalAddress '127.0.0.1' -LocalPort $Port -State Listen)
            if ($listeners.Count -ne 1) { throw 'The earlier RetroJoe process could not be isolated. Use its original PowerShell window to stop it.' }
            $legacy = Get-CimInstance Win32_Process -Filter ('ProcessId = ' + $listeners[0].OwningProcess)
            if ($legacy.Name -ne 'node.exe' -or $legacy.CommandLine -notmatch 'src/server/index\.ts') {
                throw 'The earlier RetroJoe process could not be verified. Use its original PowerShell window to stop it.'
            }
            Stop-Process -Id $legacy.ProcessId
            Show-Notice 'The earlier RetroJoe instance is stopped. Double-click Open RetroJoe to start the desktop version.'
            return
        }
        try {
            $null = Invoke-RestMethod -Uri ($base + '/api/v1/desktop/stop') -Method Post -WebSession $web -Headers @{Origin=$base; 'x-joe-csrf'=$session.csrf} -ContentType 'application/json' -Body '{}' -TimeoutSec 10
        } catch {
            if ($_.Exception.Response -and [int]$_.Exception.Response.StatusCode -eq 409) {
                throw 'A delete job is still active. Cancel it in the dashboard or wait for it to finish before stopping RetroJoe.'
            }
            throw
        }
        Show-Notice 'RetroJoe has stopped accepting requests.'
    } finally {
        try { $null = Invoke-RestMethod -Uri ($base + '/api/v1/logout') -Method Post -WebSession $web -Headers @{Origin=$base; 'x-joe-csrf'=$session.csrf} -ContentType 'application/json' -Body '{}' -TimeoutSec 2 } catch {}
        $key = $null
    }
}

Push-Location -LiteralPath $workspace
$mutex = $null
$ownsMutex = $false
try {
    $mutex = [System.Threading.Mutex]::new($false, ('Local\OCJ-RetroJoe-Desktop-' + $Port))
    try { $ownsMutex = $mutex.WaitOne(0) } catch [System.Threading.AbandonedMutexException] { $ownsMutex = $true }
    if (!$ownsMutex) { Show-Notice 'RetroJoe is already opening or closing. Wait for that window to finish.'; return }
    if ($Stop) { Stop-Dashboard; return }
    $null = New-Item -ItemType Directory -Path $dataDir -Force
    $profile = if (Test-Path -LiteralPath $profilePath) { Get-Content -LiteralPath $profilePath -Raw | ConvertFrom-Json }
    if ($Configure -or !$profile -or !(Test-Path -LiteralPath $credentialPath)) {
        $profile = Show-Setup $profile
        if (!$profile) { return }
    }
    if ($SaveOnly) { return }
    $health = Read-Health
    if (!$health) {
        Ensure-Build
        Write-Host 'Connecting to Discord...'
        $health = Start-DesktopServer $profile
    }
    $verified = Get-VerifiedStatus $profile $health
    if ($ReadOnly -and $verified.deleteEnabled) { throw 'Stop the active write-enabled workspace before launching read-only.' }
    if (!$NoBrowser) { Open-Dashboard $health }
} catch {
    Show-Notice $_.Exception.Message 'Error'
    exit 1
} finally {
    if ($ownsMutex) { $mutex.ReleaseMutex() }
    if ($mutex) { $mutex.Dispose() }
    Pop-Location
}
