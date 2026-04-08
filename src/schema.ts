/**
 * GitHub CLI integration GraphQL schema registration.
 *
 * Registers all GitHub entity types, queries, and mutations
 * on the Pothos SchemaBuilder.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */
import type { SchemaBuilder } from '@tryvienna/sdk';
import { githubCliIntegration } from './integration';
import {
  ghPrEntity,
  ghIssueEntity,
  ghRepoEntity,
  ghWorkflowRunEntity,
  ghReleaseEntity,
  ghGistEntity,
} from './entities';
import { GhClient } from './gh-client';
import * as api from './api';
import type {
  GhPRShape,
  GhIssueShape,
  GhRepoShape,
  GhRunShape,
  GhReleaseShape,
  GhGistShape,
  GhCommentShape,
  GhReviewShape,
  GhFileShape,
  GhCheckShape,
  GhLabelShape,
  GhSearchCodeShape,
} from './helpers';

// ─────────────────────────────────────────────────────────────────────────────
// Schema Registration
// ─────────────────────────────────────────────────────────────────────────────

export function registerGitHubCliSchema(builder: SchemaBuilder) {
  // ── Helper to get client ─────────────────────────────────────────────────

  async function getClient(ctx: any): Promise<GhClient> {
    const client = await ctx.getIntegrationClient?.('github_cli');
    if (!client) throw new Error('GitHub CLI not available. Run `gh auth login`.');
    return client as GhClient;
  }

  // ── Sub-types ──────────────────────────────────────────────────────────────

  const GhLabelType = builder.objectRef<{ name: string; color: string }>('GhLabel');
  builder.objectType(GhLabelType, {
    fields: (t) => ({
      name: t.exposeString('name'),
      color: t.exposeString('color'),
    }),
  });

  const GhCommentType = builder.objectRef<GhCommentShape>('GhComment');
  builder.objectType(GhCommentType, {
    fields: (t) => ({
      id: t.exposeString('id'),
      author: t.exposeString('author'),
      body: t.exposeString('body'),
      createdAt: t.exposeString('createdAt'),
      url: t.exposeString('url', { nullable: true }),
    }),
  });

  const GhReviewType = builder.objectRef<GhReviewShape>('GhReview');
  builder.objectType(GhReviewType, {
    fields: (t) => ({
      id: t.exposeInt('id'),
      author: t.exposeString('author'),
      state: t.exposeString('state'),
      body: t.exposeString('body'),
      submittedAt: t.exposeString('submittedAt', { nullable: true }),
      url: t.exposeString('url', { nullable: true }),
    }),
  });

  const GhFileType = builder.objectRef<GhFileShape>('GhFile');
  builder.objectType(GhFileType, {
    fields: (t) => ({
      path: t.exposeString('path'),
      additions: t.exposeInt('additions'),
      deletions: t.exposeInt('deletions'),
    }),
  });

  const GhCheckType = builder.objectRef<GhCheckShape>('GhCheck');
  builder.objectType(GhCheckType, {
    fields: (t) => ({
      name: t.exposeString('name'),
      status: t.exposeString('status'),
      conclusion: t.exposeString('conclusion', { nullable: true }),
      workflowName: t.exposeString('workflowName', { nullable: true }),
      startedAt: t.exposeString('startedAt', { nullable: true }),
      completedAt: t.exposeString('completedAt', { nullable: true }),
      url: t.exposeString('url', { nullable: true }),
    }),
  });

  const GhRepoLabelType = builder.objectRef<GhLabelShape>('GhRepoLabel');
  builder.objectType(GhRepoLabelType, {
    fields: (t) => ({
      name: t.exposeString('name'),
      color: t.exposeString('color'),
      description: t.exposeString('description'),
    }),
  });

  const GhCollaboratorType = builder.objectRef<{ login: string; avatarUrl?: string }>('GhCollaborator');
  builder.objectType(GhCollaboratorType, {
    fields: (t) => ({
      login: t.exposeString('login'),
      avatarUrl: t.exposeString('avatarUrl', { nullable: true }),
    }),
  });

  const GhGistFileType = builder.objectRef<{ filename: string; language: string }>('GhGistFile');
  builder.objectType(GhGistFileType, {
    fields: (t) => ({
      filename: t.exposeString('filename'),
      language: t.exposeString('language'),
    }),
  });

  const GhSearchCodeMatchType = builder.objectRef<{ fragment: string; text: string }>('GhSearchCodeMatch');
  builder.objectType(GhSearchCodeMatchType, {
    fields: (t) => ({
      fragment: t.exposeString('fragment'),
      text: t.exposeString('text'),
    }),
  });

  const GhSearchCodeType = builder.objectRef<GhSearchCodeShape>('GhSearchCode');
  builder.objectType(GhSearchCodeType, {
    fields: (t) => ({
      path: t.exposeString('path'),
      repository: t.exposeString('repository'),
      url: t.exposeString('url', { nullable: true }),
      matches: t.field({
        type: [GhSearchCodeMatchType],
        resolve: (parent) => parent.matches,
      }),
    }),
  });

  // ── Entity Types ─────────────────────────────────────────────────────────

  const GhPRType = builder.entityObjectType<GhPRShape>(ghPrEntity, {
    integrations: { github_cli: githubCliIntegration },
    description: 'A GitHub pull request',
    fields: (t) => ({
      number: t.exposeInt('number'),
      title: t.exposeString('title'),
      state: t.exposeString('state'),
      draft: t.exposeBoolean('draft'),
      author: t.exposeString('author'),
      owner: t.exposeString('owner'),
      repo: t.exposeString('repo'),
      headBranch: t.exposeString('headBranch'),
      baseBranch: t.exposeString('baseBranch'),
      body: t.exposeString('body'),
      additions: t.exposeInt('additions'),
      deletions: t.exposeInt('deletions'),
      changedFiles: t.exposeInt('changedFiles'),
      mergeable: t.exposeString('mergeable'),
      reviewState: t.exposeString('reviewState'),
      checksStatus: t.exposeString('checksStatus'),
      labels: t.field({
        type: [GhLabelType],
        resolve: (pr) => pr.labels,
      }),
      reviewers: t.field({
        type: ['String'],
        resolve: (pr) => pr.reviewers,
      }),
      url: t.exposeString('url'),
      createdAt: t.exposeString('createdAt'),
      updatedAt: t.exposeString('updatedAt'),
    }),
  });

  builder.registerEntityHandlers<GhPRShape>(ghPrEntity, {
    integrations: { github_cli: githubCliIntegration },
    resolve: async (entityId, ctx) => {
      const client = await ctx.integrations.github_cli.client;
      if (!client) return null;
      return api.getPR(client, {
        owner: entityId.owner,
        repo: entityId.repo,
        number: parseInt(entityId.number, 10),
      });
    },
    search: async (query, ctx) => {
      const client = await ctx.integrations.github_cli.client;
      if (!client) return [];
      return api.searchPRs(client, { query: query.query ?? '', limit: query.limit ?? 20 });
    },
    resolveContext: async (entity) => {
      return [
        `# PR #${entity.number}: ${entity.title}`,
        `State: ${entity.state} | Author: ${entity.author} | Repo: ${entity.owner}/${entity.repo}`,
        `Branch: ${entity.headBranch} -> ${entity.baseBranch}`,
        `Review: ${entity.reviewState} | Checks: ${entity.checksStatus}`,
        `+${entity.additions} -${entity.deletions} (${entity.changedFiles} files)`,
        entity.body ? `\n${entity.body}` : '',
      ].join('\n');
    },
  });

  const GhIssueType = builder.entityObjectType<GhIssueShape>(ghIssueEntity, {
    integrations: { github_cli: githubCliIntegration },
    description: 'A GitHub issue',
    fields: (t) => ({
      number: t.exposeInt('number'),
      title: t.exposeString('title'),
      state: t.exposeString('state'),
      author: t.exposeString('author'),
      owner: t.exposeString('owner'),
      repo: t.exposeString('repo'),
      body: t.exposeString('body'),
      labels: t.field({
        type: [GhLabelType],
        resolve: (issue) => issue.labels,
      }),
      assignees: t.field({
        type: ['String'],
        resolve: (issue) => issue.assignees,
      }),
      commentCount: t.exposeInt('commentCount'),
      url: t.exposeString('url'),
      createdAt: t.exposeString('createdAt'),
      updatedAt: t.exposeString('updatedAt'),
      closedAt: t.exposeString('closedAt', { nullable: true }),
      milestone: t.exposeString('milestone', { nullable: true }),
    }),
  });

  builder.registerEntityHandlers<GhIssueShape>(ghIssueEntity, {
    integrations: { github_cli: githubCliIntegration },
    resolve: async (entityId, ctx) => {
      const client = await ctx.integrations.github_cli.client;
      if (!client) return null;
      return api.getIssue(client, {
        owner: entityId.owner,
        repo: entityId.repo,
        number: parseInt(entityId.number, 10),
      });
    },
    search: async (query, ctx) => {
      const client = await ctx.integrations.github_cli.client;
      if (!client) return [];
      return api.searchIssues(client, { query: query.query ?? '', limit: query.limit ?? 20 });
    },
    resolveContext: async (entity) => {
      return [
        `# Issue #${entity.number}: ${entity.title}`,
        `State: ${entity.state} | Author: ${entity.author} | Repo: ${entity.owner}/${entity.repo}`,
        entity.assignees.length ? `Assignees: ${entity.assignees.join(', ')}` : '',
        entity.labels.length ? `Labels: ${entity.labels.map(l => l.name).join(', ')}` : '',
        entity.body ? `\n${entity.body}` : '',
      ].filter(Boolean).join('\n');
    },
  });

  const GhRepoType = builder.entityObjectType<GhRepoShape>(ghRepoEntity, {
    integrations: { github_cli: githubCliIntegration },
    description: 'A GitHub repository',
    fields: (t) => ({
      owner: t.exposeString('owner'),
      name: t.exposeString('name'),
      fullName: t.exposeString('fullName'),
      description: t.exposeString('description'),
      language: t.exposeString('language', { nullable: true }),
      isPrivate: t.exposeBoolean('isPrivate'),
      defaultBranch: t.exposeString('defaultBranch', { nullable: true }),
      stargazersCount: t.exposeInt('stargazersCount'),
      forksCount: t.exposeInt('forksCount'),
      url: t.exposeString('url'),
      updatedAt: t.exposeString('updatedAt'),
    }),
  });

  builder.registerEntityHandlers<GhRepoShape>(ghRepoEntity, {
    integrations: { github_cli: githubCliIntegration },
    resolve: async (entityId, ctx) => {
      const client = await ctx.integrations.github_cli.client;
      if (!client) return null;
      return api.getRepo(client, { owner: entityId.owner, repo: entityId.name });
    },
    search: async (query, ctx) => {
      const client = await ctx.integrations.github_cli.client;
      if (!client) return [];
      return api.searchRepos(client, { query: query.query ?? '', limit: query.limit ?? 20 });
    },
    resolveContext: async (entity) => {
      return [
        `# ${entity.fullName}`,
        entity.description || 'No description',
        `Language: ${entity.language ?? 'N/A'} | Stars: ${entity.stargazersCount} | Forks: ${entity.forksCount}`,
        `Default branch: ${entity.defaultBranch ?? 'N/A'} | Private: ${entity.isPrivate}`,
      ].join('\n');
    },
  });

  const GhRunType = builder.entityObjectType<GhRunShape>(ghWorkflowRunEntity, {
    integrations: { github_cli: githubCliIntegration },
    description: 'A GitHub Actions workflow run',
    fields: (t) => ({
      id: t.exposeString('id'),
      workflowName: t.exposeString('workflowName'),
      status: t.exposeString('status'),
      conclusion: t.exposeString('conclusion', { nullable: true }),
      branch: t.exposeString('branch', { nullable: true }),
      event: t.exposeString('event', { nullable: true }),
      headSha: t.exposeString('headSha', { nullable: true }),
      actor: t.exposeString('actor', { nullable: true }),
      owner: t.exposeString('owner'),
      repo: t.exposeString('repo'),
      runNumber: t.exposeInt('runNumber', { nullable: true }),
      url: t.exposeString('url'),
      createdAt: t.exposeString('createdAt'),
      updatedAt: t.exposeString('updatedAt'),
    }),
  });

  builder.registerEntityHandlers<GhRunShape>(ghWorkflowRunEntity, {
    integrations: { github_cli: githubCliIntegration },
    resolve: async (entityId, ctx) => {
      const client = await ctx.integrations.github_cli.client;
      if (!client) return null;
      return api.getRun(client, {
        owner: entityId.owner,
        repo: entityId.repo,
        runId: entityId.runId,
      });
    },
    search: async (_query, _ctx) => [],
    resolveContext: async (entity) => {
      return [
        `# Workflow: ${entity.workflowName}`,
        `Status: ${entity.status} | Conclusion: ${entity.conclusion ?? 'pending'}`,
        `Branch: ${entity.branch ?? 'N/A'} | Event: ${entity.event ?? 'N/A'}`,
        `Repo: ${entity.owner}/${entity.repo}`,
      ].join('\n');
    },
  });

  const GhReleaseType = builder.entityObjectType<GhReleaseShape>(ghReleaseEntity, {
    integrations: { github_cli: githubCliIntegration },
    description: 'A GitHub release',
    fields: (t) => ({
      tagName: t.exposeString('tagName'),
      name: t.exposeString('name'),
      body: t.exposeString('body'),
      isDraft: t.exposeBoolean('isDraft'),
      isPrerelease: t.exposeBoolean('isPrerelease'),
      owner: t.exposeString('owner'),
      repo: t.exposeString('repo'),
      url: t.exposeString('url'),
      createdAt: t.exposeString('createdAt'),
      publishedAt: t.exposeString('publishedAt', { nullable: true }),
    }),
  });

  builder.registerEntityHandlers<GhReleaseShape>(ghReleaseEntity, {
    integrations: { github_cli: githubCliIntegration },
    resolve: async (entityId, ctx) => {
      const client = await ctx.integrations.github_cli.client;
      if (!client) return null;
      return api.getRelease(client, {
        owner: entityId.owner,
        repo: entityId.repo,
        tag: entityId.tagName,
      });
    },
    search: async (_query, _ctx) => [],
    resolveContext: async (entity) => {
      return [
        `# Release: ${entity.name} (${entity.tagName})`,
        `Repo: ${entity.owner}/${entity.repo}`,
        entity.isDraft ? 'Draft' : entity.isPrerelease ? 'Pre-release' : 'Stable',
        entity.body ? `\n${entity.body}` : '',
      ].join('\n');
    },
  });

  const GhGistType = builder.entityObjectType<GhGistShape>(ghGistEntity, {
    integrations: { github_cli: githubCliIntegration },
    description: 'A GitHub gist',
    fields: (t) => ({
      id: t.exposeString('id'),
      description: t.exposeString('description'),
      files: t.field({
        type: [GhGistFileType],
        resolve: (gist) => gist.files,
      }),
      isPublic: t.exposeBoolean('isPublic'),
      url: t.exposeString('url'),
      createdAt: t.exposeString('createdAt'),
      updatedAt: t.exposeString('updatedAt'),
    }),
  });

  builder.registerEntityHandlers<GhGistShape>(ghGistEntity, {
    integrations: { github_cli: githubCliIntegration },
    resolve: async (entityId, ctx) => {
      const client = await ctx.integrations.github_cli.client;
      if (!client) return null;
      return api.getGist(client, { id: entityId.id });
    },
    search: async (_query, _ctx) => [],
    resolveContext: async (entity) => {
      return [
        `# Gist: ${entity.description || entity.id}`,
        `Files: ${entity.files.map(f => f.filename).join(', ')}`,
        `Public: ${entity.isPublic}`,
      ].join('\n');
    },
  });

  // ── Mutation Result Type ────────────────────────────────────────────────

  const MutationResult = builder.objectRef<{ success: boolean; message: string }>('GhMutationResult');
  builder.objectType(MutationResult, {
    fields: (t) => ({
      success: t.exposeBoolean('success'),
      message: t.exposeString('message'),
    }),
  });

  // ── Input Types ─────────────────────────────────────────────────────────

  const CreatePRInput = builder.inputType('GhCreatePRInput', {
    fields: (t) => ({
      owner: t.field({ type: 'String', required: true }),
      repo: t.field({ type: 'String', required: true }),
      title: t.field({ type: 'String', required: true }),
      head: t.field({ type: 'String', required: true }),
      base: t.field({ type: 'String', required: true }),
      body: t.field({ type: 'String' }),
      draft: t.field({ type: 'Boolean' }),
    }),
  });

  const MergePRInput = builder.inputType('GhMergePRInput', {
    fields: (t) => ({
      owner: t.field({ type: 'String', required: true }),
      repo: t.field({ type: 'String', required: true }),
      number: t.field({ type: 'Int', required: true }),
      method: t.field({ type: 'String' }),
    }),
  });

  const UpdatePRInput = builder.inputType('GhUpdatePRInput', {
    fields: (t) => ({
      owner: t.field({ type: 'String', required: true }),
      repo: t.field({ type: 'String', required: true }),
      number: t.field({ type: 'Int', required: true }),
      title: t.field({ type: 'String' }),
      body: t.field({ type: 'String' }),
      state: t.field({ type: 'String' }),
    }),
  });

  const SubmitReviewInput = builder.inputType('GhSubmitReviewInput', {
    fields: (t) => ({
      owner: t.field({ type: 'String', required: true }),
      repo: t.field({ type: 'String', required: true }),
      number: t.field({ type: 'Int', required: true }),
      event: t.field({ type: 'String', required: true }),
      body: t.field({ type: 'String' }),
    }),
  });

  const AddCommentInput = builder.inputType('GhAddCommentInput', {
    fields: (t) => ({
      owner: t.field({ type: 'String', required: true }),
      repo: t.field({ type: 'String', required: true }),
      number: t.field({ type: 'Int', required: true }),
      body: t.field({ type: 'String', required: true }),
    }),
  });

  const CreateIssueInput = builder.inputType('GhCreateIssueInput', {
    fields: (t) => ({
      owner: t.field({ type: 'String', required: true }),
      repo: t.field({ type: 'String', required: true }),
      title: t.field({ type: 'String', required: true }),
      body: t.field({ type: 'String' }),
      labels: t.field({ type: ['String'] }),
      assignees: t.field({ type: ['String'] }),
    }),
  });

  const UpdateIssueInput = builder.inputType('GhUpdateIssueInput', {
    fields: (t) => ({
      owner: t.field({ type: 'String', required: true }),
      repo: t.field({ type: 'String', required: true }),
      number: t.field({ type: 'Int', required: true }),
      title: t.field({ type: 'String' }),
      body: t.field({ type: 'String' }),
      state: t.field({ type: 'String' }),
      addLabels: t.field({ type: ['String'] }),
      removeLabels: t.field({ type: ['String'] }),
      addAssignees: t.field({ type: ['String'] }),
      removeAssignees: t.field({ type: ['String'] }),
    }),
  });

  const RerunWorkflowInput = builder.inputType('GhRerunWorkflowInput', {
    fields: (t) => ({
      owner: t.field({ type: 'String', required: true }),
      repo: t.field({ type: 'String', required: true }),
      runId: t.field({ type: 'String', required: true }),
    }),
  });

  const CreateReleaseInput = builder.inputType('GhCreateReleaseInput', {
    fields: (t) => ({
      owner: t.field({ type: 'String', required: true }),
      repo: t.field({ type: 'String', required: true }),
      tag: t.field({ type: 'String', required: true }),
      title: t.field({ type: 'String' }),
      body: t.field({ type: 'String' }),
      draft: t.field({ type: 'Boolean' }),
      prerelease: t.field({ type: 'Boolean' }),
      target: t.field({ type: 'String' }),
      generateNotes: t.field({ type: 'Boolean' }),
    }),
  });

  // ── Queries ──────────────────────────────────────────────────────────────

  builder.queryFields((t) => ({
    // Pull Requests
    ghPR: t.field({
      type: GhPRType,
      args: {
        owner: t.arg.string({ required: true }),
        repo: t.arg.string({ required: true }),
        number: t.arg.int({ required: true }),
      },
      resolve: async (_root, args, ctx) => {
        const client = await getClient(ctx);
        return api.getPR(client, { owner: args.owner, repo: args.repo, number: args.number });
      },
    }),

    ghPRs: t.field({
      type: [GhPRType],
      args: {
        owner: t.arg.string({ required: true }),
        repo: t.arg.string({ required: true }),
        state: t.arg.string(),
        limit: t.arg.int(),
        author: t.arg.string(),
      },
      resolve: async (_root, args, ctx) => {
        const client = await getClient(ctx);
        return api.listPRs(client, {
          owner: args.owner,
          repo: args.repo,
          state: args.state ?? undefined,
          limit: args.limit ?? undefined,
          author: args.author ?? undefined,
        });
      },
    }),

    ghMyPRs: t.field({
      type: [GhPRType],
      args: {
        repos: t.arg.stringList(),
        state: t.arg.string(),
        limit: t.arg.int(),
      },
      resolve: async (_root, args, ctx) => {
        const client = await getClient(ctx);
        const repos = args.repos ?? [];
        const limit = args.limit ?? 10;
        const state = args.state ?? 'open';
        if (repos.length === 0) return [];
        const results: GhPRShape[] = [];
        for (const r of repos) {
          const [owner, repo] = r.split('/');
          if (!owner || !repo) continue;
          const prs = await api.listPRs(client, { owner, repo, state, limit, author: '@me' });
          results.push(...prs);
        }
        return results.slice(0, limit);
      },
    }),

    searchGhPRs: t.field({
      type: [GhPRType],
      args: {
        query: t.arg.string({ required: true }),
        limit: t.arg.int(),
      },
      resolve: async (_root, args, ctx) => {
        const client = await getClient(ctx);
        return api.searchPRs(client, { query: args.query, limit: args.limit ?? undefined });
      },
    }),

    ghPRReviews: t.field({
      type: [GhReviewType],
      args: {
        owner: t.arg.string({ required: true }),
        repo: t.arg.string({ required: true }),
        number: t.arg.int({ required: true }),
      },
      resolve: async (_root, args, ctx) => {
        const client = await getClient(ctx);
        return api.getPRReviews(client, args);
      },
    }),

    ghPRComments: t.field({
      type: [GhCommentType],
      args: {
        owner: t.arg.string({ required: true }),
        repo: t.arg.string({ required: true }),
        number: t.arg.int({ required: true }),
      },
      resolve: async (_root, args, ctx) => {
        const client = await getClient(ctx);
        return api.getPRComments(client, args);
      },
    }),

    ghPRFiles: t.field({
      type: [GhFileType],
      args: {
        owner: t.arg.string({ required: true }),
        repo: t.arg.string({ required: true }),
        number: t.arg.int({ required: true }),
      },
      resolve: async (_root, args, ctx) => {
        const client = await getClient(ctx);
        return api.getPRFiles(client, args);
      },
    }),

    ghPRChecks: t.field({
      type: [GhCheckType],
      args: {
        owner: t.arg.string({ required: true }),
        repo: t.arg.string({ required: true }),
        number: t.arg.int({ required: true }),
      },
      resolve: async (_root, args, ctx) => {
        const client = await getClient(ctx);
        return api.getPRChecks(client, args);
      },
    }),

    ghPRDiff: t.field({
      type: 'String',
      args: {
        owner: t.arg.string({ required: true }),
        repo: t.arg.string({ required: true }),
        number: t.arg.int({ required: true }),
      },
      resolve: async (_root, args, ctx) => {
        const client = await getClient(ctx);
        return api.getPRDiff(client, args);
      },
    }),

    // Issues
    ghIssue: t.field({
      type: GhIssueType,
      args: {
        owner: t.arg.string({ required: true }),
        repo: t.arg.string({ required: true }),
        number: t.arg.int({ required: true }),
      },
      resolve: async (_root, args, ctx) => {
        const client = await getClient(ctx);
        return api.getIssue(client, args);
      },
    }),

    ghIssues: t.field({
      type: [GhIssueType],
      args: {
        owner: t.arg.string({ required: true }),
        repo: t.arg.string({ required: true }),
        state: t.arg.string(),
        limit: t.arg.int(),
        assignee: t.arg.string(),
        labels: t.arg.stringList(),
      },
      resolve: async (_root, args, ctx) => {
        const client = await getClient(ctx);
        return api.listIssues(client, {
          owner: args.owner,
          repo: args.repo,
          state: args.state ?? undefined,
          limit: args.limit ?? undefined,
          assignee: args.assignee ?? undefined,
          label: args.labels ?? undefined,
        });
      },
    }),

    ghMyIssues: t.field({
      type: [GhIssueType],
      args: {
        repos: t.arg.stringList(),
        state: t.arg.string(),
        limit: t.arg.int(),
      },
      resolve: async (_root, args, ctx) => {
        const client = await getClient(ctx);
        const repos = args.repos ?? [];
        const limit = args.limit ?? 10;
        const state = args.state ?? 'open';
        if (repos.length === 0) return [];
        const results: GhIssueShape[] = [];
        for (const r of repos) {
          const [owner, repo] = r.split('/');
          if (!owner || !repo) continue;
          const issues = await api.listIssues(client, { owner, repo, state, limit });
          results.push(...issues);
        }
        return results.slice(0, limit);
      },
    }),

    searchGhIssues: t.field({
      type: [GhIssueType],
      args: {
        query: t.arg.string({ required: true }),
        limit: t.arg.int(),
      },
      resolve: async (_root, args, ctx) => {
        const client = await getClient(ctx);
        return api.searchIssues(client, { query: args.query, limit: args.limit ?? undefined });
      },
    }),

    ghIssueComments: t.field({
      type: [GhCommentType],
      args: {
        owner: t.arg.string({ required: true }),
        repo: t.arg.string({ required: true }),
        number: t.arg.int({ required: true }),
      },
      resolve: async (_root, args, ctx) => {
        const client = await getClient(ctx);
        return api.getIssueComments(client, args);
      },
    }),

    // Repos
    ghActiveRepos: t.field({
      type: ['String'],
      description: 'Repos the user has been active in recently (PRs authored, issues involved in)',
      args: {
        days: t.arg.int(),
      },
      resolve: async (_root, args, ctx) => {
        const client = await getClient(ctx);
        return api.getActiveRepos(client, { days: args.days ?? 14 });
      },
    }),

    ghRepos: t.field({
      type: [GhRepoType],
      args: {
        limit: t.arg.int(),
        type: t.arg.string(),
      },
      resolve: async (_root, args, ctx) => {
        const client = await getClient(ctx);
        return api.listRepos(client, { limit: args.limit ?? undefined, type: args.type ?? undefined });
      },
    }),

    ghRepo: t.field({
      type: GhRepoType,
      args: {
        owner: t.arg.string({ required: true }),
        repo: t.arg.string({ required: true }),
      },
      resolve: async (_root, args, ctx) => {
        const client = await getClient(ctx);
        return api.getRepo(client, { owner: args.owner, repo: args.repo });
      },
    }),

    searchGhRepos: t.field({
      type: [GhRepoType],
      args: {
        query: t.arg.string({ required: true }),
        limit: t.arg.int(),
        language: t.arg.string(),
      },
      resolve: async (_root, args, ctx) => {
        const client = await getClient(ctx);
        return api.searchRepos(client, {
          query: args.query,
          limit: args.limit ?? undefined,
          language: args.language ?? undefined,
        });
      },
    }),

    // Workflow Runs
    ghWorkflowRuns: t.field({
      type: [GhRunType],
      args: {
        owner: t.arg.string({ required: true }),
        repo: t.arg.string({ required: true }),
        limit: t.arg.int(),
        branch: t.arg.string(),
        status: t.arg.string(),
        workflow: t.arg.string(),
      },
      resolve: async (_root, args, ctx) => {
        const client = await getClient(ctx);
        return api.listRuns(client, {
          owner: args.owner,
          repo: args.repo,
          limit: args.limit ?? undefined,
          branch: args.branch ?? undefined,
          status: args.status ?? undefined,
          workflow: args.workflow ?? undefined,
        });
      },
    }),

    ghWorkflowRun: t.field({
      type: GhRunType,
      args: {
        owner: t.arg.string({ required: true }),
        repo: t.arg.string({ required: true }),
        runId: t.arg.string({ required: true }),
      },
      resolve: async (_root, args, ctx) => {
        const client = await getClient(ctx);
        return api.getRun(client, args);
      },
    }),

    // Releases
    ghReleases: t.field({
      type: [GhReleaseType],
      args: {
        owner: t.arg.string({ required: true }),
        repo: t.arg.string({ required: true }),
        limit: t.arg.int(),
      },
      resolve: async (_root, args, ctx) => {
        const client = await getClient(ctx);
        return api.listReleases(client, {
          owner: args.owner,
          repo: args.repo,
          limit: args.limit ?? undefined,
        });
      },
    }),

    ghRelease: t.field({
      type: GhReleaseType,
      args: {
        owner: t.arg.string({ required: true }),
        repo: t.arg.string({ required: true }),
        tag: t.arg.string({ required: true }),
      },
      resolve: async (_root, args, ctx) => {
        const client = await getClient(ctx);
        return api.getRelease(client, args);
      },
    }),

    // Gists
    ghGists: t.field({
      type: [GhGistType],
      args: {
        limit: t.arg.int(),
        isPublic: t.arg.boolean(),
      },
      resolve: async (_root, args, ctx) => {
        const client = await getClient(ctx);
        return api.listGists(client, {
          limit: args.limit ?? undefined,
          isPublic: args.isPublic ?? undefined,
        });
      },
    }),

    ghGist: t.field({
      type: GhGistType,
      args: {
        id: t.arg.string({ required: true }),
      },
      resolve: async (_root, args, ctx) => {
        const client = await getClient(ctx);
        return api.getGist(client, { id: args.id });
      },
    }),

    // Labels & Collaborators
    ghRepoLabels: t.field({
      type: [GhRepoLabelType],
      args: {
        owner: t.arg.string({ required: true }),
        repo: t.arg.string({ required: true }),
      },
      resolve: async (_root, args, ctx) => {
        const client = await getClient(ctx);
        return api.listLabels(client, args);
      },
    }),

    ghRepoCollaborators: t.field({
      type: [GhCollaboratorType],
      args: {
        owner: t.arg.string({ required: true }),
        repo: t.arg.string({ required: true }),
      },
      resolve: async (_root, args, ctx) => {
        const client = await getClient(ctx);
        return api.listCollaborators(client, args);
      },
    }),

    // Search Code
    searchGhCode: t.field({
      type: [GhSearchCodeType],
      args: {
        query: t.arg.string({ required: true }),
        limit: t.arg.int(),
        repo: t.arg.string(),
        language: t.arg.string(),
      },
      resolve: async (_root, args, ctx) => {
        const client = await getClient(ctx);
        return api.searchCode(client, {
          query: args.query,
          limit: args.limit ?? undefined,
          repo: args.repo ?? undefined,
          language: args.language ?? undefined,
        });
      },
    }),
  }));

  // ── Mutations ────────────────────────────────────────────────────────────

  builder.mutationFields((t) => ({
    ghCreatePR: t.field({
      type: GhPRType,
      args: { input: t.arg({ type: CreatePRInput, required: true }) },
      resolve: async (_root, args, ctx) => {
        const client = await getClient(ctx);
        return api.createPR(client, args.input);
      },
    }),

    ghMergePR: t.field({
      type: MutationResult,
      args: { input: t.arg({ type: MergePRInput, required: true }) },
      resolve: async (_root, args, ctx) => {
        const client = await getClient(ctx);
        return api.mergePR(client, {
          owner: args.input.owner,
          repo: args.input.repo,
          number: args.input.number,
          method: args.input.method ?? undefined,
        });
      },
    }),

    ghUpdatePR: t.field({
      type: GhPRType,
      args: { input: t.arg({ type: UpdatePRInput, required: true }) },
      resolve: async (_root, args, ctx) => {
        const client = await getClient(ctx);
        return api.updatePR(client, {
          owner: args.input.owner,
          repo: args.input.repo,
          number: args.input.number,
          title: args.input.title ?? undefined,
          body: args.input.body ?? undefined,
          state: args.input.state ?? undefined,
        });
      },
    }),

    ghSubmitReview: t.field({
      type: MutationResult,
      args: { input: t.arg({ type: SubmitReviewInput, required: true }) },
      resolve: async (_root, args, ctx) => {
        const client = await getClient(ctx);
        return api.submitReview(client, {
          owner: args.input.owner,
          repo: args.input.repo,
          number: args.input.number,
          event: args.input.event,
          body: args.input.body ?? undefined,
        });
      },
    }),

    ghAddPRComment: t.field({
      type: MutationResult,
      args: { input: t.arg({ type: AddCommentInput, required: true }) },
      resolve: async (_root, args, ctx) => {
        const client = await getClient(ctx);
        return api.addPRComment(client, {
          owner: args.input.owner,
          repo: args.input.repo,
          number: args.input.number,
          body: args.input.body,
        });
      },
    }),

    ghCreateIssue: t.field({
      type: GhIssueType,
      args: { input: t.arg({ type: CreateIssueInput, required: true }) },
      resolve: async (_root, args, ctx) => {
        const client = await getClient(ctx);
        return api.createIssue(client, {
          owner: args.input.owner,
          repo: args.input.repo,
          title: args.input.title,
          body: args.input.body ?? undefined,
          label: args.input.labels ?? undefined,
          assignee: args.input.assignees ?? undefined,
        });
      },
    }),

    ghUpdateIssue: t.field({
      type: GhIssueType,
      args: { input: t.arg({ type: UpdateIssueInput, required: true }) },
      resolve: async (_root, args, ctx) => {
        const client = await getClient(ctx);
        return api.updateIssue(client, {
          owner: args.input.owner,
          repo: args.input.repo,
          number: args.input.number,
          title: args.input.title ?? undefined,
          body: args.input.body ?? undefined,
          state: args.input.state ?? undefined,
          addLabel: args.input.addLabels ?? undefined,
          removeLabel: args.input.removeLabels ?? undefined,
          addAssignee: args.input.addAssignees ?? undefined,
          removeAssignee: args.input.removeAssignees ?? undefined,
        });
      },
    }),

    ghAddIssueComment: t.field({
      type: MutationResult,
      args: { input: t.arg({ type: AddCommentInput, required: true }) },
      resolve: async (_root, args, ctx) => {
        const client = await getClient(ctx);
        return api.addIssueComment(client, {
          owner: args.input.owner,
          repo: args.input.repo,
          number: args.input.number,
          body: args.input.body,
        });
      },
    }),

    ghRerunWorkflow: t.field({
      type: MutationResult,
      args: { input: t.arg({ type: RerunWorkflowInput, required: true }) },
      resolve: async (_root, args, ctx) => {
        const client = await getClient(ctx);
        return api.rerunWorkflow(client, args.input);
      },
    }),

    ghCancelWorkflow: t.field({
      type: MutationResult,
      args: { input: t.arg({ type: RerunWorkflowInput, required: true }) },
      resolve: async (_root, args, ctx) => {
        const client = await getClient(ctx);
        return api.cancelWorkflow(client, args.input);
      },
    }),

    ghCreateRelease: t.field({
      type: GhReleaseType,
      args: { input: t.arg({ type: CreateReleaseInput, required: true }) },
      resolve: async (_root, args, ctx) => {
        const client = await getClient(ctx);
        return api.createRelease(client, {
          owner: args.input.owner,
          repo: args.input.repo,
          tag: args.input.tag,
          title: args.input.title ?? undefined,
          body: args.input.body ?? undefined,
          draft: args.input.draft ?? undefined,
          prerelease: args.input.prerelease ?? undefined,
          target: args.input.target ?? undefined,
          generateNotes: args.input.generateNotes ?? undefined,
        });
      },
    }),
  }));
}
