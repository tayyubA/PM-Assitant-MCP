/**
 * Get Overdue Projects Tool
 *
 * Reference implementation of a leadership tool that uses:
 * - Semantic column mapping
 * - Business rules for status classification
 * - Timezone-aware date handling
 * - READ-ONLY queries to monday.com
 *
 * This tool answers the question: "What projects are overdue?"
 * with business-correct logic that excludes Live/Completed items.
 */

import { SemanticColumnMapper } from '../semantic/column-mapper.js';
import { DEFAULT_BUSINESS_RULES } from '../config/business-rules.js';
import { BusinessRulesConfig } from '../config/types.js';
import { parseDeadline, getDaysOverdue, getTodayInTimezone } from '../utils/date-utils.js';
import { parseStatus } from '../utils/status-utils.js';
import { parsePeople } from '../utils/column-value-parsers.js';
import { isOverdue } from '../utils/date-utils.js';
import { OverdueProjectsOutput, OverdueProject } from './types/overdue-output.js';
import { fetchAllBoards, fetchBoardSchema, fetchBoardItems } from './common/monday-helpers.js';

export interface GetOverdueProjectsInput {
  /** Optional: specific board IDs to query. If omitted, queries all accessible boards. */
  boardIds?: number[];

  /** Optional: additional statuses to exclude beyond the configured completion statuses */
  excludeStatuses?: string[];

  /** Optional: date to use for overdue calculation (ISO 8601). Defaults to today. */
  asOfDate?: string;

  /** Optional: include count of excluded items (past deadline but in completion status) */
  includeExcludedCount?: boolean;
}

/**
 * Get overdue projects using business rules
 */
