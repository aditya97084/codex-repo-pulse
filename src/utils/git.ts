import { execFileSync } from 'node:child_process';

export interface GitCommandResult {
  ok: boolean;
  stdout: string;
  stderr: string;
}

/**
 * Executes git directly via execFileSync (no shell) so paths and refs
 * can never trigger command injection.
 */
export function runGit(cwd: string, args: string[], timeoutMs = 15_000): GitCommandResult {
  try {
    const stdout = execFileSync('git', args, {
      cwd,
      encoding: 'utf8',
      timeout: timeoutMs,
      maxBuffer: 16 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { ok: true, stdout, stderr: '' };
  } catch (err) {
    const error = err as { stdout?: string | Buffer; stderr?: string | Buffer };
    return {
      ok: false,
      stdout: typeof error.stdout === 'string' ? error.stdout : error.stdout?.toString('utf8') ?? '',
      stderr: typeof error.stderr === 'string' ? error.stderr : error.stderr?.toString('utf8') ?? '',
    };
  }
}

export function isInsideGitWorkTree(cwd: string): boolean {
  const res = runGit(cwd, ['rev-parse', '--is-inside-work-tree']);
  return res.ok && res.stdout.trim() === 'true';
}
