import { z } from 'zod';
import { config } from '../config/config';

// Base64 sanity check (loose - full validation happens when we try to decode)
const base64Regex = /^[A-Za-z0-9+/=\s]*$/;

export const submissionSchema = z.object({
  language_id: z.number().int().positive(),
  source_code: z.string().min(1, 'source_code must not be empty').max(2_000_000),
  stdin: z.string().max(1_000_000).optional().default(''),
  expected_output: z.string().max(1_000_000).optional().nullable(),
  compiler_options: z.string().max(2000).optional().nullable(),
  command_line_arguments: z.string().max(2000).optional().nullable(),

  cpu_time_limit: z.number().positive().optional(),
  cpu_extra_time: z.number().nonnegative().optional(),
  wall_time_limit: z.number().positive().optional(),
  memory_limit: z.number().int().positive().optional(),
  stack_limit: z.number().int().positive().optional(),
  max_processes_and_or_threads: z.number().int().positive().optional(),
  enable_network: z.boolean().optional(),
  redirect_stderr_to_stdout: z.boolean().optional(),

  additional_files: z.string().regex(base64Regex, 'additional_files must be base64').optional().nullable(),
  callback_url: z.string().url().max(2000).optional().nullable(),
});

export type SubmissionInput = z.infer<typeof submissionSchema>;

export const batchSubmissionSchema = z.object({
  submissions: z.array(submissionSchema).min(1),
});

export interface ClampedLimits {
  cpuTimeLimit: number;
  cpuExtraTime: number;
  wallTimeLimit: number;
  memoryLimit: number;
  stackLimit: number;
  maxProcesses: number;
}

// Never trust client-provided resource limits: clamp everything to the
// server-configured maximums, regardless of what was requested.
export function resolveLimits(input: SubmissionInput): ClampedLimits {
  const d = config.defaults;
  const max = config.maxLimits;

  const clamp = (value: number | undefined, def: number, cap: number) => {
    const v = value ?? def;
    return Math.min(Math.max(v, 0.001), cap);
  };

  return {
    cpuTimeLimit: clamp(input.cpu_time_limit, d.cpuTimeLimit, max.cpuTimeLimit),
    cpuExtraTime: clamp(input.cpu_extra_time, d.cpuExtraTime, max.cpuExtraTime),
    wallTimeLimit: clamp(input.wall_time_limit, d.wallTimeLimit, max.wallTimeLimit),
    memoryLimit: clamp(input.memory_limit, d.memoryLimit, max.memoryLimit),
    stackLimit: clamp(input.stack_limit, d.stackLimit, max.stackLimit),
    maxProcesses: clamp(input.max_processes_and_or_threads, d.maxProcesses, max.maxProcesses),
  };
}
