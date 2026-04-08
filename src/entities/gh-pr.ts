/**
 * GH PR Entity — Pull Request metadata definition.
 *
 * URI: @vienna//gh_pr/{owner}/{repo}/{number}
 */

import { defineEntity } from '@tryvienna/sdk';
import { GH_PR_URI_SEGMENTS } from './uri';
import { GitHubPREntityDrawer } from '../ui/GitHubPREntityDrawer';

export const ghPrEntity = defineEntity({
  type: 'gh_pr',
  name: 'Pull Request',
  description: 'A GitHub pull request',
  icon: {
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M13 6h3a2 2 0 0 1 2 2v7"/><path d="M6 9v12"/></svg>',
  },
  source: 'integration',
  uri: [...GH_PR_URI_SEGMENTS],

  display: {
    emoji: '\u{1F500}',
    colors: { bg: '#238636', text: '#FFFFFF', border: '#2EA043' },
    description: 'GitHub pull requests',
    outputFields: [
      { key: 'repo', label: 'Repo', metadataPath: 'repo' },
      { key: 'author', label: 'Author', metadataPath: 'author' },
      { key: 'state', label: 'State', metadataPath: 'state' },
      { key: 'reviewState', label: 'Review', metadataPath: 'reviewState' },
      { key: 'checksStatus', label: 'Checks', metadataPath: 'checksStatus' },
    ],
  },

  cache: { ttl: 30_000, maxSize: 200 },

  ui: { drawer: GitHubPREntityDrawer },

  externalUrl: (segments) =>
    `https://github.com/${segments.owner}/${segments.repo}/pull/${segments.number}`,

  matchers: [
    {
      pattern: /(?:^|\s)([a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+)#(\d+)(?:\s|$)/g,
      extract: (match) => {
        const [owner, repo] = match[1].split('/');
        return { owner, repo, number: match[2] };
      },
    },
    {
      pattern: /https?:\/\/github\.com\/([^/]+)\/([^/]+)\/pull\/(\d+)/g,
      extract: (match) => ({
        owner: match[1],
        repo: match[2],
        number: match[3],
      }),
    },
  ],
});
