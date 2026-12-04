// Copyright (c) Microsoft Corporation. All rights reserved. Licensed under the MIT license.
// See LICENSE in the project root for license information.

import { pathToFileURL } from 'node:url';

import { Import } from '@rushstack/node-core-library';

// The job handle is noninheritable and owned only by PowerShell. Terminating that
// owner closes the last handle and kills every descendant, even after its parent exits.
const SCRIPT: string = String.raw`
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.ComponentModel;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
public static class OwnedJob {
  [StructLayout(LayoutKind.Sequential)] struct Limits {
    public long ProcessTime, JobTime;
    public uint Flags;
    public UIntPtr MinWorkingSet, MaxWorkingSet;
    public uint ActiveLimit;
    public UIntPtr Affinity;
    public uint Priority, Scheduling;
  }
  [StructLayout(LayoutKind.Sequential)] struct Counters {
    public ulong ReadOperations, WriteOperations, OtherOperations, ReadBytes, WriteBytes, OtherBytes;
  }
  [StructLayout(LayoutKind.Sequential)] struct ExtendedLimits {
    public Limits Basic;
    public Counters IO;
    public UIntPtr ProcessMemory, JobMemory, PeakProcessMemory, PeakJobMemory;
  }
  [StructLayout(LayoutKind.Sequential)] struct Accounting {
    public long UserTime, KernelTime, PeriodUserTime, PeriodKernelTime;
    public uint PageFaults, TotalProcesses, ActiveProcesses, TerminatedProcesses;
  }
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct Startup {
    public uint Size;
    public string Reserved, Desktop, Title;
    public uint X, Y, XSize, YSize, XCount, YCount, Fill, Flags;
    public ushort Show, ReservedSize;
    public IntPtr ReservedPointer, Input, Output, Error;
  }
  [StructLayout(LayoutKind.Sequential)] struct ProcessInfo {
    public IntPtr Process, Thread;
    public uint ProcessId, ThreadId;
  }
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, ExactSpelling = true, SetLastError = true)] static extern IntPtr CreateJobObjectW(IntPtr attributes, string name);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool SetInformationJobObject(IntPtr job, int type, ref ExtendedLimits value, uint size);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool QueryInformationJobObject(IntPtr job, int type, out Accounting value, uint size, IntPtr returned);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, ExactSpelling = true, SetLastError = true)] static extern bool CreateProcessW(string application, StringBuilder command, IntPtr processAttributes, IntPtr threadAttributes, bool inherit, uint flags, IntPtr environment, string cwd, ref Startup startup, out ProcessInfo process);
  [DllImport("kernel32.dll", SetLastError = true)] static extern uint ResumeThread(IntPtr thread);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool GetExitCodeProcess(IntPtr process, out uint code);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool TerminateJobObject(IntPtr job, uint code);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool TerminateProcess(IntPtr process, uint code);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool CloseHandle(IntPtr handle);
  [DllImport("kernel32.dll")] static extern IntPtr GetCurrentProcess();
  [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr GetStdHandle(int type);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool DuplicateHandle(IntPtr source, IntPtr handle, IntPtr target, out IntPtr duplicate, uint access, bool inherit, uint options);
  static void Check(bool success, string operation) {
    if (!success) throw new Win32Exception(Marshal.GetLastWin32Error(), operation);
  }
  static IntPtr InheritedStandardHandle(int type) {
    IntPtr result;
    Check(DuplicateHandle(GetCurrentProcess(), GetStdHandle(type), GetCurrentProcess(), out result, 0, true, 2), "Duplicate standard handle");
    return result;
  }
  static string Quote(string value) {
    StringBuilder result = new StringBuilder("\"");
    int slashes = 0;
    foreach (char character in value) {
      if (character == '\\') { slashes++; continue; }
      if (character == '"') result.Append('\\', slashes * 2 + 1);
      else result.Append('\\', slashes);
      result.Append(character);
      slashes = 0;
    }
    result.Append('\\', slashes * 2);
    return result.Append('"').ToString();
  }
  public static int Run(string executable, string[] arguments, int timeout) {
    IntPtr job = CreateJobObjectW(IntPtr.Zero, null);
    Check(job != IntPtr.Zero, "Create owned job");
    ProcessInfo process = new ProcessInfo();
    Startup startup = new Startup();
    bool created = false, assigned = false;
    try {
      ExtendedLimits limits = new ExtendedLimits();
      limits.Basic.Flags = 0x2000; // JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE; no breakaway permission.
      Check(SetInformationJobObject(job, 9, ref limits, (uint)Marshal.SizeOf(typeof(ExtendedLimits))), "Configure owned job");
      startup.Size = (uint)Marshal.SizeOf(typeof(Startup));
      startup.Flags = 0x100;
      startup.Input = InheritedStandardHandle(-10);
      startup.Output = InheritedStandardHandle(-11);
      startup.Error = InheritedStandardHandle(-12);
      StringBuilder command = new StringBuilder(Quote(executable));
      foreach (string argument in arguments) command.Append(" ").Append(Quote(argument));
      Check(CreateProcessW(executable, command, IntPtr.Zero, IntPtr.Zero, true, 4, IntPtr.Zero, null, ref startup, out process), "Create suspended owned process");
      created = true;
      Check(AssignProcessToJobObject(job, process.Process), "Assign suspended process to owned job");
      assigned = true;
      Check(ResumeThread(process.Thread) != UInt32.MaxValue, "Resume owned process");
      Stopwatch clock = Stopwatch.StartNew();
      bool terminated = false;
      while (true) {
        Accounting accounting;
        Check(QueryInformationJobObject(job, 1, out accounting, (uint)Marshal.SizeOf(typeof(Accounting)), IntPtr.Zero), "Query owned job");
        if (accounting.ActiveProcesses == 0) break;
        if (!terminated && clock.ElapsedMilliseconds >= timeout) {
          Check(TerminateJobObject(job, 124), "Terminate expired owned job");
          terminated = true;
        }
        if (terminated && clock.ElapsedMilliseconds >= (long)timeout + 5000) throw new TimeoutException("Owned job did not drain after termination");
        Thread.Sleep(20);
      }
      uint code;
      Check(GetExitCodeProcess(process.Process, out code), "Read owned process exit code");
      return terminated ? 124 : unchecked((int)code);
    } finally {
      try {
        if (created && !assigned) Check(TerminateProcess(process.Process, 125), "Terminate unassigned suspended process");
      } finally {
        if (startup.Input != IntPtr.Zero) CloseHandle(startup.Input);
        if (startup.Output != IntPtr.Zero) CloseHandle(startup.Output);
        if (startup.Error != IntPtr.Zero) CloseHandle(startup.Error);
        if (process.Thread != IntPtr.Zero) CloseHandle(process.Thread);
        if (process.Process != IntPtr.Zero) CloseHandle(process.Process);
        Check(CloseHandle(job), "Close owned job");
      }
    }
  }
}
'@
$spec = $env:SPFX_OWNED_JOB | ConvertFrom-Json
exit ([OwnedJob]::Run($spec.node, [string[]]$spec.arguments, [int]$spec.timeout))
`;

