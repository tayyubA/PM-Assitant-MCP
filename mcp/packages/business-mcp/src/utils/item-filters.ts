/**
 * Item Filtering Utilities
 *
 * Filter and group monday.com items based on various criteria.
 */

import { BoardColumnMapping, SemanticField } from '../semantic/types.js';
import { BusinessRulesConfig } from '../config/types.js';
import { isOverdue, parseDeadline, isDeadlinePast } from './date-utils.js';
import { parseStatus, parsePeople } from './column-value-parsers.js';
import { classifyStatus } from '../config/business-rules.js';

/**
 * Get a column value from an item by column ID.
 *
 * @param item - monday.com item with column_values
 * @param columnId - Column ID to retrieve
 * @returns Column value object or null
 */
export function getColumnValue(item: any, columnId: string): any {
  if (!item.column_values || !Array.isArray(item.column_values)) {
    return null;
  }

  return item.column_values.find((col: any) => col.id === columnId) || null;
}

/**
 * Get a semantic field value from an item using board mapping.
 *
 * @param item - monday.com item
 * @param field - Semantic field name
 * @param mapping - Board column mapping
 * @returns Column value object or null
 */
export function getSemanticValue(
  item: any,
  field: SemanticField,
  mapping: BoardColumnMapping
): any {
  const columnId = mapping[field];
  if (!columnId) {
    return null;
  }

  return getColumnValue(item, columnId);
}

/**
 * Filter items that have a deadline set.
 *
 * @param items - Array of monday.com items
 * @param mapping - Board column mapping
 * @returns Items with deadlines
 */
export function filterItemsWithDeadline(
  items: any[],
  mapping: BoardColumnMapping
): any[] {
  return items.filter(item => {
    const deadlineCol = getSemanticValue(item, 'deadline', mapping);
    if (!deadlineCol?.value) {
      return false;
    }

    const deadline = parseDeadline(deadlineCol.value);
    return deadline !== null;
  });
}

/**
 * Filter items by status values.
 *
 * @param items - Array of monday.com items
 * @param statusValues - Array of status labels to match
 * @param mapping - Board column mapping
 * @returns Filtered items
 */
export function filterItemsByStatus(
  items: any[],
  statusValues: string[],
  mapping: BoardColumnMapping
): any[] {
  const normalizedStatuses = statusValues.map(s => s.toLowerCase());

  return items.filter(item => {
    const statusCol = getSemanticValue(item, 'delivery_status', mapping);
    if (!statusCol?.value) {
      return false;
    }

    const status = parseStatus(statusCol.value);
    if (!status) {
      return false;
    }

    return normalizedStatuses.includes(status.toLowerCase());
  });
}

/**
 * Filter items by owner (person responsible).
 *
 * @param items - Array of monday.com items
 * @param ownerIds - Array of person IDs to match
 * @param mapping - Board column mapping
 * @returns Filtered items
 */
export function filterItemsByOwner(
  items: any[],
  ownerIds: string[],
  mapping: BoardColumnMapping
): any[] {
  return items.filter(item => {
    const ownerCol = getSemanticValue(item, 'owner', mapping);
    if (!ownerCol?.value) {
      return false;
    }

    const owners = parsePeople(ownerCol.value);
    return owners.some(owner => ownerIds.includes(owner.id));
  });
}

/**
 * Filter items that are overdue based on business rules.
 *
 * @param items - Array of monday.com items
 * @param mapping - Board column mapping
 * @param rules - Business rules configuration
 * @param asOfDate - Date to check against (default: today)
 * @returns Overdue items
 */
