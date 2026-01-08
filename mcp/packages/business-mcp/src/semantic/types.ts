/**
 * Semantic Types
 *
 * Defines semantic field types and column mapping interfaces.
 * These types represent the business meanings of columns regardless of their
 * actual names in monday.com boards.
 */

/**
 * Semantic fields that we map columns to across all boards.
 * These represent the business concepts we care about.
 */
export type SemanticField =
  | 'delivery_status'  // Current status of the item (In Progress, Live, Completed, etc.)
  | 'deadline'         // Target completion date
  | 'owner'            // Person responsible for the item
  | 'priority'         // Priority level (High, Medium, Low, etc.)
  | 'client'           // Client or customer associated with the item
  | 'team'             // Team responsible for the item
  | 'creation_date';   // When the item was created

/**
 * Maps semantic fields to their actual monday.com column IDs for a specific board.
 * Example: { 'delivery_status': 'status', 'deadline': 'date4', 'owner': 'person' }
 */
export type BoardColumnMapping = Partial<Record<SemanticField, string>>;

/**
 * monday.com column types we care about for semantic mapping
 */
export type MondayColumnType =
  | 'color'           // Status columns
  | 'date'            // Date columns
  | 'people'          // Single person columns
  | 'multiple_person' // Multiple people columns
  | 'text'            // Text columns
  | 'dropdown';       // Dropdown columns

/**
 * Represents a monday.com column from the board schema
 */
export interface MondayColumn {
  id: string;
  title: string;
  type: MondayColumnType;
}

/**
 * Configuration for disambiguating columns when multiple candidates exist.
 * Keywords are scored by partial match against column titles (case-insensitive).
 */
export interface DisambiguationRule {
  field: SemanticField;

  /** Expected column type(s) for this semantic field */
  types: MondayColumnType[];

  /** Keywords to match against column titles, in order of preference */
  keywords: string[];

  /** Optional weights for keywords (if not provided, all have equal weight) */
  weights?: number[];
}

/**
 * Result of attempting to map a semantic field to a column
 */
export interface MappingResult {
  field: SemanticField;

  /** The matched column ID, or null if no match found */
  columnId: string | null;

  /** The matched column title, or null if no match found */
  columnTitle: string | null;

  /** Confidence score (0-1) for the mapping */
  confidence: number;

  /** All candidate columns considered */
  candidates: Array<{
    columnId: string;
    columnTitle: string;
    score: number;
  }>;
}

/**
 * Complete mapping result for a board
 */
export interface BoardMappingResult {
  boardId: number;
  boardName: string;
  mappings: Record<SemanticField, MappingResult>;
  timestamp: Date;
}

/**
 * Cache entry for a board's column mapping
 */
export interface CachedBoardMapping {
  boardId: number;
  mapping: BoardColumnMapping;
  timestamp: Date;
  /** TTL in milliseconds (default: 1 hour) */
  ttl: number;
}

/**
 * Default disambiguation rules for semantic fields.
 * These encode our knowledge about how columns are typically named.
 */
export const DEFAULT_DISAMBIGUATION_RULES: DisambiguationRule[] = [
  {
    field: 'delivery_status',
    types: ['color'],
    keywords: ['status', 'stage', 'phase', 'progress', 'state', 'delivery'],
    weights: [10, 8, 8, 6, 6, 10]
  },
  {
    field: 'deadline',
    types: ['date'],
    keywords: ['deadline', 'due', 'end date', 'target', 'completion', 'finish'],
    weights: [10, 9, 9, 7, 8, 6]
  },
  {
    field: 'owner',
    types: ['people', 'multiple_person'],
    keywords: ['owner', 'assignee', 'assigned', 'person', 'employee', 'responsible'],
    weights: [10, 9, 9, 6, 7, 8]
  },
  {
    field: 'priority',
    types: ['color', 'dropdown'],
    keywords: ['priority', 'urgent', 'importance', 'impact'],
    weights: [10, 8, 7, 8]
  },
  {
    field: 'client',
    types: ['text', 'dropdown', 'people'],
    keywords: ['client', 'customer', 'account', 'company'],
    weights: [10, 9, 7, 6]
  },
  {
    field: 'team',
    types: ['text', 'dropdown', 'multiple_person'],
    keywords: ['team', 'group', 'department', 'squad'],
    weights: [10, 7, 6, 8]
  },
  {
    field: 'creation_date',
    types: ['date'],
    keywords: ['creation', 'created', 'start', 'opened'],
    weights: [10, 9, 6, 7]
  }
];
