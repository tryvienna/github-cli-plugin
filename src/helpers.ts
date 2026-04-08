/**
 * Shared types, shapes, and utility functions.
 */

import type { GhPR, GhIssue, GhRepo, GhRun, GhRelease, GhGist, GhPRReview, GhSearchPR, GhSearchIssue } from './gh-schemas';

// ─────────────────────────────────────────────────────────────────────────────
// Shape types (normalized for GraphQL consumption)
// ─────────────────────────────────────────────────────────────────────────────

export interface GhPRShape {
  number: number;
  title: string;
  state: string;
  draft: boolean;
  author: string;
  authorAvatar?: string;
  owner: string;
  repo: string;
  headBranch: string;
  baseBranch: string;
  body: string;
  additions: number;
  deletions: number;
  changedFiles: number;
  mergeable: string;
  reviewState: string;
  checksStatus: string;
  labels: { name: string; color: string }[];
  reviewers: string[];
  url: string;
  createdAt: string;
  updatedAt: string;
}

export interface GhIssueShape {
  number: number;
  title: string;
  state: string;
  author: string;
  authorAvatar?: string;
  owner: string;
  repo: string;
  body: string;
  labels: { name: string; color: string }[];
  assignees: string[];
  commentCount: number;
  url: string;
  createdAt: string;
  updatedAt: string;
  closedAt?: string;
  milestone?: string;
}

export interface GhRepoShape {
  owner: string;
  name: string;
  fullName: string;
  description: string;
  language?: string;
  isPrivate: boolean;
  defaultBranch?: string;
  stargazersCount: number;
  forksCount: number;
  updatedAt: string;
  url: string;
}

export interface GhRunShape {
  id: string;
  workflowName: string;
  status: string;
  conclusion?: string;
  branch?: string;
  event?: string;
  headSha?: string;
  actor?: string;
  owner: string;
  repo: string;
  runNumber?: number;
  url: string;
  createdAt: string;
  updatedAt: string;
}

export interface GhReleaseShape {
  tagName: string;
  name: string;
  body: string;
  isDraft: boolean;
  isPrerelease: boolean;
  owner: string;
  repo: string;
  url: string;
  createdAt: string;
  publishedAt?: string;
}

export interface GhGistShape {
  id: string;
  description: string;
  files: { filename: string; language: string }[];
  isPublic: boolean;
  url: string;
  createdAt: string;
  updatedAt: string;
}

export interface GhCommentShape {
  id: string;
  author: string;
  body: string;
  createdAt: string;
  url?: string;
}

export interface GhReviewShape {
  id: number;
  author: string;
  state: string;
  body: string;
  submittedAt?: string;
  url?: string;
}

export interface GhFileShape {
  path: string;
  additions: number;
  deletions: number;
}

export interface GhCheckShape {
  name: string;
  status: string;
  conclusion?: string;
  workflowName?: string;
  startedAt?: string;
  completedAt?: string;
  url?: string;
}

export interface GhLabelShape {
  name: string;
  color: string;
  description: string;
}

export interface GhSearchCodeShape {
  path: string;
  repository: string;
  url?: string;
  matches: { fragment: string; text: string }[];
}

// ─────────────────────────────────────────────────────────────────────────────
// Mapping functions
// ─────────────────────────────────────────────────────────────────────────────

/** Extract label name from either a string or {name} object. */
export function normalizeLabelName(label: string | { name: string }): string {
  return typeof label === 'string' ? label : label.name;
}

/** Extract labels as {name, color} from the mixed gh CLI format. */
export function normalizeLabels(labels: (string | { name: string; color?: string })[]): { name: string; color: string }[] {
  return labels.map(l => {
    if (typeof l === 'string') return { name: l, color: '' };
    return { name: l.name, color: (l as any).color ?? '' };
  });
}

