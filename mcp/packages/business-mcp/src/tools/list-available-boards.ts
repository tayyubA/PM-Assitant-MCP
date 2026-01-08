/**
 * List Available Boards Tool
 *
 * This tool helps Claude understand which boards are available and what
 * columns each board has. Claude uses this information to intelligently
 * select which boards to query based on the PM's question.
 *
 * WORKFLOW:
 * 1. PM asks a question (e.g., "What customer issues are overdue?")
 * 2. Claude calls list_available_boards to see what boards exist
 * 3. Claude sees board metadata + actual column schemas
 * 4. Claude decides which board(s) to query
 * 5. Claude calls get_overdue_projects with specific boardIds
 *
 * This approach is:
 * - Accurate: Board schemas come from live API
 * - Fast: Only queries allowed boards, not all boards
 * - Smart: Claude can match PM questions to board content
 */

import { DEFAULT_BUSINESS_RULES } from '../config/business-rules.js';
import { BusinessRulesConfig } from '../config/types.js';
import { BOARD_METADATA, BoardMetadata, getBoardMetadata } from '../config/board-metadata.js';
import { fetchBoardSchema } from './common/monday-helpers.js';

export interface ListAvailableBoardsInput {
  /** Optional: include column details in the response. Default: true */
  includeColumns?: boolean;

  /** Optional: include example queries for each board. Default: false */
  includeExamples?: boolean;
}

export interface AvailableBoardColumn {
  /** Column ID from monday.com */
  id: string;

  /** Column title/name */
  title: string;

  /** Column type (color, date, people, text, etc.) */
  type: string;
}

export interface AvailableBoard {
  /** Board ID */
  id: number;

  /** Actual board name from monday.com API */
  name: string;

  /** Human-readable description of what this board is for */
  purpose: string;

  /** What kind of items this board typically contains */
  typical_content: string[];

  /** Which team uses this board */
  team: string;

  /** Keywords that indicate this board should be queried */
  query_keywords: string[];

  /** Example questions that should use this board (optional) */
  example_queries?: string[];

  /** Actual columns on this board from monday.com API (optional) */
  columns?: AvailableBoardColumn[];
}

export interface ListAvailableBoardsOutput {
  /** Total number of available boards */
  total_boards: number;

  /** List of available boards with metadata and schemas */
  boards: AvailableBoard[];

  /** Helpful usage information */
  usage_tip: string;
}

/**
 * List all available boards with their metadata and schemas
 */
export async function listAvailableBoards(
  input: ListAvailableBoardsInput,
  token: string,
  rules: BusinessRulesConfig = DEFAULT_BUSINESS_RULES
): Promise<ListAvailableBoardsOutput> {
  const includeColumns = input.includeColumns !== false; // default true
  const includeExamples = input.includeExamples === true; // default false

  // Get allowed board IDs from business rules
  const allowedBoardIds = rules.allowedBoardIds || [];

  if (allowedBoardIds.length === 0) {
    throw new Error('No boards configured in allowedBoardIds. Please configure board whitelist in business-rules.ts');
  }

  const boards: AvailableBoard[] = [];

  // Fetch metadata and schema for each board
  for (const boardId of allowedBoardIds) {
    // Get human-readable metadata
    const metadata = getBoardMetadata(boardId);

    if (!metadata) {
      console.warn(`Warning: No metadata found for board ${boardId}. Skipping.`);
      continue;
    }

    // Fetch actual board schema from monday.com API
    let boardSchema: any;
    let columns: AvailableBoardColumn[] | undefined;

    if (includeColumns) {
      try {
        boardSchema = await fetchBoardSchema(boardId, token);
        columns = boardSchema.columns.map((col: any) => ({
          id: col.id,
          title: col.title,
          type: col.type
        }));
      } catch (error) {
        console.error(`Error fetching schema for board ${boardId}:`, error);
        // Continue without columns if fetch fails
      }
    }

    boards.push({
      id: metadata.id,
      name: metadata.name,
      purpose: metadata.purpose,
      typical_content: metadata.typical_content,
      team: metadata.team,
      query_keywords: metadata.query_keywords,
      example_queries: includeExamples ? metadata.example_queries : undefined,
      columns
    });
  }

  return {
    total_boards: boards.length,
    boards,
    usage_tip: `Use the board IDs above when calling other tools like get_overdue_projects. Match the PM's question keywords to query_keywords to select the right board.`
  };
}

/**
 * Tool descriptor for MCP
 */
export const listAvailableBoardsToolDescriptor = {
  name: 'list_available_boards',
  description: `List all available monday.com boards with their metadata and column schemas.

**WHEN TO USE THIS TOOL:**
Call this tool FIRST before querying specific boards. It helps you understand:
- What boards are available
- What each board is used for
- What columns each board has
- Which board to query based on the PM's question

**WORKFLOW:**
1. PM asks: "What customer issues are overdue?"
2. You call: list_available_boards()
3. You see: Customer Solutions Board has purpose "Track customer support tickets"
4. You call: get_overdue_projects({ boardIds: [5086486610] })

**INTELLIGENT BOARD SELECTION:**
Match the PM's question to board metadata:
- Keywords: Compare PM's words to query_keywords
- Purpose: Understand what each board tracks
- Columns: Check if the board has the data you need
- Content: Verify the board contains relevant items

**BENEFITS:**
✅ Always accurate - board schemas come from live API
✅ Fast - only queries configured boards, not all boards
✅ Smart - helps you pick the right board for each question

**TIP:** Call this once at the start of a conversation and cache the results mentally. Only call again if you need fresh schema information.`,
  inputSchema: {
    type: 'object',
    properties: {
      includeColumns: {
        type: 'boolean',
        description: 'Include column details in the response (default: true). Set to false for faster response if you only need board metadata.',
        default: true
      },
      includeExamples: {
        type: 'boolean',
        description: 'Include example queries for each board (default: false). Useful for understanding when to use each board.',
        default: false
      }
    }
  }
};
