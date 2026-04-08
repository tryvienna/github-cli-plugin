/**
 * GitHub PR Entity Drawer — detail view for a pull request.
 *
 * Follows Vienna drawer best practices:
 * - headerActions passed through from host (workstream linking)
 * - DrawerPanelFooter with actions + external link
 * - LinkedWorkstreams section in body
 * - Skeleton loading with stale-while-revalidate
 * - SavingBar for mutation feedback
 * - MetadataRow for properties
 * - Comments section with existing comments
 * - formatRelative for dates
 */

import React, { useState, useCallback } from 'react';
import type { EntityDrawerProps } from '@tryvienna/sdk';
import { usePluginQuery, usePluginMutation } from '@tryvienna/sdk/react';
import { parseEntityURI } from '@tryvienna/sdk';
import {
  DrawerBody, DrawerPanelFooter, Separator, Badge, Button,
  InlineEdit, Markdown, ConfirmDialog, Textarea, LinkedWorkstreams,
} from '@tryvienna/ui';
import {
  GitPullRequest, GitMerge, XCircle, ExternalLink,
  CheckCircle2, Clock, AlertCircle,
} from 'lucide-react';
import { graphql } from '../client/generated/gql';

// ─────────────────────────────────────────────────────────────────────────────
// GraphQL Operations
// ─────────────────────────────────────────────────────────────────────────────

const GET_PR = graphql(`
  query GetGhPR($owner: String!, $repo: String!, $number: Int!) {
    ghPR(owner: $owner, repo: $repo, number: $number) {
      number title state draft author owner repo
      headBranch baseBranch body
      additions deletions changedFiles
      mergeable reviewState checksStatus
      labels { name color }
      reviewers
      url createdAt updatedAt
    }
  }
`);

const GET_PR_COMMENTS = graphql(`
  query GetGhPRComments($owner: String!, $repo: String!, $number: Int!) {
    ghPRComments(owner: $owner, repo: $repo, number: $number) {
      id author body createdAt url
    }
  }
`);

const UPDATE_PR = graphql(`
  mutation UpdateGhPR($input: GhUpdatePRInput!) {
    ghUpdatePR(input: $input) {
      number title state
    }
  }
`);

const MERGE_PR = graphql(`
  mutation MergeGhPR($input: GhMergePRInput!) {
    ghMergePR(input: $input) {
      success message
    }
  }
`);

const ADD_COMMENT = graphql(`
  mutation AddGhPRComment($input: GhAddCommentInput!) {
    ghAddPRComment(input: $input) {
      success message
    }
  }
`);

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function formatRelative(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60_000);
  if (diffMins < 1) return 'just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return date.toLocaleDateString();
}

function MetadataRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between py-1.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      <div className="text-xs font-medium text-foreground max-w-[60%] text-right">
        {children}
      </div>
    </div>
  );
}

function SavingBar({ visible }: { visible: boolean }) {
  if (!visible) return null;
  return (
    <div className="flex items-center gap-2 rounded bg-muted/50 px-3 py-1.5 mb-3">
      <div className="size-1.5 rounded-full bg-foreground/40 animate-pulse" />
      <span className="text-[11px] text-muted-foreground">Saving...</span>
    </div>
  );
}

function StateBadge({ state, draft }: { state: string; draft: boolean }) {
  if (draft) {
    return <Badge variant="outline" className="text-muted-foreground">Draft</Badge>;
  }
  switch (state) {
    case 'OPEN':
      return <Badge variant="outline" className="text-green-600 border-green-600/30">Open</Badge>;
    case 'MERGED':
      return <Badge variant="outline" className="text-purple-600 border-purple-600/30">Merged</Badge>;
    case 'CLOSED':
      return <Badge variant="outline" className="text-red-600 border-red-600/30">Closed</Badge>;
    default:
      return <Badge variant="outline">{state}</Badge>;
  }
}