export function filterOverdueItems(
  items: any[],
  mapping: BoardColumnMapping,
  rules: BusinessRulesConfig,
  asOfDate?: Date
): any[] {
  return items.filter(item => {
    // Must have deadline
    const deadlineCol = getSemanticValue(item, 'deadline', mapping);
    if (!deadlineCol?.value) {
      return false;
    }

    const deadline = parseDeadline(deadlineCol.value, rules.timezone);
    if (!deadline) {
      return false;
    }

    // Must have status
    const statusCol = getSemanticValue(item, 'delivery_status', mapping);
    if (!statusCol?.value) {
      return false;
    }

    const status = parseStatus(statusCol.value);
    if (!status) {
      return false;
    }

    // Apply business rules
    return isOverdue(deadline, status, rules, asOfDate);
  });
}

/**
 * Filter items with past deadlines (regardless of status).
 * This is the "naive" approach that doesn't respect business rules.
 *
 * @param items - Array of monday.com items
 * @param mapping - Board column mapping
 * @param timezone - Timezone for date comparison
 * @param asOfDate - Date to check against (default: today)
 * @returns Items with past deadlines
 */
export function filterItemsWithPastDeadlines(
  items: any[],
  mapping: BoardColumnMapping,
  timezone: string,
  asOfDate?: Date
): any[] {
  return items.filter(item => {
    const deadlineCol = getSemanticValue(item, 'deadline', mapping);
    if (!deadlineCol?.value) {
      return false;
    }

    const deadline = parseDeadline(deadlineCol.value, timezone);
    if (!deadline) {
      return false;
    }

    return isDeadlinePast(deadline, asOfDate, timezone);
  });
}

/**
 * Group items by owner.
 *
 * @param items - Array of monday.com items
 * @param mapping - Board column mapping
 * @returns Map of owner ID to items
 */
export function groupItemsByOwner(
  items: any[],
  mapping: BoardColumnMapping
): Map<string, any[]> {
  const grouped = new Map<string, any[]>();

  for (const item of items) {
    const ownerCol = getSemanticValue(item, 'owner', mapping);
    if (!ownerCol?.value) {
      // No owner, group under 'unassigned'
      const unassignedItems = grouped.get('unassigned') || [];
      unassignedItems.push(item);
      grouped.set('unassigned', unassignedItems);
      continue;
    }

    const owners = parsePeople(ownerCol.value);
    if (owners.length === 0) {
      const unassignedItems = grouped.get('unassigned') || [];
      unassignedItems.push(item);
      grouped.set('unassigned', unassignedItems);
    } else {
      // Add to each owner's list (item can have multiple owners)
      for (const owner of owners) {
        const ownerItems = grouped.get(owner.id) || [];
        ownerItems.push(item);
        grouped.set(owner.id, ownerItems);
      }
    }
  }

  return grouped;
}

/**
 * Group items by status.
 *
 * @param items - Array of monday.com items
 * @param mapping - Board column mapping
 * @returns Map of status to items
 */
export function groupItemsByStatus(
  items: any[],
  mapping: BoardColumnMapping
): Map<string, any[]> {
  const grouped = new Map<string, any[]>();

  for (const item of items) {
    const statusCol = getSemanticValue(item, 'delivery_status', mapping);
    if (!statusCol?.value) {
      const unknownItems = grouped.get('Unknown') || [];
      unknownItems.push(item);
      grouped.set('Unknown', unknownItems);
      continue;
    }

    const status = parseStatus(statusCol.value);
    if (!status) {
      const unknownItems = grouped.get('Unknown') || [];
      unknownItems.push(item);
      grouped.set('Unknown', unknownItems);
    } else {
      const statusItems = grouped.get(status) || [];
      statusItems.push(item);
      grouped.set(status, statusItems);
    }
  }

  return grouped;
}

/**
 * Group items by status category (completion/waiting/active/inactive).
 *
 * @param items - Array of monday.com items
 * @param mapping - Board column mapping
 * @param rules - Business rules configuration
 * @returns Map of category to items
 */
