/**
 * Date Utilities
 *
 * Handles date parsing, timezone conversion, and date comparisons for business logic.
 * All dates use the configured timezone (default: Europe/Madrid).
 */

import { zonedTimeToUtc, utcToZonedTime, format as formatTz } from 'date-fns-tz';
import { differenceInDays, parseISO, startOfDay, endOfDay } from 'date-fns';
import { DEFAULT_BUSINESS_RULES } from '../config/business-rules.js';
import { BusinessRulesConfig } from '../config/types.js';

/**
 * Parse a monday.com date column value to a Date object.
 * Monday date columns store JSON: {"date": "2024-01-15", "time": "09:00:00"}
 *
 * @param columnValue - Raw column value from monday.com API
 * @param timezone - Timezone for interpretation (default: from business rules)
 * @returns Date object or null if invalid
 */
export function parseDeadline(
  columnValue: string | null | undefined,
  timezone: string = DEFAULT_BUSINESS_RULES.timezone
): Date | null {
  if (!columnValue) {
    return null;
  }

  try {
    const parsed = JSON.parse(columnValue);

    if (!parsed?.date) {
      return null;
    }

    // monday.com stores dates as "YYYY-MM-DD"
    const dateStr = parsed.date;

    // If time is provided, use it; otherwise assume end of day
    const timeStr = parsed.time || '23:59:59';

    // Combine date and time
    const datetimeStr = `${dateStr}T${timeStr}`;

    // Parse in the specified timezone
    const zonedDate = zonedTimeToUtc(datetimeStr, timezone);

    return zonedDate;
  } catch (e) {
    // Invalid JSON or date format
    return null;
  }
}

/**
 * Get the current date/time in the specified timezone.
 *
 * @param timezone - Timezone (default: from business rules)
 * @returns Date object representing "now" in the specified timezone
 */
export function getTodayInTimezone(
  timezone: string = DEFAULT_BUSINESS_RULES.timezone
): Date {
  const now = new Date();
  return utcToZonedTime(now, timezone);
}

/**
 * Get the start of today in the specified timezone.
 *
 * @param timezone - Timezone (default: from business rules)
 * @returns Date object representing start of today (00:00:00)
 */
export function getStartOfTodayInTimezone(
  timezone: string = DEFAULT_BUSINESS_RULES.timezone
): Date {
  const today = getTodayInTimezone(timezone);
  return startOfDay(today);
}

/**
 * Calculate the number of days between two dates.
 * Positive result means date2 is after date1.
 *
 * @param date1 - First date
 * @param date2 - Second date
 * @returns Number of days difference (can be negative)
 */
export function getDaysDifference(date1: Date, date2: Date): number {
  return differenceInDays(date2, date1);
}

/**
 * Calculate days overdue for a deadline.
 * Returns positive number if overdue, negative if deadline is in future.
 *
 * @param deadline - Deadline date
 * @param asOfDate - Date to check against (default: today)
 * @param timezone - Timezone for calculations
 * @returns Days overdue (positive) or days until due (negative)
 */
export function getDaysOverdue(
  deadline: Date,
  asOfDate?: Date,
  timezone: string = DEFAULT_BUSINESS_RULES.timezone
): number {
  const compareDate = asOfDate || getTodayInTimezone(timezone);
  return differenceInDays(compareDate, deadline);
}

/**
 * Check if a deadline has passed (is in the past).
 *
 * @param deadline - Deadline date
 * @param asOfDate - Date to check against (default: today)
 * @param timezone - Timezone for calculations
 * @returns true if deadline has passed
 */
export function isDeadlinePast(
  deadline: Date,
  asOfDate?: Date,
  timezone: string = DEFAULT_BUSINESS_RULES.timezone
): boolean {
  return getDaysOverdue(deadline, asOfDate, timezone) > 0;
}

/**
 * Check if an item is overdue based on business rules.
 * Considers grace period and status exclusions.
 *
 * @param deadline - Deadline date
 * @param status - Current item status
 * @param rules - Business rules configuration
 * @param asOfDate - Date to check against (default: today)
 * @returns true if item is overdue per business rules
 */
