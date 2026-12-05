$script:effects = [Collections.Generic.List[string]]::new()
$script:registeredTask = $null
function Assert-RunnerServiceAdministrator { param($Identity) }
function Protect-RunnerServiceDirectory { param($Path, $OperatorSid); $script:effects.Add($Path) }
function Get-RunnerCommandProcessor { return 'C:\Windows\System32\cmd.exe' }
function New-ScheduledTaskAction { param($Execute, $Argument, $WorkingDirectory); return @{ Execute = $Execute; Arguments = $Argument; WorkingDirectory = $WorkingDirectory } }
function New-ScheduledTaskTrigger { param([switch]$AtStartup, [switch]$AtLogOn, $User); return @{ Startup = $AtStartup; Logon = $AtLogOn; User = $User } }
function New-ScheduledTaskPrincipal { param($UserId, $LogonType, $RunLevel); return @{ UserId = $UserId; LogonType = $LogonType; RunLevel = $RunLevel } }
function New-ScheduledTaskSettingsSet { return @{} }
function Register-ScheduledTask { param($TaskName, $Action, $Trigger, $Principal, $Settings, [switch]$Force); $script:effects.Add('register'); $script:registeredTask = @{ Action = $Action; Triggers = $Trigger; Principal = $Principal } }
function Start-ScheduledTask { param($TaskName); $script:effects.Add('start') }
$directory = Join-Path ([IO.Path]::GetTempPath()) 'a user folder\member-runner'
$work = Join-Path ([IO.Path]::GetTempPath()) 'member-work'
$identity = @{ Name = 'WORKSTATION\Operator'; User = 'operator-sid' }
Start-RunnerServiceTask $null $directory $work $identity
Assert-ServiceTest (($script:effects -join '|') -eq "$directory|$work|register|start") 'Both folders are protected before scheduling'
Assert-ServiceTest ($script:registeredTask.Action.Execute -eq 'C:\Windows\System32\cmd.exe') 'The task uses an absolute Windows command processor'
$expectedArguments = '/d /s /c ""' + (Join-Path $directory 'run.cmd') + '""'
Assert-ServiceTest ($script:registeredTask.Action.Arguments -eq $expectedArguments) 'The batch path is quoted, including spaces'
Assert-ServiceTest ($script:registeredTask.Principal.LogonType -eq 'S4U' -and $script:registeredTask.Principal.RunLevel -eq 'Limited') 'Runtime has limited rights without a stored password'
Assert-ServiceTest ($script:registeredTask.Triggers.Count -eq 2) 'The runner starts at boot and login'
$script:effects.Clear()
Start-RunnerServiceTask @{ State = 'Running' } $directory $work $identity
Assert-ServiceTest ($script:effects.Count -eq 0) 'A running task is neither restarted nor changed'
function Get-CimInstance { param($ClassName, $Filter); return @{ ExecutablePath = 'wrong-listener' } }
Assert-ServiceThrows { Assert-RunnerServiceRunning @{ State = 'Ready' } $directory } 'not running'
Assert-ServiceThrows { Assert-RunnerServiceRunning @{ State = 'Running' } $directory } 'not started'
function Get-CimInstance { param($ClassName, $Filter); return @{ ExecutablePath = (Join-Path $directory 'bin\Runner.Listener.exe') } }
Assert-RunnerServiceRunning @{ State = 'Running' } $directory
