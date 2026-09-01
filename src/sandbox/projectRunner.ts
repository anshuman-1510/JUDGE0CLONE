import Docker from 'dockerode';
import * as fs from 'fs';
import * as path from 'path';
import AdmZip from 'adm-zip';
import { config } from '../config/config';
import { LanguageDef } from '../languages/types';

const docker = new Docker({ socketPath: config.sandbox.dockerSocket });

export interface ProjectRunParams {
  id: string;
  language: LanguageDef;
  archive: Buffer;
  setupCommand: string | null;
  buildCommand: string | null;
  runCommand: string | null;
  workingDirectory: string;
  stdin: string;
  enableNetwork: boolean;
  cpuTimeLimitSec: number;
  wallTimeLimitSec: number;
  memoryLimitKb: number;
  maxProcesses: number;
}

export interface ProjectRunResult {
  status: 'COMPLETED' | 'BUILD_ERROR' | 'RUNTIME_ERROR' | 'TIME_LIMIT_EXCEEDED' | 'INTERNAL_ERROR';
  buildOutput: string;
  stdout: string;
  stderr: string;
  exitCode: number | null;
  timeSec: number;
  memoryKb: number;
}

function shellQuote(s: string): string {
  return `'${s.replace(/'/g, `'\\''`)}'`;
}

function safeWorkingDirectory(value: string): string {
  const normalized = value.trim() || '.';
  if (path.isAbsolute(normalized)) throw new Error('working_directory must be relative');
  const resolved = path.posix.normalize(normalized);
  if (resolved === '..' || resolved.startsWith('../')) throw new Error('working_directory escapes project root');
  return resolved;
}

function extractZipSafely(archive: Buffer, dest: string): void {
  const zip = new AdmZip(archive);
  for (const entry of zip.getEntries()) {
    const name = entry.entryName.replace(/\\/g, '/');
    if (!name || name.startsWith('/') || name.includes('\0')) throw new Error(`Rejected archive entry: ${name}`);
    const resolved = path.resolve(dest, name);
    if (resolved !== path.resolve(dest) && !resolved.startsWith(path.resolve(dest) + path.sep)) {
      throw new Error(`Rejected archive path traversal: ${name}`);
    }
  }
  for (const entry of zip.getEntries()) {
    const name = entry.entryName.replace(/\\/g, '/');
    const resolved = path.resolve(dest, name);
    if (entry.isDirectory) fs.mkdirSync(resolved, { recursive: true });
    else {
      fs.mkdirSync(path.dirname(resolved), { recursive: true });
      fs.writeFileSync(resolved, entry.getData(), { mode: 0o644 });
    }
  }
}

function buildScript(p: ProjectRunParams): string {
  const wd = safeWorkingDirectory(p.workingDirectory);
  const dir = wd === '.' ? '/box' : `/box/${wd}`;
  const setup = p.setupCommand?.trim() || '';
  const build = p.buildCommand?.trim() || '';
  const run = p.runCommand?.trim() || '';
  const cpu = Math.max(1, Math.ceil(p.cpuTimeLimitSec));
  const wall = Math.max(1, Math.ceil(p.wallTimeLimitSec));
  const lines = [
    '#!/bin/sh',
    'set -u',
    `cd ${shellQuote(dir)}`,
    `ulimit -t ${cpu} 2>/dev/null || true`,
    ': > /box/.build_output',
    ': > /box/.stdout',
    ': > /box/.stderr',
    ': > /box/.exit_code',
    ': > /box/.time_ms',
  ];
  if (setup) lines.push(`( ${setup} ) > /box/.build_output 2>&1`, 'SETUP_STATUS=$?', 'if [ "$SETUP_STATUS" -ne 0 ]; then echo "$SETUP_STATUS" > /box/.exit_code; echo "BUILD_ERROR" > /box/.phase; exit 0; fi');
  if (build) lines.push(`( ${build} ) >> /box/.build_output 2>&1`, 'BUILD_STATUS=$?', 'if [ "$BUILD_STATUS" -ne 0 ]; then echo "$BUILD_STATUS" > /box/.exit_code; echo "BUILD_ERROR" > /box/.phase; exit 0; fi');
  if (!run) lines.push('echo 0 > /box/.exit_code', 'echo "COMPLETED" > /box/.phase', 'exit 0');
  else lines.push(`START_NS=$(date +%s%N 2>/dev/null || echo 0)`, `timeout -s KILL ${wall}s sh -c ${shellQuote(`${run} < /box/.stdin > /box/.stdout 2> /box/.stderr`)}`, 'RUN_STATUS=$?', 'END_NS=$(date +%s%N 2>/dev/null || echo 0)', 'echo $RUN_STATUS > /box/.exit_code', 'echo $(( (END_NS-START_NS)/1000000 )) > /box/.time_ms', 'if [ "$RUN_STATUS" -eq 137 ]; then echo "TIME_LIMIT_EXCEEDED" > /box/.phase; else if [ "$RUN_STATUS" -eq 0 ]; then echo "COMPLETED" > /box/.phase; else echo "RUNTIME_ERROR" > /box/.phase; fi; fi', 'exit 0');
  return lines.join('\n');
}

export async function runProjectInSandbox(p: ProjectRunParams): Promise<ProjectRunResult> {
  const hostDir = path.join(config.sandbox.root, `project-${p.id}`);
  fs.mkdirSync(hostDir, { recursive: true, mode: 0o777 });
  try {
    extractZipSafely(p.archive, hostDir);
    fs.writeFileSync(path.join(hostDir, '.stdin'), p.stdin ?? '');
    fs.writeFileSync(path.join(hostDir, 'run.sh'), buildScript(p), { mode: 0o755 });
    const container = await docker.createContainer({
      Image: p.language.dockerImage,
      Cmd: ['/box/run.sh'],
      WorkingDir: '/box',
      User: '1000:1000',
      Tty: false,
      HostConfig: {
        Binds: [`${hostDir}:/box:rw`],
        NetworkMode: p.enableNetwork ? 'bridge' : 'none',
        Memory: p.memoryLimitKb * 1024,
        MemorySwap: p.memoryLimitKb * 1024,
        PidsLimit: p.maxProcesses,
        CapDrop: ['ALL'],
        SecurityOpt: ['no-new-privileges'],
        Tmpfs: { '/tmp': 'rw,size=128m,exec' },
        AutoRemove: false,
      },
      Labels: { 'judge0-clone.project-run': p.id },
    });
    await container.start();
    const waitPromise = container.wait();
    const timeoutPromise = new Promise<null>((resolve) => setTimeout(() => resolve(null), (p.wallTimeLimitSec + 5) * 1000));
    const waited = await Promise.race([waitPromise, timeoutPromise]);
    if (waited === null) {
      await container.kill({ signal: 'SIGKILL' }).catch(() => undefined);
      await waitPromise.catch(() => undefined);
      return { status: 'TIME_LIMIT_EXCEEDED', buildOutput: read(hostDir, '.build_output'), stdout: read(hostDir, '.stdout'), stderr: read(hostDir, '.stderr'), exitCode: 137, timeSec: 0, memoryKb: 0 };
    }
    await container.remove({ force: true }).catch(() => undefined);
    const phase = read(hostDir, '.phase');
    const exitCode = Number(read(hostDir, '.exit_code') || '0');
    return {
      status: phase === 'BUILD_ERROR' ? 'BUILD_ERROR' : phase === 'RUNTIME_ERROR' ? 'RUNTIME_ERROR' : phase === 'TIME_LIMIT_EXCEEDED' ? 'TIME_LIMIT_EXCEEDED' : 'COMPLETED',
      buildOutput: read(hostDir, '.build_output'),
      stdout: read(hostDir, '.stdout'),
      stderr: read(hostDir, '.stderr'),
      exitCode: Number.isFinite(exitCode) ? exitCode : null,
      timeSec: Number(read(hostDir, '.time_ms') || '0') / 1000,
      memoryKb: 0,
    };
  } catch (err) {
    return { status: 'INTERNAL_ERROR', buildOutput: '', stdout: '', stderr: '', exitCode: null, timeSec: 0, memoryKb: 0 };
  } finally {
    fs.rmSync(hostDir, { recursive: true, force: true });
  }
}

function read(dir: string, file: string): string {
  const p = path.join(dir, file);
  return fs.existsSync(p) ? fs.readFileSync(p, 'utf8').slice(0, config.maxLimits.outputSizeLimit * 1024) : '';
}
