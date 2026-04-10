/**
 * events — Event definitions for the GitHub CLI plugin.
 *
 * Extracted to a separate module so both the main process entry (index.ts)
 * and the renderer entry (renderer.ts) can import them without pulling in
 * Node.js-only dependencies like node:child_process.
 */

import { defineEvent } from '@tryvienna/sdk';
import { z } from 'zod';

const repoFields = {
  sessionId: z.string(),
  cwd: z.string(),
  owner: z.string(),
  repo: z.string(),
  branch: z.string(),
  defaultBranch: z.string(),
  timestamp: z.string(),
};

export const commitCreatedEvent = defineEvent({
  name: 'commit.created',
  description: 'A git commit was created by Claude Code, enriched with repository metadata.',
  schema: z.object({
    ...repoFields,
    commitHash: z.string(),
    commitMessage: z.string(),
    filesChanged: z.number().nullable(),
    toolUseId: z.string(),
  }),
});

export const prCreatedEvent = defineEvent({
  name: 'pr.created',
  description: 'A pull request was created by Claude Code.',
  schema: z.object({
    ...repoFields,
    prNumber: z.number().nullable(),
    prUrl: z.string(),
  }),
});

export const prMergedEvent = defineEvent({
  name: 'pr.merged',
  description: 'A pull request was merged via Claude Code.',
  schema: z.object({
    ...repoFields,
    prNumber: z.number().nullable(),
    prUrl: z.string().nullable(),
    mergeMethod: z.enum(['merge', 'squash', 'rebase']),
  }),
});
