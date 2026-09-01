export interface StatusDef {
  id: number;
  description: string;
}

export const STATUS: Record<string, StatusDef> = {
  IN_QUEUE: { id: 1, description: 'In Queue' },
  PROCESSING: { id: 2, description: 'Processing' },
  ACCEPTED: { id: 3, description: 'Accepted' },
  WRONG_ANSWER: { id: 4, description: 'Wrong Answer' },
  TIME_LIMIT_EXCEEDED: { id: 5, description: 'Time Limit Exceeded' },
  COMPILATION_ERROR: { id: 6, description: 'Compilation Error' },
  RUNTIME_ERROR_SIGSEGV: { id: 7, description: 'Runtime Error (SIGSEGV)' },
  RUNTIME_ERROR_SIGXFSZ: { id: 8, description: 'Runtime Error (SIGXFSZ)' },
  RUNTIME_ERROR_SIGFPE: { id: 9, description: 'Runtime Error (SIGFPE)' },
  RUNTIME_ERROR_SIGABRT: { id: 10, description: 'Runtime Error (SIGABRT)' },
  RUNTIME_ERROR_NZEC: { id: 11, description: 'Runtime Error (NZEC)' },
  RUNTIME_ERROR_OTHER: { id: 12, description: 'Runtime Error (Other)' },
  INTERNAL_ERROR: { id: 13, description: 'Internal Error' },
  EXEC_FORMAT_ERROR: { id: 14, description: 'Exec Format Error' },
};

export const STATUS_BY_ID: Record<number, StatusDef> = Object.fromEntries(
  Object.values(STATUS).map((s) => [s.id, s])
);

// Signal number -> status mapping, used by the worker to classify a crash.
export const SIGNAL_STATUS: Record<number, StatusDef> = {
  11: STATUS.RUNTIME_ERROR_SIGSEGV, // SIGSEGV
  25: STATUS.RUNTIME_ERROR_SIGXFSZ, // SIGXFSZ
  8: STATUS.RUNTIME_ERROR_SIGFPE, // SIGFPE
  6: STATUS.RUNTIME_ERROR_SIGABRT, // SIGABRT
};

export function statusForExit(exitCode: number | null, signal: number | null): StatusDef {
  if (signal !== null && SIGNAL_STATUS[signal]) return SIGNAL_STATUS[signal];
  if (signal !== null) return STATUS.RUNTIME_ERROR_OTHER;
  if (exitCode === 0) return STATUS.ACCEPTED; // may be downgraded to WRONG_ANSWER by comparator
  if (exitCode !== null && exitCode !== 0) return STATUS.RUNTIME_ERROR_NZEC;
  return STATUS.RUNTIME_ERROR_OTHER;
}
