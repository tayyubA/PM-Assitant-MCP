/**
 * Get Workload Summary Tool
 *
 * Analyzes workload distribution across team members.
 * Identifies overloaded people and provides breakdown by urgency.
 */

import { SemanticColumnMapper } from '../semantic/column-mapper.js';
import { MondayColumn } from '../semantic/types.js';
import { DEFAULT_BUSINESS_RULES, classifyWorkload } from '../config/business-rules.js';
import { BusinessRulesConfig } from '../config/types.js';
import { parseDeadline, getDateRangeForPeriod, getTodayInTimezone, isDeadlinePast, isDateInRange } from '../utils/date-utils.js';
import { parseStatus, isActiveStatus } from '../utils/status-utils.js';
import { parsePeople } from '../utils/column-value-parsers.js';
import { WorkloadSummaryOutput, PersonWorkload } from './types/workload-output.js';
import { mondayQuery, fetchAllBoards, fetchBoardSchema, fetchBoardItems } from './common/monday-helpers.js';

export interface GetWorkloadSummaryInput {
  /** Optional: specific board IDs to query */
  boardIds?: number[];

  /** Optional: filter by specific owner IDs */
  ownerIds?: string[];

  /** Optional: only include items in active statuses (default: true) */
  activeOnly?: boolean;
}

/**
 * Get workload summary for team members
 */
export async function getWorkloadSummary(
  input: GetWorkloadSummaryInput,
  token: string,
  rules: BusinessRulesConfig = DEFAULT_BUSINESS_RULES
): Promise<WorkloadSummaryOutput> {
  const mapper = new SemanticColumnMapper();
  const queryTimestamp = new Date();
  const today = getTodayInTimezone(rules.timezone);

  // Get date ranges for urgency classification
  const thisWeek = getDateRangeForPeriod('this_week', rules.timezone);
  const nextWeek = getDateRangeForPeriod('next_week', rules.timezone);

  // Determine which boards to query
  let boardIds: number[];
  if (input.boardIds && input.boardIds.length > 0) {
    boardIds = input.boardIds;
  } else {
    boardIds = await fetchAllBoards(token, rules.allowedBoardIds);
  }

  // Track workload per person
  const workloadMap = new Map<string, {
    person_id: string;
    person_name: string;
    items: any[];
    by_urgency: { overdue: number; due_this_week: number; due_next_week: number; future: number };
    by_status: Map<string, number>;
  }>();

  // Process each board
  for (const boardId of boardIds) {
    const board = await fetchBoardSchema(boardId, token);
    const mapping = mapper.getBoardMapping(boardId, board.columns);

    // Skip boards without owner column
    if (!mapping.owner) {
      continue;
    }

    const items = await fetchBoardItems(boardId, token);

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

      // Extract owner
      const ownerCol = item.column_values.find((c: any) => c.id === mapping.owner);
      if (!ownerCol?.value) {
        continue;
      }

      const owners = parsePeople(ownerCol.value);
      if (owners.length === 0) {
        continue;
      }

      // Filter by owner IDs if specified
      if (input.ownerIds && input.ownerIds.length > 0) {
        const hasMatchingOwner = owners.some(o => input.ownerIds!.includes(o.id));
        if (!hasMatchingOwner) {
          continue;
        }
      }

      // Extract deadline for urgency classification
      let deadline: Date | null = null;
      if (mapping.deadline) {
        const deadlineCol = item.column_values.find((c: any) => c.id === mapping.deadline);
        if (deadlineCol?.value) {
          deadline = parseDeadline(deadlineCol.value, rules.timezone);
        }
      }

      // Determine urgency
      let urgency: 'overdue' | 'due_this_week' | 'due_next_week' | 'future';
      if (deadline) {
        if (isDeadlinePast(deadline, today, rules.timezone)) {
          urgency = 'overdue';
        } else if (isDateInRange(deadline, thisWeek.startDate, thisWeek.endDate)) {
          urgency = 'due_this_week';
        } else if (isDateInRange(deadline, nextWeek.startDate, nextWeek.endDate)) {
          urgency = 'due_next_week';
        } else {
          urgency = 'future';
        }
      } else {
        urgency = 'future';
      }

      // Add to each owner's workload
      for (const owner of owners) {
        let personWorkload = workloadMap.get(owner.id);
        if (!personWorkload) {
          personWorkload = {
            person_id: owner.id,
            person_name: owner.name,
            items: [],
            by_urgency: { overdue: 0, due_this_week: 0, due_next_week: 0, future: 0 },
            by_status: new Map()
          };
          workloadMap.set(owner.id, personWorkload);
        }

        personWorkload.items.push(item);
        personWorkload.by_urgency[urgency]++;

        if (status) {
          const statusCount = personWorkload.by_status.get(status) || 0;
          personWorkload.by_status.set(status, statusCount + 1);
        }
      }
    }
  }

  // Build workload summaries
  const workloads: PersonWorkload[] = [];
  let peopleAtNormal = 0;
  let peopleAtHigh = 0;
  let peopleAtCritical = 0;

  for (const [personId, data] of workloadMap.entries()) {
    const totalItems = data.items.length;
    const classification = classifyWorkload(totalItems, rules);

    // Count by workload level
    if (classification.level === 'normal') peopleAtNormal++;
    else if (classification.level === 'high') peopleAtHigh++;
    else peopleAtCritical++;

    // Convert status map to object
    const byStatus: Record<string, number> = {};
    for (const [status, count] of data.by_status.entries()) {
      byStatus[status] = count;
    }

    workloads.push({
      person_id: data.person_id,
      person_name: data.person_name,
      total_items: totalItems,
      workload_level: classification.level,
      by_urgency: data.by_urgency,
      by_status: byStatus
    });
  }

  // Sort by total items (descending)
  workloads.sort((a, b) => b.total_items - a.total_items);

  // Filter overloaded people (high or critical)
  const overloadedPeople = workloads.filter(
    w => w.workload_level === 'high' || w.workload_level === 'critical'
  );

  const totalItems = workloads.reduce((sum, w) => sum + w.total_items, 0);

  return {
    summary: {
      total_people: workloads.length,
      total_items: totalItems,
      people_at_normal_load: peopleAtNormal,
      people_at_high_load: peopleAtHigh,
      people_at_critical_load: peopleAtCritical
    },
    workloads,
    overloaded_people: overloadedPeople,
    rules_applied: {
      active_statuses: rules.activeStatuses,
      workload_thresholds: rules.workloadThresholds,
      timezone: rules.timezone
    },
    metadata: {
      boards_queried: boardIds.length,
      board_ids: boardIds,
      query_timestamp: queryTimestamp.toISOString()
    }
  };
}

export const getWorkloadSummaryToolDescriptor = {
  name: 'get_workload_summary',
  description: `Analyze workload distribution across team members.

Provides:
- Per-person workload with urgency breakdown (overdue, this week, next week, future)
- Workload level classification (normal/high/critical)
- Identification of overloaded people
- Breakdown by status

By default, only counts items in active statuses (In Progress, Testing, etc).`,
  inputSchema: {
    type: 'object',
    properties: {
      boardIds: {
        type: 'array',
        items: { type: 'number' },
        description: 'Optional: specific board IDs to query'
      },
      ownerIds: {
        type: 'array',
        items: { type: 'string' },
        description: 'Optional: filter by specific owner IDs'
      },
      activeOnly: {
        type: 'boolean',
        description: 'Optional: only include items in active statuses (default: true)',
        default: true
      }
    }
  }
};
