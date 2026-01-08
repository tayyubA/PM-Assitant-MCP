/**
 * Output Types for get_board_activity_health Tool
 */

/**
 * A stale item (no updates in N days)
 */
export interface StaleItem {
  /** Item ID */
  id: string;

  /** Item name */
  name: string;

  /** Board name */
  board_name: string;

  /** Board ID */
  board_id: number;

  /** Current status */
  status: string;

  /** Owner */
  owner: {
    id: string;
    name: string;
  } | null;

  /** Days since last update */
  days_since_update: number;

  /** Last update timestamp (ISO 8601) */
  last_updated: string;

  /** Item URL */
  item_url: string;
}

/**
 * Complete output from get_board_activity_health tool
 */
export interface ActivityHealthOutput {
  /** Summary statistics */
  summary: {
    total_stale_items: number;
    boards_with_stale_items: number;
    average_days_stale: number;
  };

  /** Stale items sorted by days since update (descending) */
  stale_items: StaleItem[];

  /** Stale items grouped by board */
  by_board: Array<{
    board_id: number;
    board_name: string;
    stale_count: number;
    stale_items: StaleItem[];
  }>;

  /** Stale items grouped by owner */
  by_owner: Array<{
    owner_id: string;
    owner_name: string;
    stale_count: number;
    stale_items: StaleItem[];
  }>;

  /** Rules applied */
  rules_applied: {
    staleness_days: number;
    active_statuses: string[];
    timezone: string;
  };

  /** Metadata */
  metadata: {
    boards_queried: number;
    board_ids: number[];
    total_items_examined: number;
    query_timestamp: string;
  };
}
