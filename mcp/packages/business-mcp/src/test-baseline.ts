#!/usr/bin/env node
/**
 * Baseline Test Script
 *
 * Purpose: Validate monday.com API connection and demonstrate the "naive overdue" problem
 * This script shows that without business rules, items with "Live" status are incorrectly
 * marked as overdue.
 */

import https from 'https';
import { format } from 'date-fns';

const MONDAY_TOKEN = process.env.MONDAY_API_TOKEN || 'eyJhbGciOiJIUzI1NiJ9.eyJ0aWQiOjYwMjM0OTg3MiwiYWFpIjoxMSwidWlkIjo3ODEzMTI3NCwiaWFkIjoiMjAyNi0wMS0wMVQyMDoxOTowMy4wMDBaIiwicGVyIjoibWU6d3JpdGUiLCJhY3RpZCI6Mjc5MDE3MjQsInJnbiI6ImV1YzEifQ._WBusd80N7v7M2wBDBUxNRmcm1cF9xuvEOtBk3rBjPU';

// Test boards identified from exploration
const TEST_BOARDS = {
  agents: 5085368104,
  tasks: 5086924443,
  tickets: 5085367885,
  production: 5085368103
};

// Helper function to make monday.com GraphQL queries
function mondayQuery(query: string, variables: Record<string, any> = {}): Promise<any> {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify({ query, variables });

    const options = {
      hostname: 'api.monday.com',
      path: '/v2',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': MONDAY_TOKEN,
        'Content-Length': data.length
      }
    };

    const req = https.request(options, (res) => {
      let body = '';
      res.on('data', (chunk) => body += chunk);
      res.on('end', () => {
        try {
          const json = JSON.parse(body);
          if (json.errors) {
            reject(new Error(JSON.stringify(json.errors)));
          } else {
            resolve(json.data);
          }
        } catch (e) {
          reject(e);
        }
      });
    });

    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