export function isOverdue(
  deadline: Date,
  status: string,
  rules: BusinessRulesConfig = DEFAULT_BUSINESS_RULES,
  asOfDate?: Date
): boolean {
  // Check if status excludes from overdue
  const normalizedStatus = status.trim();
  const shouldExclude = rules.completionStatuses.some(
    s => s.toLowerCase() === normalizedStatus.toLowerCase()
  ) || rules.inactiveStatuses.some(
    s => s.toLowerCase() === normalizedStatus.toLowerCase()
  );

  if (shouldExclude) {
    return false;
  }

  // Calculate days overdue
  const daysOverdue = getDaysOverdue(deadline, asOfDate, rules.timezone);

  // Apply grace period
  return daysOverdue > rules.gracePeriodDays;
}

/**
 * Format a date for display in the specified timezone.
 *
 * @param date - Date to format
 * @param formatStr - Format string (date-fns format)
 * @param timezone - Timezone for display
 * @returns Formatted date string
 */
export function formatDateInTimezone(
  date: Date,
  formatStr: string = 'yyyy-MM-dd HH:mm:ss',
  timezone: string = DEFAULT_BUSINESS_RULES.timezone
): string {
  const zonedDate = utcToZonedTime(date, timezone);
  return formatTz(zonedDate, formatStr, { timeZone: timezone });
}

/**
 * Parse an ISO date string to a Date object.
 *
 * @param isoString - ISO 8601 date string
 * @returns Date object or null if invalid
 */
export function parseISODate(isoString: string): Date | null {
  try {
    return parseISO(isoString);
  } catch (e) {
    return null;
  }
}

/**
 * Check if a date is within a specified range.
 *
 * @param date - Date to check
 * @param startDate - Start of range (inclusive)
 * @param endDate - End of range (inclusive)
 * @returns true if date is within range
 */
export function isDateInRange(
  date: Date,
  startDate: Date,
  endDate: Date
): boolean {
  return date >= startDate && date <= endDate;
}

/**
 * Get date range for common time periods.
 *
 * @param period - Time period ('this_week', 'next_week', 'this_month', 'next_month')
 * @param timezone - Timezone for calculations
 * @returns Object with startDate and endDate
 */
export function getDateRangeForPeriod(
  period: 'this_week' | 'next_week' | 'this_month' | 'next_month',
  timezone: string = DEFAULT_BUSINESS_RULES.timezone
): { startDate: Date; endDate: Date } {
  const today = getTodayInTimezone(timezone);
  const dayOfWeek = today.getDay(); // 0 = Sunday, 6 = Saturday

  let startDate: Date;
  let endDate: Date;

  switch (period) {
    case 'this_week': {
      // Monday to Sunday
      const daysToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
      startDate = new Date(today);
      startDate.setDate(today.getDate() + daysToMonday);
      startDate = startOfDay(startDate);

      endDate = new Date(startDate);
      endDate.setDate(startDate.getDate() + 6);
      endDate = endOfDay(endDate);
      break;
    }

    case 'next_week': {
      // Next Monday to Sunday
      const daysToMonday = dayOfWeek === 0 ? 1 : 8 - dayOfWeek;
      startDate = new Date(today);
      startDate.setDate(today.getDate() + daysToMonday);
      startDate = startOfDay(startDate);

      endDate = new Date(startDate);
      endDate.setDate(startDate.getDate() + 6);
      endDate = endOfDay(endDate);
      break;
    }

    case 'this_month': {
      startDate = new Date(today.getFullYear(), today.getMonth(), 1);
      startDate = startOfDay(startDate);

      endDate = new Date(today.getFullYear(), today.getMonth() + 1, 0);
      endDate = endOfDay(endDate);
      break;
    }

    case 'next_month': {
      startDate = new Date(today.getFullYear(), today.getMonth() + 1, 1);
      startDate = startOfDay(startDate);

      endDate = new Date(today.getFullYear(), today.getMonth() + 2, 0);
      endDate = endOfDay(endDate);
      break;
    }

    default:
      // Fallback to this week
      const daysToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
      startDate = new Date(today);
      startDate.setDate(today.getDate() + daysToMonday);
      startDate = startOfDay(startDate);

      endDate = new Date(startDate);
      endDate.setDate(startDate.getDate() + 6);
      endDate = endOfDay(endDate);
  }

  return { startDate, endDate };
}
