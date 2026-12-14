const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

// Request rights on existing Win32 handles. fs.access does not evaluate these ACL rights on Windows.
const WINDOWS_CHECK = `
$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = New-Object Text.UTF8Encoding($false)
[Console]::OutputEncoding = New-Object Text.UTF8Encoding($false)
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;
public static class SawaNamingRights {
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true, ExactSpelling = true)]
  static extern SafeFileHandle CreateFileW(string path, uint access, uint share, IntPtr security, uint creation, uint flags, IntPtr template);
  public static int Check(string path, uint access) {
    const uint shareAll = 7, openExisting = 3, openDirectoryOrLink = 0x02200000;
    using (var handle = CreateFileW(path, access, shareAll, IntPtr.Zero, openExisting, openDirectoryOrLink, IntPtr.Zero)) {
      return handle.IsInvalid ? Marshal.GetLastWin32Error() : 0;
    }
  }
}
'@
$checks = ConvertFrom-Json ([Console]::In.ReadToEnd())
$results = @()
foreach ($check in $checks) {
  $remove = [SawaNamingRights]::Check($check.source, 0x10000)
  if ($remove -eq 5) { $remove = [SawaNamingRights]::Check($check.sourceParent, 0x40) }
  $addRight = if ($check.directory) { 4 } else { 2 }
  $add = [SawaNamingRights]::Check($check.destinationParent, $addRight)
  $results += ,@($remove, $add)
}
ConvertTo-Json -InputObject $results -Compress
`;

function checkWindowsPermissions(entries) {
  return new Promise((resolve) => {
    const executable = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    const child = spawn(executable, ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(WINDOWS_CHECK, 'utf16le').toString('base64')],
      { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
    let output = '';
    const unavailable = () => resolve(entries.map(() => ['PERMISSIONS_UNKNOWN']));
    const timeout = setTimeout(() => child.kill(), 10000);
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (text) => { output += text; });
    child.stdin.on('error', () => {});
    child.on('error', unavailable);
    child.on('close', (code) => {
      clearTimeout(timeout);
      if (code !== 0) return unavailable();
      try {
        const result = JSON.parse(output.trim());
        if (!Array.isArray(result) || result.length !== entries.length || result.some(row => !Array.isArray(row) || row.length !== 2)) return unavailable();
        resolve(result.map(([remove, add]) => [
          ...(remove === 32 || add === 32 ? ['PATH_BUSY'] : []),
          ...(remove !== 0 && remove !== 32 ? ['SOURCE_PERMISSION'] : []),
          ...(add !== 0 && add !== 32 ? ['DESTINATION_PERMISSION'] : [])
        ]));
      } catch (_error) {
        unavailable();
      }
    });
    child.stdin.end(JSON.stringify(entries.map(({ source, sourceParent, destinationParent, directory }) => ({
      source: path.toNamespacedPath(source), sourceParent: path.toNamespacedPath(sourceParent),
      destinationParent: path.toNamespacedPath(destinationParent), directory
    }))));
  });
}

async function checkNamingPermissions(entries, io = fs.promises, platform = process.platform) {
  if (!entries.length) return [];
  if (platform === 'win32') return checkWindowsPermissions(entries);
  const { W_OK, X_OK } = fs.constants;
  const uid = process.getuid();
  const parentAccess = new Map();
  function canWrite(directory) {
    if (!parentAccess.has(directory)) parentAccess.set(directory, io.access(directory, W_OK | X_OK).then(() => true, () => false));
    return parentAccess.get(directory);
  }
  const results = [];
  for (const { sourceParent, destinationParent, parentStat, sourceStat } of entries) {
    const sticky = (parentStat.mode & 0o1000) && uid !== 0 && uid !== parentStat.uid && uid !== sourceStat.uid;
    results.push([
      ...((sticky || !await canWrite(sourceParent)) ? ['SOURCE_PERMISSION'] : []),
      ...(!await canWrite(destinationParent) ? ['DESTINATION_PERMISSION'] : [])
    ]);
  }
  return results;
}

module.exports = { checkNamingPermissions };
