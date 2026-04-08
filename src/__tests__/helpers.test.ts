/**
 * Tests for helper/utility functions.
 */

import { describe, it, expect } from 'vitest';
import {
  normalizeLabelName,
  normalizeLabels,
  computeReviewState,
  computeChecksStatus,
  parseRepoUrl,
  parseGitHubItemUrl,
  mapPRToShape,
  mapIssueToShape,
  mapRepoToShape,
  mapRunToShape,
  mapReleaseToShape,
  mapGistToShape,
  mapSearchPRToShape,
  mapSearchIssueToShape,
} from '../helpers';
import type { GhPR, GhIssue, GhRepo, GhRun, GhRelease, GhGist, GhSearchPR, GhSearchIssue } from '../gh-schemas';

describe('normalizeLabelName', () => {
  it('handles string labels', () => {
    expect(normalizeLabelName('bug')).toBe('bug');
  });

  it('handles object labels', () => {
    expect(normalizeLabelName({ name: 'feature' })).toBe('feature');
  });
});

describe('normalizeLabels', () => {
  it('handles mixed string and object labels', () => {
    const result = normalizeLabels([
      'bug',
      { name: 'feature', color: 'ff0000' },
      'docs',
    ]);
    expect(result).toEqual([
      { name: 'bug', color: '' },
      { name: 'feature', color: 'ff0000' },
      { name: 'docs', color: '' },
    ]);
  });

  it('handles empty array', () => {
    expect(normalizeLabels([])).toEqual([]);
  });
});

describe('computeReviewState', () => {
  it('returns approved for APPROVED', () => {
    expect(computeReviewState('APPROVED')).toBe('approved');
  });

  it('returns changes_requested for CHANGES_REQUESTED', () => {
    expect(computeReviewState('CHANGES_REQUESTED')).toBe('changes_requested');
  });

  it('returns review_required for REVIEW_REQUIRED', () => {
    expect(computeReviewState('REVIEW_REQUIRED')).toBe('review_required');
  });

  it('returns none for empty/null', () => {
    expect(computeReviewState('')).toBe('none');
    expect(computeReviewState(null)).toBe('none');
    expect(computeReviewState(undefined)).toBe('none');
  });

  it('is case insensitive', () => {
    expect(computeReviewState('approved')).toBe('approved');
    expect(computeReviewState('Approved')).toBe('approved');
  });
});

describe('computeChecksStatus', () => {
  it('returns none for empty array', () => {
    expect(computeChecksStatus([])).toBe('none');
  });

  it('returns failure when any check failed', () => {
    expect(computeChecksStatus([
      { conclusion: 'SUCCESS', status: 'COMPLETED' },
      { conclusion: 'FAILURE', status: 'COMPLETED' },
    ])).toBe('failure');
  });

  it('returns pending when checks are in progress', () => {
    expect(computeChecksStatus([
      { conclusion: 'SUCCESS', status: 'COMPLETED' },
      { status: 'IN_PROGRESS' },
    ])).toBe('pending');
  });

  it('returns success when all checks pass', () => {
    expect(computeChecksStatus([
      { conclusion: 'SUCCESS', status: 'COMPLETED' },
      { conclusion: 'NEUTRAL', status: 'COMPLETED' },
    ])).toBe('success');
  });

  it('returns success for skipped checks', () => {
    expect(computeChecksStatus([
      { conclusion: 'SUCCESS', status: 'COMPLETED' },
      { conclusion: 'SKIPPED', status: 'COMPLETED' },
    ])).toBe('success');
  });
});

describe('parseRepoUrl', () => {
  it('parses GitHub repo URLs', () => {
    expect(parseRepoUrl('https://github.com/octo/repo')).toEqual({ owner: 'octo', repo: 'repo' });
  });

  it('strips .git suffix', () => {
    expect(parseRepoUrl('https://github.com/octo/repo.git')).toEqual({ owner: 'octo', repo: 'repo' });
  });

  it('returns null for non-GitHub URLs', () => {
    expect(parseRepoUrl('https://gitlab.com/foo/bar')).toBeNull();
  });
});

describe('parseGitHubItemUrl', () => {
  it('parses PR URLs', () => {
    expect(parseGitHubItemUrl('https://github.com/octo/repo/pull/42'))
      .toEqual({ owner: 'octo', repo: 'repo', number: 42 });
  });

  it('parses issue URLs', () => {
    expect(parseGitHubItemUrl('https://github.com/octo/repo/issues/7'))
      .toEqual({ owner: 'octo', repo: 'repo', number: 7 });
  });

  it('returns null for non-matching URLs', () => {
    expect(parseGitHubItemUrl('https://github.com/octo/repo')).toBeNull();
  });
});

