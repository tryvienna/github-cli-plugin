/**
 * GH Repo Entity — Repository metadata definition.
 *
 * URI: @vienna//gh_repo/{owner}/{name}
 */

import { defineEntity } from '@tryvienna/sdk';
import { GH_REPO_URI_SEGMENTS } from './uri';

export const ghRepoEntity = defineEntity({
  type: 'gh_repo',
  name: 'Repository',
  description: 'A GitHub repository',
  icon: {
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/></svg>',
  },
  source: 'integration',
  uri: [...GH_REPO_URI_SEGMENTS],

  display: {
    emoji: '\u{1F4E6}',
    colors: { bg: '#6E7781', text: '#FFFFFF', border: '#8B949E' },
    description: 'GitHub repositories',
    outputFields: [
      { key: 'fullName', label: 'Name', metadataPath: 'fullName' },
      { key: 'language', label: 'Language', metadataPath: 'language' },
      { key: 'stargazersCount', label: 'Stars', metadataPath: 'stargazersCount' },
      { key: 'defaultBranch', label: 'Branch', metadataPath: 'defaultBranch' },
    ],
  },

  cache: { ttl: 60_000, maxSize: 100 },

  externalUrl: (segments) =>
    `https://github.com/${segments.owner}/${segments.name}`,

  matchers: [
    {
      pattern: /https?:\/\/github\.com\/([^/]+)\/([^/]+)\/?$/g,
      extract: (match) => ({
        owner: match[1],
        name: match[2].replace(/\.git$/, ''),
      }),
    },
  ],
});
