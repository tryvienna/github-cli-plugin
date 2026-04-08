/**
 * API wrapper layer — transforms GhClient calls into normalized shapes
 * with proper error handling for GraphQL consumers.
 */

import { GraphQLError } from 'graphql';
import { GhClient, GhCliError } from './gh-client';
import {
  mapPRToShape,
  mapIssueToShape,
  mapRepoToShape,
  mapRunToShape,
  mapReleaseToShape,
  mapGistToShape,
  mapSearchPRToShape,
  mapSearchIssueToShape,
  type GhPRShape,
  type GhIssueShape,
  type GhRepoShape,
  type GhRunShape,
  type GhReleaseShape,
  type GhGistShape,
  type GhCommentShape,
  type GhReviewShape,
  type GhFileShape,
  type GhCheckShape,
  type GhLabelShape,
  type GhSearchCodeShape,
} from './helpers';

// ─────────────────────────────────────────────────────────────────────────────
// Error handling
// ─────────────────────────────────────────────────────────────────────────────

function wrapError(err: unknown, operation: string): never {
  if (err instanceof GhCliError) {
    const stderr = err.stderr.toLowerCase();
    let code = 'GH_CLI_ERROR';
    if (stderr.includes('not found') || stderr.includes('404')) code = 'NOT_FOUND';
    else if (stderr.includes('403') || stderr.includes('forbidden')) code = 'FORBIDDEN';
    else if (stderr.includes('rate limit')) code = 'RATE_LIMITED';
    else if (stderr.includes('auth') || stderr.includes('login')) code = 'AUTH_ERROR';
    throw new GraphQLError(`${operation}: ${err.message}`, { extensions: { code } });
  }
  throw new GraphQLError(`${operation}: ${(err as Error).message}`, {
    extensions: { code: 'GH_CLI_ERROR' },
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Pull Requests
// ─────────────────────────────────────────────────────────────────────────────

export async function listPRs(
  client: GhClient,
  params: { owner: string; repo: string; state?: string; limit?: number; author?: string; label?: string[] },
): Promise<GhPRShape[]> {
  try {
    const prs = await client.prList({
      owner: params.owner,
      repo: params.repo,
      state: params.state as any,
      limit: params.limit,
      author: params.author,
      label: params.label,
    });
    return prs.map(pr => mapPRToShape(pr, params.owner, params.repo));
  } catch (err) {
    wrapError(err, 'listPRs');
  }
}

export async function getPR(
  client: GhClient,
  params: { owner: string; repo: string; number: number },
): Promise<GhPRShape> {
  try {
    const pr = await client.prView(params.owner, params.repo, params.number);
    return mapPRToShape(pr, params.owner, params.repo);
  } catch (err) {
    wrapError(err, 'getPR');
  }
}

export async function createPR(
  client: GhClient,
  params: { owner: string; repo: string; title: string; head: string; base: string; body?: string; draft?: boolean },
): Promise<GhPRShape> {
  try {
    const pr = await client.prCreate(params);
    return mapPRToShape(pr, params.owner, params.repo);
  } catch (err) {
    wrapError(err, 'createPR');
  }
}

export async function mergePR(
  client: GhClient,
  params: { owner: string; repo: string; number: number; method?: string },
): Promise<{ success: boolean; message: string }> {
  try {
    await client.prMerge({
      owner: params.owner,
      repo: params.repo,
      number: params.number,
      method: (params.method as any) ?? 'merge',
    });
    return { success: true, message: `PR #${params.number} merged` };
  } catch (err) {
    wrapError(err, 'mergePR');
  }
}

export async function updatePR(
  client: GhClient,
  params: { owner: string; repo: string; number: number; title?: string; body?: string; state?: string },
): Promise<GhPRShape> {
  try {
    if (params.state === 'closed') {
      await client.prClose(params.owner, params.repo, params.number);
    } else if (params.state === 'open') {
      await client.prReopen(params.owner, params.repo, params.number);
    }
    if (params.title || params.body) {
      await client.prEdit({
        owner: params.owner,
        repo: params.repo,
        number: params.number,
        title: params.title,
        body: params.body,
      });
    }
    return getPR(client, { owner: params.owner, repo: params.repo, number: params.number });
  } catch (err) {
    wrapError(err, 'updatePR');
  }
}

export async function submitReview(
  client: GhClient,
  params: { owner: string; repo: string; number: number; event: string; body?: string },
): Promise<{ success: boolean; message: string }> {
  try {
    await client.prReview({
      owner: params.owner,
      repo: params.repo,
      number: params.number,
      event: params.event as any,
      body: params.body,
    });
    return { success: true, message: `Review submitted on PR #${params.number}` };
  } catch (err) {
    wrapError(err, 'submitReview');
  }
}

export async function addPRComment(
  client: GhClient,
  params: { owner: string; repo: string; number: number; body: string },
): Promise<{ success: boolean; message: string }> {
  try {
    await client.prComment(params.owner, params.repo, params.number, params.body);
    return { success: true, message: `Comment added to PR #${params.number}` };
  } catch (err) {
    wrapError(err, 'addPRComment');
  }
}

export async function getPRDiff(
  client: GhClient,
  params: { owner: string; repo: string; number: number },
): Promise<string> {
  try {
    return await client.prDiff(params.owner, params.repo, params.number);
  } catch (err) {
    wrapError(err, 'getPRDiff');
  }
}

export async function getPRFiles(
  client: GhClient,
  params: { owner: string; repo: string; number: number },
): Promise<GhFileShape[]> {
  try {
    const files = await client.prFiles(params.owner, params.repo, params.number);
    return files.map(f => ({ path: f.path, additions: f.additions, deletions: f.deletions }));
  } catch (err) {
    wrapError(err, 'getPRFiles');
  }
}

export async function getPRReviews(
  client: GhClient,
  params: { owner: string; repo: string; number: number },
): Promise<GhReviewShape[]> {
  try {
    const reviews = await client.prReviews(params.owner, params.repo, params.number);
    return reviews.map(r => ({
      id: r.id ?? 0,
      author: r.author?.login ?? '',
      state: r.state,
      body: r.body,
      submittedAt: r.submittedAt,
      url: r.url,
    }));
  } catch (err) {
    wrapError(err, 'getPRReviews');
  }
}

export async function getPRComments(
  client: GhClient,
  params: { owner: string; repo: string; number: number },
): Promise<GhCommentShape[]> {
  try {
    const pr = await client.prView(params.owner, params.repo, params.number);
    return (pr.comments ?? []).map(c => ({
      id: c.id,
      author: c.author?.login ?? '',
      body: c.body,
      createdAt: c.createdAt,
      url: c.url,
    }));
  } catch (err) {
    wrapError(err, 'getPRComments');
  }
}

export async function getPRChecks(
  client: GhClient,
  params: { owner: string; repo: string; number: number },
): Promise<GhCheckShape[]> {
  try {
    const checks = await client.prChecks(params.owner, params.repo, params.number);
    return (checks ?? []).map(c => ({
      name: c.name ?? c.context ?? '',
      status: c.status ?? c.state ?? '',
      conclusion: c.conclusion ?? undefined,
      workflowName: c.workflowName,
      startedAt: c.startedAt,
      completedAt: c.completedAt ?? undefined,
      url: c.detailsUrl ?? c.targetUrl,
    }));
  } catch (err) {
    wrapError(err, 'getPRChecks');
  }
}

export async function searchPRs(
  client: GhClient,
  params: { query: string; limit?: number },
): Promise<GhPRShape[]> {
  try {
    const prs = await client.searchPRs({ query: params.query, limit: params.limit });
    return prs.map(mapSearchPRToShape);
  } catch (err) {
    wrapError(err, 'searchPRs');
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Issues
// ─────────────────────────────────────────────────────────────────────────────

export async function listIssues(
  client: GhClient,
  params: { owner: string; repo: string; state?: string; limit?: number; assignee?: string; label?: string[] },
): Promise<GhIssueShape[]> {
  try {
    const issues = await client.issueList({
      owner: params.owner,
      repo: params.repo,
      state: params.state as any,
      limit: params.limit,
      assignee: params.assignee,
      label: params.label,
    });
    return issues.map(i => mapIssueToShape(i, params.owner, params.repo));
  } catch (err) {
    wrapError(err, 'listIssues');
  }
}

export async function getIssue(
  client: GhClient,
  params: { owner: string; repo: string; number: number },
): Promise<GhIssueShape> {
  try {
    const issue = await client.issueView(params.owner, params.repo, params.number);
    return mapIssueToShape(issue, params.owner, params.repo);
  } catch (err) {
    wrapError(err, 'getIssue');
  }
}

export async function createIssue(
  client: GhClient,
  params: { owner: string; repo: string; title: string; body?: string; label?: string[]; assignee?: string[] },
): Promise<GhIssueShape> {
  try {
    const issue = await client.issueCreate(params);
    return mapIssueToShape(issue, params.owner, params.repo);
  } catch (err) {
    wrapError(err, 'createIssue');
  }
}

export async function updateIssue(
  client: GhClient,
  params: { owner: string; repo: string; number: number; title?: string; body?: string; state?: string; addLabel?: string[]; removeLabel?: string[]; addAssignee?: string[]; removeAssignee?: string[] },
): Promise<GhIssueShape> {
  try {
    if (params.state === 'closed') {
      await client.issueClose(params.owner, params.repo, params.number);
    } else if (params.state === 'open') {
      await client.issueReopen(params.owner, params.repo, params.number);
    }
    const editParams: any = {
      owner: params.owner,
      repo: params.repo,
      number: params.number,
    };
    if (params.title) editParams.title = params.title;
    if (params.body) editParams.body = params.body;
    if (params.addLabel) editParams.addLabel = params.addLabel;
    if (params.removeLabel) editParams.removeLabel = params.removeLabel;
    if (params.addAssignee) editParams.addAssignee = params.addAssignee;
    if (params.removeAssignee) editParams.removeAssignee = params.removeAssignee;
    const hasEdits = params.title || params.body || params.addLabel || params.removeLabel || params.addAssignee || params.removeAssignee;
    if (hasEdits) {
      await client.issueEdit(editParams);
    }
    return getIssue(client, { owner: params.owner, repo: params.repo, number: params.number });
  } catch (err) {
    wrapError(err, 'updateIssue');
  }
}

export async function getIssueComments(
  client: GhClient,
  params: { owner: string; repo: string; number: number },
): Promise<GhCommentShape[]> {
  try {
    const issue = await client.issueView(params.owner, params.repo, params.number);
    return (issue.comments ?? []).map(c => ({
      id: c.id,
      author: c.author?.login ?? '',
      body: c.body,
      createdAt: c.createdAt,
      url: c.url,
    }));
  } catch (err) {
    wrapError(err, 'getIssueComments');
  }
}

export async function addIssueComment(
  client: GhClient,
  params: { owner: string; repo: string; number: number; body: string },
): Promise<{ success: boolean; message: string }> {
  try {
    await client.issueComment(params.owner, params.repo, params.number, params.body);
    return { success: true, message: `Comment added to issue #${params.number}` };
  } catch (err) {
    wrapError(err, 'addIssueComment');
  }
}

export async function searchIssues(
  client: GhClient,
  params: { query: string; limit?: number },
): Promise<GhIssueShape[]> {
  try {
    const issues = await client.searchIssues({ query: params.query, limit: params.limit });
    return issues.map(mapSearchIssueToShape);
  } catch (err) {
    wrapError(err, 'searchIssues');
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Active Repos (auto-detected from recent activity)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Discover repos the user has been active in recently by searching for
 * PRs and issues they authored/were assigned in the given time window.
 */
export async function getActiveRepos(
  client: GhClient,
  params?: { days?: number },
): Promise<string[]> {
  const days = params?.days ?? 14;
  const since = new Date(Date.now() - days * 86_400_000).toISOString();

  try {
    // Get current username, then fetch their events
    const user = await client.api<{ login: string }>('user');
    const events = await client.api<Array<{ repo: { name: string }; created_at: string }>>(
      `users/${user.login}/events?per_page=100`,
    );
    const repos = new Set<string>();
    for (const event of events) {
      if (event.created_at >= since && event.repo?.name) {
        repos.add(event.repo.name);
      }
    }
    return [...repos].sort();
  } catch {
    return [];
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Repositories
// ─────────────────────────────────────────────────────────────────────────────

export async function listRepos(
  client: GhClient,
  params?: { limit?: number; type?: string },
): Promise<GhRepoShape[]> {
  try {
    const repos = await client.repoList({ limit: params?.limit, type: params?.type as any });
    return repos.map(mapRepoToShape);
  } catch (err) {
    wrapError(err, 'listRepos');
  }
}

export async function getRepo(
  client: GhClient,
  params: { owner: string; repo: string },
): Promise<GhRepoShape> {
  try {
    const repo = await client.repoView(params.owner, params.repo);
    return mapRepoToShape(repo);
  } catch (err) {
    wrapError(err, 'getRepo');
  }
}

export async function searchRepos(
  client: GhClient,
  params: { query: string; limit?: number; language?: string },
): Promise<GhRepoShape[]> {
  try {
    const repos = await client.searchRepos(params);
    return repos.map(mapRepoToShape);
  } catch (err) {
    wrapError(err, 'searchRepos');
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Workflow Runs
// ─────────────────────────────────────────────────────────────────────────────

export async function listRuns(
  client: GhClient,
  params: { owner: string; repo: string; limit?: number; branch?: string; status?: string; workflow?: string },
): Promise<GhRunShape[]> {
  try {
    const runs = await client.runList({
      owner: params.owner,
      repo: params.repo,
      limit: params.limit,
      branch: params.branch,
      status: params.status as any,
      workflow: params.workflow,
    });
    return runs.map(r => mapRunToShape(r, params.owner, params.repo));
  } catch (err) {
    wrapError(err, 'listRuns');
  }
}

export async function getRun(
  client: GhClient,
  params: { owner: string; repo: string; runId: string },
): Promise<GhRunShape> {
  try {
    const run = await client.runView(params.owner, params.repo, params.runId);
    return mapRunToShape(run, params.owner, params.repo);
  } catch (err) {
    wrapError(err, 'getRun');
  }
}

export async function rerunWorkflow(
  client: GhClient,
  params: { owner: string; repo: string; runId: string },
): Promise<{ success: boolean; message: string }> {
  try {
    await client.runRerun(params.owner, params.repo, params.runId);
    return { success: true, message: `Workflow run ${params.runId} restarted` };
  } catch (err) {
    wrapError(err, 'rerunWorkflow');
  }
}

export async function cancelWorkflow(
  client: GhClient,
  params: { owner: string; repo: string; runId: string },
): Promise<{ success: boolean; message: string }> {
  try {
    await client.runCancel(params.owner, params.repo, params.runId);
    return { success: true, message: `Workflow run ${params.runId} cancelled` };
  } catch (err) {
    wrapError(err, 'cancelWorkflow');
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Releases
// ─────────────────────────────────────────────────────────────────────────────

export async function listReleases(
  client: GhClient,
  params: { owner: string; repo: string; limit?: number },
): Promise<GhReleaseShape[]> {
  try {
    const releases = await client.releaseList(params);
    return releases.map(r => mapReleaseToShape(r, params.owner, params.repo));
  } catch (err) {
    wrapError(err, 'listReleases');
  }
}

export async function getRelease(
  client: GhClient,
  params: { owner: string; repo: string; tag: string },
): Promise<GhReleaseShape> {
  try {
    const release = await client.releaseView(params.owner, params.repo, params.tag);
    return mapReleaseToShape(release, params.owner, params.repo);
  } catch (err) {
    wrapError(err, 'getRelease');
  }
}

export async function createRelease(
  client: GhClient,
  params: { owner: string; repo: string; tag: string; title?: string; body?: string; draft?: boolean; prerelease?: boolean; target?: string; generateNotes?: boolean },
): Promise<GhReleaseShape> {
  try {
    const release = await client.releaseCreate(params);
    return mapReleaseToShape(release, params.owner, params.repo);
  } catch (err) {
    wrapError(err, 'createRelease');
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Gists
// ─────────────────────────────────────────────────────────────────────────────

export async function listGists(
  client: GhClient,
  params?: { limit?: number; isPublic?: boolean },
): Promise<GhGistShape[]> {
  try {
    const gists = await client.gistList({ limit: params?.limit, public: params?.isPublic });
    return gists.map(mapGistToShape);
  } catch (err) {
    wrapError(err, 'listGists');
  }
}

export async function getGist(
  client: GhClient,
  params: { id: string },
): Promise<GhGistShape> {
  try {
    const gist = await client.gistView(params.id);
    return mapGistToShape(gist);
  } catch (err) {
    wrapError(err, 'getGist');
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Labels & Collaborators
// ─────────────────────────────────────────────────────────────────────────────

export async function listLabels(
  client: GhClient,
  params: { owner: string; repo: string },
): Promise<GhLabelShape[]> {
  try {
    const labels = await client.labelList(params.owner, params.repo);
    return labels.map(l => ({ name: l.name, color: l.color, description: l.description }));
  } catch (err) {
    wrapError(err, 'listLabels');
  }
}

export async function listCollaborators(
  client: GhClient,
  params: { owner: string; repo: string },
): Promise<{ login: string; avatarUrl?: string }[]> {
  try {
    const collabs = await client.collaboratorList(params.owner, params.repo);
    return collabs.map(c => ({ login: c.login, avatarUrl: c.avatar_url }));
  } catch (err) {
    wrapError(err, 'listCollaborators');
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Search Code
// ─────────────────────────────────────────────────────────────────────────────

export async function searchCode(
  client: GhClient,
  params: { query: string; limit?: number; repo?: string; language?: string },
): Promise<GhSearchCodeShape[]> {
  try {
    const results = await client.searchCode(params);
    return results.map(r => ({
      path: r.path,
      repository: r.repository.nameWithOwner ?? r.repository.name ?? '',
      url: r.url,
      matches: (r.textMatches ?? []).flatMap(tm =>
        (tm.matches ?? []).map(m => ({ fragment: tm.fragment ?? '', text: m.text ?? '' })),
      ),
    }));
  } catch (err) {
    wrapError(err, 'searchCode');
  }
}