/** Compute a single review state from a list of reviews. */
export function computeReviewState(reviewDecision: string | null | undefined): string {
  if (!reviewDecision) return 'none';
  const d = reviewDecision.toUpperCase();
  if (d === 'APPROVED') return 'approved';
  if (d === 'CHANGES_REQUESTED') return 'changes_requested';
  if (d === 'REVIEW_REQUIRED') return 'review_required';
  return 'pending';
}

/** Compute overall check status from statusCheckRollup. */
export function computeChecksStatus(checks: GhPR['statusCheckRollup']): string {
  if (!checks || checks.length === 0) return 'none';
  const conclusions = checks.map(c => (c.conclusion ?? c.state ?? '').toUpperCase());
  if (conclusions.some(c => c === 'FAILURE' || c === 'ERROR')) return 'failure';
  if (conclusions.some(c => c === 'PENDING' || c === '') ||
      checks.some(c => (c.status ?? '').toUpperCase() === 'IN_PROGRESS' || (c.status ?? '').toUpperCase() === 'QUEUED')) {
    return 'pending';
  }
  if (conclusions.every(c => c === 'SUCCESS' || c === 'NEUTRAL' || c === 'SKIPPED')) return 'success';
  return 'neutral';
}

/** Parse "owner/repo" from a GitHub URL. */
export function parseRepoUrl(url: string): { owner: string; repo: string } | null {
  const match = url.match(/github\.com\/([^/]+)\/([^/]+)/);
  if (!match) return null;
  return { owner: match[1], repo: match[2].replace(/\.git$/, '') };
}

/** Parse owner/repo from a PR or issue URL. */
export function parseGitHubItemUrl(url: string): { owner: string; repo: string; number: number } | null {
  const match = url.match(/github\.com\/([^/]+)\/([^/]+)\/(?:pull|issues)\/(\d+)/);
  if (!match) return null;
  return { owner: match[1], repo: match[2], number: parseInt(match[3], 10) };
}

// ─────────────────────────────────────────────────────────────────────────────
// Shape mappers (raw gh CLI → normalized shapes)
// ─────────────────────────────────────────────────────────────────────────────

export function mapPRToShape(pr: GhPR, owner: string, repo: string): GhPRShape {
  return {
    number: pr.number,
    title: pr.title,
    state: pr.state,
    draft: pr.isDraft,
    author: pr.author?.login ?? '',
    owner,
    repo,
    headBranch: pr.headRefName ?? '',
    baseBranch: pr.baseRefName ?? '',
    body: pr.body,
    additions: pr.additions,
    deletions: pr.deletions,
    changedFiles: pr.changedFiles,
    mergeable: pr.mergeable ?? '',
    reviewState: computeReviewState(pr.reviewDecision),
    checksStatus: computeChecksStatus(pr.statusCheckRollup),
    labels: normalizeLabels(pr.labels),
    reviewers: pr.reviewRequests
      ?.map((r: any) => r?.login ?? r?.slug ?? '')
      .filter(Boolean) ?? [],
    url: pr.url ?? '',
    createdAt: pr.createdAt ?? '',
    updatedAt: pr.updatedAt ?? '',
  };
}

export function mapIssueToShape(issue: GhIssue, owner: string, repo: string): GhIssueShape {
  return {
    number: issue.number,
    title: issue.title,
    state: issue.state,
    author: issue.author?.login ?? '',
    owner,
    repo,
    body: issue.body,
    labels: normalizeLabels(issue.labels),
    assignees: issue.assignees?.map((a: any) => a?.login ?? a ?? '').filter(Boolean) ?? [],
    commentCount: issue.comments?.length ?? 0,
    url: issue.url ?? '',
    createdAt: issue.createdAt ?? '',
    updatedAt: issue.updatedAt ?? '',
    closedAt: issue.closedAt ?? undefined,
    milestone: issue.milestone?.title,
  };
}

