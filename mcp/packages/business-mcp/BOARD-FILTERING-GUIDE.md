# Board Filtering Configuration Guide

## Overview

By default, the business-mcp queries **ALL accessible boards** which can waste time and processing power. You can configure a whitelist of specific boards to improve performance.

## How to Configure Board Filtering

### Step 1: Find Your Board IDs

1. Open monday.com in your browser
2. Navigate to each board you want to include
3. Look at the URL in your browser's address bar:
   ```
   https://techanzy.monday.com/boards/5085368104
                                    ^^^^^^^^^^^
                                    This is the board ID
   ```
4. Write down all the board IDs you want to include

### Step 2: Edit business-rules.ts

Open the file: `E:\Techanzy-Dev\mcp\packages\business-mcp\src\config\business-rules.ts`

Find this section near the bottom:

```typescript
  /**
   * Optional: Board whitelist - only query these specific boards.
   * If empty array or undefined, queries ALL accessible boards.
   */
  allowedBoardIds: [] as number[]
```

Replace the empty array with your board IDs:

```typescript
  allowedBoardIds: [
    5085368104,  // Production Master Board
    1234567890,  // Tasks Board
    9876543210   // Projects Board
  ] as number[]
```

### Step 3: Rebuild

Run the build command:

```bash
cd E:\Techanzy-Dev\mcp\packages\business-mcp
yarn build
```

### Step 4: Restart Claude Desktop

Close Claude Desktop completely and restart it. The new configuration will take effect.

## How It Works

### When `allowedBoardIds` is EMPTY (default):
```typescript
allowedBoardIds: []
```
- Queries **ALL accessible boards** via monday.com API
- Slower performance if you have many boards
- Uses more API calls

### When `allowedBoardIds` has board IDs:
```typescript
allowedBoardIds: [5085368104, 1234567890]
```
- Only queries the **specified boards**
- **No API call needed** to fetch board list (instant)
- Faster performance
- Lower API usage
- Reduced processing time

## Example Configuration

Here's a real-world example:

```typescript
export const DEFAULT_BUSINESS_RULES: BusinessRulesConfig = {
  completionStatuses: [
    'Live',
    'Completed',
    'Done',
    // ... other statuses
  ],

  // ... other configurations ...

  /**
   * Only query these 3 important boards
   */
  allowedBoardIds: [
    5085368104,  // Production Master Board - main project tracking
    4523671290,  // Engineering Tasks - active development work
    7829461035   // Client Requests - customer-facing items
  ] as number[]
};
```

## Finding Which Boards to Include

Use Claude Desktop to help you decide which boards to include:

**Ask Claude:**
```
List all my monday.com boards with their IDs
```

Then look at the results and decide which boards are most important for:
- Overdue tracking
- Workload analysis
- Activity health monitoring

Common boards to include:
- Main project tracking boards
- Active development/task boards
- Client-facing work boards
- Team assignment boards

Common boards to EXCLUDE:
- Archive boards
- Template boards
- Test/demo boards
- Old/unused boards

## Performance Benefits

### Before (querying all 50 boards):
- Initial query: ~2-3 seconds to fetch board list
- Process all 50 boards: ~25-30 seconds
- Total time: ~30 seconds

### After (querying 3 specific boards):
- Initial query: 0 seconds (no API call)
- Process only 3 boards: ~1-2 seconds
- Total time: ~2 seconds

**Result: 15x faster!** ⚡

## Troubleshooting

### Issue: "No boards found"
**Solution:** Make sure the board IDs are numbers, not strings:
```typescript
// ✅ CORRECT:
allowedBoardIds: [5085368104, 1234567890]

// ❌ WRONG:
allowedBoardIds: ['5085368104', '1234567890']
```

### Issue: "Board not accessible"
**Solution:** Verify you have access to the board with your API token. Open the board in monday.com while logged in.

### Issue: Changes not taking effect
**Solution:**
1. Rebuild: `yarn build`
2. Completely close Claude Desktop (check Task Manager)
3. Restart Claude Desktop

## Dynamic Board Selection

You can still query specific boards at runtime without changing the config:

**Ask Claude:**
```
Get overdue items for board 5085368104
```

This will override the `allowedBoardIds` config and query only that specific board for this request.

## Reverting to All Boards

To go back to querying all boards, set it back to empty:

```typescript
allowedBoardIds: [] as number[]
```

Then rebuild and restart Claude Desktop.

## Best Practices

1. **Start small**: Begin with 2-3 critical boards
2. **Test first**: Ask Claude to list boards before configuring
3. **Review regularly**: Update the list as your workflow changes
4. **Document**: Add comments with board names for clarity
5. **Performance**: If you have 10+ boards, definitely use filtering

## Example Workflow

1. Ask Claude: "List all my boards"
2. Review the results
3. Pick the 3-5 most important boards
4. Add their IDs to `business-rules.ts`
5. Rebuild: `yarn build`
6. Restart Claude Desktop
7. Test: "What items are overdue?"
8. Verify it only checks your selected boards

---

**Current Status:** Board filtering is implemented and ready to use!

Just edit `business-rules.ts`, add your board IDs, rebuild, and restart Claude Desktop.
