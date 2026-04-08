/**
 * Tests for the GhClient CLI wrapper.
 *
 * Mocks child_process.execFile to test command construction,
 * JSON parsing, error handling, and Zod validation.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GhClient, GhCliError } from '../gh-client';

// Mock child_process
vi.mock('node:child_process', () => ({
  execFile: vi.fn(),
  execFileSync: vi.fn(() => ''),
}));

vi.mock('node:util', () => ({
  promisify: (fn: any) => {
    return (...args: any[]) => {
      return new Promise((resolve, reject) => {
        fn(...args, (err: any, stdout: string, stderr: string) => {
          if (err) reject(err);
          else resolve({ stdout, stderr: stderr ?? '' });
        });
      });
    };
  },
}));

const { execFile } = await import('node:child_process');
const mockExecFile = vi.mocked(execFile);

function mockSuccess(stdout: string) {
  mockExecFile.mockImplementation((_cmd: any, _args: any, _opts: any, cb?: any) => {
    if (typeof cb === 'function') {
      cb(null, stdout, '');
    }
    return {} as any;
  });
}

function mockError(stderr: string, code = 1) {
  mockExecFile.mockImplementation((_cmd: any, _args: any, _opts: any, cb?: any) => {
    const err: any = new Error(stderr);
    err.stderr = stderr;
    err.code = code;
    if (typeof cb === 'function') {
      cb(err, '', stderr);
    }
    return {} as any;
  });
}

describe('GhClient', () => {
  let client: GhClient;

  beforeEach(() => {
    vi.clearAllMocks();
    client = new GhClient({ binaryPath: '/usr/local/bin/gh', timeout: 5000 });
  });

  describe('exec', () => {
    it('parses JSON stdout', async () => {
      mockSuccess(JSON.stringify({ foo: 'bar' }));
      const result = await client.exec(['api', '/test']);
      expect(result).toEqual({ foo: 'bar' });
    });

    it('throws GhCliError on empty response', async () => {
      mockSuccess('');
      await expect(client.exec(['api', '/test'])).rejects.toThrow(GhCliError);
    });

    it('throws GhCliError on process error', async () => {
      mockError('not found', 1);
      await expect(client.exec(['api', '/test'])).rejects.toThrow(GhCliError);
    });

    it('preserves stderr in error', async () => {
      mockError('repository not found', 1);
      try {
        await client.exec(['api', '/test']);
        expect.fail('Should have thrown');
      } catch (err: any) {
        expect(err).toBeInstanceOf(GhCliError);
        expect(err.stderr).toBe('repository not found');
      }
    });
  });

  describe('execRaw', () => {
    it('returns trimmed stdout', async () => {
      mockSuccess('  merged successfully  \n');
      const result = await client.execRaw(['pr', 'merge', '1']);
      expect(result).toBe('merged successfully');
    });
  });

  describe('isAuthenticated', () => {
    it('returns true when gh api user succeeds', async () => {
      mockSuccess('testuser');
      const result = await client.isAuthenticated();
      expect(result).toBe(true);
    });

    it('returns false when gh api user fails', async () => {
      mockError('not logged in', 1);
      const result = await client.isAuthenticated();
      expect(result).toBe(false);
    });

    it('returns false when response is empty', async () => {
      mockSuccess('');
      const result = await client.isAuthenticated();
      expect(result).toBe(false);
    });
  });

  describe('prList', () => {
    it('constructs correct command args', async () => {
      const prData = [{
        number: 1,
        title: 'Test PR',
        state: 'OPEN',
        body: '',
        additions: 10,
        deletions: 5,
        changedFiles: 2,
        isDraft: false,
        labels: [],
        reviewRequests: [],
        statusCheckRollup: [],
        comments: [],
      }];
      mockSuccess(JSON.stringify(prData));

      const result = await client.prList({
        owner: 'octo',
        repo: 'repo',
        state: 'open',
        limit: 5,
        author: 'testuser',
      });

      expect(result).toHaveLength(1);
      expect(result[0].number).toBe(1);
      expect(result[0].title).toBe('Test PR');

      // Verify args passed to execFile
      const callArgs = mockExecFile.mock.calls[0];
      expect(callArgs[0]).toBe('/usr/local/bin/gh');
      const args = callArgs[1] as string[];
      expect(args).toContain('pr');
      expect(args).toContain('list');
      expect(args).toContain('-R');
      expect(args).toContain('octo/repo');
      expect(args).toContain('--state');
      expect(args).toContain('open');
      expect(args).toContain('--limit');
      expect(args).toContain('5');
      expect(args).toContain('--author');
      expect(args).toContain('testuser');
    });
  });

  describe('issueList', () => {
    it('constructs correct command args with labels', async () => {
      const issueData = [{
        number: 42,
        title: 'Bug report',
        state: 'OPEN',
        body: 'Description',
        labels: [{ name: 'bug' }],
        assignees: [],
        comments: [],
      }];
      mockSuccess(JSON.stringify(issueData));

      const result = await client.issueList({
        owner: 'octo',
        repo: 'repo',
        label: ['bug', 'priority'],
      });

      expect(result).toHaveLength(1);
      expect(result[0].number).toBe(42);

      const args = mockExecFile.mock.calls[0][1] as string[];
      expect(args).toContain('--label');
      // Should have two --label flags
      const labelIndices = args.reduce((acc: number[], arg, i) => {
        if (arg === '--label') acc.push(i);
        return acc;
      }, []);
      expect(labelIndices).toHaveLength(2);
    });
  });

  describe('repoList', () => {
    it('parses repo JSON correctly', async () => {
      const repoData = [{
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
      }];
      mockSuccess(JSON.stringify(repoData));

      const result = await client.repoList({ limit: 10 });

      expect(result).toHaveLength(1);
      expect(result[0].name).toBe('myrepo');
      expect(result[0].owner.login).toBe('octo');
      expect(result[0].stargazerCount).toBe(42);
    });
  });

  describe('prMerge', () => {
    it('uses merge strategy by default', async () => {
      mockSuccess('');

      // Override to not throw on empty response
      mockExecFile.mockImplementation((_cmd: any, _args: any, _opts: any, cb?: any) => {
        if (typeof cb === 'function') cb(null, 'Merged', '');
        return {} as any;
      });

      await client.prMerge({ owner: 'octo', repo: 'repo', number: 1 });

      const args = mockExecFile.mock.calls[0][1] as string[];
      expect(args).toContain('--merge');
    });

    it('uses squash strategy when specified', async () => {
      mockExecFile.mockImplementation((_cmd: any, _args: any, _opts: any, cb?: any) => {
        if (typeof cb === 'function') cb(null, 'Squashed', '');
        return {} as any;
      });

      await client.prMerge({ owner: 'octo', repo: 'repo', number: 1, method: 'squash' });

      const args = mockExecFile.mock.calls[0][1] as string[];
      expect(args).toContain('--squash');
      expect(args).not.toContain('--merge');
    });
  });

  describe('releaseCreate', () => {
    it('includes draft and prerelease flags', async () => {
      const releaseData = {
        tagName: 'v1.0.0',
        name: 'Release 1.0.0',
        body: 'Release notes',
        isDraft: true,
        isPrerelease: false,
      };
      mockSuccess(JSON.stringify(releaseData));

      await client.releaseCreate({
        owner: 'octo',
        repo: 'repo',
        tag: 'v1.0.0',
        title: 'Release 1.0.0',
        draft: true,
        generateNotes: true,
      });

      const args = mockExecFile.mock.calls[0][1] as string[];
      expect(args).toContain('--draft');
      expect(args).toContain('--generate-notes');
      expect(args).toContain('--title');
      expect(args).toContain('Release 1.0.0');
    });
  });

  describe('searchPRs', () => {
    it('includes owner and state args', async () => {
      mockSuccess(JSON.stringify([]));

      await client.searchPRs({
        query: 'fix bug',
        limit: 5,
        owner: 'octo',
        state: 'open',
      });

      const args = mockExecFile.mock.calls[0][1] as string[];
      expect(args).toContain('search');
      expect(args).toContain('prs');
      expect(args).toContain('fix bug');
      expect(args).toContain('--owner');
      expect(args).toContain('octo');
      expect(args).toContain('--state');
      expect(args).toContain('open');
    });
  });
});
