/**
 * GraphQL operations used by UI components.
 *
 * Re-exported here for reference. Actual usage is inline in each
 * component file using graphql() tagged template literals.
 *
 * Operations:
 * - GET_MY_PRS: Fetch PRs authored by the current user
 * - GET_MY_ISSUES: Fetch issues assigned to the current user
 * - GET_FEED_DATA: Combined PR + Issue data for feed canvas
 * - GET_GH_PR: Full PR detail for entity drawer
 * - GET_GH_ISSUE: Full issue detail for entity drawer
 * - GET_REPOS: Repo list for overview/settings
 * - UPDATE_GH_PR: Edit PR title/body/state
 * - MERGE_GH_PR: Merge a PR
 * - UPDATE_GH_ISSUE: Edit issue title/body/state
 * - ADD_GH_PR_COMMENT: Add comment to PR
 * - ADD_GH_ISSUE_COMMENT: Add comment to issue
 */

// Operations are defined inline in component files for type co-location.
// This file serves as documentation of the operation catalog.
