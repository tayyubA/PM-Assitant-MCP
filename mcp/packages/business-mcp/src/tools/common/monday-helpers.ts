/**
 * Common Monday.com Helper Functions
 *
 * Shared utilities for making monday.com API calls.
 * These are used across multiple tools.
 */

import https from 'https';
import { MondayColumn } from '../../semantic/types.js';

/**
 * Helper function to make monday.com GraphQL queries
 */
export function mondayQuery(
  query: string,
  token: string,
  variables: Record<string, any> = {}
): Promise<any> {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify({ query, variables });

    const options = {
      hostname: 'api.monday.com',
      path: '/v2',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': token,
        'Content-Length': data.length
      }
    };

    const req = https.request(options, (res) => {
      let body = '';
      res.on('data', (chunk) => body += chunk);
      res.on('end', () => {
        try {
          const json = JSON.parse(body);
          if (json.errors) {
            reject(new Error(JSON.stringify(json.errors)));
          } else {
            resolve(json.data);
          }
        } catch (e) {
          reject(e);
        }
      });
    });

    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

/**
 * Fetch all accessible boards for the token
 * @param token - Monday.com API token
 * @param allowedBoardIds - Optional whitelist of board IDs. If provided, only returns these boards.
 */
export async function fetchAllBoards(
  token: string,
  allowedBoardIds?: number[]
): Promise<number[]> {
  // If whitelist is provided and not empty, return it directly (no API call needed)
  if (allowedBoardIds && allowedBoardIds.length > 0) {
    return allowedBoardIds;
  }

  // Otherwise, fetch all boards from API
  const query = `
    query {
      boards(limit: 100) {
        id
      }
    }
  `;

  const data = await mondayQuery(query, token);
  return data.boards.map((b: any) => parseInt(b.id));
}

/**
 * Fetch board schema (columns)
 */
export async function fetchBoardSchema(
  boardId: number,
  token: string
): Promise<{ id: number; name: string; columns: MondayColumn[] }> {
  const query = `
    query {
      boards(ids: [${boardId}]) {
        id
        name
        columns {
          id
          title
          type
        }
      }
    }
  `;

  const data = await mondayQuery(query, token);
  const board = data.boards[0];

  return {
    id: parseInt(board.id),
    name: board.name,
    columns: board.columns.map((col: any) => ({
      id: col.id,
      title: col.title,
      type: col.type
    }))
  };
}

/**
 * Fetch all items from a board with pagination
 */
export async function fetchBoardItems(
  boardId: number,
  token: string,
  limit: number = 500
): Promise<any[]> {
  const query = `
    query ($boardId: [ID!]!, $cursor: String) {
      boards(ids: $boardId) {
        items_page(limit: ${limit}, cursor: $cursor) {
          cursor
          items {
            id
            name
            created_at
            updated_at
            column_values {
              id
              type
              text
              value
            }
          }
        }
      }
    }
  `;

  const allItems: any[] = [];
  let cursor: string | null = null;
  let hasMore = true;

  while (hasMore) {
    const data = await mondayQuery(query, token, {
      boardId: [boardId],
      cursor
    });

    const itemsPage = data.boards[0].items_page;
    allItems.push(...itemsPage.items);

    cursor = itemsPage.cursor;
    hasMore = cursor !== null;
  }

  return allItems;
}
