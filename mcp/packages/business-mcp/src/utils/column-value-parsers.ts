/**
 * Column Value Parsers
 *
 * Parse different monday.com column types into usable values.
 * monday.com stores most column values as JSON strings.
 */

import { parseDeadline } from './date-utils.js';
import { parseStatus as parseStatusInternal } from './status-utils.js';

// Re-export parseStatus from status-utils for convenience
export { parseStatus } from './status-utils.js';

/**
 * Represents a person from a monday.com people column
 */
export interface PersonValue {
  id: string;
  name: string;
  email?: string;
}

/**
 * Parse a people/multiple_person column value.
 * Format: {"personsAndTeams": [{"id": 123, "kind": "person"}]}
 *
 * @param columnValue - Raw column value from monday.com API
 * @returns Array of person objects
 */
export function parsePeople(columnValue: string | null | undefined): PersonValue[] {
  if (!columnValue) {
    return [];
  }

  try {
    const parsed = JSON.parse(columnValue);

    if (!parsed?.personsAndTeams) {
      return [];
    }

    return parsed.personsAndTeams
      .filter((item: any) => item.kind === 'person')
      .map((item: any) => ({
        id: String(item.id),
        name: item.name || 'Unknown',
        email: item.email
      }));
  } catch (e) {
    return [];
  }
}

/**
 * Parse a text column value.
 * Text columns can be plain strings or JSON strings.
 *
 * @param columnValue - Raw column value from monday.com API
 * @returns Text value or null
 */
export function parseText(columnValue: string | null | undefined): string | null {
  if (!columnValue) {
    return null;
  }

  // monday.com sometimes wraps text in JSON
  try {
    const parsed = JSON.parse(columnValue);
    if (typeof parsed === 'string') {
      return parsed;
    }
    // If it's an object, return null (not a text value)
    return null;
  } catch (e) {
    // Not JSON, just return as-is
    return columnValue;
  }
}

/**
 * Parse a number column value.
 *
 * @param columnValue - Raw column value from monday.com API
 * @returns Number value or null
 */
export function parseNumber(columnValue: string | null | undefined): number | null {
  if (!columnValue) {
    return null;
  }

  try {
    // monday.com numbers might be JSON strings
    const parsed = JSON.parse(columnValue);
    const num = Number(parsed);
    return isNaN(num) ? null : num;
  } catch (e) {
    // Not JSON, try direct conversion
    const num = Number(columnValue);
    return isNaN(num) ? null : num;
  }
}

/**
 * Parse a dropdown column value.
 * Format: {"ids": [1, 2], "labels": ["Option 1", "Option 2"]}
 *
 * @param columnValue - Raw column value from monday.com API
 * @returns Array of selected labels
 */
export function parseDropdown(columnValue: string | null | undefined): string[] {
  if (!columnValue) {
    return [];
  }

  try {
    const parsed = JSON.parse(columnValue);

    if (parsed?.labels) {
      return Array.isArray(parsed.labels) ? parsed.labels : [parsed.labels];
    }

    return [];
  } catch (e) {
    return [];
  }
}

/**
 * Parse a link column value.
 * Format: {"url": "https://...", "text": "Link text"}
 *
 * @param columnValue - Raw column value from monday.com API
 * @returns Object with url and text, or null
 */
export function parseLink(
  columnValue: string | null | undefined
): { url: string; text: string } | null {
  if (!columnValue) {
    return null;
  }

  try {
    const parsed = JSON.parse(columnValue);

    if (parsed?.url) {
      return {
        url: parsed.url,
        text: parsed.text || parsed.url
      };
    }

    return null;
  } catch (e) {
    return null;
  }
}

/**
 * Parse a timeline column value.
 * Format: {"from": "2024-01-01", "to": "2024-01-31"}
 *
 * @param columnValue - Raw column value from monday.com API
 * @returns Object with start and end dates, or null
 */
export function parseTimeline(
  columnValue: string | null | undefined
): { startDate: Date; endDate: Date } | null {
  if (!columnValue) {
    return null;
  }

  try {
    const parsed = JSON.parse(columnValue);

    if (parsed?.from && parsed?.to) {
      const startDate = new Date(parsed.from);
      const endDate = new Date(parsed.to);

      if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
        return null;
      }

      return { startDate, endDate };
    }

    return null;
  } catch (e) {
    return null;
  }
}

/**
 * Generic column value parser that routes to specific parsers based on type.
 *
 * @param columnValue - Raw column value from monday.com API
 * @param columnType - monday.com column type
 * @returns Parsed value or null
 */
export function parseColumnValue(
  columnValue: string | null | undefined,
  columnType: string
): any {
  if (!columnValue) {
    return null;
  }

  switch (columnType) {
    case 'color':
      return parseStatusInternal(columnValue);

    case 'date':
      return parseDeadline(columnValue);

    case 'people':
    case 'multiple_person':
      return parsePeople(columnValue);

    case 'text':
    case 'long_text':
      return parseText(columnValue);

    case 'numbers':
      return parseNumber(columnValue);

    case 'dropdown':
      return parseDropdown(columnValue);

    case 'link':
      return parseLink(columnValue);

    case 'timeline':
      return parseTimeline(columnValue);

    default:
      // Unknown type, return raw value
      return columnValue;
  }
}

/**
 * Get the text representation of a column value (for display).
 * This extracts the 'text' field that monday.com provides for most columns.
 *
 * @param columnValueObject - Column value object from GraphQL (has 'text' field)
 * @returns Text representation or empty string
 */
export function getColumnValueText(columnValueObject: any): string {
  return columnValueObject?.text || '';
}

/**
 * Extract all column values from an item as a map.
 *
 * @param item - monday.com item with column_values array
 * @returns Map of column ID to parsed value
 */
export function extractColumnValues(item: any): Map<string, any> {
  const values = new Map<string, any>();

  if (!item.column_values || !Array.isArray(item.column_values)) {
    return values;
  }

  for (const col of item.column_values) {
    if (col.value) {
      const parsed = parseColumnValue(col.value, col.type);
      values.set(col.id, parsed);
    }
  }

  return values;
}
