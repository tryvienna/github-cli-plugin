/**
 * Tests for the API wrapper layer.
 *
 * Mocks GhClient to test error mapping and shape transformations.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GhClient, GhCliError } from '../gh-client';
import * as api from '../api';

// Create a mock GhClient
function createMockClient(overrides: Partial<GhClient> = {}): GhClient {
  const client = new GhClient();
  return Object.assign(client, overrides) as GhClient;
}

describe('API wrappers', () => {
  describe('listPRs', () => {
    it('maps raw PRs to shapes', async () => {
      const mockClient = createMockClient({
        prList: vi.fn().mockResolvedValue([{
          number: 1,
          title: 'Test',
          state: 'OPEN',
          author: { login: 'dev' },
          headRefName: 'feature',
          baseRefName: 'main',
          body: '',
          additions: 5,
          deletions: 3,
          changedFiles: 1,
          isDraft: false,
          labels: ['bug'],
          reviewRequests: [],
          reviewDecision: 'APPROVED',
          statusCheckRollup: [{ conclusion: 'SUCCESS', status: 'COMPLETED' }],
          mergeable: 'MERGEABLE',
          comments: [],
          url: 'https://github.com/octo/repo/pull/1',
          createdAt: '2026-01-01T00:00:00Z',
          updatedAt: '2026-01-02T00:00:00Z',
        }]),
      });

      const result = await api.listPRs(mockClient, { owner: 'octo', repo: 'repo' });

      expect(result).toHaveLength(1);
      expect(result[0].number).toBe(1);
      expect(result[0].owner).toBe('octo');
      expect(result[0].repo).toBe('repo');
      expect(result[0].reviewState).toBe('approved');
      expect(result[0].checksStatus).toBe('success');
    });
  });

  describe('error mapping', () => {
    it('maps not found errors', async () => {
      const mockClient = createMockClient({
        prView: vi.fn().mockRejectedValue(
          new GhCliError('Could not resolve: not found', 1, 'not found'),
        ),
      });

      await expect(api.getPR(mockClient, { owner: 'octo', repo: 'repo', number: 999 }))
        .rejects.toMatchObject({
          extensions: { code: 'NOT_FOUND' },
        });
    });

    it('maps rate limit errors', async () => {
      const mockClient = createMockClient({
        issueList: vi.fn().mockRejectedValue(
          new GhCliError('rate limit exceeded', 1, 'API rate limit exceeded'),
        ),
      });

      await expect(api.listIssues(mockClient, { owner: 'o', repo: 'r' }))
        .rejects.toMatchObject({
          extensions: { code: 'RATE_LIMITED' },
        });
    });

    it('maps auth errors', async () => {
      const mockClient = createMockClient({
        repoList: vi.fn().mockRejectedValue(
          new GhCliError('not logged in', 1, 'auth login required'),
        ),
      });

      await expect(api.listRepos(mockClient))
        .rejects.toMatchObject({
          extensions: { code: 'AUTH_ERROR' },
        });
    });

    it('maps generic errors', async () => {
      const mockClient = createMockClient({
        prView: vi.fn().mockRejectedValue(new Error('unknown error')),
      });

      await expect(api.getPR(mockClient, { owner: 'o', repo: 'r', number: 1 }))
        .rejects.toMatchObject({
          extensions: { code: 'GH_CLI_ERROR' },
        });
    });
  });

  describe('mergePR', () => {
    it('returns success result', async () => {
      const mockClient = createMockClient({
        prMerge: vi.fn().mockResolvedValue(undefined),
      });

      const result = await api.mergePR(mockClient, { owner: 'o', repo: 'r', number: 1 });
      expect(result.success).toBe(true);
      expect(result.message).toContain('#1');
    });
  });

  describe('updateIssue', () => {
    it('calls close then edit when both state and title change', async () => {
      const closeFn = vi.fn().mockResolvedValue(undefined);
      const editFn = vi.fn().mockResolvedValue(undefined);
      const viewFn = vi.fn().mockResolvedValue({
        number: 1,
        title: 'New Title',
        state: 'CLOSED',
        body: '',
        labels: [],
        assignees: [],
        comments: [],
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-02T00:00:00Z',
      });

      const mockClient = createMockClient({
        issueClose: closeFn,
        issueEdit: editFn,
        issueView: viewFn,
      });

      await api.updateIssue(mockClient, {
        owner: 'o',
        repo: 'r',
        number: 1,
        state: 'closed',
        title: 'New Title',
      });

      expect(closeFn).toHaveBeenCalledOnce();
      expect(editFn).toHaveBeenCalledOnce();
      expect(viewFn).toHaveBeenCalledOnce();
    });
  });

  describe('searchCode', () => {
    it('maps search results to shapes', async () => {
      const mockClient = createMockClient({
        searchCode: vi.fn().mockResolvedValue([{
          path: 'src/index.ts',
          repository: { nameWithOwner: 'octo/repo' },
          textMatches: [{
            fragment: 'function foo()',
            matches: [{ text: 'foo' }],
          }],
          url: 'https://github.com/octo/repo/blob/main/src/index.ts',
        }]),
      });

      const result = await api.searchCode(mockClient, { query: 'foo' });

      expect(result).toHaveLength(1);
      expect(result[0].path).toBe('src/index.ts');
      expect(result[0].repository).toBe('octo/repo');
      expect(result[0].matches).toEqual([{ fragment: 'function foo()', text: 'foo' }]);
    });
  });

  describe('addPRComment', () => {
    it('returns success message', async () => {
      const mockClient = createMockClient({
        prComment: vi.fn().mockResolvedValue(undefined),
      });

      const result = await api.addPRComment(mockClient, {
        owner: 'o',
        repo: 'r',
        number: 5,
        body: 'LGTM',
      });

      expect(result.success).toBe(true);
      expect(result.message).toContain('#5');
    });
  });

  describe('getActiveRepos', () => {
    it('returns unique repos from recent events', async () => {
      const now = new Date();
      const recent = new Date(now.getTime() - 1000 * 60 * 60).toISOString(); // 1 hour ago
      const mockClient = createMockClient({
        api: vi.fn()
          .mockResolvedValueOnce({ login: 'testuser' })
          .mockResolvedValueOnce([
            { repo: { name: 'org/repo-a' }, created_at: recent },
            { repo: { name: 'org/repo-b' }, created_at: recent },
            { repo: { name: 'org/repo-a' }, created_at: recent }, // duplicate
          ]),
      });

      const result = await api.getActiveRepos(mockClient, { days: 14 });

      expect(result).toEqual(['org/repo-a', 'org/repo-b']);
    });

    it('filters out old events', async () => {
      const old = '2020-01-01T00:00:00Z';
      const recent = new Date().toISOString();
      const mockClient = createMockClient({
        api: vi.fn()
          .mockResolvedValueOnce({ login: 'testuser' })
          .mockResolvedValueOnce([
            { repo: { name: 'org/new' }, created_at: recent },
            { repo: { name: 'org/old' }, created_at: old },
          ]),
      });

      const result = await api.getActiveRepos(mockClient, { days: 14 });

      expect(result).toEqual(['org/new']);
    });

    it('returns empty array on API failure', async () => {
      const mockClient = createMockClient({
        api: vi.fn().mockRejectedValue(new Error('network error')),
      });

      const result = await api.getActiveRepos(mockClient);

      expect(result).toEqual([]);
    });
  });

  describe('searchPRs', () => {
    it('maps search results using search-specific mapper', async () => {
      const mockClient = createMockClient({
        searchPRs: vi.fn().mockResolvedValue([{
          number: 10,
          title: 'Search PR',
          state: 'open',
          author: { login: 'dev' },
          body: '',
          isDraft: false,
          labels: [],
          repository: { name: 'repo', nameWithOwner: 'org/repo' },
          url: 'https://github.com/org/repo/pull/10',
          createdAt: '2026-01-01T00:00:00Z',
          updatedAt: '2026-01-02T00:00:00Z',
        }]),
      });

      const result = await api.searchPRs(mockClient, { query: 'test' });

      expect(result).toHaveLength(1);
      expect(result[0].owner).toBe('org');
      expect(result[0].repo).toBe('repo');
      expect(result[0].number).toBe(10);
    });
  });

  describe('searchIssues', () => {
    it('maps search results using search-specific mapper', async () => {
      const mockClient = createMockClient({
        searchIssues: vi.fn().mockResolvedValue([{
          number: 5,
          title: 'Search Issue',
          state: 'open',
          author: { login: 'user' },
          body: '',
          labels: [],
          assignees: [],
          commentsCount: 3,
          repository: { name: 'proj', nameWithOwner: 'org/proj' },
          url: 'https://github.com/org/proj/issues/5',
          createdAt: '2026-01-01T00:00:00Z',
          updatedAt: '2026-01-02T00:00:00Z',
        }]),
      });

      const result = await api.searchIssues(mockClient, { query: 'test' });

      expect(result).toHaveLength(1);
      expect(result[0].owner).toBe('org');
      expect(result[0].repo).toBe('proj');
      expect(result[0].commentCount).toBe(3);
    });
  });

  describe('listReleases', () => {
    it('maps releases to shapes', async () => {
      const mockClient = createMockClient({
        releaseList: vi.fn().mockResolvedValue([{
          tagName: 'v1.0.0',
          name: 'Release 1.0',
          body: 'Notes',
          isDraft: false,
          isPrerelease: false,
          createdAt: '2026-01-01T00:00:00Z',
          publishedAt: '2026-01-01T00:00:00Z',
          url: 'https://github.com/o/r/releases/tag/v1.0.0',
        }]),
      });

      const result = await api.listReleases(mockClient, { owner: 'o', repo: 'r' });

      expect(result).toHaveLength(1);
      expect(result[0].tagName).toBe('v1.0.0');
      expect(result[0].owner).toBe('o');
      expect(result[0].repo).toBe('r');
    });
  });
});
