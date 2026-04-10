/**
 * parsers — Extract structured data from CLI output strings.
 *
 * Parses git commit success output and `gh pr merge` success output
 * into typed objects. Returns null on non-matching input.
 */

export interface ParsedCommit {
  hash: string;
  message: string;
  filesChanged: number | null;
}

export interface ParsedMerge {
  prNumber: number;
  mergeMethod: 'merge' | 'squash' | 'rebase';
}

export interface ParsedPrCreate {
  prNumber: number;
  prUrl: string;
}

/**
 * Parse git commit success output.
 *
 * Git outputs: `[branch hash] message\n N file(s) changed...`
 * Example: `[main abc1234] Fix login bug\n 3 files changed, 12 insertions(+), 5 deletions(-)`
 */
export function parseCommitOutput(output: string): ParsedCommit | null {
  const match = output.match(/^\[[\w./-]+ ([a-f0-9]+)\] (.+)/);
  if (!match) return null;
  const filesMatch = output.match(/(\d+) files? changed/);
  return {
    hash: match[1],
    message: match[2],
    filesChanged: filesMatch ? parseInt(filesMatch[1], 10) : null,
  };
}

/**
 * Parse `gh pr merge` success output.
 *
 * Examples:
 * - `✓ Merged pull request #123`
 * - `✓ Squashed and merged pull request #123`
 * - `✓ Rebased and merged pull request #123`
 */
export function parseMergeOutput(output: string): ParsedMerge | null {
  const match = output.match(/✓\s+(?:(Squashed|Rebased) and )?[Mm]erged pull request #(\d+)/i);
  if (!match) return null;
  const method = match[1]?.toLowerCase();
  const mergeMethod: ParsedMerge['mergeMethod'] =
    method === 'squashed' ? 'squash' : method === 'rebased' ? 'rebase' : 'merge';
  return {
    prNumber: parseInt(match[2], 10),
    mergeMethod,
  };
}

/**
 * Parse `gh pr create` success output.
 *
 * Example: `https://github.com/owner/repo/pull/42`
 * The gh CLI outputs the PR URL on success.
 */
export function parsePrCreateOutput(output: string): ParsedPrCreate | null {
  const match = output.match(/https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/pull\/(\d+)/);
  if (!match) return null;
  return {
    prNumber: parseInt(match[1], 10),
    prUrl: match[0],
  };
}
