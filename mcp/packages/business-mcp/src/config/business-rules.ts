/**
 * Business Rules Configuration
 *
 * Encodes organizational business logic about item statuses, deadlines, and workload.
 * These rules are the single source of truth for all tools.
 *
 * IMPORTANT: These status values are based on initial exploration but should be
 * validated against actual board data. Run test-baseline.ts to see actual status
 * values in your boards.
 */

import { BusinessRulesConfig, StatusCategory, StatusClassification, WorkloadLevel, WorkloadClassification } from './types.js';

/**
 * Default business rules configuration.
 *
 * NOTE: The status values here are examples based on common monday.com patterns.
 * They should be validated and adjusted based on your actual board schemas.
 */
export const DEFAULT_BUSINESS_RULES: BusinessRulesConfig = {
  /**
   * COMPLETION STATUSES: Items with these statuses are NOT overdue.
   *
   * "Live" is the critical one - indicates a project/agent is in production.
   * Even if the original deadline passed, a Live item is successfully delivered.
   */
  completionStatuses: [
    'Live',                          // In production/deployed (CRITICAL - main reason for this MCP)
    'Completed',                     // Fully finished
    'Done',                          // Another term for completed
    'Deployed',                      // Successfully deployed
    'Maintenance',                   // In maintenance mode (post-live)
    'Resolved',                      // Issue resolved
    'Self Resolved',                 // Issue self-resolved
    'Closed',                        // Ticket closed
    'Delivered',                     // Delivered to client
    'Production'                     // In production
  ],

  /**
   * WAITING STATUSES: Items blocked by external factors.
   *
   * These may be past deadline but are not actionable by the team.
   * Useful for separating "overdue but blocked" from "overdue and actionable".
   */
  waitingStatuses: [
    'With Client',                   // Waiting for client action
    'Blocked by Client',             // Client is blocking progress
    'Pending Review',                // Waiting for review
    'With Customer Solutions Team',  // Handed off to another team
    'Blocked',                       // Generic blocked status
    'Waiting',                       // Generic waiting status
    'Pending Approval',              // Waiting for approval
    'On Hold',                       // Temporarily on hold
    'Awaiting Response'              // Waiting for response
  ],

  /**
   * ACTIVE STATUSES: Work in progress that should be monitored.
   *
   * These are actionable items. If past deadline, they are truly overdue.
   */
  activeStatuses: [
    'In Progress',                   // Actively being worked on
    'In Development',                // Development phase
    'Testing',                       // In testing phase
    'Review',                        // In code/design review
    'Open',                          // Newly opened
    'Open Tasks',                    // Open task status
    'With Solutions Engineer',       // Assigned to SE
    'Working on it',                 // Monday's default active status
    'Stuck',                         // Stuck but still active
    'In QA',                         // Quality assurance phase
    'Ready for Deployment'           // Ready but not yet deployed
  ],

  /**
   * INACTIVE STATUSES: Items no longer relevant.
   *
   * These should be excluded from most queries.
   */
  inactiveStatuses: [
    'Parked',                        // Intentionally paused indefinitely
    'Cancelled',                     // Cancelled/abandoned
    'On Hold',                       // On hold (may overlap with waiting)
    'Archived',                      // Archived
    'Not Started',                   // Never started, now irrelevant
    'Won\'t Do',                     // Decided not to do
    'Duplicate'                      // Duplicate item
  ],

  /**
   * Timezone for all date calculations.
   * Europe/Madrid = CET/CEST (UTC+1/UTC+2)
   */
  timezone: 'Europe/Madrid',

  /**
   * Grace period: 0 days (strict deadline enforcement).
   * Items are overdue immediately after their deadline passes.
   */
  gracePeriodDays: 0,

  /**
   * Workload thresholds (items per person).
   * These values should be tuned based on your team's capacity.
   */
  workloadThresholds: {
    normal: 5,      // Up to 5 items = normal workload
    high: 8,        // 6-8 items = high workload
    critical: 12    // 9+ items = critical/overloaded
  },

  /**
   * Staleness threshold: 14 days without updates.
   * Items not updated in 14 days may be stalled/forgotten.
   */
  stalenessDays: 14,

  /**
   * Optional: Priority weights for risk scoring.
   * Higher values = higher risk contribution.
   */
  statusPriorities: {
    'Critical': 10,
    'High': 7,
    'Medium': 4,
    'Low': 2,
    'None': 0
  },

  /**
   * Board whitelist - only query these specific boards from CRM workspace.
   * This improves performance by limiting queries to essential boards only.
   */
  allowedBoardIds: [
    5085368104,  // Agents Master Board
    5086486610,  // Customer Solutions Board
    5085368103,  // Production Master Board
    5088107401   // TEAM
  ] as number[]
};