function ChecksIcon({ status }: { status: string }) {
  switch (status) {
    case 'success':
      return <CheckCircle2 size={12} className="text-green-600" />;
    case 'failure':
      return <AlertCircle size={12} className="text-red-600" />;
    case 'pending':
      return <Clock size={12} className="text-yellow-600" />;
    default:
      return null;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────────────────────────────────────

export function GitHubPREntityDrawer(props: EntityDrawerProps) {
  const { uri, DrawerContainer, headerActions } = props;
  const parsed = parseEntityURI(uri, { segments: ['owner', 'repo', 'number'] });
  const owner = parsed.id.owner ?? '';
  const repo = parsed.id.repo ?? '';
  const number = parseInt(parsed.id.number ?? '0', 10);

  const [commentBody, setCommentBody] = useState('');
  const [mergeConfirm, setMergeConfirm] = useState(false);

  const { data, loading, refetch } = usePluginQuery(GET_PR, {
    variables: { owner, repo, number },
    skip: !owner || !repo || !number,
    fetchPolicy: 'cache-and-network',
  });

  const { data: commentsData, refetch: refetchComments } = usePluginQuery(GET_PR_COMMENTS, {
    variables: { owner, repo, number },
    skip: !owner || !repo || !number,
    fetchPolicy: 'cache-and-network',
  });

  const [updatePR, { loading: updateLoading }] = usePluginMutation(UPDATE_PR);
  const [mergePR, { loading: mergeLoading }] = usePluginMutation(MERGE_PR);
  const [addComment, { loading: commentLoading }] = usePluginMutation(ADD_COMMENT);

  const pr = data?.ghPR;
  const comments = commentsData?.ghPRComments ?? [];
  const isSaving = updateLoading || mergeLoading || commentLoading;

  const handleTitleSave = useCallback(async (title: string) => {
    await updatePR({ variables: { input: { owner, repo, number, title } } });
    refetch();
  }, [owner, repo, number, updatePR, refetch]);

  const handleClose = useCallback(async () => {
    await updatePR({ variables: { input: { owner, repo, number, state: 'closed' } } });
    refetch();
  }, [owner, repo, number, updatePR, refetch]);

  const handleReopen = useCallback(async () => {
    await updatePR({ variables: { input: { owner, repo, number, state: 'open' } } });
    refetch();
  }, [owner, repo, number, updatePR, refetch]);

  const handleMerge = useCallback(async () => {
    await mergePR({ variables: { input: { owner, repo, number } } });
    setMergeConfirm(false);
    refetch();
  }, [owner, repo, number, mergePR, refetch]);

  const handleAddComment = useCallback(async () => {
    if (!commentBody.trim()) return;
    await addComment({ variables: { input: { owner, repo, number, body: commentBody } } });
    setCommentBody('');
    refetchComments();
  }, [owner, repo, number, commentBody, addComment, refetchComments]);

  // Skeleton loading
  if (loading && !pr) {
    return (
      <DrawerContainer title="Pull Request" headerActions={headerActions}>
        <DrawerBody>
          <div className="space-y-4 animate-pulse">
            <div className="h-5 w-48 bg-muted rounded" />
            <div className="h-4 w-32 bg-muted rounded" />
            <div className="space-y-2">
              <div className="h-3 w-full bg-muted rounded" />
              <div className="h-3 w-full bg-muted rounded" />
              <div className="h-3 w-3/4 bg-muted rounded" />
            </div>
            <div className="h-20 w-full bg-muted rounded" />
          </div>
        </DrawerBody>
      </DrawerContainer>
    );
  }

  if (!pr) {
    return (
      <DrawerContainer title="Pull Request" headerActions={headerActions}>
        <DrawerBody>
          <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
            <GitPullRequest size={24} className="mb-2" />
            <span className="text-sm">Pull request not found</span>
          </div>
        </DrawerBody>
      </DrawerContainer>
    );
  }

  return (
    <DrawerContainer
      title={`#${pr.number} ${pr.title}`}
      headerActions={headerActions}
      footer={
        <DrawerPanelFooter>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {pr.state === 'OPEN' && (
                <>
                  <Button size="sm" onClick={() => setMergeConfirm(true)} disabled={mergeLoading}>
                    <GitMerge size={12} className="mr-1" /> Merge
                  </Button>
                  <Button size="sm" variant="outline" onClick={handleClose} disabled={updateLoading}>
                    <XCircle size={12} className="mr-1" /> Close
                  </Button>
                </>
              )}
              {pr.state === 'CLOSED' && (
                <Button size="sm" variant="outline" onClick={handleReopen} disabled={updateLoading}>
                  Reopen
                </Button>
              )}
            </div>
            {pr.url && (
              <Button variant="outline" size="sm" asChild>
                <a href={pr.url} target="_blank" rel="noopener noreferrer">
                  <ExternalLink size={12} className="mr-1" />
                  Open in GitHub
                </a>
              </Button>
            )}
          </div>
        </DrawerPanelFooter>
      }
    >
      <DrawerBody>
        <SavingBar visible={isSaving} />

        {/* Title */}
        <InlineEdit value={pr.title} onSave={handleTitleSave} disabled={updateLoading} />

        {/* Metadata */}
        <div className="space-y-1 mt-3">
          <MetadataRow label="State">
            <StateBadge state={pr.state} draft={pr.draft} />
          </MetadataRow>
          <MetadataRow label="Author">{pr.author}</MetadataRow>
          <MetadataRow label="Repository">{pr.owner}/{pr.repo}</MetadataRow>
          <MetadataRow label="Branch">
            <span className="font-mono text-[11px]">{pr.headBranch}</span>
            <span className="mx-1 text-muted-foreground">{'\u2192'}</span>
            <span className="font-mono text-[11px]">{pr.baseBranch}</span>
          </MetadataRow>
          <MetadataRow label="Changes">
            <span className="text-green-600">+{pr.additions}</span>
            {' '}
            <span className="text-red-600">-{pr.deletions}</span>
            {' '}
            <span className="text-muted-foreground">({pr.changedFiles} files)</span>
          </MetadataRow>
          <MetadataRow label="Review">{pr.reviewState}</MetadataRow>
          <MetadataRow label="Checks">
            <span className="inline-flex items-center gap-1">
              <ChecksIcon status={pr.checksStatus} />
              {pr.checksStatus}
            </span>
          </MetadataRow>
          <MetadataRow label="Mergeable">{pr.mergeable || 'unknown'}</MetadataRow>
          {pr.createdAt && <MetadataRow label="Created">{formatRelative(pr.createdAt)}</MetadataRow>}
          {pr.updatedAt && <MetadataRow label="Updated">{formatRelative(pr.updatedAt)}</MetadataRow>}
        </div>

        {/* Labels */}
        {pr.labels.length > 0 && (
          <>
            <Separator className="my-3" />
            <span className="text-xs font-medium text-muted-foreground mb-2 block">Labels</span>
            <div className="flex flex-wrap gap-1">
              {pr.labels.map(l => (
                <Badge key={l.name} variant="outline" style={l.color ? { borderColor: `#${l.color}` } : undefined}>
                  {l.name}
                </Badge>
              ))}
            </div>
          </>
        )}

        {/* Reviewers */}
        {pr.reviewers.length > 0 && (
          <>
            <Separator className="my-3" />
            <span className="text-xs font-medium text-muted-foreground mb-2 block">Reviewers</span>
            <div className="flex flex-wrap gap-1">
              {pr.reviewers.map(r => (
                <Badge key={r} variant="secondary">{r}</Badge>
              ))}
            </div>
          </>
        )}

        {/* Description */}
        <Separator className="my-3" />
        <span className="text-xs font-medium text-muted-foreground mb-2 block">Description</span>
        {pr.body ? (
          <div className="rounded border border-border p-3">
            <Markdown content={pr.body} size="sm" />
          </div>
        ) : (
          <span className="text-xs text-muted-foreground italic">No description</span>
        )}

        {/* Linked Workstreams */}
        <Separator className="my-3" />
        <LinkedWorkstreams entityUri={uri} />

        {/* Comments */}
        <Separator className="my-3" />
        <span className="text-xs font-medium text-muted-foreground mb-2 block">
          Comments{comments.length > 0 ? ` (${comments.length})` : ''}
        </span>

        {comments.length > 0 && (
          <div className="space-y-3 mb-4">
            {comments.map((c) => (
              <div key={c.id} className="rounded border border-border p-3">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-medium">{c.author}</span>
                  <span className="text-[10px] text-muted-foreground">
                    {c.createdAt ? formatRelative(c.createdAt) : ''}
                  </span>
                </div>
                <Markdown content={c.body} size="sm" />
              </div>
            ))}
          </div>
        )}

        <Textarea
          value={commentBody}
          onChange={(e) => setCommentBody(e.target.value)}
          placeholder="Leave a comment..."
          rows={3}
        />
        <div className="flex justify-end mt-2">
          <Button
            size="sm"
            disabled={!commentBody.trim() || commentLoading}
            onClick={handleAddComment}
          >
            {commentLoading ? 'Commenting...' : 'Comment'}
          </Button>
        </div>

        <ConfirmDialog
          open={mergeConfirm}
          onOpenChange={setMergeConfirm}
          title="Merge Pull Request"
          description={`Are you sure you want to merge PR #${pr.number}?`}
          onConfirm={handleMerge}
          confirmLabel="Merge"
        />
      </DrawerBody>
    </DrawerContainer>
  );
}
