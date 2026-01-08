/**
 * Semantic Column Mapper
 *
 * Automatically maps custom column names to semantic meanings across different boards.
 * Uses type-first resolution followed by keyword scoring for disambiguation.
 */

import {
  SemanticField,
  BoardColumnMapping,
  MondayColumn,
  MondayColumnType,
  DisambiguationRule,
  MappingResult,
  BoardMappingResult,
  CachedBoardMapping,
  DEFAULT_DISAMBIGUATION_RULES
} from './types.js';

export interface SemanticColumnMapperConfig {
  /** Custom disambiguation rules (overrides defaults) */
  disambiguationRules?: DisambiguationRule[];

  /** Cache TTL in milliseconds (default: 1 hour) */
  cacheTtl?: number;

  /** Minimum confidence score to accept a mapping (0-1, default: 0.3) */
  minConfidence?: number;
}

/**
 * SemanticColumnMapper resolves custom column names to semantic meanings.
 *
 * Strategy:
 * 1. Type-first filtering: Only consider columns matching expected type(s)
 * 2. Keyword scoring: Score candidates by matching keywords in their titles
 * 3. Caching: Cache results per board to avoid repeated queries
 */
export class SemanticColumnMapper {
  private cache: Map<number, CachedBoardMapping> = new Map();
  private disambiguationRules: DisambiguationRule[];
  private cacheTtl: number;
  private minConfidence: number;

  constructor(config: SemanticColumnMapperConfig = {}) {
    this.disambiguationRules = config.disambiguationRules || DEFAULT_DISAMBIGUATION_RULES;
    this.cacheTtl = config.cacheTtl || 60 * 60 * 1000; // 1 hour default
    this.minConfidence = config.minConfidence || 0.3;
  }

  /**
   * Get semantic column mapping for a board.
   * Returns cached mapping if available and not expired.
   */
  public getBoardMapping(boardId: number, columns: MondayColumn[]): BoardColumnMapping {
    // Check cache
    const cached = this.cache.get(boardId);
    if (cached && Date.now() - cached.timestamp.getTime() < this.cacheTtl) {
      return cached.mapping;
    }

    // Generate new mapping
    const mapping: BoardColumnMapping = {};
    for (const rule of this.disambiguationRules) {
      const result = this.mapField(rule, columns);
      if (result.columnId && result.confidence >= this.minConfidence) {
        mapping[rule.field] = result.columnId;
      }
    }

    // Cache the result
    this.cacheBoardMapping(boardId, mapping);

    return mapping;
  }

  /**
   * Get detailed mapping result with confidence scores for debugging/validation.
   */
  public getBoardMappingDetailed(
    boardId: number,
    boardName: string,
    columns: MondayColumn[]
  ): BoardMappingResult {
    const mappings: Record<SemanticField, MappingResult> = {} as any;

    for (const rule of this.disambiguationRules) {
      const result = this.mapField(rule, columns);
      mappings[rule.field] = result;
    }

    return {
      boardId,
      boardName,
      mappings,
      timestamp: new Date()
    };
  }

  /**
   * Map a single semantic field to a column using disambiguation rules.
   */
  private mapField(rule: DisambiguationRule, columns: MondayColumn[]): MappingResult {
    // Stage 1: Type-first filtering
    const candidates = columns.filter(col =>
      rule.types.includes(col.type as MondayColumnType)
    );

    if (candidates.length === 0) {
      return {
        field: rule.field,
        columnId: null,
        columnTitle: null,
        confidence: 0,
        candidates: []
      };
    }

    // Stage 2: Keyword scoring
    const scoredCandidates = candidates.map(col => ({
      columnId: col.id,
      columnTitle: col.title,
      score: this.scoreColumn(col.title, rule.keywords, rule.weights)
    }));

    // Sort by score (descending)
    scoredCandidates.sort((a, b) => b.score - a.score);

    // Best match
    const best = scoredCandidates[0];

    return {
      field: rule.field,
      columnId: best.score > 0 ? best.columnId : null,
      columnTitle: best.score > 0 ? best.columnTitle : null,
      confidence: best.score,
      candidates: scoredCandidates
    };
  }

  /**
   * Score a column title against a list of keywords.
   * Returns a normalized score (0-1).
   *
   * Scoring strategy:
   * - Exact match (case-insensitive): full keyword weight
   * - Partial match (contains keyword): 0.5 * keyword weight
   * - No match: 0
   * - Normalize by total possible score
   */
  private scoreColumn(
    title: string,
    keywords: string[],
    weights?: number[]
  ): number {
    const normalizedTitle = title.toLowerCase();
    let totalScore = 0;
    let maxPossibleScore = 0;

    for (let i = 0; i < keywords.length; i++) {
      const keyword = keywords[i].toLowerCase();
      const weight = weights?.[i] || 1;

      maxPossibleScore += weight;

      if (normalizedTitle === keyword) {
        // Exact match
        totalScore += weight;
      } else if (normalizedTitle.includes(keyword)) {
        // Partial match
        totalScore += weight * 0.5;
      }
    }

    // Normalize to 0-1 range
    return maxPossibleScore > 0 ? totalScore / maxPossibleScore : 0;
  }

  /**
   * Cache a board's column mapping.
   */
  public cacheBoardMapping(boardId: number, mapping: BoardColumnMapping): void {
    this.cache.set(boardId, {
      boardId,
      mapping,
      timestamp: new Date(),
      ttl: this.cacheTtl
    });
  }

  /**
   * Clear cached mapping for a specific board or all boards.
   */
  public clearCache(boardId?: number): void {
    if (boardId !== undefined) {
      this.cache.delete(boardId);
    } else {
      this.cache.clear();
    }
  }

  /**
   * Get the column ID for a specific semantic field from a mapping.
   */
  public getColumnId(
    mapping: BoardColumnMapping,
    field: SemanticField
  ): string | null {
    return mapping[field] || null;
  }

  /**
   * Find a column by semantic field from a board's columns.
   * Convenience method that combines mapping and column lookup.
   */
  public findColumn(
    boardId: number,
    columns: MondayColumn[],
    field: SemanticField
  ): MondayColumn | null {
    const mapping = this.getBoardMapping(boardId, columns);
    const columnId = mapping[field];

    if (!columnId) {
      return null;
    }

    return columns.find(col => col.id === columnId) || null;
  }

  /**
   * Validate that a board has all required semantic fields mapped.
   * Returns missing fields.
   */
  public validateMapping(
    mapping: BoardColumnMapping,
    requiredFields: SemanticField[]
  ): SemanticField[] {
    const missing: SemanticField[] = [];

    for (const field of requiredFields) {
      if (!mapping[field]) {
        missing.push(field);
      }
    }

    return missing;
  }
}

/**
 * Default singleton instance for convenience.
 */
export const defaultMapper = new SemanticColumnMapper();