describe('mapPRToShape', () => {
  it('maps raw PR data to shape', () => {
    const raw: GhPR = {
      number: 1,
      title: 'Test PR',
      state: 'OPEN',
      author: { login: 'dev', name: 'Dev' },
      headRefName: 'feature',
      baseRefName: 'main',
      body: 'Description',
      additions: 10,
      deletions: 5,
      changedFiles: 3,
      isDraft: true,
      labels: [{ name: 'bug' }],
      reviewRequests: [{ login: 'reviewer' }],
      url: 'https://github.com/octo/repo/pull/1',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-02T00:00:00Z',
      reviewDecision: 'APPROVED',
      statusCheckRollup: [{ conclusion: 'SUCCESS', status: 'COMPLETED' }],
      mergeable: 'MERGEABLE',
      comments: [],
    };

    const shape = mapPRToShape(raw, 'octo', 'repo');

    expect(shape.number).toBe(1);
    expect(shape.title).toBe('Test PR');
    expect(shape.state).toBe('OPEN');
    expect(shape.draft).toBe(true);
    expect(shape.author).toBe('dev');
    expect(shape.owner).toBe('octo');
    expect(shape.repo).toBe('repo');
    expect(shape.headBranch).toBe('feature');
    expect(shape.baseBranch).toBe('main');
    expect(shape.reviewState).toBe('approved');
    expect(shape.checksStatus).toBe('success');
    expect(shape.labels).toEqual([{ name: 'bug', color: '' }]);
    expect(shape.reviewers).toEqual(['reviewer']);
  });

  it('handles null author gracefully', () => {
    const raw: GhPR = {
      number: 1,
      title: 'Test',
      state: 'OPEN',
      author: null,
      body: '',
      additions: 0,
      deletions: 0,
      changedFiles: 0,
      isDraft: false,
      labels: [],
      reviewRequests: [],
      statusCheckRollup: [],
      comments: [],
      reviewDecision: '',
      mergeable: '',
    };

    const shape = mapPRToShape(raw, 'o', 'r');
    expect(shape.author).toBe('');
  });
});

describe('mapRepoToShape', () => {
  it('maps raw repo data to shape', () => {
    const raw: GhRepo = {
      name: 'myrepo',
      owner: { login: 'octo' },
      description: 'A test repo',
      primaryLanguage: { name: 'TypeScript' },
      isPrivate: false,
      defaultBranchRef: { name: 'main' },
      stargazerCount: 42,
      forkCount: 10,
      updatedAt: '2026-01-01T00:00:00Z',
      url: 'https://github.com/octo/myrepo',
    };

    const shape = mapRepoToShape(raw);

    expect(shape.fullName).toBe('octo/myrepo');
    expect(shape.language).toBe('TypeScript');
    expect(shape.defaultBranch).toBe('main');
    expect(shape.stargazersCount).toBe(42);
  });

  it('handles null primaryLanguage', () => {
    const raw: GhRepo = {
      name: 'repo',
      owner: { login: 'o' },
      description: '',
      primaryLanguage: null,
      isPrivate: false,
      defaultBranchRef: null,
      stargazerCount: 0,
      forkCount: 0,
    };

    const shape = mapRepoToShape(raw);
    expect(shape.language).toBeUndefined();
    expect(shape.defaultBranch).toBeUndefined();
  });
});

describe('mapSearchPRToShape', () => {
  it('extracts owner/repo from repository.nameWithOwner', () => {
    const raw: GhSearchPR = {
      number: 42,
      title: 'Search PR',
      state: 'open',
      author: { login: 'dev' },
      body: 'desc',
      isDraft: false,
      labels: [{ name: 'bug', color: 'ff0000' }],
      repository: { name: 'myrepo', nameWithOwner: 'octo/myrepo' },
      url: 'https://github.com/octo/myrepo/pull/42',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-02T00:00:00Z',
    };

    const shape = mapSearchPRToShape(raw);

    expect(shape.owner).toBe('octo');
    expect(shape.repo).toBe('myrepo');
    expect(shape.number).toBe(42);
    expect(shape.draft).toBe(false);
    expect(shape.labels).toEqual([{ name: 'bug', color: 'ff0000' }]);
    // Fields not available in search should have defaults
    expect(shape.headBranch).toBe('');
    expect(shape.additions).toBe(0);
    expect(shape.reviewState).toBe('none');
    expect(shape.checksStatus).toBe('none');
  });

  it('handles null author', () => {
    const raw: GhSearchPR = {
      number: 1,
      title: 'Test',
      state: 'open',
      author: null,
      body: '',
      isDraft: true,
      labels: [],
      repository: { name: 'r', nameWithOwner: 'o/r' },
      url: '',
      createdAt: '',
      updatedAt: '',
    };

    expect(mapSearchPRToShape(raw).author).toBe('');
  });
});

describe('mapSearchIssueToShape', () => {
  it('extracts owner/repo and maps commentsCount', () => {
    const raw: GhSearchIssue = {
      number: 7,
      title: 'Search Issue',
      state: 'open',
      author: { login: 'user' },
      body: 'body',
      labels: ['enhancement'],
      assignees: [{ login: 'user', type: 'User' }],
      commentsCount: 5,
      repository: { name: 'proj', nameWithOwner: 'org/proj' },
      url: 'https://github.com/org/proj/issues/7',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-02T00:00:00Z',
    };

    const shape = mapSearchIssueToShape(raw);

    expect(shape.owner).toBe('org');
    expect(shape.repo).toBe('proj');
    expect(shape.number).toBe(7);
    expect(shape.commentCount).toBe(5);
    expect(shape.assignees).toEqual(['user']);
    expect(shape.milestone).toBeUndefined();
  });
});

describe('mapGistToShape', () => {
  it('maps raw gist data to shape', () => {
    const raw: GhGist = {
      id: 'abc123',
      description: 'My gist',
      files: [{ filename: 'test.ts', language: 'TypeScript', type: '', size: 100 }],
      public: true,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-02T00:00:00Z',
      url: 'https://gist.github.com/abc123',
    };

    const shape = mapGistToShape(raw);

    expect(shape.id).toBe('abc123');
    expect(shape.description).toBe('My gist');
    expect(shape.isPublic).toBe(true);
    expect(shape.files).toEqual([{ filename: 'test.ts', language: 'TypeScript' }]);
  });
});
