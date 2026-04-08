/**
 * GH Issue Entity — Issue metadata definition.
 *
 * URI: @vienna//gh_issue/{owner}/{repo}/{number}
 */

import { defineEntity } from '@tryvienna/sdk';
import { GH_ISSUE_URI_SEGMENTS } from './uri';
import { GitHubIssueEntityDrawer } from '../ui/GitHubIssueEntityDrawer';

export const ghIssueEntity = defineEntity({
  type: 'gh_issue',
  name: 'Issue',
  description: 'A GitHub issue',
  icon: {
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',
  },
  source: 'integration',
  uri: [...GH_ISSUE_URI_SEGMENTS],

  display: {
    emoji: '\u{1F41B}',
    colors: { bg: '#8957E5', text: '#FFFFFF', border: '#A371F7' },
    description: 'GitHub issues',
    outputFields: [
      { key: 'repo', label: 'Repo', metadataPath: 'repo' },
      { key: 'author', label: 'Author', metadataPath: 'author' },
      { key: 'state', label: 'State', metadataPath: 'state' },
      { key: 'commentCount', label: 'Comments', metadataPath: 'commentCount' },
    ],
  },

  cache: { ttl: 30_000, maxSize: 200 },

  ui: { drawer: GitHubIssueEntityDrawer },

  externalUrl: (segments) =>
    `https://github.com/${segments.owner}/${segments.repo}/issues/${segments.number}`,

  matchers: [
    {
      pattern: /https?:\/\/github\.com\/([^/]+)\/([^/]+)\/issues\/(\d+)/g,
      extract: (match) => ({
        owner: match[1],
        repo: match[2],
        number: match[3],
      }),
    },
  ],
});