export function windowsJobInvocation(
  command: string,
  args: readonly string[],
  environment: NodeJS.ProcessEnv,
  timeoutMs: number,
  compilerScratch: string
): { command: string; args: string[]; environment: NodeJS.ProcessEnv } {
  const library: string = Import.resolveModule({
    modulePath: '@rushstack/node-core-library',
    baseFolderPath: __dirname
  });
  const bootstrap: string = `import {Executable} from ${JSON.stringify(pathToFileURL(library).href)};
const spec = JSON.parse(process.env.SPFX_OWNED_JOB);
for (const key of ['TEMP', 'TMP', 'TMPDIR']) {
  if (spec.temporary[key] === undefined) delete process.env[key];
  else process.env[key] = spec.temporary[key];
}
delete process.env.SPFX_OWNED_JOB;
const child = Executable.spawn(spec.command, spec.args, {environment: process.env, stdio: ['ignore', 'inherit', 'inherit']});
child.once('error', error => { console.error(error.message); process.exitCode = 1; });
child.once('exit', (code, signal) => { process.exitCode = code ?? 1; });`;
  // ProcessEnv is an index signature in the shared strict tsconfig.
  /* eslint-disable dot-notation */
  return {
    command: `${environment['SystemRoot'] || environment['SYSTEMROOT'] || 'C:/Windows'}/System32/WindowsPowerShell/v1.0/powershell.exe`,
    args: [
      '-NoLogo',
      '-NoProfile',
      '-NonInteractive',
      '-ExecutionPolicy',
      'Bypass',
      '-EncodedCommand',
      Buffer.from(SCRIPT, 'utf16le').toString('base64')
    ],
    environment: {
      ...environment,
      TEMP: compilerScratch,
      TMP: compilerScratch,
      TMPDIR: compilerScratch,
      SPFX_OWNED_JOB: JSON.stringify({
        node: process.execPath,
        arguments: ['--input-type=module', '-e', bootstrap],
        timeout: timeoutMs,
        command,
        args,
        temporary: { TEMP: environment['TEMP'], TMP: environment['TMP'], TMPDIR: environment['TMPDIR'] }
      })
    }
  };
  /* eslint-enable dot-notation */
}
