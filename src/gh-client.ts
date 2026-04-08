/**
 * GH Client — child_process wrapper around the `gh` CLI binary.
 *
 * All GitHub interactions go through this client, which invokes the user's
 * locally-installed `gh` CLI. Auth is delegated entirely to `gh auth` —
 * no OAuth tokens or PATs are managed by the plugin.
 *
 * Each method validates the CLI response against a Zod schema to ensure
 * the contract between the plugin and the binary is enforced at runtime.
 */

import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import type { ZodType } from 'zod';
import { z } from 'zod';
import {
  GhPRSchema,
  GhIssueSchema,
  GhRepoSchema,
  GhRunSchema,
  GhReleaseSchema,
  GhGistSchema,
  GhPRFileSchema,
  GhPRReviewSchema,
  GhPRCommentSchema,
  GhLabelSchema,
  GhCollaboratorSchema,
  GhSearchCodeResultSchema,
  GhSearchPRSchema,
  GhSearchIssueSchema,
  type GhPR,
  type GhIssue,
  type GhRepo,
  type GhRun,
  type GhRelease,
  type GhGist,
  type GhPRFile,
  type GhPRReview,
  type GhPRComment,
  type GhLabel,
  type GhCollaborator,
  type GhSearchCodeResult,
  type GhSearchPR,
  type GhSearchIssue,
} from './gh-schemas';

const execFileAsync = promisify(execFile);

// ─────────────────────────────────────────────────────────────────────────────
// Shell environment resolution
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Resolve the user's full shell environment. In packaged Electron apps launched
 * from Dock/Finder, process.env.PATH is minimal (/usr/bin:/bin:/usr/sbin:/sbin)
 * and won't include Homebrew, nvm, or other user-installed paths.
 */
let cachedEnv: Record<string, string> | null = null;

