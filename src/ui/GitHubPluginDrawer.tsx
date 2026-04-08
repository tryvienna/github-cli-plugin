/**
 * GitHub Plugin Drawer — routes between settings and overview views.
 */

import React from 'react';
import type { PluginDrawerCanvasProps } from '@tryvienna/sdk';
import { GitHubSettingsDrawer } from './GitHubSettingsDrawer';
import { DrawerBody, ContentSection, MetadataList, EmptyState } from '@tryvienna/ui';
import { usePluginQuery } from '@tryvienna/sdk/react';
import { graphql } from '../client/generated/gql';
import { Github } from 'lucide-react';

const GET_REPOS = graphql(`
  query GetReposForOverview($limit: Int) {
    ghRepos(limit: $limit) {
      fullName
      language
      stargazersCount
      isPrivate
    }
  }
`);

function GitHubOverview(props: PluginDrawerCanvasProps) {
  const { data, loading } = usePluginQuery(GET_REPOS, {
    variables: { limit: 10 },
  });

  const repos = data?.ghRepos ?? [];

  return (
    <DrawerBody>
      <ContentSection title="GitHub CLI">
        {loading ? (
          <div className="text-xs text-muted-foreground">Loading...</div>
        ) : repos.length === 0 ? (
          <EmptyState
            icon={<Github size={24} />}
            title="No repositories"
            description="Run `gh auth login` to connect."
          />
        ) : (
          <MetadataList
            items={[
              { label: 'Repos', value: String(repos.length) },
              { label: 'Public', value: String(repos.filter(r => !r.isPrivate).length) },
              { label: 'Private', value: String(repos.filter(r => r.isPrivate).length) },
            ]}
          />
        )}
      </ContentSection>
    </DrawerBody>
  );
}

export function GitHubPluginDrawer(props: PluginDrawerCanvasProps) {
  const view = (props.payload as any)?.view;

  if (view === 'settings') {
    return <GitHubSettingsDrawer {...props} />;
  }

  return <GitHubOverview {...props} />;
}
