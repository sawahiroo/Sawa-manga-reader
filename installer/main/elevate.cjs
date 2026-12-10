const { execFile } = require('node:child_process');
const path = require('node:path');

const elevateCommand = [
  "$ErrorActionPreference = 'Stop'",
  'try {',
  '  $options = @{ FilePath = $env:SAWA_ELEVATED_EXE; Verb = "RunAs"; Wait = $true; PassThru = $true; WindowStyle = "Hidden" }',
  '  if ($env:SAWA_ELEVATED_ARGS) { $options.ArgumentList = $env:SAWA_ELEVATED_ARGS }',
  '  $process = Start-Process @options',
  '  exit $process.ExitCode',
  '} catch {',
  '  [Console]::Error.WriteLine($_.Exception.Message)',
  '  $cause = $_.Exception',
  '  while ($cause -and $cause -isnot [System.ComponentModel.Win32Exception]) { $cause = $cause.InnerException }',
  '  if ($cause) { exit $cause.NativeErrorCode }',
  '  exit 1',
  '}'
].join('\n');

function quoteArgument(argument) {
  const value = String(argument);
  if (value && !/[\s"]/.test(value)) return value;
  const escaped = value.replace(/(\\*)"/g, (_match, slashes) => slashes.repeat(2) + '\\"')
    .replace(/\\+$/g, (slashes) => slashes.repeat(2));
  return '"' + escaped + '"';
}

function runElevated(exe, args = [], opts = {}) {
  const env = { ...process.env, ...opts.env };
  let command = exe;
  let commandArgs = args;
  if (process.platform === 'win32') {
    command = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    commandArgs = ['-NoProfile', '-NonInteractive', '-Command', elevateCommand];
    env.SAWA_ELEVATED_EXE = exe;
    env.SAWA_ELEVATED_ARGS = args.map(quoteArgument).join(' ');
  }
  return new Promise((resolve, reject) => {
    execFile(command, commandArgs, { windowsHide: true, env }, (error, stdout, stderr) => {
      if (error) {
        error.stdout = stdout;
        error.stderr = stderr;
        reject(error);
      } else {
        resolve({ stdout, stderr, code: 0 });
      }
    });
  });
}

module.exports = { runElevated };
