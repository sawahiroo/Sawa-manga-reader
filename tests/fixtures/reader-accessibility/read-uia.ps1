param([string]$Handle, [string]$Name)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$root = [Windows.Automation.AutomationElement]::FromHandle([IntPtr][long]$Handle)
$condition = [Windows.Automation.PropertyCondition]::new([Windows.Automation.AutomationElement]::NameProperty, $Name)
$control = $root.FindFirst([Windows.Automation.TreeScope]::Descendants, $condition)
if ($null -eq $control) { exit 2 }
@{
    type = $control.Current.ControlType.ProgrammaticName
    keyboard = $control.Current.IsKeyboardFocusable
    focused = $control.Current.HasKeyboardFocus
} | ConvertTo-Json -Compress
