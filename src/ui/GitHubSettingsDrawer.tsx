/**
 * GitHub Settings Drawer — repo selection, filter configuration.
 *
 * No credential management needed since gh CLI handles its own auth.
 */

import React, { useState, useMemo } from 'react';
import type { PluginDrawerCanvasProps } from '@tryvienna/sdk';
import { usePluginQuery } from '@tryvienna/sdk/react';
import { DrawerBody, ContentSection, Button, Input, Badge, RichSelect } from '@tryvienna/ui';
import { Settings, X, Plus, Github } from 'lucide-react';
import { graphql } from '../client/generated/gql';
import { useGitHubSettings } from './useGitHubSettings';

const GET_ACTIVE_REPOS = graphql(`
  query GetActiveReposForSettings($days: Int) {
    ghActiveRepos(days: $days)
  }
`);

export function GitHubSettingsDrawer(props: PluginDrawerCanvasProps) {
  const { settings, updateSettings } = useGitHubSettings();
  const [repoInput, setRepoInput] = useState('');

  const { data } = usePluginQuery(GET_ACTIVE_REPOS, {
    variables: { days: 14 },
  });

  const activeRepos = useMemo(
    () => data?.ghActiveRepos ?? [],
    [data],
  );

  const addRepo = (repo: string) => {
    const trimmed = repo.trim();
    if (trimmed && !settings.repos.includes(trimmed)) {
      updateSettings({ repos: [...settings.repos, trimmed] });
    }
    setRepoInput('');
  };

  const removeRepo = (repo: string) => {
    updateSettings({ repos: settings.repos.filter(r => r !== repo) });
  };

  return (
    <DrawerBody>
      <ContentSection title="Auth Status" icon={<Github size={14} />}>
        <div className="text-xs text-muted-foreground">
          Authentication is managed by the <code>gh</code> CLI.
          Run <code>gh auth login</code> in your terminal to authenticate.
        </div>
      </ContentSection>

      <ContentSection title="Tracked Repositories" icon={<Settings size={14} />}>
        <div className="flex gap-1 mb-2">
          <Input
            placeholder="owner/repo"
            value={repoInput}
            onChange={(e) => setRepoInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') addRepo(repoInput);
            }}
            list="repo-suggestions"
            className="flex-1"
          />
          <Button size="sm" variant="outline" onClick={() => addRepo(repoInput)}>
            <Plus size={14} />
          </Button>
        </div>
        <datalist id="repo-suggestions">
          {activeRepos
            .filter(r => !settings.repos.includes(r))
            .map(r => <option key={r} value={r} />)}
        </datalist>

        {settings.repos.length === 0 ? (
          <div className="text-xs text-muted-foreground mb-2">
            No repos pinned — automatically showing PRs and issues from all your active repos.
          </div>
        ) : null}

        {settings.repos.length === 0 && activeRepos.length > 0 ? (
          <div>
            <div className="text-xs font-medium text-muted-foreground mb-1">Active repos (last 14 days)</div>
            <div className="flex flex-wrap gap-1">
              {activeRepos.map(repo => (
                <Badge
                  key={repo}
                  variant="outline"
                  className="gap-1 cursor-pointer hover:bg-accent"
                  onClick={() => addRepo(repo)}
                >
                  <Plus size={10} />
                  {repo}
                </Badge>
              ))}
            </div>
          </div>
        ) : settings.repos.length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {settings.repos.map(repo => (
              <Badge key={repo} variant="secondary" className="gap-1">
                {repo}
                <button
                  onClick={() => removeRepo(repo)}
                  className="hover:text-destructive"
                >
                  <X size={10} />
                </button>
              </Badge>
            ))}
          </div>
        ) : null}
      </ContentSection>

      <ContentSection title="Filters">
        <div className="space-y-3">
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">PR State</label>
            <RichSelect
              value={settings.prState}
              onChange={(value) => updateSettings({ prState: value as any })}
              options={[
                { value: 'open', label: 'Open' },
                { value: 'closed', label: 'Closed' },
                { value: 'merged', label: 'Merged' },
                { value: 'all', label: 'All' },
              ]}
            />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">Issue State</label>
            <RichSelect
              value={settings.issueState}
              onChange={(value) => updateSettings({ issueState: value as any })}
              options={[
                { value: 'open', label: 'Open' },
                { value: 'closed', label: 'Closed' },
                { value: 'all', label: 'All' },
              ]}
            />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">Max Results</label>
            <Input
              type="number"
              min={1}
              max={100}
              value={settings.limit}
              onChange={(e) => updateSettings({ limit: parseInt(e.target.value, 10) || 15 })}
            />
          </div>
        </div>
      </ContentSection>
    </DrawerBody>
  );
}
