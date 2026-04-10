import { describe, it, expect } from 'vitest';
import { parseRemoteUrl } from '../git-utils';

describe('parseRemoteUrl', () => {
  it('parses HTTPS URL with .git suffix', () => {
    expect(parseRemoteUrl('https://github.com/owner/repo.git')).toEqual({
      owner: 'owner',
      repo: 'repo',
    });
  });

  it('parses HTTPS URL without .git suffix', () => {
    expect(parseRemoteUrl('https://github.com/owner/repo')).toEqual({
      owner: 'owner',
      repo: 'repo',
    });
  });

  it('parses SSH URL', () => {
    expect(parseRemoteUrl('git@github.com:owner/repo.git')).toEqual({
      owner: 'owner',
      repo: 'repo',
    });
  });

  it('parses SSH URL without .git suffix', () => {
    expect(parseRemoteUrl('git@github.com:owner/repo')).toEqual({
      owner: 'owner',
      repo: 'repo',
    });
  });

  it('parses ssh:// protocol URL', () => {
    expect(parseRemoteUrl('ssh://git@github.com/owner/repo.git')).toEqual({
      owner: 'owner',
      repo: 'repo',
    });
  });

  it('handles hyphenated owner and repo names', () => {
    expect(parseRemoteUrl('https://github.com/my-org/my-awesome-repo.git')).toEqual({
      owner: 'my-org',
      repo: 'my-awesome-repo',
    });
  });

  it('handles dotted repo names', () => {
    expect(parseRemoteUrl('https://github.com/owner/repo.js.git')).toEqual({
      owner: 'owner',
      repo: 'repo.js',
    });
  });

  it('returns null for non-GitHub URLs', () => {
    expect(parseRemoteUrl('https://gitlab.com/owner/repo.git')).toBeNull();
    expect(parseRemoteUrl('https://bitbucket.org/owner/repo.git')).toBeNull();
  });

  it('returns null for empty or invalid strings', () => {
    expect(parseRemoteUrl('')).toBeNull();
    expect(parseRemoteUrl('not a url')).toBeNull();
  });
});
