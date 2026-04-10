import { describe, it, expect } from 'vitest';
import { parseCommitOutput, parseMergeOutput, parsePrCreateOutput } from '../parsers';

describe('parseCommitOutput', () => {
  it('parses a standard commit with files changed', () => {
    const output = `[main abc1234] Fix login bug
 3 files changed, 12 insertions(+), 5 deletions(-)`;
    const result = parseCommitOutput(output);
    expect(result).toEqual({
      hash: 'abc1234',
      message: 'Fix login bug',
      filesChanged: 3,
    });
  });

  it('parses a commit on a feature branch', () => {
    const output = `[feature/auth-rewrite 9f0e2d1] Add OAuth2 provider support
 1 file changed, 45 insertions(+)`;
    const result = parseCommitOutput(output);
    expect(result).toEqual({
      hash: '9f0e2d1',
      message: 'Add OAuth2 provider support',
      filesChanged: 1,
    });
  });

  it('parses a commit without file count', () => {
    const output = '[main deadbeef] Initial commit';
    const result = parseCommitOutput(output);
    expect(result).toEqual({
      hash: 'deadbeef',
      message: 'Initial commit',
      filesChanged: null,
    });
  });

  it('parses a commit on a branch with dots and slashes', () => {
    const output = '[release/v1.2.3 a1b2c3d] Bump version';
    expect(parseCommitOutput(output)).toEqual({
      hash: 'a1b2c3d',
      message: 'Bump version',
      filesChanged: null,
    });
  });

  it('returns null for non-commit output', () => {
    expect(parseCommitOutput('fatal: not a git repository')).toBeNull();
    expect(parseCommitOutput('')).toBeNull();
    expect(parseCommitOutput('Already up to date.')).toBeNull();
  });

  it('returns null for error messages', () => {
    expect(parseCommitOutput('error: pathspec "file.txt" did not match any file(s)')).toBeNull();
  });
});

describe('parseMergeOutput', () => {
  it('parses a standard merge', () => {
    const output = '✓ Merged pull request #123';
    expect(parseMergeOutput(output)).toEqual({
      prNumber: 123,
      mergeMethod: 'merge',
    });
  });

  it('parses a squash merge', () => {
    const output = '✓ Squashed and merged pull request #456';
    expect(parseMergeOutput(output)).toEqual({
      prNumber: 456,
      mergeMethod: 'squash',
    });
  });

  it('parses a rebase merge', () => {
    const output = '✓ Rebased and merged pull request #789';
    expect(parseMergeOutput(output)).toEqual({
      prNumber: 789,
      mergeMethod: 'rebase',
    });
  });

  it('handles large PR numbers', () => {
    const output = '✓ Merged pull request #10042';
    expect(parseMergeOutput(output)).toEqual({
      prNumber: 10042,
      mergeMethod: 'merge',
    });
  });

  it('returns null for non-merge output', () => {
    expect(parseMergeOutput('')).toBeNull();
    expect(parseMergeOutput('Some random output')).toBeNull();
    expect(parseMergeOutput('✗ Failed to merge pull request #123')).toBeNull();
  });
});

describe('parsePrCreateOutput', () => {
  it('parses a PR URL from gh output', () => {
    const output = 'https://github.com/owner/repo/pull/42';
    expect(parsePrCreateOutput(output)).toEqual({
      prNumber: 42,
      prUrl: 'https://github.com/owner/repo/pull/42',
    });
  });

  it('extracts PR URL from multiline output', () => {
    const output = `Creating pull request for feature-branch into main in owner/repo

https://github.com/owner/repo/pull/99`;
    expect(parsePrCreateOutput(output)).toEqual({
      prNumber: 99,
      prUrl: 'https://github.com/owner/repo/pull/99',
    });
  });

  it('handles repos with dots and hyphens', () => {
    const output = 'https://github.com/my-org/my-repo.js/pull/7';
    expect(parsePrCreateOutput(output)).toEqual({
      prNumber: 7,
      prUrl: 'https://github.com/my-org/my-repo.js/pull/7',
    });
  });

  it('returns null for non-PR output', () => {
    expect(parsePrCreateOutput('')).toBeNull();
    expect(parsePrCreateOutput('error: something went wrong')).toBeNull();
    expect(parsePrCreateOutput('https://github.com/owner/repo/issues/5')).toBeNull();
  });
});
