/**
 * URI segment definitions for all GitHub CLI entities.
 */

export const GH_PR_URI_SEGMENTS = ['owner', 'repo', 'number'] as const;
export const GH_ISSUE_URI_SEGMENTS = ['owner', 'repo', 'number'] as const;
export const GH_REPO_URI_SEGMENTS = ['owner', 'name'] as const;
export const GH_RUN_URI_SEGMENTS = ['owner', 'repo', 'runId'] as const;
export const GH_RELEASE_URI_SEGMENTS = ['owner', 'repo', 'tagName'] as const;
export const GH_GIST_URI_SEGMENTS = ['id'] as const;
