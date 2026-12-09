# Keeps a runner PC awake on mains power. Windows 11 sends an idle PC to
# Modern Standby after 30 minutes on AC, with the network off, so its runners
# go offline. On 2026-12-10 NIFELHEIM slept from 04:21 to 09:14 Sydney, and
# the nightly Play bundles waited 4.5 hours for a runner. The screen still
# turns off, and the battery settings stay as they are. A rerun is safe.
$ErrorActionPreference = 'Stop'
if ($env:RUNNER_STAY_AWAKE -eq 'off') { Write-Host 'RUNNER_STAY_AWAKE=off, skipping'; return }
foreach ($setting in 'standby-timeout-ac', 'hibernate-timeout-ac') {
	& powercfg /change $setting 0
	if ($LASTEXITCODE -ne 0) { throw "powercfg /change $setting 0 failed (exit $LASTEXITCODE)." }
}
Write-Host 'Sleep and hibernate on mains power: never'
