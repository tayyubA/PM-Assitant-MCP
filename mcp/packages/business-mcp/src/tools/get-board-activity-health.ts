/**
 * Get Board Activity Health Tool
 *
 * Identifies items that haven't been updated in N days and are in active statuses.
 * Helps surface "forgotten" or "stuck" work.
 */

import { SemanticColumnMapper } from '../semantic/column-mapper.js';
import { DEFAULT_BUSINESS_RULES } from '../config/business-rules.js';
import { BusinessRulesConfig } from '../config/types.js';
import { parseStatus, isActiveStatus } from '../utils/status-utils.js';
import { parsePeople } from '../utils/column-value-parsers.js';
import { ActivityHealthOutput, StaleItem } from './types/activity-health-output.js';
import { fetchAllBoards, fetchBoardSchema, fetchBoardItems } from './common/monday-helpers.js';

export interface GetBoardActivityHealthInput {
  /** Optional: specific board IDs to query */
  boardIds?: number[];

  /** Optional: custom staleness threshold in days (overrides config) */
  stalenessDays?: number;

  /** Optional: only include items in active statuses (default: true) */
  activeOnly?: boolean;
}

/**
 * Get board activity health (stale items)
 */
export async function getBoardActivityHealth(
  input: GetBoardActivityHealthInput,
  token: string,
  rules: BusinessRulesConfig = DEFAULT_BUSINESS_RULES
): Promise<ActivityHealthOutput> {
  const mapper = new SemanticColumnMapper();
  const queryTimestamp = new Date();
  const staleThresholdDays = input.stalenessDays ?? rules.stalenessDays;
  const staleThreshold = new Date(queryTimestamp.getTime() - staleThresholdDays * 24 * 60 * 60 * 1000);

  // Determine which boards to query
  let boardIds: number[];
  if (input.boardIds && input.boardIds.length > 0) {
    boardIds = input.boardIds;
  } else {
    boardIds = await fetchAllBoards(token, rules.allowedBoardIds);
  }

  const staleItems: StaleItem[] = [];
  let totalItemsExamined = 0;
  const boardsWithStale = new Set<number>();

  // Process each board
  for (const boardId of boardIds) {
    const board = await fetchBoardSchema(boardId, token);
    const mapping = mapper.getBoardMapping(boardId, board.columns);

    const items = await fetchBoardItems(boardId, token);
    totalItemsExamined += items.length;

    for (const item of items) {
      // Extract status
      let status: string | null = null;
      if (mapping.delivery_status) {
        const statusCol = item.column_values.find((c: any) => c.id === mapping.delivery_status);
        if (statusCol?.value) {
          status = parseStatus(statusCol.value);
        }
      }

      // Filter by active status if requested
      if (input.activeOnly !== false) {
        if (!status || !isActiveStatus(status, rules)) {
          continue;
        }
      }

      // Check last update time
      const updatedAt = item.updated_at ? new Date(item.updated_at) : new Date(item.created_at);
      if (updatedAt >= staleThreshold) {
        continue; // Not stale
      }

      // Calculate days since update
      const daysSinceUpdate = Math.floor(
        (queryTimestamp.getTime() - updatedAt.getTime()) / (1000 * 60 * 60 * 24)
      );

      // Extract owner
      let owner: { id: string; name: string } | null = null;
      if (mapping.owner) {
        const ownerCol = item.column_values.find((c: any) => c.id === mapping.owner);
        if (ownerCol?.value) {
          const owners = parsePeople(ownerCol.value);
          if (owners.length > 0) {
            owner = {
              id: owners[0].id,
              name: owners[0].name
            };
          }
        }
      }

      staleItems.push({
        id: item.id,
        name: item.name,
        board_name: board.name,
        board_id: boardId,
        status: status || 'Unknown',
        owner,
        days_since_update: daysSinceUpdate,
        last_updated: updatedAt.toISOString(),
        item_url: `https://view.monday.com/boards/${boardId}/pulses/${item.id}`
      });

      boardsWithStale.add(boardId);
    }
  }

  // Sort by days since update (descending - most stale first)
  staleItems.sort((a, b) => b.days_since_update - a.days_since_update);

  // Group by board
  const byBoard = new Map<number, StaleItem[]>();
  for (const item of staleItems) {
    const boardItems = byBoard.get(item.board_id) || [];
    boardItems.push(item);
    byBoard.set(item.board_id, boardItems);
  }

  const byBoardArray = Array.from(byBoard.entries()).map(([boardId, items]) => ({
    board_id: boardId,
    board_name: items[0].board_name,
    stale_count: items.length,
    stale_items: items
  }));

  // Group by owner
  const byOwner = new Map<string, StaleItem[]>();
  for (const item of staleItems) {
    if (item.owner) {
      const ownerItems = byOwner.get(item.owner.id) || [];
      ownerItems.push(item);
      byOwner.set(item.owner.id, ownerItems);
    } else {
      const unassignedItems = byOwner.get('unassigned') || [];
      unassignedItems.push(item);
      byOwner.set('unassigned', unassignedItems);
    }
  }

  const byOwnerArray = Array.from(byOwner.entries()).map(([ownerId, items]) => ({
    owner_id: ownerId,
    owner_name: ownerId === 'unassigned' ? 'Unassigned' : items[0].owner!.name,
    stale_count: items.length,
    stale_items: items
  }));

  // Calculate average days stale
  const averageDaysStale = staleItems.length > 0
    ? staleItems.reduce((sum, item) => sum + item.days_since_update, 0) / staleItems.length
    : 0;

  return {
    summary: {
      total_stale_items: staleItems.length,
      boards_with_stale_items: boardsWithStale.size,
      average_days_stale: Math.round(averageDaysStale * 10) / 10 // Round to 1 decimal
    },
    stale_items: staleItems,
    by_board: byBoardArray,
    by_owner: byOwnerArray,
    rules_applied: {
      staleness_days: staleThresholdDays,
      active_statuses: rules.activeStatuses,
      timezone: rules.timezone
    },
    metadata: {
      boards_queried: boardIds.length,
      board_ids: boardIds,
      total_items_examined: totalItemsExamined,
      query_timestamp: queryTimestamp.toISOString()
    }
  };
}

export const getBoardActivityHealthToolDescriptor = {
  name: 'get_board_activity_health',
  description: `Identify items that haven't been updated recently and may be stuck or forgotten.

By default, finds items in active statuses (In Progress, Testing, etc.) that haven't
been updated in 14+ days. Helps surface work that may have stalled.

Provides:
- List of stale items sorted by days since update
- Grouping by board and owner
- Configurable staleness threshold`,
  inputSchema: {
    type: 'object',
    properties: {
      boardIds: {
        type: 'array',
        items: { type: 'number' },
        description: 'Optional: specific board IDs to query'
      },
      stalenessDays: {
        type: 'number',
        description: 'Optional: custom staleness threshold in days (default: 14)'
      },
      activeOnly: {
        type: 'boolean',
        description: 'Optional: only include items in active statuses (default: true)',
        default: true
      }
    }
  }
};
