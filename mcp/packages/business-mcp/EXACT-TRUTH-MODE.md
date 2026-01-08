# Exact Truth Mode - Monday.com Data Transparency

## What Changed

The business-mcp now includes **ALL column values** from monday.com in the output, giving you the exact truth of what's on your boards.

## The Problem Before

**You saw:** "21 Degrees - 1 Project: Status: Done, Live, Accepted"

**You wondered:** "Wait, does this item have 3 statuses? How is that possible?"

## The Solution: `all_columns` Field

Every item now includes an `all_columns` object that shows **every single column** exactly as it appears in monday.com.

### Example Output

**Before (limited info):**
```json
{
  "id": "123456",
  "name": "21 Degrees - 1 Project",
  "status": "Live",
  "deadline": "2025-12-16",
  "owner": { "name": "John Doe" }
}
```

**After (exact truth):**
```json
{
  "id": "123456",
  "name": "21 Degrees - 1 Project",
  "status": "Live",
  "deadline": "2025-12-16",
  "owner": { "name": "John Doe" },
  "all_columns": {
    "Delivery Status": "Live",
    "Internal Status": "Done",
    "Client Acceptance": "Accepted",
    "Deadline": "2025-12-16",
    "Owner": "John Doe",
    "Priority": "High",
    "Client": "21 Degrees",
    "Project Type": "Research Agent",
    "Last Updated": "Dec 16, 2025",
    "Notes": "SMB Energy Research Agent delivered successfully"
  }
}
```

Now you can see:
- ✅ **Delivery Status**: Live
- ✅ **Internal Status**: Done
- ✅ **Client Acceptance**: Accepted
- ✅ All 3 are **separate columns**, not concatenated values

## How It Works

### Business Logic Uses Semantic Mapping

The `status` field (used for business rules) comes from the **semantically mapped** "Delivery Status" column:

```typescript
// Semantic mapping finds the most relevant status column
const mapping = {
  delivery_status: 'status',      // Maps to "Delivery Status"
  deadline: 'date4',               // Maps to "Deadline"
  owner: 'person'                  // Maps to "Owner"
}

// Business rule: Is "Live" a completion status?
if (completionStatuses.includes(item.status)) {
  // YES - "Live" means item is NOT overdue
  excludeFromOverdue(item);
}
```

### Display Shows Exact Truth

The `all_columns` field shows **every column** with its exact title and value:

```typescript
{
  "Delivery Status": "Live",       // ← This is the semantically mapped status
  "Internal Status": "Done",       // ← This is a separate status column
  "Client Acceptance": "Accepted", // ← This is another separate status column
  "Sprint Status": "Completed",    // ← Maybe there's even a 4th one!
  // ... every other column
}
```

## Why Multiple Status Columns?

This is **normal** in monday.com! Teams often have:

1. **Delivery Status**: External status (Live, In Progress, Completed)
2. **Internal Status**: Team workflow (In Dev, Testing, Done)
3. **Client Status**: Client-facing (Accepted, Pending Review, Rejected)
4. **Sprint Status**: Agile workflow (To Do, In Sprint, Done)

Each serves a different purpose, and they can all have different values at the same time.

## What "Status" Field Means

The **status** field in the output is specifically the **semantically mapped delivery status column**:

- Used for business logic (overdue calculation)
- Chosen by keyword matching ("delivery", "status", "stage")
- Weighted by relevance (highest score wins)

**For "21 Degrees - 1 Project":**
- `status`: "Live" ← Used for business logic
- `all_columns["Delivery Status"]`: "Live" ← Same value
- `all_columns["Internal Status"]`: "Done" ← Different column
- `all_columns["Client Acceptance"]`: "Accepted" ← Different column

## Benefits of Exact Truth Mode

### 1. Full Transparency
You see **exactly** what's in monday.com - no guessing, no interpretation

### 2. Debug Semantic Mapping
Compare the mapped `status` field with `all_columns` to verify the mapper chose correctly

### 3. Access All Data
Need to see a column that wasn't semantically mapped? It's in `all_columns`

### 4. Audit Trail
Every column value is preserved exactly as monday.com stores it

### 5. Custom Analysis
Claude can analyze any column combination you need, not just the mapped ones

## Using All Columns in Claude

**Ask Claude:**
```
Show me items where Internal Status is "Done" but Client Acceptance is still "Pending"
```

Claude can now analyze `all_columns` to find these mismatches.

**Ask Claude:**
```
For the overdue items, show me the Notes column
```

Claude can extract any column from `all_columns`, even if it's not part of the main output.

## Column Value Parsing

The system automatically parses different monday.com column types:

| Column Type | What You See |
|-------------|--------------|
| Status (color) | Label text (e.g., "Live", "Done") |
| Date | ISO date (e.g., "2025-12-16") |
| People | Names comma-separated (e.g., "John Doe, Jane Smith") |
| Text | Plain text |
| Numbers | Numeric values |
| Dropdown | Selected option |
| Timeline | Start and end dates |

## Example Use Cases

### 1. Check Status Consistency
```
Are there items where Delivery Status is "Live" but Internal Status is not "Done"?
```

### 2. Track Multi-Stage Workflows
```
Show me items in Testing (Internal Status) that are marked as In Progress (Delivery Status)
```

### 3. Find Data Quality Issues
```
Find items with a deadline but no owner assigned
```

### 4. Custom Reporting
```
Group overdue items by Project Type and Client
```

## Technical Details

### Output Structure

Every overdue item includes:

```typescript
{
  // Summary fields (for quick reference)
  id: string,
  name: string,
  board_name: string,
  status: string,        // ← Semantically mapped delivery status
  deadline: string,
  owner: { id, name },
  days_overdue: number,

  // EXACT TRUTH
  all_columns: {
    [columnTitle: string]: string | null
  }
}
```

### Board Schema Awareness

The system knows each board's schema:

```typescript
{
  boardId: 5085368104,
  columns: [
    { id: "status", title: "Delivery Status", type: "color" },
    { id: "status7", title: "Internal Status", type: "color" },
    { id: "status2", title: "Client Acceptance", type: "color" },
    { id: "date4", title: "Deadline", type: "date" },
    { id: "person", title: "Owner", type: "people" }
  ]
}
```

### No Data Loss

**Every column** on the board is included in `all_columns`, even:
- Empty columns (shown as `null`)
- Unmapped columns
- Custom columns
- Hidden columns

## Migration Impact

### Existing Queries
Your existing Claude queries will work **exactly the same**:

```
"What items are overdue?"
```

Still returns the same business-logic results.

### New Capabilities
You can now ask more detailed questions:

```
"What items are overdue? Show me all their column values."
```

Claude will include the `all_columns` data in its response.

## Performance

**No performance impact** - the column data is already fetched from monday.com API. We're just including it all in the output instead of filtering it.

## Privacy Note

`all_columns` includes **ALL columns** from the board. If you have sensitive columns (like internal notes, budget, etc.), they will be visible in the output.

To exclude sensitive columns, you would need to add a filter (we can implement this if needed).

## Current Status

✅ **Implemented** in `get_overdue_projects` tool
⏳ **Coming soon** to `get_workload_summary` and `get_board_activity_health`

## Testing

After restarting Claude Desktop, try:

**Query:**
```
What items are overdue? For each one, show me all the status columns.
```

**Expected:**
Claude will list items and extract all status-related columns from `all_columns`, showing you the exact truth of each item's status across different tracking dimensions.

---

**Result:** You now have **100% transparency** into your monday.com data. No more guessing what "Status: Done, Live, Accepted" means - you see each column separately, exactly as it appears in monday.com.
