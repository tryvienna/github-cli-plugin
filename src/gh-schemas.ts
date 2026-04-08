/**
 * Zod schemas for gh CLI JSON output.
 *
 * These define the contract between the plugin and the gh binary.
 * Each schema matches the actual JSON structure returned by `gh` commands
 * with `--json` flags (verified against gh 2.x).
 *
 * All schemas use `.passthrough()` for forward compatibility with newer
 * gh versions that may add fields without requiring a plugin update.
 */

import { z } from 'zod';

// ─────────────────────────────────────────────────────────────────────────────
// Common sub-schemas
// ─────────────────────────────────────────────────────────────────────────────

export const GhAuthorSchema = z.object({
  id: z.string().optional(),
  login: z.string(),
  name: z.string().optional().nullable(),
  is_bot: z.boolean().optional(),
}).passthrough();

export type GhAuthor = z.infer<typeof GhAuthorSchema>;

export const GhLabelSchema = z.object({
  name: z.string(),
  color: z.string().optional().default(''),
  description: z.string().optional().default(''),
}).passthrough();

export type GhLabel = z.infer<typeof GhLabelSchema>;

export const GhCollaboratorSchema = z.object({
  login: z.string(),
  id: z.number().optional(),
  avatar_url: z.string().optional(),
  type: z.string().optional(),
}).passthrough();

export type GhCollaborator = z.infer<typeof GhCollaboratorSchema>;

// ─────────────────────────────────────────────────────────────────────────────
// PR Comment (nested in PR JSON)
// ─────────────────────────────────────────────────────────────────────────────

export const GhPRCommentSchema = z.object({
  id: z.string(),
  author: GhAuthorSchema.optional(),
  authorAssociation: z.string().optional(),
  body: z.string(),
  createdAt: z.string(),
  url: z.string().optional(),
  viewerDidAuthor: z.boolean().optional(),
}).passthrough();

export type GhPRComment = z.infer<typeof GhPRCommentSchema>;

// ─────────────────────────────────────────────────────────────────────────────
// PR Status Checks
// ─────────────────────────────────────────────────────────────────────────────

export const GhStatusCheckSchema = z.object({
  __typename: z.string().optional(),
  name: z.string().optional(),
  context: z.string().optional(),
  status: z.string().optional(),
  state: z.string().optional(),
  conclusion: z.string().optional().nullable(),
  workflowName: z.string().optional(),
  startedAt: z.string().optional(),
  completedAt: z.string().optional().nullable(),
  detailsUrl: z.string().optional(),
  targetUrl: z.string().optional(),
}).passthrough();

// ─────────────────────────────────────────────────────────────────────────────
// Pull Request — `gh pr list/view --json ...`
// ─────────────────────────────────────────────────────────────────────────────

export const GhPRSchema = z.object({
  number: z.number(),
  title: z.string(),
  state: z.string(),
  author: GhAuthorSchema.optional().nullable(),
  headRefName: z.string().optional(),
  baseRefName: z.string().optional(),
  body: z.string().optional().default(''),
  additions: z.number().optional().default(0),
  deletions: z.number().optional().default(0),
  changedFiles: z.number().optional().default(0),
  isDraft: z.boolean().optional().default(false),
  labels: z.array(z.union([
    z.string(),
    z.object({ name: z.string() }).passthrough(),
  ])).optional().default([]),
  reviewRequests: z.array(z.unknown()).optional().default([]),
  url: z.string().optional(),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
  reviewDecision: z.string().optional().nullable().default(''),
  statusCheckRollup: z.array(GhStatusCheckSchema).optional().default([]),
  mergeable: z.string().optional().nullable(),
  comments: z.array(GhPRCommentSchema).optional().default([]),
}).passthrough();

export type GhPR = z.infer<typeof GhPRSchema>;

// ─────────────────────────────────────────────────────────────────────────────
// PR Files — `gh pr view --json files`
// ─────────────────────────────────────────────────────────────────────────────

