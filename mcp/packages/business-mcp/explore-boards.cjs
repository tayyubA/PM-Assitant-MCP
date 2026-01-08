#!/usr/bin/env node

/**
 * Quick script to explore monday.com boards and their column schemas
 * This helps us understand actual column names and values for planning
 */

const https = require('https');

const MONDAY_TOKEN = 'eyJhbGciOiJIUzI1NiJ9.eyJ0aWQiOjYwMjM0OTg3MiwiYWFpIjoxMSwidWlkIjo3ODEzMTI3NCwiaWFkIjoiMjAyNi0wMS0wMVQyMDoxOTowMy4wMDBaIiwicGVyIjoibWU6d3JpdGUiLCJhY3RpZCI6Mjc5MDE3MjQsInJnbiI6ImV1YzEifQ._WBusd80N7v7M2wBDBUxNRmcm1cF9xuvEOtBk3rBjPU';

function mondayQuery(query, variables = {}) {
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

async function exploreBoardsAndSchemas() {
  console.log('🔍 Exploring monday.com boards...\n');

  // Get all boards
  const boardsQuery = `
    query {
      boards(limit: 50) {
        id
        name
        state
        board_kind
        workspace {
          id
          name
        }
        columns {
          id
          title
          type
          settings_str
        }
        groups {
          id
          title
        }
      }
    }
  `;

  try {
    const data = await mondayQuery(boardsQuery);
    const boards = data.boards;

    console.log(`Found ${boards.length} boards\n`);
    console.log('='.repeat(80));

    for (const board of boards) {
      console.log(`\n📋 Board: ${board.name} (ID: ${board.id})`);
      console.log(`   State: ${board.state}, Kind: ${board.board_kind}`);
      console.log(`   Workspace: ${board.workspace?.name || 'N/A'}`);

      console.log('\n   Columns:');

      // Group columns by type
      const columnsByType = {};
      for (const col of board.columns) {
        if (!columnsByType[col.type]) {
          columnsByType[col.type] = [];
        }
        columnsByType[col.type].push(col);
      }

      // Display columns grouped by type
      for (const [type, cols] of Object.entries(columnsByType)) {
        console.log(`\n   ${type.toUpperCase()} columns:`);
        for (const col of cols) {
          console.log(`      - "${col.title}" (${col.id})`);

          // Parse settings for status columns to show available values
          if (col.type === 'color' && col.settings_str) {
            try {
              const settings = JSON.parse(col.settings_str);
              if (settings.labels) {
                const labels = Object.values(settings.labels).map(l => l.name || l).join(', ');
                console.log(`        Status values: ${labels}`);
              }
            } catch (e) {
              // Skip if settings can't be parsed
            }
          }
        }
      }

      console.log('\n   Groups:');
      for (const group of board.groups) {
        console.log(`      - "${group.title}" (${group.id})`);
      }

      console.log('\n' + '-'.repeat(80));
    }

    // Summary by column type across all boards
    console.log('\n\n📊 SUMMARY: Column Types Across All Boards');
    console.log('='.repeat(80));

    const allColumnTypes = {};
    const columnTitlesByType = {};

    for (const board of boards) {
      for (const col of board.columns) {
        if (!allColumnTypes[col.type]) {
          allColumnTypes[col.type] = 0;
          columnTitlesByType[col.type] = new Set();
        }
        allColumnTypes[col.type]++;
        columnTitlesByType[col.type].add(col.title.toLowerCase());
      }
    }

    for (const [type, count] of Object.entries(allColumnTypes).sort((a, b) => b[1] - a[1])) {
      console.log(`\n${type}: ${count} columns`);
      const titles = Array.from(columnTitlesByType[type]).sort();
      console.log(`   Common names: ${titles.slice(0, 10).join(', ')}${titles.length > 10 ? '...' : ''}`);
    }

    console.log('\n\n✅ Exploration complete!');

  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

exploreBoardsAndSchemas();
