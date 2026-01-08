/**
 * Output Types for get_overdue_projects Tool
 *
 * Defines the stable output contract for the overdue projects tool.
 */

/**
 * Represents a single overdue project/item
 */
export interface OverdueProject {
  /** monday.com item ID */
  id: string;

  /** Item name/title */
  name: string;

  /** Board name where the item exists */
  board_name: string;

  /** Board ID */
  board_id: number;

  /** Current status (from semantically mapped delivery_status column) */
  status: string;

  /** Deadline in ISO 8601 format */
  deadline: string;

  /** Owner/assignee information */
  owner: {
    id: string;
    name: string;
  } | null;

  /** Number of days past deadline */
  days_overdue: number;

  /** Direct URL to the item in monday.com */
  item_url: string;

  /** Direct URL to the board in monday.com */
  board_url: string;

  /**
   * ALL column values from monday.com exactly as they appear on the board.
   * This gives you the exact truth of what's in monday.com.
   * Format: { "column_title": "value" }
   */
  all_columns: Record<string, string | null>;
}

/**
 * Complete output from get_overdue_projects tool
 */
export interface OverdueProjectsOutput {
  /** Total number of overdue items */
  total_overdue: number;

  /** List of overdue projects */
  overdue_projects: OverdueProject[];

  /**
   * Number of items excluded from overdue due to completion/inactive statuses.
   * Only included if includeExcludedCount is true in input.
   */
  excluded_count?: number;

  /**
   * Metadata about the rules applied
   */
  rules_applied: {
    /** Statuses that exclude items from overdue */
    completion_statuses: string[];

    /** Statuses that indicate inactive items */
    inactive_statuses: string[];

    /** Timezone used for date calculations */
    timezone: string;

    /** Date used for overdue calculations (ISO 8601) */
    as_of_date: string;

    /** Grace period in days */
    grace_period_days: number;
  };

  /**
   * Metadata about the query
   */
  metadata: {
    /** Number of boards queried */
    boards_queried: number;

    /** Board IDs that were queried */
    board_ids: number[];

    /** Total items examined (before filtering) */
    total_items_examined: number;

    /** Timestamp of query execution (ISO 8601) */
    query_timestamp: string;
  };
}
