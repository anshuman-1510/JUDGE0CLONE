import Docker from 'dockerode';
import * as fs from 'fs';
import * as path from 'path';
import { config } from '../config/config';
import { LanguageDef } from '../languages/types';
import { extractArchiveSafely } from './archive';

const docker = new Docker({ socketPath: config.sandbox.dockerSocket });

export interface RunParams {
  token: string;
  language: LanguageDef;
  sourceCode: string;
  stdin: string;
  compilerOptions: string | null;
  commandLineArguments: string | null;
  cpuTimeLimitSec: number;
  cpuExtraTimeSec: number;
  wallTimeLimitSec: number;
  memoryLimitKb: number;
  stackLimitKb: number;
  maxProcesses: number;
  enableNetwork: boolean;
  additionalFiles?: Buffer | null;
}

export interface RunResult {
  compileExitCode: number | null;
  compileOutput: string;
  runExitCode: number | null;
  stdout: string;
  stderr: string;
  wallTimeSec: number;
  cpuTimeSec: number;
  memoryKb: number;
  timedOut: boolean;
  internalError: string | null;
}

function shellEscapeSingleQuoted(s: string): string {
  // Wrap in single quotes, escaping any embedded single quotes.
  return `'${s.replace(/'/g, `'\\''`)}'`;
}

function buildScript(params: RunParams): string {
  const lang = params.language;
  const compilerOpts = params.compilerOptions ?? '';
  const args = params.commandLineArguments ?? '';

  const compileCmd = lang.compileCommand
    ? lang.compileCommand.replace('{compiler_options}', compilerOpts)
    : null;
  const runCmd = lang.runCommand.replace('{args}', args);

  // Total wall budget given to the *run* step includes the configured
  // cpu_extra_time as slack for scheduling jitter, mirroring Judge0 semantics
  // where wall_time_limit bounds the run step independently of compile time.
  const wallBudget = Math.ceil(params.wallTimeLimitSec + params.cpuExtraTimeSec);

  const lines: string[] = [
    '#!/bin/sh',
    'set -u',
    'cd /box',
    'COMPILE_STATUS=0',
    // Best-effort CPU-time and per-file output limits inside the sandbox.
    `ulimit -t ${Math.max(1, Math.ceil(params.cpuTimeLimitSec))} 2>/dev/null`,
  ];

  if (compileCmd) {
    lines.push(`( ${compileCmd} ) > /box/.compile_output 2>&1`);
    lines.push('COMPILE_STATUS=$?');
  } else {
    lines.push(': > /box/.compile_output');
  }

  lines.push('echo $COMPILE_STATUS > /box/.compile_exit');
  lines.push('if [ "$COMPILE_STATUS" -ne 0 ]; then exit 0; fi');

  lines.push(
    // ulimit is best-effort; not all images/shells support every flag.
    `ulimit -s ${params.stackLimitKb} 2>/dev/null`,
    'START_NS=$(date +%s%N 2>/dev/null || echo 0)',
    `timeout -s KILL ${wallBudget}s sh -c ${shellEscapeSingleQuoted(
      `${runCmd} < /box/.stdin > /box/.stdout 2> /box/.stderr`
    )}`,
    'RUN_STATUS=$?',
    'END_NS=$(date +%s%N 2>/dev/null || echo 0)',
    'echo $RUN_STATUS > /box/.run_exit',
    'echo $(( (END_NS-START_NS)/1000000 )) > /box/.wall_ms',
    '(cat /sys/fs/cgroup/memory.peak 2>/dev/null || echo 0) > /box/.memory_bytes',
    "(cat /sys/fs/cgroup/cpu.stat 2>/dev/null | awk '/^usage_usec/{print $2}') > /box/.cpu_usec || echo 0 > /box/.cpu_usec",
    'exit 0'
  );

  return lines.join('\n');
}

export async function runInSandbox(params: RunParams): Promise<RunResult> {
  // This path is identical whether read from inside the worker container or
  // from the Docker host, because docker-compose bind-mounts config.sandbox.root
  // at the SAME absolute path into the worker container (see docker-compose.yml).
  // That is what makes it safe to also pass it as a Bind source below when
  // creating sibling sandbox containers via the host's docker.sock.
  const hostDir = path.join(config.sandbox.root, params.token);
  fs.mkdirSync(hostDir, { recursive: true, mode: 0o777 });
  fs.chmodSync(hostDir, 0o777);

  try {
    // Extract any additional_files archive FIRST so that a user-supplied
    // source_code field always wins if the archive happens to contain a
    // file with the same name as the language's canonical source file.
    if (params.additionalFiles && params.additionalFiles.length > 0) {
      await extractArchiveSafely(params.additionalFiles, hostDir);
    }

    fs.writeFileSync(path.join(hostDir, params.language.sourceFile), params.sourceCode);
    fs.writeFileSync(path.join(hostDir, '.stdin'), params.stdin ?? '');
    fs.writeFileSync(path.join(hostDir, 'run.sh'), buildScript(params), { mode: 0o755 });

    const container = await docker.createContainer({
      Image: params.language.dockerImage,
      Cmd: ['/box/run.sh'],
      WorkingDir: '/box',
      User: '1000:1000',
      Tty: false,
      HostConfig: {
        Binds: [`${hostDir}:/box:rw`],
        NetworkMode: params.enableNetwork ? 'bridge' : 'none',
        Memory: params.memoryLimitKb * 1024,
        MemorySwap: params.memoryLimitKb * 1024, // disable additional swap
        PidsLimit: params.maxProcesses,
        CapDrop: ['ALL'],
        SecurityOpt: ['no-new-privileges'],
        ReadonlyRootfs: false, // many toolchains need scratch dirs; isolation
        // is provided by the ephemeral container + no network + non-root +
        // dropped capabilities rather than a read-only rootfs.
        Tmpfs: { '/tmp': 'rw,size=64m,exec' },
        AutoRemove: false,
      },
      Labels: { 'judge0-clone.token': params.token },
    });

    const hardTimeoutMs = (params.wallTimeLimitSec + params.cpuExtraTimeSec + 5) * 1000;

    let timedOutByHost = false;
    await container.start();

    const waitPromise = container.wait();
    const timeoutPromise = new Promise<null>((resolve) => {
      setTimeout(() => resolve(null), hardTimeoutMs);
    });

    const result = await Promise.race([waitPromise, timeoutPromise]);
    if (result === null) {
      timedOutByHost = true;
      try {
        await container.kill({ signal: 'SIGKILL' });
      } catch {
        /* already exited */
      }
      await waitPromise.catch(() => undefined);
    }

    await container.remove({ force: true }).catch(() => undefined);

    const readOr = (file: string, def: string) => {
      const p = path.join(hostDir, file);
      return fs.existsSync(p) ? fs.readFileSync(p, 'utf-8').trim() : def;
    };

    const compileExitRaw = readOr('.compile_exit', '');
    const runExitRaw = readOr('.run_exit', '');
    const wallMsRaw = readOr('.wall_ms', '0');
    const memBytesRaw = readOr('.memory_bytes', '0');
    const cpuUsecRaw = readOr('.cpu_usec', '0');

    const outputLimitBytes = config.maxLimits.outputSizeLimit * 1024;
    const truncate = (s: string) =>
      s.length > outputLimitBytes ? s.slice(0, outputLimitBytes) : s;

    const stdout = truncate(readOr('.stdout', ''));
    const stderr = truncate(readOr('.stderr', ''));
    const compileOutput = truncate(readOr('.compile_output', ''));

    const runExitCode = runExitRaw === '' ? null : Number(runExitRaw);
    const timedOut = timedOutByHost || runExitCode === 137;

    return {
      compileExitCode: compileExitRaw === '' ? null : Number(compileExitRaw),
      compileOutput,
      runExitCode,
      stdout,
      stderr,
      wallTimeSec: Number(wallMsRaw) / 1000,
      cpuTimeSec: Number(cpuUsecRaw) / 1_000_000,
      memoryKb: Math.round(Number(memBytesRaw) / 1024),
      timedOut,
      internalError: null,
    };
  } catch (err) {
    return {
      compileExitCode: null,
      compileOutput: '',
      runExitCode: null,
      stdout: '',
      stderr: '',
      wallTimeSec: 0,
      cpuTimeSec: 0,
      memoryKb: 0,
      timedOut: false,
      internalError: err instanceof Error ? err.message : String(err),
    };
  } finally {
    fs.rmSync(hostDir, { recursive: true, force: true });
  }
}
