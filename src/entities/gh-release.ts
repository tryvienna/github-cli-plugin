/**
 * GH Release Entity — Release metadata definition.
 *
 * URI: @vienna//gh_release/{owner}/{repo}/{tagName}
 */

import { defineEntity } from '@tryvienna/sdk';
import { GH_RELEASE_URI_SEGMENTS } from './uri';

export const ghReleaseEntity = defineEntity({
  type: 'gh_release',
  name: 'Release',
  description: 'A GitHub release',
  icon: {
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".5" fill="currentColor"/></svg>',
  },
  source: 'integration',
  uri: [...GH_RELEASE_URI_SEGMENTS],

  display: {
    emoji: '\u{1F3F7}\uFE0F',
    colors: { bg: '#DA3633', text: '#FFFFFF', border: '#F85149' },
    description: 'GitHub releases',
    outputFields: [
      { key: 'tagName', label: 'Tag', metadataPath: 'tagName' },
      { key: 'name', label: 'Name', metadataPath: 'name' },
      { key: 'isDraft', label: 'Draft', metadataPath: 'isDraft' },
      { key: 'isPrerelease', label: 'Pre', metadataPath: 'isPrerelease' },
    ],
  },

  cache: { ttl: 60_000, maxSize: 100 },

  externalUrl: (segments) =>
    `https://github.com/${segments.owner}/${segments.repo}/releases/tag/${segments.tagName}`,
});
