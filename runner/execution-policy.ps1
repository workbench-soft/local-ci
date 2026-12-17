# The runner writes each default-shell step to _temp\<guid>.ps1 and runs powershell -command ". '<file>'".
# That dot-source obeys the execution policy. Windows 11 ships LocalMachine as Restricted, so FENRIR
# failed every such step with "running scripts is disabled on this system", while NIFELHEIM, set to
# RemoteSigned, passed. Each admin run prints the policy and lifts the scopes that block local scripts.
$blocking = 'Restricted', 'AllSigned'
Write-Host (Get-ExecutionPolicy -List | Out-String)
# Undefined on LocalMachine falls back to Restricted on a Windows client.
if ((Get-ExecutionPolicy -Scope LocalMachine) -in ($blocking + 'Undefined')) {
	try {
		Set-ExecutionPolicy RemoteSigned -Scope LocalMachine -Force -ErrorAction Stop
		Write-Host 'Set the LocalMachine execution policy to RemoteSigned'
	} catch { Write-Warning "Could not set the LocalMachine execution policy: $_" }
}
# The runners run as this user, and a CurrentUser value wins over LocalMachine.
if ((Get-ExecutionPolicy -Scope CurrentUser) -in $blocking) {
	try {
		Set-ExecutionPolicy RemoteSigned -Scope CurrentUser -Force -ErrorAction Stop
		Write-Host 'Set the CurrentUser execution policy to RemoteSigned'
	} catch { Write-Warning "Could not set the CurrentUser execution policy: $_" }
}
# A group policy wins over both, and the install can't change it.
foreach ($scope in 'MachinePolicy', 'UserPolicy') {
	if ((Get-ExecutionPolicy -Scope $scope) -in $blocking) {
		Write-Warning "A group policy holds the execution policy at $scope, so default-shell steps still fail"
	}
}
