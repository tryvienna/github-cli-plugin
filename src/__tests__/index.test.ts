import { describe, it, expect, vi } from 'vitest';

// Mock the SDK — the published dist bundles React/Apollo which aren't needed for tests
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

const { githubCliPlugin, commitCreatedEvent, prCreatedEvent, prMergedEvent } = await import('../index');

describe('githubCliPlugin', () => {
  it('has correct id and name', () => {
    expect(githubCliPlugin.id).toBe('github_cli');
    expect(githubCliPlugin.name).toBe('GitHub CLI');
  });

  it('registers three events', () => {
    expect(githubCliPlugin.events).toHaveLength(3);
  });

  it('listens to two core events', () => {
    expect(githubCliPlugin.listensTo).toHaveLength(2);
    const listenedEvents = githubCliPlugin.listensTo.map((l: { event: string }) => l.event);
    expect(listenedEvents).toContain('core.claude-code.tool.result');
    expect(listenedEvents).toContain('core.claude-code.pr.created');
  });

  it('has no entities', () => {
    expect(githubCliPlugin.entities).toHaveLength(0);
  });

  it('has no canvases', () => {
    expect(Object.keys(githubCliPlugin.canvases)).toHaveLength(0);
  });
});

describe('event schemas', () => {
  it('commitCreatedEvent validates correct payload', () => {
    const result = commitCreatedEvent.schema.safeParse({
      sessionId: 'abc',
      cwd: '/path',
      owner: 'owner',
      repo: 'repo',
      branch: 'main',
      defaultBranch: 'main',
      commitHash: 'abc123',
      commitMessage: 'Fix bug',
      filesChanged: 3,
      toolUseId: 'tool-1',
      timestamp: new Date().toISOString(),
    });
    expect(result.success).toBe(true);
  });

  it('commitCreatedEvent allows null filesChanged', () => {
    const result = commitCreatedEvent.schema.safeParse({
      sessionId: 'abc',
      cwd: '/path',
      owner: 'owner',
      repo: 'repo',
      branch: 'main',
      defaultBranch: 'main',
      commitHash: 'abc123',
      commitMessage: 'Fix bug',
      filesChanged: null,
      toolUseId: 'tool-1',
      timestamp: new Date().toISOString(),
    });
    expect(result.success).toBe(true);
  });

  it('commitCreatedEvent rejects missing required fields', () => {
    const result = commitCreatedEvent.schema.safeParse({
      sessionId: 'abc',
      commitHash: 'abc123',
    });
    expect(result.success).toBe(false);
  });

  it('prCreatedEvent validates correct payload', () => {
    const result = prCreatedEvent.schema.safeParse({
      sessionId: 'abc',
      cwd: '/path',
      owner: 'owner',
      repo: 'repo',
      branch: 'feature',
      defaultBranch: 'main',
      prNumber: 42,
      prUrl: 'https://github.com/owner/repo/pull/42',
      timestamp: new Date().toISOString(),
    });
    expect(result.success).toBe(true);
  });

  it('prMergedEvent validates correct payload', () => {
    const result = prMergedEvent.schema.safeParse({
      sessionId: 'abc',
      cwd: '/path',
      owner: 'owner',
      repo: 'repo',
      branch: 'main',
      defaultBranch: 'main',
      prNumber: 42,
      prUrl: 'https://github.com/owner/repo/pull/42',
      mergeMethod: 'squash',
      timestamp: new Date().toISOString(),
    });
    expect(result.success).toBe(true);
  });

  it('prMergedEvent rejects invalid merge method', () => {
    const result = prMergedEvent.schema.safeParse({
      sessionId: 'abc',
      cwd: '/path',
      owner: 'owner',
      repo: 'repo',
      branch: 'main',
      defaultBranch: 'main',
      prNumber: 42,
      prUrl: null,
      mergeMethod: 'fast-forward',
      timestamp: new Date().toISOString(),
    });
    expect(result.success).toBe(false);
  });
});

describe('tool.result listener', () => {
  const toolResultListener = githubCliPlugin.listensTo.find(
    (l: { event: string }) => l.event === 'core.claude-code.tool.result',
  );

  it('exists', () => {
    expect(toolResultListener).toBeDefined();
  });

  it('ignores error results', () => {
    const emitted: Array<{ event: string; payload: unknown }> = [];
    const ctx = {
      emit: (event: string, payload: unknown) => emitted.push({ event, payload }),
      logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    };

    toolResultListener!.handler(
      {
        sessionId: 's1', projectPath: '/p', cwd: '/cwd', branch: 'main',
        toolUseId: 't1', toolName: 'Bash', isError: true,
        output: '[main abc123] Fix bug\n 1 file changed', timestamp: '2024-01-01',
      },
      ctx,
    );

    // Should not emit — isError is true
    expect(emitted).toHaveLength(0);
  });

  it('ignores non-Bash/Skill tools', () => {
    const emitted: Array<{ event: string; payload: unknown }> = [];
    const ctx = {
      emit: (event: string, payload: unknown) => emitted.push({ event, payload }),
      logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    };

    toolResultListener!.handler(
      {
        sessionId: 's1', projectPath: '/p', cwd: '/cwd', branch: 'main',
        toolUseId: 't1', toolName: 'Read', isError: false,
        output: '[main abc123] Fix bug', timestamp: '2024-01-01',
      },
      ctx,
    );

    expect(emitted).toHaveLength(0);
  });

  it('ignores output that is not a commit or merge', () => {
    const emitted: Array<{ event: string; payload: unknown }> = [];
    const ctx = {
      emit: (event: string, payload: unknown) => emitted.push({ event, payload }),
      logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    };

    toolResultListener!.handler(
      {
        sessionId: 's1', projectPath: '/p', cwd: '/cwd', branch: 'main',
        toolUseId: 't1', toolName: 'Bash', isError: false,
        output: 'npm install completed successfully', timestamp: '2024-01-01',
      },
      ctx,
    );

    expect(emitted).toHaveLength(0);
  });
});
