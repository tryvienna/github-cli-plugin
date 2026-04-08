/**
 * Stub for graphql-codegen output.
 *
 * Before codegen runs, this re-exports graphql-tag's `gql` as `graphql`.
 * After running `pnpm codegen`, this file is replaced with fully typed
 * document nodes generated from the schema.
 */

import { gql } from 'graphql-tag';

export const graphql = gql;