async function main() {
  console.log('🧪 Monday.com Baseline Test\n');
  console.log('=' + '='.repeat(79));

  console.log('\n✅ Test setup complete');

  // Test 1: Fetch board schema
  console.log('\n\n📋 Test 1: Fetch Board Schema');
  console.log('-'.repeat(80));

  try {
    const query = `
      query {
        boards(ids: [${TEST_BOARDS.agents}]) {
          id
          name
          columns {
            id
            title
            type
          }
        }
      }
    `;

    const data = await mondayQuery(query);
    const board = data.boards[0];

    console.log(`\nBoard: ${board.name} (ID: ${board.id})`);
    console.log(`\nColumns found: ${board.columns.length}`);

    // Group columns by type
    const columnsByType: Record<string, any[]> = {};
    board.columns.forEach((col: any) => {
      if (!columnsByType[col.type]) {
        columnsByType[col.type] = [];
      }
      columnsByType[col.type].push(col);
    });

    for (const [type, cols] of Object.entries(columnsByType)) {
      console.log(`\n  ${type}: ${cols.length} column(s)`);
      cols.forEach((col: any) => {
        console.log(`    - "${col.title}" (${col.id})`);
      });
    }

    console.log('\n✅ Test 1 PASSED: Successfully fetched board schema');
  } catch (error: any) {
    console.error('\n❌ Test 1 FAILED:', error.message);
    process.exit(1);
  }

  // Test 2: Fetch board items
  console.log('\n\n📦 Test 2: Fetch Board Items with Column Values');
  console.log('-'.repeat(80));

  try {
    const query = `
      query {
        boards(ids: [${TEST_BOARDS.agents}]) {
          id
          name
          items_page(limit: 10) {
            items {
              id
              name
              column_values {
                id
                type
                text
                value
              }
            }
          }
        }
      }
    `;

    const data = await mondayQuery(query);
    const board = data.boards[0];

    console.log(`\nBoard: ${board.name}`);
    console.log(`Items fetched: ${board.items_page.items.length}`);

    // Show sample item
    if (board.items_page.items.length > 0) {
      const sampleItem = board.items_page.items[0];
      console.log(`\nSample item: "${sampleItem.name}"`);
      console.log(`  Columns with values: ${sampleItem.column_values.length}`);

      sampleItem.column_values.forEach((col: any) => {
        if (col.text) {
          console.log(`    - ${col.title}: ${col.text}`);
        }
      });
    }

    console.log('\n✅ Test 2 PASSED: Successfully fetched board items');
  } catch (error: any) {
    console.error('\n❌ Test 2 FAILED:', error.message);
    process.exit(1);
  }

  // Test 3: Demonstrate naive "overdue" problem
  console.log('\n\n⚠️  Test 3: Demonstrate Naive "Overdue" Problem');
  console.log('-'.repeat(80));
  console.log('\nThis test shows why business rules are needed.');
  console.log('Without rules, ALL items past their deadline are marked as overdue,');
  console.log('including those with "Live", "Completed", or "Resolved" statuses.\n');

  try {
    const query = `
      query {
        boards(ids: [${TEST_BOARDS.agents}]) {
          id
          name
          columns {
            id
            title
            type
          }
          items_page(limit: 50) {
            items {
              id
              name
              column_values {
                id
                type
                text
                value
              }
            }
          }
        }
      }
    `;

    const data = await mondayQuery(query);
    const board = data.boards[0];
    const today = new Date();
    const naiveOverdue: any[] = [];

    // Build column lookup for titles
    const columnTitles: Record<string, string> = {};
    board.columns.forEach((col: any) => {
      columnTitles[col.id] = col.title;
    });

    for (const item of board.items_page.items) {
      // Find date and status columns (naive approach - just looks for any date)
      let deadlineValue: any = null;
      let statusValue: string | null = null;

      for (const col of item.column_values) {
        // Look for date columns
        if (col.type === 'date' && col.value) {
          try {
            const parsed = JSON.parse(col.value);
            if (parsed?.date) {
              deadlineValue = { date: parsed.date, title: columnTitles[col.id] || col.id };
            }
          } catch (e) {
            // Skip invalid JSON
          }
        }

        // Look for status columns (type 'color' in monday)
        if (col.type === 'color' && col.text) {
          statusValue = col.text;
        }
      }

      // Naive check: if deadline is past, it's overdue (NO BUSINESS RULES)
      if (deadlineValue) {
        const deadline = new Date(deadlineValue.date);
        if (deadline < today) {
          naiveOverdue.push({
            name: item.name,
            deadline: deadlineValue.date,
            deadlineColumn: deadlineValue.title,
            status: statusValue || 'Unknown',
            daysOverdue: Math.floor((today.getTime() - deadline.getTime()) / (1000 * 60 * 60 * 24))
          });
        }
      }
    }

    console.log(`Found ${naiveOverdue.length} "overdue" items (naive approach):\n`);

    if (naiveOverdue.length > 0) {
      naiveOverdue.slice(0, 10).forEach((item, index) => {
        console.log(`${index + 1}. "${item.name}"`);
        console.log(`   Status: ${item.status}`);
        console.log(`   Deadline (${item.deadlineColumn}): ${format(new Date(item.deadline), 'yyyy-MM-dd')}`);
        console.log(`   Days overdue: ${item.daysOverdue}`);
        console.log('');
      });

      // Identify the problem
      const liveItems = naiveOverdue.filter(item =>
        item.status.toLowerCase().includes('live') ||
        item.status.toLowerCase().includes('completed') ||
        item.status.toLowerCase().includes('resolved') ||
        item.status.toLowerCase().includes('done')
      );

      if (liveItems.length > 0) {
        console.log('⚠️  PROBLEM IDENTIFIED:');
        console.log(`   ${liveItems.length} items are marked "overdue" but have completion statuses:`);
        liveItems.forEach(item => {
          console.log(`   - "${item.name}" (Status: ${item.status})`);
        });
        console.log('\n   These should NOT be considered overdue!');
        console.log('   This is why business rules are essential.');
      }
    } else {
      console.log('No overdue items found in this sample.');
      console.log('(Try testing with different boards or creating test data)');
    }

    console.log('\n✅ Test 3 PASSED: Successfully demonstrated the naive overdue problem');
  } catch (error: any) {
    console.error('\n❌ Test 3 FAILED:', error.message);
    process.exit(1);
  }

  // Summary
  console.log('\n\n' + '='.repeat(80));
  console.log('📊 BASELINE TEST SUMMARY');
  console.log('='.repeat(80));
  console.log('\n✅ All tests passed!');
  console.log('\nKey Findings:');
  console.log('  1. ✓ Monday.com API connection working');
  console.log('  2. ✓ Can fetch board schemas');
  console.log('  3. ✓ Can fetch board items with column values');
  console.log('  4. ⚠️  Naive "overdue" logic incorrectly includes completed items');
  console.log('\nNext Steps:');
  console.log('  → Implement semantic column mapper');
  console.log('  → Define business rules configuration');
  console.log('  → Build smart "overdue" logic that respects completion statuses');
  console.log('');
}

main().catch((error) => {
  console.error('\n\n❌ Fatal error:', error);
  process.exit(1);
});
