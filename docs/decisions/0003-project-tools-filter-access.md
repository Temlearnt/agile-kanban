# ADR 0003: Saved filter access follows active project readership

- Status: Accepted
- Date: 2026-11-21

## Context

Saved filters belong to a user but are scoped to a project. A project key and a valid login are not sufficient authorization: a member whose access was revoked must not continue writing to project-scoped records.

## Decision

Every write to `/api/project-tools` first requires active project read access (`item.view_internal` or `item.view_shared`). Individual branches then apply stronger capability checks where they mutate design tokens, annotations, or workflows. A filter is private to its owner by default; sharing is an explicit user choice.

## Consequences

Regular active project readers can create and update their own filters. Stakeholders with shared-item read capability can create private project filters. Removed members and non-members receive 403 before any tool write. This gate also applies to updates, not only creation.
