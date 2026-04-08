/**
 * GH Workflow Run Entity — CI/CD run metadata definition.
 *
 * URI: @vienna//gh_workflow_run/{owner}/{repo}/{runId}
 */

import { defineEntity } from '@tryvienna/sdk';
import { GH_RUN_URI_SEGMENTS } from './uri';

export const ghWorkflowRunEntity = defineEntity({
  type: 'gh_workflow_run',
  name: 'Workflow Run',
  description: 'A GitHub Actions workflow run',
  icon: {
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z"/><path d="M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z"/><path d="M12 2v2"/><path d="M12 22v-2"/><path d="m17 20.66-1-1.73"/><path d="M11 10.27 7 3.34"/><path d="m20.66 17-1.73-1"/><path d="m3.34 7 1.73 1"/><path d="M14 12h8"/><path d="M2 12h2"/><path d="m20.66 7-1.73 1"/><path d="m3.34 17 1.73-1"/><path d="m17 3.34-1 1.73"/><path d="m11 13.73-4 6.93"/></svg>',
  },
  source: 'integration',
  uri: [...GH_RUN_URI_SEGMENTS],

  display: {
    emoji: '\u2699\uFE0F',
    colors: { bg: '#1F6FEB', text: '#FFFFFF', border: '#388BFD' },
    description: 'GitHub Actions workflow runs',
    outputFields: [
      { key: 'workflowName', label: 'Workflow', metadataPath: 'workflowName' },
      { key: 'status', label: 'Status', metadataPath: 'status' },
      { key: 'conclusion', label: 'Result', metadataPath: 'conclusion' },
      { key: 'branch', label: 'Branch', metadataPath: 'branch' },
    ],
  },

  cache: { ttl: 15_000, maxSize: 100 },

  externalUrl: (segments) =>
    `https://github.com/${segments.owner}/${segments.repo}/actions/runs/${segments.runId}`,
});
