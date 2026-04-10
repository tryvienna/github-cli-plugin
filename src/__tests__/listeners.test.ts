/**
 * Tests for the plugin's event listener behavior.
 *
 * These tests exercise the handler functions on the plugin's listensTo
 * declarations, verifying they correctly filter, parse, and delegate
 * to enrichment functions. Since enrichment is async (shells out to git),
 * we test the synchronous filtering logic here.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock the SDK
vi.mock('@tryvienna/sdk', () => ({
  definePlugin: (config: Record<string, unknown>) => ({
    ...config,
    entities: config.entities ?? [],
    canvases: config.canvases ?? {},
    events: config.events ?? [],
    listensTo: config.listensTo ?? [],
    allowedDomains: config.allowedDomains ?? [],
  }),
  defineEvent: (config: Record<string, unknown>) => config,
}));

// Mock git-utils to avoid shelling out
vi.mock('../git-utils', () => ({
  getRepoInfo: vi.fn().mockResolvedValue({
    owner: 'testowner',
    repo: 'testrepo',
    branch: 'feature-branch',
    defaultBranch: 'main',
  }),
}));

const { githubCliPlugin } = await import('../index');
const { getRepoInfo } = await import('../git-utils');

interface Listener {
  event: string;
  handler: (payload: unknown, ctx: { emit: (e: string, p: unknown) => void; logger: Record<string, unknown> }) => void;
}

function getListener(event: string): Listener {
  return githubCliPlugin.listensTo.find((l: Listener) => l.event === event)!;
}

function makeCtx() {
  const emitted: Array<{ event: string; payload: unknown }> = [];
  return {
    ctx: {
      emit: (event: string, payload: unknown) => emitted.push({ event, payload }),
      logger: {
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      },
    },
    emitted,
  };
}

describe('core.claude-code.tool.result listener', () => {
  const listener = getListener('core.claude-code.tool.result');

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('ignores error results', () => {
    const { ctx, emitted } = makeCtx();
    listener.handler({
      sessionId: 's1', projectPath: '/p', cwd: '/cwd', branch: 'main',
      toolUseId: 't1', toolName: 'Bash', isError: true,
      output: '[main abc123] Fix bug\n 1 file changed', timestamp: '2024-01-01',
    }, ctx);
    expect(emitted).toHaveLength(0);
  });

  it('ignores non-Bash/Skill tools', () => {
    const { ctx, emitted } = makeCtx();
    listener.handler({
      sessionId: 's1', projectPath: '/p', cwd: '/cwd', branch: 'main',
      toolUseId: 't1', toolName: 'Read', isError: false,
      output: '[main abc123] Fix bug', timestamp: '2024-01-01',
    }, ctx);
    expect(emitted).toHaveLength(0);
  });

  it('ignores non-matching output', () => {
    const { ctx, emitted } = makeCtx();
    listener.handler({
      sessionId: 's1', projectPath: '/p', cwd: '/cwd', branch: 'main',
      toolUseId: 't1', toolName: 'Bash', isError: false,
      output: 'npm install completed', timestamp: '2024-01-01',
    }, ctx);
    expect(emitted).toHaveLength(0);
  });

  it('detects commit output and calls getRepoInfo', async () => {
    const { ctx } = makeCtx();
    listener.handler({
      sessionId: 's1', projectPath: '/p', cwd: '/cwd', branch: 'main',
      toolUseId: 't1', toolName: 'Bash', isError: false,
      output: '[main abc1234] Fix login bug\n 3 files changed, 12 insertions(+)', timestamp: '2024-01-01',
    }, ctx);

    // enrichment is async — wait for it
    await vi.waitFor(() => {
      expect(getRepoInfo).toHaveBeenCalledWith('/cwd');
    });
  });

  it('emits commit.created with enriched payload', async () => {
    const { ctx, emitted } = makeCtx();
    listener.handler({
      sessionId: 's1', projectPath: '/p', cwd: '/cwd', branch: 'main',
      toolUseId: 't1', toolName: 'Bash', isError: false,
      output: '[main abc1234] Fix login bug\n 3 files changed', timestamp: '2024-01-01T00:00:00Z',
    }, ctx);

    await vi.waitFor(() => {
      expect(emitted).toHaveLength(1);
    });

    expect(emitted[0].event).toBe('commit.created');
    const payload = emitted[0].payload as Record<string, unknown>;
    expect(payload.owner).toBe('testowner');
    expect(payload.repo).toBe('testrepo');
    expect(payload.commitHash).toBe('abc1234');
    expect(payload.commitMessage).toBe('Fix login bug');
    expect(payload.filesChanged).toBe(3);
  });

  it('detects merge output and emits pr.merged', async () => {
    const { ctx, emitted } = makeCtx();
    listener.handler({
      sessionId: 's1', projectPath: '/p', cwd: '/cwd', branch: 'main',
      toolUseId: 't1', toolName: 'Bash', isError: false,
      output: '✓ Squashed and merged pull request #42', timestamp: '2024-01-01T00:00:00Z',
    }, ctx);

    await vi.waitFor(() => {
      expect(emitted).toHaveLength(1);
    });

    expect(emitted[0].event).toBe('pr.merged');
    const payload = emitted[0].payload as Record<string, unknown>;
    expect(payload.prNumber).toBe(42);
    expect(payload.mergeMethod).toBe('squash');
  });

  it('handles getRepoInfo returning null gracefully', async () => {
    vi.mocked(getRepoInfo).mockResolvedValueOnce(null);
    const { ctx, emitted } = makeCtx();

    listener.handler({
      sessionId: 's1', projectPath: '/p', cwd: '/cwd', branch: 'main',
      toolUseId: 't1', toolName: 'Bash', isError: false,
      output: '[main abc1234] Fix bug', timestamp: '2024-01-01',
    }, ctx);

    await vi.waitFor(() => {
      expect(ctx.logger.warn).toHaveBeenCalled();
    });

    expect(emitted).toHaveLength(0);
  });

  it('handles getRepoInfo throwing gracefully', async () => {
    vi.mocked(getRepoInfo).mockRejectedValueOnce(new Error('git not found'));
    const { ctx, emitted } = makeCtx();

    listener.handler({
      sessionId: 's1', projectPath: '/p', cwd: '/cwd', branch: 'main',
      toolUseId: 't1', toolName: 'Bash', isError: false,
      output: '[main abc1234] Fix bug', timestamp: '2024-01-01',
    }, ctx);

    await vi.waitFor(() => {
      expect(ctx.logger.error).toHaveBeenCalled();
    });

    expect(emitted).toHaveLength(0);
  });

  it('processes Skill tool results', async () => {
    const { ctx, emitted } = makeCtx();
    listener.handler({
      sessionId: 's1', projectPath: '/p', cwd: '/cwd', branch: 'main',
      toolUseId: 't1', toolName: 'Skill', isError: false,
      output: '[dev f00baa] Add feature\n 5 files changed', timestamp: '2024-01-01',
    }, ctx);

    await vi.waitFor(() => {
      expect(emitted).toHaveLength(1);
    });

    expect(emitted[0].event).toBe('commit.created');
  });
});

describe('core.claude-code.pr.created listener', () => {
  const listener = getListener('core.claude-code.pr.created');

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('emits pr.created with enriched payload', async () => {
    const { ctx, emitted } = makeCtx();
    listener.handler({
      sessionId: 's1', projectPath: '/p', cwd: '/cwd', branch: 'feature',
      prNumber: 42, prUrl: 'https://github.com/owner/repo/pull/42',
      prRepository: 'owner/repo', timestamp: '2024-01-01T00:00:00Z',
    }, ctx);

    await vi.waitFor(() => {
      expect(emitted).toHaveLength(1);
    });

    expect(emitted[0].event).toBe('pr.created');
    const payload = emitted[0].payload as Record<string, unknown>;
    expect(payload.owner).toBe('testowner');
    expect(payload.repo).toBe('testrepo');
    expect(payload.prNumber).toBe(42);
    expect(payload.prUrl).toBe('https://github.com/owner/repo/pull/42');
  });

  it('handles getRepoInfo failure gracefully', async () => {
    vi.mocked(getRepoInfo).mockResolvedValueOnce(null);
    const { ctx, emitted } = makeCtx();

    listener.handler({
      sessionId: 's1', projectPath: '/p', cwd: '/cwd', branch: 'feature',
      prNumber: 42, prUrl: 'https://github.com/owner/repo/pull/42',
      prRepository: 'owner/repo', timestamp: '2024-01-01',
    }, ctx);

    await vi.waitFor(() => {
      expect(ctx.logger.warn).toHaveBeenCalled();
    });

    expect(emitted).toHaveLength(0);
  });
});
