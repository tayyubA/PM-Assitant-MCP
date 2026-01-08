/**
 * Business Rules Configuration Types
 *
 * Type definitions for business rules that govern how items are classified
 * and filtered across the organization.
 */

/**
 * Configuration for business rules.
 * These rules encode organizational knowledge about what statuses mean.
 */
export interface BusinessRulesConfig {
  /**
   * Statuses that indicate an item is completed/live and should NOT be overdue.
   * Items with these statuses are excluded from overdue calculations even if
   * their deadline has passed.
   *
   * Examples: "Live", "Completed", "Done", "Deployed", "Resolved"
   */
  completionStatuses: string[];

  /**
   * Statuses that indicate an item is waiting/blocked by external factors.
   * These items may be past deadline but are not actionable by the team.
   *
   * Examples: "With Client", "Blocked by Client", "Pending Review"
   */
  waitingStatuses: string[];

  /**
   * Statuses that indicate active work in progress.
   * These items are actionable and should be monitored for overdue.
   *
   * Examples: "In Progress", "In Development", "Testing"
   */
  activeStatuses: string[];

  /**
   * Statuses that indicate an item is no longer relevant.
   * These items should be excluded from most queries.
   *
   * Examples: "Parked", "Cancelled", "On Hold"
   */
  inactiveStatuses: string[];

  /**
   * Timezone for date comparisons (IANA timezone identifier).
   * All date calculations use this timezone.
   *
   * Example: "Europe/Madrid", "America/New_York"
   */
  timezone: string;

  /**
   * Grace period in days after deadline before marking as overdue.
   * Items within this grace period are not flagged as overdue.
   *
   * Default: 0 (no grace period)
   */
  gracePeriodDays: number;

  /**
   * Thresholds for workload classification per person.
   * Used to categorize workload as normal/high/critical.
   */
  workloadThresholds: {
    /** Items per person considered normal workload */
    normal: number;

    /** Items per person considered high workload */
    high: number;

    /** Items per person considered critical workload (overloaded) */
    critical: number;
  };

  /**
   * Number of days without updates before an item is considered stale.
   * Used for activity health checks.
   *
   * Default: 14 days
   */
  stalenessDays: number;

  /**
   * Optional: Custom status priorities for risk scoring.
   * Higher priority statuses contribute more to risk scores.
   */
  statusPriorities?: Record<string, number>;

  /**
   * Optional: Whitelist of board IDs to query.
   * If empty or undefined, queries ALL accessible boards.
   * Use this to limit queries to specific important boards for performance.
   *
   * Example: [5085368104, 1234567890]
   */
  allowedBoardIds?: number[];
}

/**
 * Status category classification
 */
export type StatusCategory =
  | 'completion'  // Item is complete/live
  | 'waiting'     // Item is blocked/waiting
  | 'active'      // Item is in progress
  | 'inactive'    // Item is parked/cancelled
  | 'unknown';    // Status not recognized

/**
 * Workload level classification
 */
export type WorkloadLevel = 'normal' | 'high' | 'critical';

/**
 * Result of classifying a status
 */
export interface StatusClassification {
  status: string;
  category: StatusCategory;
  excludeFromOverdue: boolean;
  isActionable: boolean;
}

/**
 * Result of workload classification
 */
export interface WorkloadClassification {
  itemCount: number;
  level: WorkloadLevel;
  thresholdExceeded: boolean;
}