export const GhPRFileSchema = z.object({
  path: z.string(),
  additions: z.number().optional().default(0),
  deletions: z.number().optional().default(0),
}).passthrough();

export type GhPRFile = z.infer<typeof GhPRFileSchema>;

// ─────────────────────────────────────────────────────────────────────────────
// PR Reviews — `gh pr view --json reviews`
// ─────────────────────────────────────────────────────────────────────────────

export const GhPRReviewSchema = z.object({
  id: z.number().optional(),
  author: GhAuthorSchema.optional(),
  state: z.string(),
  body: z.string().optional().default(''),
  submittedAt: z.string().optional(),
  url: z.string().optional(),
}).passthrough();

export type GhPRReview = z.infer<typeof GhPRReviewSchema>;

// ─────────────────────────────────────────────────────────────────────────────
// Issue — `gh issue list/view --json ...`
// ─────────────────────────────────────────────────────────────────────────────

export const GhIssueSchema = z.object({
  number: z.number(),
  title: z.string(),
  state: z.string(),
  author: GhAuthorSchema.optional().nullable(),
  body: z.string().optional().default(''),
  labels: z.array(z.union([
    z.string(),
    z.object({ name: z.string() }).passthrough(),
  ])).optional().default([]),
  assignees: z.array(z.union([
    GhAuthorSchema,
    z.object({ login: z.string() }).passthrough(),
  ])).optional().default([]),
  comments: z.array(GhPRCommentSchema).optional().default([]),
  url: z.string().optional(),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
  closedAt: z.string().optional().nullable(),
  milestone: z.object({
    title: z.string(),
    number: z.number().optional(),
  }).optional().nullable(),
}).passthrough();

export type GhIssue = z.infer<typeof GhIssueSchema>;

// ─────────────────────────────────────────────────────────────────────────────
// Repository — `gh repo list/view --json ...`
// ─────────────────────────────────────────────────────────────────────────────

export const GhRepoSchema = z.object({
  name: z.string(),
  owner: z.object({
    id: z.string().optional(),
    login: z.string(),
  }).passthrough(),
  description: z.string().optional().default(''),
  primaryLanguage: z.object({
    name: z.string(),
  }).optional().nullable(),
  isPrivate: z.boolean().optional().default(false),
  defaultBranchRef: z.object({
    name: z.string(),
  }).optional().nullable(),
  stargazerCount: z.number().optional().default(0),
  forkCount: z.number().optional().default(0),
  updatedAt: z.string().optional(),
  url: z.string().optional(),
}).passthrough();

export type GhRepo = z.infer<typeof GhRepoSchema>;

// ─────────────────────────────────────────────────────────────────────────────
// Workflow Run — `gh run list/view --json ...`
// ─────────────────────────────────────────────────────────────────────────────

export const GhRunSchema = z.object({
  databaseId: z.union([z.string(), z.number()]),
  name: z.string().optional().default(''),
  status: z.string().optional(),
  conclusion: z.string().optional().nullable(),
  headBranch: z.string().optional(),
  event: z.string().optional(),
  headSha: z.string().optional(),
  url: z.string().optional(),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
  workflowName: z.string().optional(),
  number: z.number().optional(),
}).passthrough();

export type GhRun = z.infer<typeof GhRunSchema>;

// ─────────────────────────────────────────────────────────────────────────────
// Release — `gh release list/view --json ...`
// ─────────────────────────────────────────────────────────────────────────────

export const GhReleaseSchema = z.object({
  tagName: z.string(),
  name: z.string().optional().nullable().default(''),
  body: z.string().optional().default(''),
  isDraft: z.boolean().optional().default(false),
  isPrerelease: z.boolean().optional().default(false),
  createdAt: z.string().optional(),
  publishedAt: z.string().optional().nullable(),
  url: z.string().optional(),
}).passthrough();

export type GhRelease = z.infer<typeof GhReleaseSchema>;

