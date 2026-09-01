export interface LanguageDef {
  id: number;
  name: string;
  version: string;
  isArchived?: boolean;

  // The filename the source code is written to inside the sandbox.
  sourceFile: string;
  fileExtension: string;

  // Docker image used to run BOTH compile and run steps (kept simple: one
  // toolchain image per language). Must already contain the compiler/runtime.
  dockerImage: string;

  // Shell command run inside the container to compile, or null if the
  // language is purely interpreted. Runs as a `sh -c` string.
  // {compiler_options} is substituted with sanitized user compiler options.
  compileCommand: string | null;

  // Shell command run inside the container to execute the compiled binary
  // or interpret the source. {args} is substituted with sanitized
  // command-line arguments.
  runCommand: string;

  supportsCompilerOptions: boolean;
  supportsCommandLineArguments: boolean;
}
