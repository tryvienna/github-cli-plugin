/**
 * Shared settings hook for GitHub CLI plugin.
 *
 * Persists user preferences (selected repos, filters) in localStorage
 * and syncs across components via CustomEvent.
 *
 * On first load (no saved settings), auto-detects active repos via the
 * ghActiveRepos query and sets them as the tracked repos.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { usePluginQuery } from '@tryvienna/sdk/react';
import { graphql } from '../client/generated/gql';

export interface GitHubSettings {
  repos: string[];
  prState: 'open' | 'closed' | 'merged' | 'all';
  issueState: 'open' | 'closed' | 'all';
  limit: number;
  /** Whether repos have been initialized (either auto-detected or manually set). */
  _reposInitialized?: boolean;
}

const DEFAULT_SETTINGS: GitHubSettings = {
  repos: [],
  prState: 'open',
  issueState: 'open',
  limit: 15,
};

const STORAGE_KEY = 'vienna-plugin:github-cli:settings';
const CHANGE_EVENT = 'vienna-plugin:github-cli:settings-changed';

function loadSettings(): GitHubSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    // Migrate: if saved before auto-init existed, clear stale empty repos
    if (!parsed._reposInitialized) {
      localStorage.removeItem(STORAGE_KEY);
      return DEFAULT_SETTINGS;
    }
    return parsed;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function saveSettings(settings: GitHubSettings): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
}

const GET_ACTIVE_REPOS = graphql(`
  query GetActiveReposForInit($days: Int) {
    ghActiveRepos(days: $days)
  }
`);

export function useGitHubSettings() {
  const [settings, setSettingsState] = useState(loadSettings);
  const needsInit = !settings._reposInitialized;

  // Only run the active repos query if we haven't initialized yet
  const { data: activeReposData, error: activeReposError, loading: activeReposLoading } = usePluginQuery(GET_ACTIVE_REPOS, {
    variables: { days: 14 },
    skip: !needsInit,
  });

  // Auto-populate repos once on first load
  const didInit = useRef(false);
  useEffect(() => {
    if (!needsInit || didInit.current) return;
    const activeRepos = activeReposData?.ghActiveRepos;
    if (!activeRepos) return; // query hasn't resolved yet
    didInit.current = true;
    const next: GitHubSettings = {
      ...loadSettings(),
      repos: activeRepos,
      _reposInitialized: true,
    };
    saveSettings(next);
    setSettingsState(next);
  }, [needsInit, activeReposData]);

  useEffect(() => {
    const handler = () => setSettingsState(loadSettings());
    window.addEventListener(CHANGE_EVENT, handler);
    return () => window.removeEventListener(CHANGE_EVENT, handler);
  }, []);

  const updateSettings = useCallback((updates: Partial<GitHubSettings>) => {
    const next = { ...loadSettings(), ...updates, _reposInitialized: true };
    saveSettings(next);
    setSettingsState(next);
  }, []);

  return { settings, updateSettings };
}
