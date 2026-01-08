/**
 * Output Types for get_workload_summary Tool
 */

import { WorkloadLevel } from '../../config/types.js';

/**
 * Workload summary for a single person
 */
export interface PersonWorkload {
  /** Person ID */
  person_id: string;

  /** Person name */
  person_name: string;

  /** Total active items assigned */
  total_items: number;

  /** Workload level (normal/high/critical) */
  workload_level: WorkloadLevel;

  /** Breakdown by urgency */
  by_urgency: {
    overdue: number;
    due_this_week: number;
    due_next_week: number;
    future: number;
  };

  /** Breakdown by status */
  by_status: Record<string, number>;
}

/**
 * Complete output from get_workload_summary tool
 */
export interface WorkloadSummaryOutput {
  /** Summary statistics */
  summary: {
    total_people: number;
    total_items: number;
    people_at_normal_load: number;
    people_at_high_load: number;
    people_at_critical_load: number;
  };

  /** Per-person workload details */
  workloads: PersonWorkload[];

  /** People sorted by workload (most loaded first) */
  overloaded_people: PersonWorkload[];

  /** Rules applied */
  rules_applied: {
    active_statuses: string[];
    workload_thresholds: {
      normal: number;
      high: number;
      critical: number;
    };
    timezone: string;
  };

  /** Metadata */
  metadata: {
    boards_queried: number;
    board_ids: number[];
    query_timestamp: string;
  };
}