export async function getOverdueProjects(
  input: GetOverdueProjectsInput,
  token: string,
  rules: BusinessRulesConfig = DEFAULT_BUSINESS_RULES
): Promise<OverdueProjectsOutput> {
  const mapper = new SemanticColumnMapper();
  const queryTimestamp = new Date();

  // Determine as-of date
  const asOfDate = input.asOfDate
    ? new Date(input.asOfDate)
    : getTodayInTimezone(rules.timezone);

  // Determine which boards to query
  let boardIds: number[];
  if (input.boardIds && input.boardIds.length > 0) {
    boardIds = input.boardIds;
  } else {
    // Fetch boards (respects allowedBoardIds from business rules)
    boardIds = await fetchAllBoards(token, rules.allowedBoardIds);
  }

  const overdueProjects: OverdueProject[] = [];
  let totalItemsExamined = 0;
  let excludedCount = 0;

  // Process each board
  for (const boardId of boardIds) {
    // Fetch board schema
    const board = await fetchBoardSchema(boardId, token);

    // Get semantic mapping
    const mapping = mapper.getBoardMapping(boardId, board.columns);

    // Check if board has required fields
    if (!mapping.delivery_status || !mapping.deadline) {
      // Skip boards without status or deadline columns
      continue;
    }

    // Fetch all items
    const items = await fetchBoardItems(boardId, token);
    totalItemsExamined += items.length;

    // Process each item
    for (const item of items) {
      // Extract deadline
      const deadlineCol = item.column_values.find((c: any) => c.id === mapping.deadline);
      if (!deadlineCol?.value) {
        continue;
      }

      const deadline = parseDeadline(deadlineCol.value, rules.timezone);
      if (!deadline) {
        continue;
      }

      // Extract status
      const statusCol = item.column_values.find((c: any) => c.id === mapping.delivery_status);
      if (!statusCol?.value) {
        continue;
      }

      const status = parseStatus(statusCol.value);
      if (!status) {
        continue;
      }

      // Check if excluded by additional statuses
      if (input.excludeStatuses && input.excludeStatuses.includes(status)) {
        if (input.includeExcludedCount) {
          excludedCount++;
        }
        continue;
      }

      // Apply business rules
      const isItemOverdue = isOverdue(deadline, status, rules, asOfDate);

      if (isItemOverdue) {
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

        // Calculate days overdue
        const daysOverdue = getDaysOverdue(deadline, asOfDate, rules.timezone);

        // Build item and board URLs
        const itemUrl = `https://view.monday.com/boards/${boardId}/pulses/${item.id}`;
        const boardUrl = `https://view.monday.com/boards/${boardId}`;

        // Extract ALL column values exactly as they appear in monday.com
        const allColumns: Record<string, string | null> = {};
        for (const col of item.column_values) {
          // Find column definition to get the title
          const columnDef = board.columns.find((c: any) => c.id === col.id);
          if (columnDef) {
            // Parse the value appropriately based on type
            let displayValue: string | null = null;

            if (col.value) {
              try {
                const parsed = JSON.parse(col.value);

                // Handle different column types
                if (columnDef.type === 'color' && parsed.label) {
                  // Status column - show label
                  displayValue = parsed.label;
                } else if (columnDef.type === 'date' && parsed.date) {
                  // Date column - show date
                  displayValue = parsed.date;
                } else if (columnDef.type === 'people' && parsed.personsAndTeams) {
                  // People column - show names
                  displayValue = parsed.personsAndTeams.map((p: any) => p.name).join(', ');
                } else if (typeof parsed === 'object' && parsed.text) {
                  // Text column with object format
                  displayValue = parsed.text;
                } else if (typeof parsed === 'string') {
                  displayValue = parsed;
                } else {
                  // Fallback: stringify the value
                  displayValue = JSON.stringify(parsed);
                }
              } catch {
                // If parsing fails, use raw value
                displayValue = col.value;
              }
            }

            allColumns[columnDef.title] = displayValue;
          }
        }

        overdueProjects.push({
          id: item.id,
          name: item.name,
          board_name: board.name,
          board_id: boardId,
          status,
          deadline: deadline.toISOString(),
          owner,
          days_overdue: daysOverdue,
          item_url: itemUrl,
          board_url: boardUrl,
          all_columns: allColumns
        });
      } else if (input.includeExcludedCount) {
        // Check if it would be overdue without business rules
        const daysOverdue = getDaysOverdue(deadline, asOfDate, rules.timezone);
        if (daysOverdue > rules.gracePeriodDays) {
          excludedCount++;
        }
      }
    }
  }

  // Sort by days overdue (descending - most overdue first)
  overdueProjects.sort((a, b) => b.days_overdue - a.days_overdue);

  // Build output
  const output: OverdueProjectsOutput = {
    total_overdue: overdueProjects.length,
    overdue_projects: overdueProjects,
    rules_applied: {
      completion_statuses: rules.completionStatuses,
      inactive_statuses: rules.inactiveStatuses,
      timezone: rules.timezone,
      as_of_date: asOfDate.toISOString(),
      grace_period_days: rules.gracePeriodDays
    },
    metadata: {
      boards_queried: boardIds.length,
      board_ids: boardIds,
      total_items_examined: totalItemsExamined,
      query_timestamp: queryTimestamp.toISOString()
    }
  };

  if (input.includeExcludedCount) {
    output.excluded_count = excludedCount;
  }

  return output;
}

/**
 * Get overdue projects tool descriptor for MCP
 */
export const getOverdueProjectsToolDescriptor = {
  name: 'get_overdue_projects',
  description: `Get all overdue projects across monday.com boards with business-correct logic.

**RECOMMENDED WORKFLOW:**
1. First call list_available_boards to see which boards are available and what columns they have
2. Match the PM's question to board metadata to select the right boardIds
3. Call this tool with specific boardIds for best performance

This tool applies business rules to determine which items are truly overdue:
- Excludes items with "Live", "Completed", "Done", and other completion statuses
- Excludes inactive/cancelled items
- Respects timezone (Europe/Madrid by default)
- Applies grace period if configured

**PERFORMANCE TIP:**
Always specify boardIds when possible. Use list_available_boards to discover which boards to query.
If boardIds is omitted, queries all configured boards (slower).

Returns a stable JSON output with overdue items sorted by days overdue.`,
  inputSchema: {
    type: 'object',
    properties: {
      boardIds: {
        type: 'array',
        items: { type: 'number' },
        description: 'Optional: specific board IDs to query. If omitted, queries all accessible boards.'
      },
      excludeStatuses: {
        type: 'array',
        items: { type: 'string' },
        description: 'Optional: additional statuses to exclude beyond configured completion statuses'
      },
      asOfDate: {
        type: 'string',
        description: 'Optional: date to use for overdue calculation (ISO 8601). Defaults to today.'
      },
      includeExcludedCount: {
        type: 'boolean',
        description: 'Optional: include count of items excluded due to completion statuses',
        default: false
      }
    }
  }
};
