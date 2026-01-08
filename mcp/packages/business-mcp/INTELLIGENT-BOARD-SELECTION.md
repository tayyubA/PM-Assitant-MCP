# Intelligent Board Selection - Architecture Guide

## Overview

The business-mcp now uses a **two-phase approach** for intelligent board selection:

1. **Discovery Phase**: Claude calls `list_available_boards` to understand what boards exist
2. **Query Phase**: Claude uses board metadata + schemas to select the right boards to query

This architecture combines:
- **Static metadata** (human-readable descriptions) from `board-metadata.ts`
- **Dynamic schemas** (actual current column structure) from monday.com API

## Why This Approach?

### Problem with Pure Static Descriptions
❌ Descriptions become outdated when boards change
❌ No way to verify if a board has the columns you need
❌ Guessing which board to query based on stale info

### Problem with Pure Dynamic Fetching
❌ No context about what each board is used for
❌ Column names alone don't tell you board purpose
❌ Can't distinguish "Customer Solutions" from "Internal Tasks" just by schema

### Solution: Static + Dynamic
✅ **Static metadata** = Human context (what is this board for?)
✅ **Dynamic schemas** = Technical truth (what columns does it have?)
✅ **Combined** = Smart decisions with accurate data

## Architecture Components

### 1. Board Metadata Configuration
**File**: `src/config/board-metadata.ts`

Contains human-readable descriptions for each board:
```typescript
{
  id: 5086486610,
  name: 'Customer Solutions Board',
  purpose: 'Track customer support tickets, client requests, and issues',
  typical_content: ['Bug reports', 'Feature requests', 'Support tickets'],
  team: 'Support team, account managers',
  query_keywords: ['customer', 'client', 'support', 'ticket', 'bug'],
  example_queries: ['What customer issues are overdue?']
}
```

**When to update**: When you add/remove boards or want to improve board descriptions

### 2. List Available Boards Tool
**File**: `src/tools/list-available-boards.ts`

Fetches board schemas from monday.com API and combines with metadata:

**Input**:
```typescript
{
  includeColumns: true,    // Include column details (default: true)
  includeExamples: false   // Include example queries (default: false)
}
```

**Output**:
```typescript
{
  total_boards: 4,
  boards: [
    {
      id: 5086486610,
      name: "Customer Solutions Board",
      purpose: "Track customer support tickets...",
      typical_content: ["Bug reports", "Feature requests"],
      team: "Support team",
      query_keywords: ["customer", "client", "support"],
      columns: [                              // ← Live from API
        { id: "status", title: "Status", type: "color" },
        { id: "status5", title: "Priority", type: "color" },
        { id: "date4", title: "Due Date", type: "date" }
      ]
    }
  ]
}
```

### 3. Workflow Integration

All query tools now reference the discovery workflow:

**Tools updated**:
- `get_overdue_projects` - Updated description to recommend calling `list_available_boards` first
- `get_workload_summary` - (Same)
- `get_board_activity_health` - (Same)

## How Claude Uses This

### Step-by-Step Example

**PM asks**: "What customer support issues are overdue?"

**Step 1**: Claude calls `list_available_boards()`
```json
{
  "includeColumns": true,
  "includeExamples": false
}
```

**Step 2**: Claude receives board information
```json
{
  "boards": [
    {
      "id": 5086486610,
      "name": "Customer Solutions Board",
      "purpose": "Track customer support tickets, client requests, and issues",
      "query_keywords": ["customer", "client", "support", "ticket"],
      "columns": [
        { "title": "Status", "type": "color" },
        { "title": "Priority", "type": "color" },
        { "title": "Due Date", "type": "date" }
      ]
    },
    {
      "id": 5085368104,
      "name": "Agents Master Board",
      "purpose": "Track AI agent development projects",
      "query_keywords": ["agent", "AI", "LLM"],
      "columns": [...]
    }
  ]
}
```

**Step 3**: Claude analyzes
- PM said "customer support issues"
- Customer Solutions Board has keywords: ["customer", "support", "ticket"]
- Customer Solutions Board has purpose: "Track customer support tickets"
- ✅ **Match!** Choose board 5086486610

**Step 4**: Claude calls query tool
```json
{
  "tool": "get_overdue_projects",
  "arguments": {
    "boardIds": [5086486610]
  }
}
```

**Step 5**: Results returned
Only queries Customer Solutions Board, not all 4 boards. **Faster and more accurate!**

## Matching Logic

Claude can match PM questions to boards using:

### 1. Keyword Matching
PM words → `query_keywords` field
- "customer" → Customer Solutions Board
- "deployment" → Production Master Board
- "AI agent" → Agents Master Board

### 2. Purpose Matching
Question intent → `purpose` field
- "support tickets" → "Track customer support tickets"
- "infrastructure work" → "Track production deployments, infrastructure"

### 3. Column Matching
Required data → `columns` field
- Needs "Priority" → Customer Solutions Board has it
- Needs "Deployment Date" → Production Master Board has it

