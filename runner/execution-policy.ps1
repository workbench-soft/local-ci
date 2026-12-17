# GitHub writes each PowerShell step to a temp .ps1 file and dot-sources it with Windows PowerShell.
# FENRIR-3 failed those steps with "running scripts is disabled", since Windows client editions
# ship with the Restricted policy. NIFELHEIM runs RemoteSigned: local scripts run, and a downloaded
# script still needs a signature. The key is the one Windows PowerShell reads, whichever shell runs this.
$key = 'HKLM:\SOFTWARE\Microsoft\PowerShell\1\ShellIds\Microsoft.PowerShell'
$policy = (Get-ItemProperty -Path $key -Name ExecutionPolicy -ErrorAction SilentlyContinue).ExecutionPolicy
if (-not $policy) { $policy = 'Undefined' }
Write-Host "Windows PowerShell execution policy for the machine: $policy"
if ($policy -notin 'Restricted', 'AllSigned', 'Undefined') { return }
try {
	Set-ItemProperty -Path $key -Name ExecutionPolicy -Value RemoteSigned -ErrorAction Stop
	Write-Host 'Set the machine execution policy to RemoteSigned'
} catch {
	# A group policy wins over this key. The install goes on, and the log shows why steps fail.
	Write-Warning "Could not set the execution policy: $($_.Exception.Message)"
}
