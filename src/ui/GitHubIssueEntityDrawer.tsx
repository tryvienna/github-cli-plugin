/**
 * GitHub Issue Entity Drawer — detail view for an issue.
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
  InlineEdit, Markdown, Textarea, LinkedWorkstreams,
} from '@tryvienna/ui';
import { CircleDot, XCircle, ExternalLink } from 'lucide-react';
import { graphql } from '../client/generated/gql';

// ─────────────────────────────────────────────────────────────────────────────
// GraphQL Operations
// ─────────────────────────────────────────────────────────────────────────────

const GET_ISSUE = graphql(`
  query GetGhIssue($owner: String!, $repo: String!, $number: Int!) {
    ghIssue(owner: $owner, repo: $repo, number: $number) {
      number title state author owner repo
      body labels { name color }
      assignees commentCount
      url createdAt updatedAt closedAt milestone
    }
  }
`);

const GET_ISSUE_COMMENTS = graphql(`
  query GetGhIssueComments($owner: String!, $repo: String!, $number: Int!) {
    ghIssueComments(owner: $owner, repo: $repo, number: $number) {
      id author body createdAt url
    }
  }
`);

const UPDATE_ISSUE = graphql(`
  mutation UpdateGhIssue($input: GhUpdateIssueInput!) {
    ghUpdateIssue(input: $input) {
      number title state
    }
  }
`);

const ADD_COMMENT = graphql(`
  mutation AddGhIssueComment($input: GhAddCommentInput!) {
    ghAddIssueComment(input: $input) {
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

function StateBadge({ state }: { state: string }) {
  switch (state) {
    case 'OPEN':
      return <Badge variant="outline" className="text-green-600 border-green-600/30">Open</Badge>;
    case 'CLOSED':
      return <Badge variant="outline" className="text-purple-600 border-purple-600/30">Closed</Badge>;
    default:
      return <Badge variant="outline">{state}</Badge>;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────────────────────────────────────

export function GitHubIssueEntityDrawer(props: EntityDrawerProps) {
  const { uri, DrawerContainer, headerActions } = props;
  const parsed = parseEntityURI(uri, { segments: ['owner', 'repo', 'number'] });
  const owner = parsed.id.owner ?? '';
  const repo = parsed.id.repo ?? '';
  const number = parseInt(parsed.id.number ?? '0', 10);

  const [commentBody, setCommentBody] = useState('');

  const { data, loading, refetch } = usePluginQuery(GET_ISSUE, {
    variables: { owner, repo, number },
    skip: !owner || !repo || !number,
    fetchPolicy: 'cache-and-network',
  });

  const { data: commentsData, refetch: refetchComments } = usePluginQuery(GET_ISSUE_COMMENTS, {
    variables: { owner, repo, number },
    skip: !owner || !repo || !number,
    fetchPolicy: 'cache-and-network',
  });

  const [updateIssue, { loading: updateLoading }] = usePluginMutation(UPDATE_ISSUE);
  const [addComment, { loading: commentLoading }] = usePluginMutation(ADD_COMMENT);

  const issue = data?.ghIssue;
  const comments = commentsData?.ghIssueComments ?? [];
  const isSaving = updateLoading || commentLoading;

  const handleTitleSave = useCallback(async (title: string) => {
    await updateIssue({ variables: { input: { owner, repo, number, title } } });
    refetch();
  }, [owner, repo, number, updateIssue, refetch]);

  const handleClose = useCallback(async () => {
    await updateIssue({ variables: { input: { owner, repo, number, state: 'closed' } } });
    refetch();
  }, [owner, repo, number, updateIssue, refetch]);

  const handleReopen = useCallback(async () => {
    await updateIssue({ variables: { input: { owner, repo, number, state: 'open' } } });
    refetch();
  }, [owner, repo, number, updateIssue, refetch]);

  const handleAddComment = useCallback(async () => {
    if (!commentBody.trim()) return;
    await addComment({ variables: { input: { owner, repo, number, body: commentBody } } });
    setCommentBody('');
    refetchComments();
  }, [owner, repo, number, commentBody, addComment, refetchComments]);

  // Skeleton loading
  if (loading && !issue) {
    return (
      <DrawerContainer title="Issue" headerActions={headerActions}>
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

  if (!issue) {
    return (
      <DrawerContainer title="Issue" headerActions={headerActions}>
        <DrawerBody>
          <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
            <CircleDot size={24} className="mb-2" />
            <span className="text-sm">Issue not found</span>
          </div>
        </DrawerBody>
      </DrawerContainer>
    );
  }

  return (
    <DrawerContainer
      title={`#${issue.number} ${issue.title}`}
      headerActions={headerActions}
      footer={
        <DrawerPanelFooter>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {issue.state === 'OPEN' && (
                <Button size="sm" variant="outline" onClick={handleClose} disabled={updateLoading}>
                  <XCircle size={12} className="mr-1" /> Close
                </Button>
              )}
              {issue.state === 'CLOSED' && (
                <Button size="sm" variant="outline" onClick={handleReopen} disabled={updateLoading}>
                  Reopen
                </Button>
              )}
            </div>
            {issue.url && (
              <Button variant="outline" size="sm" asChild>
                <a href={issue.url} target="_blank" rel="noopener noreferrer">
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
        <InlineEdit value={issue.title} onSave={handleTitleSave} disabled={updateLoading} />

        {/* Metadata */}
        <div className="space-y-1 mt-3">
          <MetadataRow label="State">
            <StateBadge state={issue.state} />
          </MetadataRow>
          <MetadataRow label="Author">{issue.author}</MetadataRow>
          <MetadataRow label="Repository">{issue.owner}/{issue.repo}</MetadataRow>
          <MetadataRow label="Comments">{issue.commentCount}</MetadataRow>
          {issue.milestone && <MetadataRow label="Milestone">{issue.milestone}</MetadataRow>}
          {issue.closedAt && (
            <MetadataRow label="Closed">{formatRelative(issue.closedAt)}</MetadataRow>
          )}
          {issue.createdAt && <MetadataRow label="Created">{formatRelative(issue.createdAt)}</MetadataRow>}
          {issue.updatedAt && <MetadataRow label="Updated">{formatRelative(issue.updatedAt)}</MetadataRow>}
        </div>

        {/* Labels */}
        {issue.labels.length > 0 && (
          <>
            <Separator className="my-3" />
            <span className="text-xs font-medium text-muted-foreground mb-2 block">Labels</span>
            <div className="flex flex-wrap gap-1">
              {issue.labels.map(l => (
                <Badge key={l.name} variant="outline" style={l.color ? { borderColor: `#${l.color}` } : undefined}>
                  {l.name}
                </Badge>
              ))}
            </div>
          </>
        )}

        {/* Assignees */}
        {issue.assignees.length > 0 && (
          <>
            <Separator className="my-3" />
            <span className="text-xs font-medium text-muted-foreground mb-2 block">Assignees</span>
            <div className="flex flex-wrap gap-1">
              {issue.assignees.map(a => (
                <Badge key={a} variant="secondary">{a}</Badge>
              ))}
            </div>
          </>
        )}

        {/* Description */}
        <Separator className="my-3" />
        <span className="text-xs font-medium text-muted-foreground mb-2 block">Description</span>
        {issue.body ? (
          <div className="rounded border border-border p-3">
            <Markdown content={issue.body} size="sm" />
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
      </DrawerBody>
    </DrawerContainer>
  );
}