function getShellEnv(): Record<string, string> {
  if (cachedEnv) return cachedEnv;

  if (process.platform === 'win32') {
    cachedEnv = process.env as Record<string, string>;
    return cachedEnv;
  }

  const shell = process.env.SHELL || '/bin/zsh';
  try {
    let rcSource = '';
    if (shell.endsWith('/zsh') || shell.endsWith('/bin/zsh')) {
      rcSource = '[ -f "$HOME/.zshrc" ] && . "$HOME/.zshrc" 2>/dev/null; ';
    } else if (shell.endsWith('/bash') || shell.endsWith('/bin/bash')) {
      rcSource = '[ -f "$HOME/.bashrc" ] && . "$HOME/.bashrc" 2>/dev/null; ';
    }

    const output = execFileSync(shell, ['-lc', `${rcSource}env -0`], {
      encoding: 'utf-8',
      timeout: 5_000,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const env: Record<string, string> = {};
    for (const entry of output.split('\0')) {
      if (!entry) continue;
      const idx = entry.indexOf('=');
      if (idx > 0) {
        env[entry.slice(0, idx)] = entry.slice(idx + 1);
      }
    }

    cachedEnv = { ...(process.env as Record<string, string>), ...env };
  } catch {
    cachedEnv = process.env as Record<string, string>;
  }
  return cachedEnv;
}

// ─────────────────────────────────────────────────────────────────────────────
// Error types
// ─────────────────────────────────────────────────────────────────────────────

export class GhCliError extends Error {
  constructor(
    message: string,
    public readonly exitCode: number,
    public readonly stderr: string,
  ) {
    super(message);
    this.name = 'GhCliError';
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Client
// ─────────────────────────────────────────────────────────────────────────────

// Standard JSON fields requested for each entity type
const PR_FIELDS = 'number,title,state,author,headRefName,baseRefName,body,additions,deletions,changedFiles,isDraft,labels,reviewRequests,url,createdAt,updatedAt,reviewDecision,statusCheckRollup,mergeable,comments';
const ISSUE_FIELDS = 'number,title,state,author,body,labels,assignees,comments,url,createdAt,updatedAt,closedAt,milestone';
const REPO_FIELDS = 'name,owner,description,primaryLanguage,isPrivate,defaultBranchRef,stargazerCount,forkCount,updatedAt,url';
const RUN_FIELDS = 'databaseId,name,status,conclusion,headBranch,event,headSha,url,createdAt,updatedAt,workflowName,number';
const RELEASE_FIELDS = 'tagName,name,body,isDraft,isPrerelease,createdAt,publishedAt,url';
const GIST_FIELDS = 'id,description,files,public,createdAt,updatedAt,url';

// Search commands (`gh search prs/issues`) return a different field set than list/view.
// These fields match the actual search output — no headRefName, baseRefName, additions,
// deletions, changedFiles, reviewRequests, reviewDecision, statusCheckRollup, mergeable,
// comments (full array), or milestone.
const SEARCH_PR_FIELDS = 'assignees,author,authorAssociation,body,closedAt,commentsCount,createdAt,id,isDraft,isLocked,isPullRequest,labels,number,repository,state,title,updatedAt,url';
const SEARCH_ISSUE_FIELDS = 'assignees,author,authorAssociation,body,closedAt,commentsCount,createdAt,id,isLocked,isPullRequest,labels,number,repository,state,title,updatedAt,url';
// NOTE: `gh search repos` may use a different field set than `gh repo list/view`.
// The REPO_FIELDS constant is used for now but may need adjustment if search returns
// different fields (e.g., no `defaultBranchRef`, different `owner` structure).

export class GhClient {
  private binaryPath: string;
  private timeout: number;

  constructor(opts?: { binaryPath?: string; timeout?: number }) {
    this.binaryPath = opts?.binaryPath ?? 'gh';
    this.timeout = opts?.timeout ?? 30_000;
  }

  /** Run a raw gh command and return parsed JSON stdout. */
  async exec<T = unknown>(args: string[]): Promise<T> {
    try {
      const { stdout } = await execFileAsync(this.binaryPath, args, {
        timeout: this.timeout,
        maxBuffer: 10 * 1024 * 1024,
        env: getShellEnv(),
      });
      const trimmed = stdout.trim();
      if (!trimmed) {
        throw new GhCliError('Empty response from gh CLI', 1, '');
      }
      return JSON.parse(trimmed) as T;
    } catch (err: any) {
      if (err instanceof GhCliError) throw err;
      const exitCode = err.code ?? err.status ?? 1;
      const stderr = (err.stderr ?? '').trim();
      throw new GhCliError(
        `gh command failed: ${stderr || err.message}`,
        typeof exitCode === 'number' ? exitCode : 1,
        stderr,
      );
    }
  }

  /** Run a gh command that produces no JSON output (e.g., close, reopen). */
  async execRaw(args: string[]): Promise<string> {
    try {
      const { stdout } = await execFileAsync(this.binaryPath, args, {
        timeout: this.timeout,
        maxBuffer: 10 * 1024 * 1024,
        env: getShellEnv(),
      });
      return stdout.trim();
    } catch (err: any) {
      if (err instanceof GhCliError) throw err;
      const exitCode = err.code ?? err.status ?? 1;
      const stderr = (err.stderr ?? '').trim();
      throw new GhCliError(
        `gh command failed: ${stderr || err.message}`,
        typeof exitCode === 'number' ? exitCode : 1,
        stderr,
      );
    }
  }

  /** Run a gh command and validate the response against a Zod schema. */
  private async execValidated<T extends ZodType>(args: string[], schema: T): Promise<z.output<T>> {
    const raw = await this.exec(args);
    return schema.parse(raw);
  }

  /** Run a gh command expecting a JSON array and validate each element. */
  private async execValidatedArray<T extends ZodType>(args: string[], schema: T): Promise<z.output<T>[]> {
    const raw = await this.exec<unknown[]>(args);
    return z.array(schema).parse(raw);
  }

  // ── Auth ──────────────────────────────────────────────────────────────────

  async isAuthenticated(): Promise<boolean> {
    try {
      // Simple auth check: if `gh api user` succeeds, we're authenticated
      const login = await this.execRaw(['api', 'user', '--jq', '.login']);
      return login.length > 0;
    } catch {
      return false;
    }
  }

  // ── Pull Requests ─────────────────────────────────────────────────────────

  async prList(params: {
    owner: string;
    repo: string;
    state?: 'open' | 'closed' | 'merged' | 'all';
    limit?: number;
    author?: string;
    assignee?: string;
    label?: string[];
    search?: string;
  }): Promise<GhPR[]> {
    const args = ['pr', 'list', '-R', `${params.owner}/${params.repo}`, '--json', PR_FIELDS];
    if (params.state) args.push('--state', params.state);
    if (params.limit) args.push('--limit', String(params.limit));
    if (params.author) args.push('--author', params.author);
    if (params.assignee) args.push('--assignee', params.assignee);
    if (params.label) {
      for (const l of params.label) args.push('--label', l);
    }
    if (params.search) args.push('--search', params.search);
    return this.execValidatedArray(args, GhPRSchema);
  }

  async prView(owner: string, repo: string, number: number): Promise<GhPR> {
    return this.execValidated(
      ['pr', 'view', String(number), '-R', `${owner}/${repo}`, '--json', PR_FIELDS],
      GhPRSchema,
    );
  }

  async prCreate(params: {
    owner: string;
    repo: string;
    title: string;
    head: string;
    base: string;
    body?: string;
    draft?: boolean;
    label?: string[];
    assignee?: string[];
    reviewer?: string[];
  }): Promise<GhPR> {
    const args = ['pr', 'create', '-R', `${params.owner}/${params.repo}`,
      '--title', params.title, '--head', params.head, '--base', params.base,
      '--json', PR_FIELDS,
    ];
    if (params.body) args.push('--body', params.body);
    if (params.draft) args.push('--draft');
    if (params.label) {
      for (const l of params.label) args.push('--label', l);
    }
    if (params.assignee) {
      for (const a of params.assignee) args.push('--assignee', a);
    }
    if (params.reviewer) {
      for (const r of params.reviewer) args.push('--reviewer', r);
    }
    return this.execValidated(args, GhPRSchema);
  }

  async prMerge(params: {
    owner: string;
    repo: string;
    number: number;
    method?: 'merge' | 'squash' | 'rebase';
    deleteRemoteBranch?: boolean;
    subject?: string;
    body?: string;
  }): Promise<void> {
    const args = ['pr', 'merge', String(params.number), '-R', `${params.owner}/${params.repo}`];
    if (params.method === 'squash') args.push('--squash');
    else if (params.method === 'rebase') args.push('--rebase');
    else args.push('--merge');
    if (params.deleteRemoteBranch) args.push('--delete-branch');
    if (params.subject) args.push('--subject', params.subject);
    if (params.body) args.push('--body', params.body);
    await this.execRaw(args);
  }

  async prClose(owner: string, repo: string, number: number): Promise<void> {
    await this.execRaw(['pr', 'close', String(number), '-R', `${owner}/${repo}`]);
  }

  async prReopen(owner: string, repo: string, number: number): Promise<void> {
    await this.execRaw(['pr', 'reopen', String(number), '-R', `${owner}/${repo}`]);
  }

  async prEdit(params: {
    owner: string;
    repo: string;
    number: number;
    title?: string;
    body?: string;
    base?: string;
    addLabel?: string[];
    removeLabel?: string[];
    addAssignee?: string[];
    removeAssignee?: string[];
    addReviewer?: string[];
    removeReviewer?: string[];
  }): Promise<void> {
    const args = ['pr', 'edit', String(params.number), '-R', `${params.owner}/${params.repo}`];
    if (params.title) args.push('--title', params.title);
    if (params.body) args.push('--body', params.body);
    if (params.base) args.push('--base', params.base);
    if (params.addLabel) {
      for (const l of params.addLabel) args.push('--add-label', l);
    }
    if (params.removeLabel) {
      for (const l of params.removeLabel) args.push('--remove-label', l);
    }
    if (params.addAssignee) {
      for (const a of params.addAssignee) args.push('--add-assignee', a);
    }
    if (params.removeAssignee) {
      for (const a of params.removeAssignee) args.push('--remove-assignee', a);
    }
    if (params.addReviewer) {
      for (const r of params.addReviewer) args.push('--add-reviewer', r);
    }
    if (params.removeReviewer) {
      for (const r of params.removeReviewer) args.push('--remove-reviewer', r);
    }
    await this.execRaw(args);
  }

  async prReview(params: {
    owner: string;
    repo: string;
    number: number;
    event: 'approve' | 'request-changes' | 'comment';
    body?: string;
  }): Promise<void> {
    const args = ['pr', 'review', String(params.number), '-R', `${params.owner}/${params.repo}`];
    if (params.event === 'approve') args.push('--approve');
    else if (params.event === 'request-changes') args.push('--request-changes');
    else args.push('--comment');
    if (params.body) args.push('--body', params.body);
    await this.execRaw(args);
  }

  async prComment(owner: string, repo: string, number: number, body: string): Promise<void> {
    await this.execRaw(['pr', 'comment', String(number), '-R', `${owner}/${repo}`, '--body', body]);
  }

  async prDiff(owner: string, repo: string, number: number): Promise<string> {
    return this.execRaw(['pr', 'diff', String(number), '-R', `${owner}/${repo}`]);
  }

  async prFiles(owner: string, repo: string, number: number): Promise<GhPRFile[]> {
    const result = await this.exec<{ files: unknown[] }>(
      ['pr', 'view', String(number), '-R', `${owner}/${repo}`, '--json', 'files'],
    );
    return z.array(GhPRFileSchema).parse(result.files);
  }

  async prReviews(owner: string, repo: string, number: number): Promise<GhPRReview[]> {
    const result = await this.exec<{ reviews: unknown[] }>(
      ['pr', 'view', String(number), '-R', `${owner}/${repo}`, '--json', 'reviews'],
    );
    return z.array(GhPRReviewSchema).parse(result.reviews);
  }

  async prChecks(owner: string, repo: string, number: number): Promise<GhPR['statusCheckRollup']> {
    const result = await this.exec<{ statusCheckRollup: unknown[] }>(
      ['pr', 'view', String(number), '-R', `${owner}/${repo}`, '--json', 'statusCheckRollup'],
    );
    return result.statusCheckRollup as GhPR['statusCheckRollup'];
  }

  // ── Issues ────────────────────────────────────────────────────────────────

  async issueList(params: {
    owner: string;
    repo: string;
    state?: 'open' | 'closed' | 'all';
    limit?: number;
    assignee?: string;
    author?: string;
    label?: string[];
    search?: string;
  }): Promise<GhIssue[]> {
    const args = ['issue', 'list', '-R', `${params.owner}/${params.repo}`, '--json', ISSUE_FIELDS];
    if (params.state) args.push('--state', params.state);
    if (params.limit) args.push('--limit', String(params.limit));
    if (params.assignee) args.push('--assignee', params.assignee);
    if (params.author) args.push('--author', params.author);
    if (params.label) {
      for (const l of params.label) args.push('--label', l);
    }
    if (params.search) args.push('--search', params.search);
    return this.execValidatedArray(args, GhIssueSchema);
  }

  async issueView(owner: string, repo: string, number: number): Promise<GhIssue> {
    return this.execValidated(
      ['issue', 'view', String(number), '-R', `${owner}/${repo}`, '--json', ISSUE_FIELDS],
      GhIssueSchema,
    );
  }

  async issueCreate(params: {
    owner: string;
    repo: string;
    title: string;
    body?: string;
    label?: string[];
    assignee?: string[];
    milestone?: string;
  }): Promise<GhIssue> {
    const args = ['issue', 'create', '-R', `${params.owner}/${params.repo}`,
      '--title', params.title, '--json', ISSUE_FIELDS,
    ];
    if (params.body) args.push('--body', params.body);
    if (params.label) {
      for (const l of params.label) args.push('--label', l);
    }
    if (params.assignee) {
      for (const a of params.assignee) args.push('--assignee', a);
    }
    if (params.milestone) args.push('--milestone', params.milestone);
    return this.execValidated(args, GhIssueSchema);
  }

  async issueEdit(params: {
    owner: string;
    repo: string;
    number: number;
    title?: string;
    body?: string;
    addLabel?: string[];
    removeLabel?: string[];
    addAssignee?: string[];
    removeAssignee?: string[];
    milestone?: string;
  }): Promise<void> {
    const args = ['issue', 'edit', String(params.number), '-R', `${params.owner}/${params.repo}`];
    if (params.title) args.push('--title', params.title);
    if (params.body) args.push('--body', params.body);
    if (params.addLabel) {
      for (const l of params.addLabel) args.push('--add-label', l);
    }
    if (params.removeLabel) {
      for (const l of params.removeLabel) args.push('--remove-label', l);
    }
    if (params.addAssignee) {
      for (const a of params.addAssignee) args.push('--add-assignee', a);
    }
    if (params.removeAssignee) {
      for (const a of params.removeAssignee) args.push('--remove-assignee', a);
    }
    if (params.milestone) args.push('--milestone', params.milestone);
    await this.execRaw(args);
  }

  async issueClose(owner: string, repo: string, number: number): Promise<void> {
    await this.execRaw(['issue', 'close', String(number), '-R', `${owner}/${repo}`]);
  }

  async issueReopen(owner: string, repo: string, number: number): Promise<void> {
    await this.execRaw(['issue', 'reopen', String(number), '-R', `${owner}/${repo}`]);
  }

  async issueComment(owner: string, repo: string, number: number, body: string): Promise<void> {
    await this.execRaw(['issue', 'comment', String(number), '-R', `${owner}/${repo}`, '--body', body]);
  }

  // ── Repos ─────────────────────────────────────────────────────────────────

  async repoList(params?: {
    limit?: number;
    type?: 'all' | 'owner' | 'member' | 'public' | 'private' | 'forks' | 'sources';
    source?: boolean;
    fork?: boolean;
  }): Promise<GhRepo[]> {
    const args = ['repo', 'list', '--json', REPO_FIELDS];
    if (params?.limit) args.push('--limit', String(params.limit));
    if (params?.source) args.push('--source');
    if (params?.fork) args.push('--fork');
    return this.execValidatedArray(args, GhRepoSchema);
  }

  async repoView(owner: string, repo: string): Promise<GhRepo> {
    return this.execValidated(
      ['repo', 'view', `${owner}/${repo}`, '--json', REPO_FIELDS],
      GhRepoSchema,
    );
  }

  // ── Workflow Runs ─────────────────────────────────────────────────────────

  async runList(params: {
    owner: string;
    repo: string;
    limit?: number;
    branch?: string;
    status?: 'queued' | 'in_progress' | 'completed' | 'action_required' | 'cancelled' | 'failure' | 'neutral' | 'skipped' | 'stale' | 'success' | 'timed_out' | 'waiting';
    workflow?: string;
  }): Promise<GhRun[]> {
    const args = ['run', 'list', '-R', `${params.owner}/${params.repo}`, '--json', RUN_FIELDS];
    if (params.limit) args.push('--limit', String(params.limit));
    if (params.branch) args.push('--branch', params.branch);
    if (params.status) args.push('--status', params.status);
    if (params.workflow) args.push('--workflow', params.workflow);
    return this.execValidatedArray(args, GhRunSchema);
  }

  async runView(owner: string, repo: string, runId: string): Promise<GhRun> {
    return this.execValidated(
      ['run', 'view', runId, '-R', `${owner}/${repo}`, '--json', RUN_FIELDS],
      GhRunSchema,
    );
  }

  async runRerun(owner: string, repo: string, runId: string): Promise<void> {
    await this.execRaw(['run', 'rerun', runId, '-R', `${owner}/${repo}`]);
  }

  async runCancel(owner: string, repo: string, runId: string): Promise<void> {
    await this.execRaw(['run', 'cancel', runId, '-R', `${owner}/${repo}`]);
  }

  // ── Releases ──────────────────────────────────────────────────────────────

  async releaseList(params: {
    owner: string;
    repo: string;
    limit?: number;
  }): Promise<GhRelease[]> {
    const args = ['release', 'list', '-R', `${params.owner}/${params.repo}`, '--json', RELEASE_FIELDS];
    if (params.limit) args.push('--limit', String(params.limit));
    return this.execValidatedArray(args, GhReleaseSchema);
  }

  async releaseView(owner: string, repo: string, tag: string): Promise<GhRelease> {
    return this.execValidated(
      ['release', 'view', tag, '-R', `${owner}/${repo}`, '--json', RELEASE_FIELDS],
      GhReleaseSchema,
    );
  }

  async releaseCreate(params: {
    owner: string;
    repo: string;
    tag: string;
    title?: string;
    body?: string;
    draft?: boolean;
    prerelease?: boolean;
    target?: string;
    generateNotes?: boolean;
  }): Promise<GhRelease> {
    const args = ['release', 'create', params.tag, '-R', `${params.owner}/${params.repo}`, '--json', RELEASE_FIELDS];
    if (params.title) args.push('--title', params.title);
    if (params.body) args.push('--notes', params.body);
    if (params.draft) args.push('--draft');
    if (params.prerelease) args.push('--prerelease');
    if (params.target) args.push('--target', params.target);
    if (params.generateNotes) args.push('--generate-notes');
    return this.execValidated(args, GhReleaseSchema);
  }

  // ── Gists ─────────────────────────────────────────────────────────────────

  async gistList(params?: { limit?: number; public?: boolean }): Promise<GhGist[]> {
    const args = ['gist', 'list', '--json', GIST_FIELDS];
    if (params?.limit) args.push('--limit', String(params.limit));
    if (params?.public === true) args.push('--public');
    if (params?.public === false) args.push('--secret');
    return this.execValidatedArray(args, GhGistSchema);
  }

  async gistView(id: string): Promise<GhGist> {
    return this.execValidated(
      ['gist', 'view', id, '--json', GIST_FIELDS],
      GhGistSchema,
    );
  }

  async gistCreate(params: {
    files: string[];
    description?: string;
    public?: boolean;
  }): Promise<GhGist> {
    const args = ['gist', 'create', ...params.files, '--json', GIST_FIELDS];
    if (params.description) args.push('--desc', params.description);
    if (params.public) args.push('--public');
    return this.execValidated(args, GhGistSchema);
  }

  // ── Search ────────────────────────────────────────────────────────────────

  async searchPRs(params: {
    query: string;
    limit?: number;
    owner?: string;
    repo?: string;
    state?: 'open' | 'closed' | 'merged';
  }): Promise<GhSearchPR[]> {
    const args = ['search', 'prs', params.query, '--json', SEARCH_PR_FIELDS];
    if (params.limit) args.push('--limit', String(params.limit));
    if (params.owner) args.push('--owner', params.owner);
    if (params.repo) args.push('--repo', params.repo);
    if (params.state) args.push('--state', params.state);
    return this.execValidatedArray(args, GhSearchPRSchema);
  }

  async searchIssues(params: {
    query: string;
    limit?: number;
    owner?: string;
    repo?: string;
    state?: 'open' | 'closed';
  }): Promise<GhSearchIssue[]> {
    const args = ['search', 'issues', params.query, '--json', SEARCH_ISSUE_FIELDS];
    if (params.limit) args.push('--limit', String(params.limit));
    if (params.owner) args.push('--owner', params.owner);
    if (params.repo) args.push('--repo', params.repo);
    if (params.state) args.push('--state', params.state);
    return this.execValidatedArray(args, GhSearchIssueSchema);
  }

  async searchRepos(params: {
    query: string;
    limit?: number;
    owner?: string;
    language?: string;
  }): Promise<GhRepo[]> {
    const args = ['search', 'repos', params.query, '--json', REPO_FIELDS];
    if (params.limit) args.push('--limit', String(params.limit));
    if (params.owner) args.push('--owner', params.owner);
    if (params.language) args.push('--language', params.language);
    return this.execValidatedArray(args, GhRepoSchema);
  }

  async searchCode(params: {
    query: string;
    limit?: number;
    owner?: string;
    repo?: string;
    language?: string;
  }): Promise<GhSearchCodeResult[]> {
    const args = ['search', 'code', params.query, '--json', 'path,repository,textMatches,url'];
    if (params.limit) args.push('--limit', String(params.limit));
    if (params.owner) args.push('--owner', params.owner);
    if (params.repo) args.push('--repo', params.repo);
    if (params.language) args.push('--language', params.language);
    return this.execValidatedArray(args, GhSearchCodeResultSchema);
  }

  // ── Labels & Collaborators ────────────────────────────────────────────────

  async labelList(owner: string, repo: string): Promise<GhLabel[]> {
    return this.execValidatedArray(
      ['label', 'list', '-R', `${owner}/${repo}`, '--json', 'name,color,description'],
      GhLabelSchema,
    );
  }

  async collaboratorList(owner: string, repo: string): Promise<GhCollaborator[]> {
    const result = await this.exec<unknown[]>(
      ['api', `repos/${owner}/${repo}/collaborators`, '--paginate'],
    );
    return z.array(GhCollaboratorSchema).parse(result);
  }

  // ── Raw API ───────────────────────────────────────────────────────────────

  /** Make an authenticated GitHub API request via `gh api`. */
  async api<T = unknown>(endpoint: string, opts?: {
    method?: string;
    body?: Record<string, unknown>;
    jq?: string;
  }): Promise<T> {
    const args = ['api', endpoint];
    if (opts?.method) args.push('--method', opts.method);
    if (opts?.body) {
      for (const [key, value] of Object.entries(opts.body)) {
        args.push('-f', `${key}=${typeof value === 'string' ? value : JSON.stringify(value)}`);
      }
    }
    if (opts?.jq) args.push('--jq', opts.jq);
    return this.exec<T>(args);
  }
}
