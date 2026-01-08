/**
 * Status Utilities
 *
 * Helper functions for checking and classifying item statuses based on business rules.
 */

import {
  classifyStatus,
  isCompletionStatus,
  isWaitingStatus,
  isActiveStatus,
  isInactiveStatus,
  shouldExcludeFromOverdue,
  DEFAULT_BUSINESS_RULES
} from '../config/business-rules.js';
import { BusinessRulesConfig, StatusCategory } from '../config/types.js';

// Re-export for convenience
export {
  classifyStatus,
  isCompletionStatus,
  isWaitingStatus,
  isActiveStatus,
  isInactiveStatus,
  shouldExcludeFromOverdue
};

/**
 * Parse a monday.com status column value.
 * Status columns (type: 'color') store JSON with label/index.
 *
 * @param columnValue - Raw column value from monday.com API
 * @returns Status label or null if invalid
 */
export function parseStatus(columnValue: string | null | undefined): string | null {
  if (!columnValue) {
    return null;
  }

  try {
    const parsed = JSON.parse(columnValue);

    // monday.com status format: {"label": "In Progress", "index": 1}
    if (parsed?.label) {
      return parsed.label;
    }

    // Sometimes it's just a string
    if (typeof parsed === 'string') {
      return parsed;
    }

    return null;
  } catch (e) {
    // Not JSON, might be plain text
    return columnValue;
  }
}

/**
 * Get all statuses of a specific category from business rules.
 *
 * @param category - Status category to retrieve
 * @param rules - Business rules configuration
 * @returns Array of status labels
 */
export function getStatusesByCategory(
  category: StatusCategory,
  rules: BusinessRulesConfig = DEFAULT_BUSINESS_RULES
): string[] {
  switch (category) {
    case 'completion':
      return rules.completionStatuses;
    case 'waiting':
      return rules.waitingStatuses;
    case 'active':
      return rules.activeStatuses;
    case 'inactive':
      return rules.inactiveStatuses;
    case 'unknown':
    default:
      return [];
  }
}

/**
 * Check if a status matches any in a list (case-insensitive).
 *
 * @param status - Status to check
 * @param statusList - List of statuses to match against
 * @returns true if status is in the list
 */
export function isStatusInList(status: string, statusList: string[]): boolean {
  const normalizedStatus = status.trim().toLowerCase();
  return statusList.some(s => s.toLowerCase() === normalizedStatus);
}

/**
 * Get a human-readable description of a status category.
 *
 * @param category - Status category
 * @returns Description string
 */
export function getStatusCategoryDescription(category: StatusCategory): string {
  switch (category) {
    case 'completion':
      return 'Completed or Live (not overdue)';
    case 'waiting':
      return 'Blocked or Waiting (external dependency)';
    case 'active':
      return 'In Progress (actionable)';
    case 'inactive':
      return 'Parked or Cancelled (not relevant)';
    case 'unknown':
      return 'Unknown status (not configured in rules)';
  }
}

/**
 * Filter statuses by category.
 *
 * @param statuses - Array of status labels
 * @param category - Category to filter by
 * @param rules - Business rules configuration
 * @returns Filtered array of statuses
 */
export function filterStatusesByCategory(
  statuses: string[],
  category: StatusCategory,
  rules: BusinessRulesConfig = DEFAULT_BUSINESS_RULES
): string[] {
  return statuses.filter(status => {
    const classification = classifyStatus(status, rules);
    return classification.category === category;
  });
}

/**
 * Get actionable statuses (statuses where items are actively being worked on).
 *
 * @param rules - Business rules configuration
 * @returns Array of actionable status labels
 */
export function getActionableStatuses(
  rules: BusinessRulesConfig = DEFAULT_BUSINESS_RULES
): string[] {
  return rules.activeStatuses;
}

/**
 * Get non-actionable statuses (completion + inactive + waiting).
 *
 * @param rules - Business rules configuration
 * @returns Array of non-actionable status labels
 */
export function getNonActionableStatuses(
  rules: BusinessRulesConfig = DEFAULT_BUSINESS_RULES
): string[] {
  return [
    ...rules.completionStatuses,
    ...rules.inactiveStatuses,
    ...rules.waitingStatuses
  ];
}

/**
 * Check if an item's status indicates it should be monitored for overdue.
 * Items with active statuses should be monitored; others may be excluded.
 *
 * @param status - Item status
 * @param rules - Business rules configuration
 * @returns true if should be monitored for overdue
 */
export function shouldMonitorForOverdue(
  status: string,
  rules: BusinessRulesConfig = DEFAULT_BUSINESS_RULES
): boolean {
  const classification = classifyStatus(status, rules);
  return !classification.excludeFromOverdue;
}

/**
 * Check if an item's status indicates risk (active but might be stuck).
 *
 * @param status - Item status
 * @param rules - Business rules configuration
 * @returns true if status indicates potential risk
 */
export function isRiskStatus(
  status: string,
  rules: BusinessRulesConfig = DEFAULT_BUSINESS_RULES
): boolean {
  const classification = classifyStatus(status, rules);

  // Risk if active (should be worked on) or waiting (blocked)
  return classification.category === 'active' || classification.category === 'waiting';
}