// ─────────────────────────────────────────────────────────────────────────────
// Gist — `gh gist list/view --json ...`
// ─────────────────────────────────────────────────────────────────────────────

export const GhGistFileSchema = z.object({
  filename: z.string(),
  language: z.string().optional().default(''),
  type: z.string().optional().default(''),
  size: z.number().optional().default(0),
}).passthrough();

export const GhGistSchema = z.object({
  id: z.string(),
  description: z.string().optional().default(''),
  files: z.array(GhGistFileSchema).optional().default([]),
  public: z.boolean().optional().default(false),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
  url: z.string().optional(),
}).passthrough();

export type GhGist = z.infer<typeof GhGistSchema>;

// ─────────────────────────────────────────────────────────────────────────────
// Search Code — `gh search code --json ...`
// ─────────────────────────────────────────────────────────────────────────────

export const GhSearchCodeResultSchema = z.object({
  path: z.string(),
  repository: z.object({
    nameWithOwner: z.string().optional(),
    name: z.string().optional(),
  }).passthrough(),
  textMatches: z.array(z.object({
    fragment: z.string().optional(),
    matches: z.array(z.object({
      indices: z.array(z.number()).optional(),
      text: z.string().optional(),
    }).passthrough()).optional().default([]),
    property: z.string().optional(),
  }).passthrough()).optional().default([]),
  url: z.string().optional(),
}).passthrough();

export type GhSearchCodeResult = z.infer<typeof GhSearchCodeResultSchema>;

// ─────────────────────────────────────────────────────────────────────────────
// Search PR — `gh search prs --json ...`
// Search results have a different field set than `gh pr list/view`.
// ─────────────────────────────────────────────────────────────────────────────

export const GhSearchPRSchema = z.object({
  number: z.number(),
  title: z.string(),
  state: z.string(),
  author: GhAuthorSchema.optional().nullable(),
  body: z.string().optional().default(''),
  isDraft: z.boolean().optional().default(false),
  labels: z.array(z.union([
    z.string(),
    z.object({ name: z.string() }).passthrough(),
  ])).optional().default([]),
  assignees: z.array(z.union([
    GhAuthorSchema,
    z.object({ login: z.string() }).passthrough(),
  ])).optional().default([]),
  commentsCount: z.number().optional().default(0),
  repository: z.object({
    name: z.string(),
    nameWithOwner: z.string(),
  }).passthrough(),
  url: z.string().optional(),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
  closedAt: z.string().optional().nullable(),
  isLocked: z.boolean().optional(),
  isPullRequest: z.boolean().optional(),
  id: z.string().optional(),
  authorAssociation: z.string().optional(),
}).passthrough();

export type GhSearchPR = z.infer<typeof GhSearchPRSchema>;

// ─────────────────────────────────────────────────────────────────────────────
// Search Issue — `gh search issues --json ...`
// Search results have a different field set than `gh issue list/view`.
// ─────────────────────────────────────────────────────────────────────────────

export const GhSearchIssueSchema = z.object({
  number: z.number(),
  title: z.string(),
  state: z.string(),
  author: GhAuthorSchema.optional().nullable(),
  body: z.string().optional().default(''),
  labels: z.array(z.union([
    z.string(),
    z.object({ name: z.string() }).passthrough(),
  ])).optional().default([]),
  assignees: z.array(z.union([
    GhAuthorSchema,
    z.object({ login: z.string() }).passthrough(),
  ])).optional().default([]),
  commentsCount: z.number().optional().default(0),
  repository: z.object({
    name: z.string(),
    nameWithOwner: z.string(),
  }).passthrough(),
  url: z.string().optional(),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
  closedAt: z.string().optional().nullable(),
  isLocked: z.boolean().optional(),
  isPullRequest: z.boolean().optional(),
  id: z.string().optional(),
  authorAssociation: z.string().optional(),
}).passthrough();

export type GhSearchIssue = z.infer<typeof GhSearchIssueSchema>;
