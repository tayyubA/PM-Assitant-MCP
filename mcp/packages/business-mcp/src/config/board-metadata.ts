/**
 * Board Metadata Configuration
 *
 * Human-readable descriptions of each board to help Claude understand
 * which boards to query for different types of questions.
 *
 * This metadata is combined with live board schemas from monday.com
 * to give Claude both context (what the board is for) and structure
 * (what columns it has).
 */

export interface BoardMetadata {
  /** Board ID from monday.com */
  id: number;

  /** Board name (for reference, actual name comes from API) */
  name: string;

  /** What is this board used for? */
  purpose: string;

  /** What kind of items does this board contain? */
  typical_content: string[];

  /** Which team primarily uses this board? */
  team: string;

  /** Keywords that indicate this board should be queried */
  query_keywords: string[];

  /** Example questions that should use this board */
  example_queries: string[];
}

/**
 * Metadata for all boards in the CRM workspace
 */
export const BOARD_METADATA: BoardMetadata[] = [
  {
    id: 5085368104,
    name: 'Agents Master Board',
    purpose: 'Track AI agent development projects and LLM integrations',
    typical_content: [
      'AI agent projects',
      'Research agents',
      'Browser automation agents',
      'LLM integrations',
      'Custom AI solutions',
      'Agent prototypes',
      'ML/AI deliverables'
    ],
    team: 'Engineering team, AI specialists',
    query_keywords: [
      'agent',
      'AI',
      'LLM',
      'automation',
      'research agent',
      'browser automation',
      'machine learning',
      'ML',
      'artificial intelligence',
      'chatbot',
      'conversational AI'
    ],
    example_queries: [
      'What AI agent projects are overdue?',
      'Show me all browser automation work',
      'Any delayed LLM integrations?',
      'What research agents are we building?'
    ]
  },
  {
    id: 5086486610,
    name: 'Customer Solutions Board',
    purpose: 'Track customer support tickets, client requests, and issues',
    typical_content: [
      'Bug reports',
      'Feature requests',
      'Support tickets',
      'Client issues',
      'Customer complaints',
      'User feedback',
      'Client questions'
    ],
    team: 'Support team, account managers, customer success',
    query_keywords: [
      'customer',
      'client',
      'support',
      'ticket',
      'issue',
      'bug',
      'problem',
      'complaint',
      'request',
      'feedback',
      'user',
      'help'
    ],
    example_queries: [
      'What customer issues are overdue?',
      'Show me open support tickets',
      'Any urgent client requests?',
      'What bug reports are pending?'
    ]
  },
  {
    id: 5085368103,
    name: 'Production Master Board',
    purpose: 'Track production deployments, infrastructure, and operations',
    typical_content: [
      'Production deployments',
      'Infrastructure tasks',
      'Server management',
      'DevOps work',
      'System operations',
      'Production incidents',
      'Environment setup'
    ],
    team: 'DevOps team, infrastructure engineers, operations',
    query_keywords: [
      'production',
      'deployment',
      'infrastructure',
      'server',
      'DevOps',
      'operations',
      'deploy',
      'release',
      'environment',
      'ops',
      'incident'
    ],
    example_queries: [
      'What deployments are overdue?',
      'Show me pending production work',
      'Any infrastructure tasks delayed?',
      'What releases are scheduled?'
    ]
  },
  {
    id: 5088107401,
    name: 'TEAM',
    purpose: 'Track internal team tasks, administrative work, and HR processes',
    typical_content: [
      'Team meetings',
      'Admin tasks',
      'HR processes',
      'Internal operations',
      'Team management',
      'Non-client work',
      'Internal logistics'
    ],
    team: 'All team members, HR, management',
    query_keywords: [
      'team',
      'internal',
      'admin',
      'HR',
      'meeting',
      'management',
      'administrative',
      'logistics',
      'non-client',
      'internal task'
    ],
    example_queries: [
      'What team tasks are overdue?',
      'Show me internal admin work',
      'Any pending HR processes?',
      'What team meetings are scheduled?'
    ]
  }
];

/**
 * Get metadata for a specific board by ID
 */
export function getBoardMetadata(boardId: number): BoardMetadata | undefined {
  return BOARD_METADATA.find(board => board.id === boardId);
}

/**
 * Get all board IDs that have metadata configured
 */
export function getAllConfiguredBoardIds(): number[] {
  return BOARD_METADATA.map(board => board.id);
}
