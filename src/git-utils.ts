/**
 * git-utils — Extract repository metadata from a working directory.
 *
 * Runs git/gh CLI commands in a given cwd to resolve owner, repo, branch,
 * and default branch. Used to enrich event payloads at detection time so
 * downstream listeners have everything they need without additional lookups.
 */

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export interface RepoInfo {
  owner: string;
  repo: string;
  branch: string;
  defaultBranch: string;
}

/**
 * Run a command in a given directory, returning trimmed stdout or null on failure.
 */
async function run(cmd: string, args: string[], cwd: string): Promise<string | null> {
  try {
    const { stdout } = await execFileAsync(cmd, args, {
      cwd,
      timeout: 10_000,
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return stdout.trim() || null;
  } catch {
    return null;
  }
}

/**
 * Parse a GitHub remote URL into owner and repo.
 *
 * Handles:
 * - `https://github.com/owner/repo.git`
 * - `https://github.com/owner/repo`
 * - `git@github.com:owner/repo.git`
 * - `ssh://git@github.com/owner/repo.git`
 */
export function parseRemoteUrl(url: string): { owner: string; repo: string } | null {
  // HTTPS: https://github.com/owner/repo.git
  const httpsMatch = url.match(/github\.com\/([^/]+)\/([^/\s]+?)(?:\.git)?$/);
  if (httpsMatch) return { owner: httpsMatch[1], repo: httpsMatch[2] };

  // SSH: git@github.com:owner/repo.git
  const sshMatch = url.match(/github\.com[:/]([^/]+)\/([^/\s]+?)(?:\.git)?$/);
  if (sshMatch) return { owner: sshMatch[1], repo: sshMatch[2] };

  return null;
}

/**
 * Get the current branch name from a working directory.
 */
export async function getCurrentBranch(cwd: string): Promise<string | null> {
  return run('git', ['rev-parse', '--abbrev-ref', 'HEAD'], cwd);
}

/**
 * Get the remote origin URL from a working directory.
 */
export async function getRemoteUrl(cwd: string): Promise<string | null> {
  return run('git', ['remote', 'get-url', 'origin'], cwd);
}

/**
 * Get the default branch name (e.g., main, master) from the remote.
 */
export async function getDefaultBranch(cwd: string): Promise<string> {
  const ref = await run('git', ['symbolic-ref', 'refs/remotes/origin/HEAD', '--short'], cwd);
  if (ref) return ref.replace('origin/', '');

  // Fallback: check for common default branch names
  const branches = await run('git', ['branch', '-r', '--list', 'origin/main', 'origin/master'], cwd);
  if (branches?.includes('origin/main')) return 'main';
  if (branches?.includes('origin/master')) return 'master';

  return 'main'; // sensible default
}

/**
 * Resolve full repository info from a working directory.
 * Returns null if not a GitHub repo or git commands fail.
 */
export async function getRepoInfo(cwd: string): Promise<RepoInfo | null> {
  const [remoteUrl, branch] = await Promise.all([
    getRemoteUrl(cwd),
    getCurrentBranch(cwd),
  ]);

  if (!remoteUrl || !branch) return null;

  const parsed = parseRemoteUrl(remoteUrl);
  if (!parsed) return null;

  const defaultBranch = await getDefaultBranch(cwd);

  return {
    owner: parsed.owner,
    repo: parsed.repo,
    branch,
    defaultBranch,
  };
}

/**
 * Check if a PR already exists for a given branch.
 * Returns the PR number and URL if found, null otherwise.
 */
export async function findExistingPr(
  cwd: string,
  owner: string,
  repo: string,
  branch: string,
): Promise<{ number: number; url: string } | null> {
  const output = await run(
    'gh',
    ['pr', 'list', '-R', `${owner}/${repo}`, '--head', branch, '--json', 'number,url', '--limit', '1'],
    cwd,
  );

  if (!output) return null;

  try {
    const prs = JSON.parse(output) as Array<{ number: number; url: string }>;
    if (prs.length > 0) return { number: prs[0].number, url: prs[0].url };
  } catch {
    // Invalid JSON
  }

  return null;
}