### 4. Content Type Matching
Item type → `typical_content` field
- "bug reports" → Customer Solutions Board contains them
- "LLM integrations" → Agents Master Board contains them

## Performance Benefits

### Before (No Discovery)
```
PM: "What customer issues are overdue?"
Claude: *Queries all 4 boards* (8-10 seconds)
Result: Returns results from 1 board, wasted time on 3 others
```

### After (With Discovery)
```
PM: "What customer issues are overdue?"
Claude: list_available_boards() (1-2 seconds)
Claude: *Analyzes metadata*
Claude: get_overdue_projects({ boardIds: [5086486610] }) (2-3 seconds)
Result: Only queries relevant board (3-5 seconds total)
```

**Speedup**: ~40-50% faster for targeted queries

## When to Call list_available_boards

### Call Once Per Conversation
```
PM: "Hi, what's overdue?"
Claude: list_available_boards()  ← Cache results mentally
Claude: get_overdue_projects(...)

PM: "What about customer issues?"
Claude: get_overdue_projects({ boardIds: [5086486610] })  ← Reuse cached info

PM: "And agent projects?"
Claude: get_overdue_projects({ boardIds: [5085368104] })  ← Reuse cached info
```

### Call Again If Needed
- PM asks about a board you haven't seen yet
- PM mentions board changes ("I just added a Priority column")
- Debugging schema issues

## Maintaining Board Metadata

### When to Update board-metadata.ts

1. **Adding a new board**
   - Add board ID to `business-rules.ts` allowedBoardIds
   - Add metadata entry in `board-metadata.ts`
   - Rebuild: `yarn build`

2. **Improving descriptions**
   - Update `purpose`, `typical_content`, or `query_keywords`
   - Rebuild: `yarn build`

3. **Board name/columns changed**
   - No action needed! Live schema fetched from API automatically
   - Only update metadata if purpose changed

### Example: Adding a New Board

**Step 1**: Add to allowedBoardIds
```typescript
// src/config/business-rules.ts
allowedBoardIds: [
  5085368104,  // Agents Master Board
  5086486610,  // Customer Solutions Board
  5085368103,  // Production Master Board
  5088107401,  // TEAM
  1234567890   // ← New: Sales Board
]
```

**Step 2**: Add metadata
```typescript
// src/config/board-metadata.ts
{
  id: 1234567890,
  name: 'Sales Board',
  purpose: 'Track sales opportunities, deals, and pipeline',
  typical_content: [
    'Sales opportunities',
    'Deal tracking',
    'Customer prospects',
    'Sales pipeline'
  ],
  team: 'Sales team, account executives',
  query_keywords: [
    'sales',
    'deal',
    'opportunity',
    'pipeline',
    'prospect',
    'revenue'
  ],
  example_queries: [
    'What sales opportunities are overdue?',
    'Show me the sales pipeline',
    'Which deals are stuck?'
  ]
}
```

**Step 3**: Rebuild and restart
```bash
cd E:\Techanzy-Dev\mcp\packages\business-mcp
yarn build
```

Then restart Claude Desktop.

## Advanced: Column-Based Selection

Claude can also check if a board has specific columns needed for a query:

**PM**: "Show me overdue high-priority customer issues"

**Claude's analysis**:
1. Calls `list_available_boards()`
2. Sees Customer Solutions Board has columns: ["Status", "Priority", "Due Date"]
3. Confirms board has "Priority" column needed for query
4. Selects Customer Solutions Board
5. Queries for overdue items, can filter by Priority

**If Priority column didn't exist**:
Claude would see the column list and inform PM: "Customer Solutions Board doesn't track priority. Would you like to see all overdue customer issues instead?"

## Troubleshooting

### Issue: "No metadata found for board X"
**Solution**: Add board metadata to `board-metadata.ts`, rebuild

### Issue: Board columns shown are outdated
**Solution**: This shouldn't happen - columns are fetched live from API. If it does, check API token permissions.

### Issue: Claude queries wrong board
**Solution**: Improve board metadata - add more specific keywords or better purpose description

### Issue: list_available_boards is slow
**Solution**:
- Set `includeColumns: false` if you only need metadata
- Boards are fetched in sequence - with 4 boards should be ~2-3 seconds

## Future Enhancements

Possible improvements:
1. **Caching**: Cache board schemas for 1 hour to reduce API calls
2. **Parallel Fetching**: Fetch board schemas in parallel for speed
3. **Fuzzy Matching**: Score keyword matches to rank boards by relevance
4. **Learning**: Track which boards are queried for which questions, improve metadata

## Summary

**Key Points**:
- ✅ Static metadata provides context (what is this board for?)
- ✅ Dynamic schemas provide accuracy (what columns does it have?)
- ✅ Claude combines both for intelligent board selection
- ✅ Always call `list_available_boards` first in a conversation
- ✅ Reuse discovered board info for follow-up queries
- ✅ Update `board-metadata.ts` when adding boards or improving descriptions

**Result**: Faster, smarter, more accurate board queries with full transparency into board structure and purpose.
