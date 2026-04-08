/**
 * GitHub Feed Canvas — shows recent PRs and Issues on the home feed.
 */

import React, { useMemo } from 'react';
import type { FeedCanvasProps } from '@tryvienna/sdk';
import { usePluginQuery } from '@tryvienna/sdk/react';
import { Card, CardHeader, CardTitle, CardContent, CardAction, Badge, EmptyState } from '@tryvienna/ui';
import { GitPullRequest, CircleDot, Github } from 'lucide-react';
import { graphql } from '../client/generated/gql';
import { useGitHubSettings } from './useGitHubSettings';

const GET_FEED_DATA = graphql(`
  query GetFeedData($repos: [String!], $prState: String, $issueState: String, $limit: Int) {
    ghMyPRs(repos: $repos, state: $prState, limit: $limit) {
      number
      title
      state
      draft
      owner
      repo
      reviewState
      checksStatus
    }
    ghMyIssues(repos: $repos, state: $issueState, limit: $limit) {
      number
      title
      state
      owner
      repo
    }
  }
`);

function stateColor(state: string): string {
  switch (state.toUpperCase()) {
    case 'OPEN': return 'text-green-500';
    case 'CLOSED': return 'text-red-500';
    case 'MERGED': return 'text-purple-500';
    default: return 'text-muted-foreground';
  }
}

function checksIcon(status: string): string {
  switch (status) {
    case 'success': return '\u2705';
    case 'failure': return '\u274C';
    case 'pending': return '\u23F3';
    default: return '';
  }
}

export function GitHubFeed(props: FeedCanvasProps) {
  const { onNavigate } = props;
  const { settings } = useGitHubSettings();

  const { data, loading } = usePluginQuery(GET_FEED_DATA, {
    variables: {
      repos: settings.repos.length > 0 ? settings.repos : null,
      prState: settings.prState,
      issueState: settings.issueState,
      limit: 5,
    },
    pollInterval: 120_000,
  });

  const prs = useMemo(() => data?.ghMyPRs ?? [], [data]);
  const issues = useMemo(() => data?.ghMyIssues ?? [], [data]);

  if (!loading && prs.length === 0 && issues.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>GitHub</CardTitle>
        </CardHeader>
        <CardContent>
          <EmptyState
            icon={<Github size={20} />}
            title="No activity"
            description="No PRs or issues found"
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>GitHub</CardTitle>
        <CardAction>
          <Badge variant="outline">{prs.length + issues.length} items</Badge>
        </CardAction>
      </CardHeader>
      <CardContent>
        {prs.length > 0 && (
          <div className="space-y-1 mb-3">
            <div className="flex items-center gap-1 text-xs font-medium text-muted-foreground mb-1">
              <GitPullRequest size={12} /> Pull Requests
            </div>
            {prs.map(pr => (
              <button
                key={`${pr.owner}/${pr.repo}#${pr.number}`}
                onClick={() => onNavigate(
                  `@vienna//gh_pr/${pr.owner}/${pr.repo}/${pr.number}`,
                  'gh_pr',
                  `#${pr.number} ${pr.title}`,
                )}
                className="w-full text-left px-2 py-1.5 rounded hover:bg-accent flex items-center gap-2 text-xs"
              >
                <span className={stateColor(pr.state)}>
                  {pr.draft ? '\u{1F4DD}' : <GitPullRequest size={12} />}
                </span>
                <span className="truncate flex-1">
                  {pr.title}
                </span>
                <span className="text-muted-foreground shrink-0">
                  {checksIcon(pr.checksStatus)} {pr.owner}/{pr.repo}#{pr.number}
                </span>
              </button>
            ))}
          </div>
        )}

        {issues.length > 0 && (
          <div className="space-y-1">
            <div className="flex items-center gap-1 text-xs font-medium text-muted-foreground mb-1">
              <CircleDot size={12} /> Issues
            </div>
            {issues.map(issue => (
              <button
                key={`${issue.owner}/${issue.repo}#${issue.number}`}
                onClick={() => onNavigate(
                  `@vienna//gh_issue/${issue.owner}/${issue.repo}/${issue.number}`,
                  'gh_issue',
                  `#${issue.number} ${issue.title}`,
                )}
                className="w-full text-left px-2 py-1.5 rounded hover:bg-accent flex items-center gap-2 text-xs"
              >
                <span className={stateColor(issue.state)}>
                  <CircleDot size={12} />
                </span>
                <span className="truncate flex-1">
                  {issue.title}
                </span>
                <span className="text-muted-foreground shrink-0">
                  {issue.owner}/{issue.repo}#{issue.number}
                </span>
              </button>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
