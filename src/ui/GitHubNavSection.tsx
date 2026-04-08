/**
 * GitHub Nav Section — displays PRs and Issues in the left sidebar.
 */

import { useState, useCallback, useMemo } from 'react';
import type { NavSidebarCanvasProps } from '@tryvienna/sdk';
import { usePluginQuery } from '@tryvienna/sdk/react';
import { NavSection, NavItem, NavHeaderActions, NavSettingsButton } from '@tryvienna/ui';
import { GitPullRequest, CircleDot } from 'lucide-react';
import { graphql } from '../client/generated/gql';
import { useGitHubSettings } from './useGitHubSettings';

const GET_MY_PRS = graphql(`
  query GetMyPRs($repos: [String!], $state: String, $limit: Int) {
    ghMyPRs(repos: $repos, state: $state, limit: $limit) {
      number
      title
      state
      draft
      owner
      repo
      reviewState
      checksStatus
      url
    }
  }
`);

const GET_MY_ISSUES = graphql(`
  query GetMyIssues($repos: [String!], $state: String, $limit: Int) {
    ghMyIssues(repos: $repos, state: $state, limit: $limit) {
      number
      title
      state
      owner
      repo
      url
    }
  }
`);

function prStatusIcon(pr: { draft: boolean; checksStatus: string; reviewState: string }): string {
  if (pr.draft) return '\u{1F4DD}';
  if (pr.checksStatus === 'failure') return '\u274C';
  if (pr.checksStatus === 'pending') return '\u23F3';
  if (pr.reviewState === 'approved') return '\u2705';
  if (pr.reviewState === 'changes_requested') return '\u{1F504}';
  return '';
}

export function GitHubNavSection({
  pluginId,
  openPluginDrawer,
  openEntityDrawer,
}: NavSidebarCanvasProps) {
  const { settings } = useGitHubSettings();
  const [prExpanded, setPrExpanded] = useState(true);
  const [issueExpanded, setIssueExpanded] = useState(true);

  const { data: prData, loading: prLoading } = usePluginQuery(GET_MY_PRS, {
    variables: {
      repos: settings.repos.length > 0 ? settings.repos : null,
      state: settings.prState,
      limit: settings.limit,
    },
    pollInterval: 60_000,
  });

  const { data: issueData, loading: issueLoading } = usePluginQuery(GET_MY_ISSUES, {
    variables: {
      repos: settings.repos.length > 0 ? settings.repos : null,
      state: settings.issueState,
      limit: settings.limit,
    },
    pollInterval: 60_000,
  });

  const prs = useMemo(() => prData?.ghMyPRs ?? [], [prData]);
  const issues = useMemo(() => issueData?.ghMyIssues ?? [], [issueData]);

  const prSection = {
    id: `plugin-${pluginId}-prs`,
    label: 'Pull Requests',
    icon: <GitPullRequest size={12} />,
    items: [],
    isLoading: prLoading,
    hoverActions: (
      <NavHeaderActions>
        <NavSettingsButton
          onClick={(e: React.MouseEvent) => {
            e.stopPropagation();
            openPluginDrawer({ view: 'settings' });
          }}
          ariaLabel="GitHub settings"
        />
      </NavHeaderActions>
    ),
    emptyState: 'No pull requests',
  };

  const issueSection = {
    id: `plugin-${pluginId}-issues`,
    label: 'Issues',
    icon: <CircleDot size={12} />,
    items: [],
    isLoading: issueLoading,
    emptyState: 'No issues',
  };

  return (
    <>
      <NavSection section={prSection} defaultExpanded>
        {prs.map((pr) => (
          <NavItem
            key={`${pr.owner}/${pr.repo}#${pr.number}`}
            item={{
              id: `pr-${pr.owner}-${pr.repo}-${pr.number}`,
              label: `${prStatusIcon(pr)} #${pr.number} ${pr.title}`,
              variant: 'item' as const,
            }}
            onSelect={() =>
              openEntityDrawer(`@vienna//gh_pr/${pr.owner}/${pr.repo}/${pr.number}`)
            }
          />
        ))}
      </NavSection>

      <NavSection section={issueSection} defaultExpanded>
        {issues.map((issue) => (
          <NavItem
            key={`${issue.owner}/${issue.repo}#${issue.number}`}
            item={{
              id: `issue-${issue.owner}-${issue.repo}-${issue.number}`,
              label: `#${issue.number} ${issue.title}`,
              variant: 'item' as const,
            }}
            onSelect={() =>
              openEntityDrawer(`@vienna//gh_issue/${issue.owner}/${issue.repo}/${issue.number}`)
            }
          />
        ))}
      </NavSection>
    </>
  );
}