export function mapRepoToShape(repo: GhRepo): GhRepoShape {
  return {
    owner: repo.owner.login,
    name: repo.name,
    fullName: `${repo.owner.login}/${repo.name}`,
    description: repo.description,
    language: repo.primaryLanguage?.name,
    isPrivate: repo.isPrivate,
    defaultBranch: repo.defaultBranchRef?.name,
    stargazersCount: repo.stargazerCount,
    forksCount: repo.forkCount,
    updatedAt: repo.updatedAt ?? '',
    url: repo.url ?? '',
  };
}

export function mapRunToShape(run: GhRun, owner: string, repo: string): GhRunShape {
  return {
    id: String(run.databaseId),
    workflowName: run.workflowName ?? run.name,
    status: run.status ?? '',
    conclusion: run.conclusion ?? undefined,
    branch: run.headBranch,
    event: run.event,
    headSha: run.headSha,
    owner,
    repo,
    runNumber: run.number,
    url: run.url ?? '',
    createdAt: run.createdAt ?? '',
    updatedAt: run.updatedAt ?? '',
  };
}

export function mapReleaseToShape(release: GhRelease, owner: string, repo: string): GhReleaseShape {
  return {
    tagName: release.tagName,
    name: release.name ?? release.tagName,
    body: release.body,
    isDraft: release.isDraft,
    isPrerelease: release.isPrerelease,
    owner,
    repo,
    url: release.url ?? '',
    createdAt: release.createdAt ?? '',
    publishedAt: release.publishedAt ?? undefined,
  };
}

export function mapGistToShape(gist: GhGist): GhGistShape {
  return {
    id: gist.id,
    description: gist.description,
    files: gist.files?.map(f => ({ filename: f.filename, language: f.language })) ?? [],
    isPublic: gist.public,
    url: gist.url ?? '',
    createdAt: gist.createdAt ?? '',
    updatedAt: gist.updatedAt ?? '',
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Search-specific mappers
// `gh search prs/issues` return a different shape than `gh pr/issue list/view`.
// These mappers extract owner/repo from the `repository` field and fill in
// sensible defaults for fields not available in search results.
// ─────────────────────────────────────────────────────────────────────────────

/** Map a search PR result to GhPRShape. */
export function mapSearchPRToShape(pr: GhSearchPR): GhPRShape {
  const nwo = pr.repository.nameWithOwner ?? '';
  const [owner = '', repo = ''] = nwo.split('/');
  return {
    number: pr.number,
    title: pr.title,
    state: pr.state,
    draft: pr.isDraft,
    author: pr.author?.login ?? '',
    owner,
    repo,
    headBranch: '',     // not available in search results
    baseBranch: '',     // not available in search results
    body: pr.body,
    additions: 0,       // not available in search results
    deletions: 0,       // not available in search results
    changedFiles: 0,    // not available in search results
    mergeable: '',      // not available in search results
    reviewState: 'none', // not available in search results
    checksStatus: 'none', // not available in search results
    labels: normalizeLabels(pr.labels),
    reviewers: [],      // not available in search results
    url: pr.url ?? '',
    createdAt: pr.createdAt ?? '',
    updatedAt: pr.updatedAt ?? '',
  };
}

/** Map a search issue result to GhIssueShape. */
export function mapSearchIssueToShape(issue: GhSearchIssue): GhIssueShape {
  const nwo = issue.repository.nameWithOwner ?? '';
  const [owner = '', repo = ''] = nwo.split('/');
  return {
    number: issue.number,
    title: issue.title,
    state: issue.state,
    author: issue.author?.login ?? '',
    owner,
    repo,
    body: issue.body,
    labels: normalizeLabels(issue.labels),
    assignees: issue.assignees?.map((a: any) => a?.login ?? a ?? '').filter(Boolean) ?? [],
    commentCount: issue.commentsCount ?? 0,
    url: issue.url ?? '',
    createdAt: issue.createdAt ?? '',
    updatedAt: issue.updatedAt ?? '',
    closedAt: issue.closedAt ?? undefined,
    milestone: undefined, // not available in search results
  };
}
