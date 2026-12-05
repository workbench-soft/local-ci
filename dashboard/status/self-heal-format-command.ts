import { execFile } from 'node:child_process';
import { lstat } from 'node:fs/promises';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const timeout = 15 * 60_000;
export type Options = { cwd: string; env: NodeJS.ProcessEnv };

// Do not pass the dashboard's GitHub token, store secrets or unrelated service credentials to the formatter.
export function cleanEnvironment(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { NODE_ENV: 'development' };
  for (const [key, value] of Object.entries(process.env)) {
    if (
      /^(PATH|HOME|USERPROFILE|USERNAME|HOMEDRIVE|HOMEPATH|APPDATA|LOCALAPPDATA|TEMP|TMP|TMPDIR|SYSTEMROOT|WINDIR|COMSPEC|PATHEXT|PROGRAMFILES(?:\(X86\))?|PROGRAMDATA|NUMBER_OF_PROCESSORS|PROCESSOR_ARCHITECTURE|ANDROID_HOME|ANDROID_SDK_ROOT|MISE_DATA_DIR|CARGO_HOME|RUSTUP_HOME|SSL_CERT_FILE|SSL_CERT_DIR)$/i.test(
        key,
      )
    )
      env[key] = value;
  }
  return { ...env, GIT_TERMINAL_PROMPT: '0', GIT_CONFIG_NOSYSTEM: '1', MISE_YES: '1', CI: 'true' };
}

export async function command(file: string, args: string[], options: Options): Promise<string> {
  try {
    return (await exec(file, args, { ...options, timeout, maxBuffer: 8 * 1024 * 1024, windowsHide: true })).stdout;
  } catch (error) {
    // Avoid printing subprocess output: it can contain sensitive environment or registry details.
    const code = (error as { code?: string | number }).code;
    throw new Error(file + ' ' + args[0] + ' failed (' + String(code ?? 'timeout') + ')');
  }
}

export async function exists(path: string): Promise<boolean> {
  try {
    return (await lstat(path)).isFile();
  } catch {
    return false;
  }
}