export function groupItemsByStatusCategory(
  items: any[],
  mapping: BoardColumnMapping,
  rules: BusinessRulesConfig
): Map<string, any[]> {
  const grouped = new Map<string, any[]>();

  for (const item of items) {
    const statusCol = getSemanticValue(item, 'delivery_status', mapping);
    if (!statusCol?.value) {
      const unknownItems = grouped.get('unknown') || [];
      unknownItems.push(item);
      grouped.set('unknown', unknownItems);
      continue;
    }

    const status = parseStatus(statusCol.value);
    if (!status) {
      const unknownItems = grouped.get('unknown') || [];
      unknownItems.push(item);
      grouped.set('unknown', unknownItems);
    } else {
      const classification = classifyStatus(status, rules);
      const categoryItems = grouped.get(classification.category) || [];
      categoryItems.push(item);
      grouped.set(classification.category, categoryItems);
    }
  }

  return grouped;
}

/**
 * Filter items that haven't been updated in N days.
 *
 * @param items - Array of monday.com items
 * @param stalenessDays - Number of days without updates to consider stale
 * @returns Stale items
 */
export function filterStaleItems(
  items: any[],
  stalenessDays: number
): any[] {
  const now = new Date();
  const staleThreshold = new Date(now.getTime() - stalenessDays * 24 * 60 * 60 * 1000);

  return items.filter(item => {
    // Check updated_at field
    if (item.updated_at) {
      const updatedAt = new Date(item.updated_at);
      return updatedAt < staleThreshold;
    }

    // If no updated_at, check created_at
    if (item.created_at) {
      const createdAt = new Date(item.created_at);
      return createdAt < staleThreshold;
    }

    // No date info, assume not stale
    return false;
  });
}

/**
 * Sort items by deadline (ascending - earliest first).
 *
 * @param items - Array of monday.com items
 * @param mapping - Board column mapping
 * @param timezone - Timezone for date parsing
 * @returns Sorted items
 */
export function sortItemsByDeadline(
  items: any[],
  mapping: BoardColumnMapping,
  timezone: string
): any[] {
  return [...items].sort((a, b) => {
    const aDeadlineCol = getSemanticValue(a, 'deadline', mapping);
    const bDeadlineCol = getSemanticValue(b, 'deadline', mapping);

    const aDeadline = aDeadlineCol?.value ? parseDeadline(aDeadlineCol.value, timezone) : null;
    const bDeadline = bDeadlineCol?.value ? parseDeadline(bDeadlineCol.value, timezone) : null;

    // Items without deadlines go to the end
    if (!aDeadline && !bDeadline) return 0;
    if (!aDeadline) return 1;
    if (!bDeadline) return -1;

    return aDeadline.getTime() - bDeadline.getTime();
  });
}

/**
 * Sort items by days overdue (descending - most overdue first).
 *
 * @param items - Array of monday.com items
 * @param mapping - Board column mapping
 * @param rules - Business rules configuration
 * @param asOfDate - Date to check against (default: today)
 * @returns Sorted items
 */
export function sortItemsByDaysOverdue(
  items: any[],
  mapping: BoardColumnMapping,
  rules: BusinessRulesConfig,
  asOfDate?: Date
): any[] {
  return [...items].sort((a, b) => {
    const aDeadlineCol = getSemanticValue(a, 'deadline', mapping);
    const bDeadlineCol = getSemanticValue(b, 'deadline', mapping);

    const aDeadline = aDeadlineCol?.value ? parseDeadline(aDeadlineCol.value, rules.timezone) : null;
    const bDeadline = bDeadlineCol?.value ? parseDeadline(bDeadlineCol.value, rules.timezone) : null;

    if (!aDeadline && !bDeadline) return 0;
    if (!aDeadline) return 1;
    if (!bDeadline) return -1;

    const now = asOfDate || new Date();
    const aDaysOverdue = Math.floor((now.getTime() - aDeadline.getTime()) / (1000 * 60 * 60 * 24));
    const bDaysOverdue = Math.floor((now.getTime() - bDeadline.getTime()) / (1000 * 60 * 60 * 24));

    // Descending order (most overdue first)
    return bDaysOverdue - aDaysOverdue;
  });
}