/**
 * Classify a status into a category (completion/waiting/active/inactive/unknown).
 */
export function classifyStatus(
  status: string,
  rules: BusinessRulesConfig = DEFAULT_BUSINESS_RULES
): StatusClassification {
  const normalizedStatus = status.trim();

  // Check each category (case-insensitive comparison)
  const isCompletion = rules.completionStatuses.some(
    s => s.toLowerCase() === normalizedStatus.toLowerCase()
  );
  const isWaiting = rules.waitingStatuses.some(
    s => s.toLowerCase() === normalizedStatus.toLowerCase()
  );
  const isActive = rules.activeStatuses.some(
    s => s.toLowerCase() === normalizedStatus.toLowerCase()
  );
  const isInactive = rules.inactiveStatuses.some(
    s => s.toLowerCase() === normalizedStatus.toLowerCase()
  );

  // Determine category (priority order: completion > inactive > waiting > active)
  let category: StatusCategory;
  if (isCompletion) {
    category = 'completion';
  } else if (isInactive) {
    category = 'inactive';
  } else if (isWaiting) {
    category = 'waiting';
  } else if (isActive) {
    category = 'active';
  } else {
    category = 'unknown';
  }

  // Determine if should be excluded from overdue
  const excludeFromOverdue = isCompletion || isInactive;

  // Determine if actionable
  const isActionable = isActive;

  return {
    status: normalizedStatus,
    category,
    excludeFromOverdue,
    isActionable
  };
}

/**
 * Check if a status indicates completion (item should not be marked overdue).
 */
export function isCompletionStatus(
  status: string,
  rules: BusinessRulesConfig = DEFAULT_BUSINESS_RULES
): boolean {
  return classifyStatus(status, rules).category === 'completion';
}

/**
 * Check if a status indicates waiting/blocked.
 */
export function isWaitingStatus(
  status: string,
  rules: BusinessRulesConfig = DEFAULT_BUSINESS_RULES
): boolean {
  return classifyStatus(status, rules).category === 'waiting';
}

/**
 * Check if a status indicates active work.
 */
export function isActiveStatus(
  status: string,
  rules: BusinessRulesConfig = DEFAULT_BUSINESS_RULES
): boolean {
  return classifyStatus(status, rules).category === 'active';
}

/**
 * Check if a status indicates inactive/cancelled.
 */
export function isInactiveStatus(
  status: string,
  rules: BusinessRulesConfig = DEFAULT_BUSINESS_RULES
): boolean {
  return classifyStatus(status, rules).category === 'inactive';
}

/**
 * Check if an item should be excluded from overdue calculations.
 */
export function shouldExcludeFromOverdue(
  status: string,
  rules: BusinessRulesConfig = DEFAULT_BUSINESS_RULES
): boolean {
  return classifyStatus(status, rules).excludeFromOverdue;
}

/**
 * Classify workload level based on item count.
 */
export function classifyWorkload(
  itemCount: number,
  rules: BusinessRulesConfig = DEFAULT_BUSINESS_RULES
): WorkloadClassification {
  let level: WorkloadLevel;
  let thresholdExceeded: boolean;

  if (itemCount <= rules.workloadThresholds.normal) {
    level = 'normal';
    thresholdExceeded = false;
  } else if (itemCount <= rules.workloadThresholds.high) {
    level = 'high';
    thresholdExceeded = true;
  } else {
    level = 'critical';
    thresholdExceeded = true;
  }

  return {
    itemCount,
    level,
    thresholdExceeded
  };
}

/**
 * Get priority weight for a status (for risk scoring).
 */
export function getStatusPriority(
  status: string,
  rules: BusinessRulesConfig = DEFAULT_BUSINESS_RULES
): number {
  if (!rules.statusPriorities) {
    return 0;
  }

  return rules.statusPriorities[status] || 0;
}
