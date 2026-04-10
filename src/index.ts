/**
 * GitHub CLI Plugin — Main process entry point.
 *
 * Detects commits and PRs from Claude Code sessions, enriches payloads
 * with repository metadata by running git commands in the session's cwd,
 * then emits typed events.
 *
 * This file imports Node.js modules (node:child_process, node:util via git-utils)
 * and must only be loaded in the main process. The renderer uses renderer.ts instead.
 *
 * Events: commit.created, pr.created, pr.merged
 */

import { definePlugin } from '@tryvienna/sdk';
import type { EventHandlerContext } from '@tryvienna/sdk';
import { parseCommitOutput, parseMergeOutput } from './parsers';
import { getRepoInfo } from './git-utils';
import { commitCreatedEvent, prCreatedEvent, prMergedEvent } from './events';

// Re-export events for external consumption
export { commitCreatedEvent, prCreatedEvent, prMergedEvent };

// ── Tool result payload shape ────────────────────────────────────────────────

interface ToolResultPayload {
  sessionId: string;
  projectPath: string;
  cwd: string;
  branch: string | null;
  toolUseId: string;
  toolName: string;
  isError: boolean;
  output: string;
  timestamp: string;
}

interface PrCreatedPayload {
  sessionId: string;
  projectPath: string;
  cwd: string;
  branch: string | null;
  prNumber: number | null;
  prUrl: string;
  prRepository: string | null;
  timestamp: string;
}

// ── Plugin definition ────────────────────────────────────────────────────────

export const githubCliPlugin = definePlugin({
  id: 'github_cli',
  name: 'GitHub CLI',
  icon: {
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z"/></svg>',
  },
  description: 'Detects commits and PRs from Claude Code sessions, emits enriched events',

  events: [commitCreatedEvent, prCreatedEvent, prMergedEvent],

  listensTo: [
    {
      event: 'core.claude-code.tool.result',
      handler: (payload, ctx) => {
        const p = payload as ToolResultPayload;

        // Only process successful Bash/Skill results
        if (p.isError || (p.toolName !== 'Bash' && p.toolName !== 'Skill')) return;

        // Detect git commit
        const commit = parseCommitOutput(p.output);
        if (commit) {
          void enrichAndEmitCommit(p, commit, ctx);
          return; // A single output won't be both a commit and a merge
        }

        // Detect gh pr merge
        const merge = parseMergeOutput(p.output);
        if (merge) {
          void enrichAndEmitMerge(p, merge, ctx);
        }
      },
    },
    {
      event: 'core.claude-code.pr.created',
      handler: (payload, ctx) => {
        const p = payload as PrCreatedPayload;
        void enrichAndEmitPrCreated(p, ctx);
      },
    },
  ],
});

// ── Enrichment helpers ───────────────────────────────────────────────────────

async function enrichAndEmitCommit(
  p: ToolResultPayload,
  commit: { hash: string; message: string; filesChanged: number | null },
  ctx: EventHandlerContext,
): Promise<void> {
  try {
    const info = await getRepoInfo(p.cwd);
    if (!info) {
      ctx.logger.warn('Could not resolve repo info for commit', { cwd: p.cwd });
      return;
    }

    ctx.emit('commit.created', {
      sessionId: p.sessionId,
      cwd: p.cwd,
      owner: info.owner,
      repo: info.repo,
      branch: info.branch,
      defaultBranch: info.defaultBranch,
      commitHash: commit.hash,
      commitMessage: commit.message,
      filesChanged: commit.filesChanged,
      toolUseId: p.toolUseId,
      timestamp: p.timestamp,
    });

    ctx.logger.info('Emitted commit.created', {
      owner: info.owner,
      repo: info.repo,
      branch: info.branch,
      hash: commit.hash,
    });
  } catch (err) {
    ctx.logger.error('Failed to enrich commit event', {
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

async function enrichAndEmitMerge(
  p: ToolResultPayload,
  merge: { prNumber: number; mergeMethod: 'merge' | 'squash' | 'rebase' },
  ctx: EventHandlerContext,
): Promise<void> {
  try {
    const info = await getRepoInfo(p.cwd);
    if (!info) {
      ctx.logger.warn('Could not resolve repo info for merge', { cwd: p.cwd });
      return;
    }

    ctx.emit('pr.merged', {
      sessionId: p.sessionId,
      cwd: p.cwd,
      owner: info.owner,
      repo: info.repo,
      branch: info.branch,
      defaultBranch: info.defaultBranch,
      prNumber: merge.prNumber,
      prUrl: `https://github.com/${info.owner}/${info.repo}/pull/${merge.prNumber}`,
      mergeMethod: merge.mergeMethod,
      timestamp: p.timestamp,
    });

    ctx.logger.info('Emitted pr.merged', { prNumber: merge.prNumber, mergeMethod: merge.mergeMethod });
  } catch (err) {
    ctx.logger.error('Failed to enrich merge event', {
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

async function enrichAndEmitPrCreated(
  p: PrCreatedPayload,
  ctx: EventHandlerContext,
): Promise<void> {
  try {
    const info = await getRepoInfo(p.cwd);
    if (!info) {
      ctx.logger.warn('Could not resolve repo info for PR', { cwd: p.cwd });
      return;
    }

    ctx.emit('pr.created', {
      sessionId: p.sessionId,
      cwd: p.cwd,
      owner: info.owner,
      repo: info.repo,
      branch: info.branch,
      defaultBranch: info.defaultBranch,
      prNumber: p.prNumber,
      prUrl: p.prUrl,
      timestamp: p.timestamp,
    });

    ctx.logger.info('Emitted pr.created', {
      owner: info.owner,
      repo: info.repo,
      prNumber: p.prNumber,
      prUrl: p.prUrl,
    });
  } catch (err) {
    ctx.logger.error('Failed to enrich PR created event', {
      error: err instanceof Error ? err.message : String(err),
    });
  }
}
