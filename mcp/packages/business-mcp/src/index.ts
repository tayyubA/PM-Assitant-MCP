#!/usr/bin/env node
/**
 * Business MCP Server
 *
 * Provides business-aware monday.com tools with ALL agent-toolkit tools exposed.
 *
 * Key Features:
 * - Semantic column mapping (automatically finds status, deadline, owner columns)
 * - Business rules (Live/Completed items are NOT overdue)
 * - Timezone-aware date handling (Europe/Madrid)
 * - Full access to 41 monday.com agent-toolkit tools
 * - 4 custom business-aware tools for leadership queries
 *
 * Custom Business Tools:
 * - list_available_boards: Discover boards with metadata and schemas (CALL THIS FIRST!)
 * - get_overdue_projects: Find truly overdue items (excludes Live/Completed)
 * - get_workload_summary: Analyze workload distribution across team
 * - get_board_activity_health: Find stale items that may be stuck
 *
 * Plus ALL agent-toolkit tools for full monday.com functionality
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { ApiClient } from '@mondaydotcomorg/api';
import { allGraphqlApiTools } from '@mondaydotcomorg/agent-toolkit/core';
import { zodToJsonSchema } from 'zod-to-json-schema';
import { z } from 'zod';

// Import custom business tools
import {
  getOverdueProjects,
  getOverdueProjectsToolDescriptor,
  GetOverdueProjectsInput
} from './tools/get-overdue-projects.js';
import {
  getWorkloadSummary,
  getWorkloadSummaryToolDescriptor,
  GetWorkloadSummaryInput
} from './tools/get-workload-summary.js';
import {
  getBoardActivityHealth,
  getBoardActivityHealthToolDescriptor,
  GetBoardActivityHealthInput
} from './tools/get-board-activity-health.js';
import {
  listAvailableBoards,
  listAvailableBoardsToolDescriptor,
  ListAvailableBoardsInput
} from './tools/list-available-boards.js';

// Get monday.com API token from environment
const MONDAY_API_TOKEN = process.env.MONDAY_API_TOKEN;

if (!MONDAY_API_TOKEN) {
  console.error('Error: MONDAY_API_TOKEN environment variable is required');
  process.exit(1);
}

/**
 * Create and configure the MCP server
 */
const server = new Server(
  {
    name: 'business-mcp',
    version: '0.1.0',
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

/**
 * Initialize monday.com API client for agent-toolkit tools
 */
const apiClient = new ApiClient({
  token: MONDAY_API_TOKEN,
  apiVersion: '2025-01'
});

/**
 * Instantiate all agent-toolkit tools
 */
const agentToolkitInstances = allGraphqlApiTools.map((ToolClass: any) =>
  new ToolClass(apiClient, MONDAY_API_TOKEN)
);

/**
 * Custom business tool descriptors
 */
const customBusinessTools = [
  listAvailableBoardsToolDescriptor,
  getOverdueProjectsToolDescriptor,
  getWorkloadSummaryToolDescriptor,
  getBoardActivityHealthToolDescriptor
];

/**
 * Convert agent-toolkit tool instances to MCP tool descriptors
 * Agent-toolkit tools return Zod schemas, but MCP expects JSON Schema format
 */
const agentToolkitDescriptors = agentToolkitInstances.map((toolInstance: any) => {
  const zodSchema = toolInstance.getInputSchema();

  // Convert Zod schema to JSON Schema for MCP compatibility
  let jsonSchema: any;
  if (zodSchema) {
    const zodObject: any = z.object(zodSchema);
    jsonSchema = zodToJsonSchema(zodObject, {
      target: 'jsonSchema7',
      $refStrategy: 'none'
    });
  } else {
    jsonSchema = { type: 'object', properties: {} };
  }

  return {
    name: toolInstance.name,
    description: toolInstance.getDescription(),
    inputSchema: jsonSchema
  };
});

/**
 * All available tools (custom business tools + agent-toolkit tools)
 */
const allTools = [...customBusinessTools, ...agentToolkitDescriptors];

/**
 * Handle list_tools request
 */
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: allTools.map(tool => ({
      name: tool.name,
      description: tool.description,
      inputSchema: tool.inputSchema
    }))
  };
});

/**
 * Handle call_tool request
 */
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    let result: any;

    // First check custom business tools
    switch (name) {
      case 'list_available_boards': {
        const input = args as ListAvailableBoardsInput;
        result = await listAvailableBoards(input, MONDAY_API_TOKEN);
        break;
      }

      case 'get_overdue_projects': {
        const input = args as GetOverdueProjectsInput;
        result = await getOverdueProjects(input, MONDAY_API_TOKEN);
        break;
      }

      case 'get_workload_summary': {
        const input = args as GetWorkloadSummaryInput;
        result = await getWorkloadSummary(input, MONDAY_API_TOKEN);
        break;
      }

      case 'get_board_activity_health': {
        const input = args as GetBoardActivityHealthInput;
        result = await getBoardActivityHealth(input, MONDAY_API_TOKEN);
        break;
      }

      default: {
        // Check agent-toolkit tools
        const toolInstance = agentToolkitInstances.find((t: any) => t.name === name);
        if (toolInstance) {
          result = await toolInstance.execute(args);
        } else {
          throw new Error(`Unknown tool: ${name}`);
        }
      }
    }

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(result, null, 2)
        }
      ]
    };
  } catch (error: any) {
    return {
      content: [
        {
          type: 'text',
          text: `Error: ${error.message}`
        }
      ],
      isError: true
    };
  }
});

/**
 * Start the server
 */
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);

  // Log startup info to stderr (stdout is reserved for MCP protocol)
  console.error('Business MCP Server started');
  console.error('');
  console.error(`Total tools available: ${allTools.length}`);
  console.error(`  - Custom business tools: ${customBusinessTools.length}`);
  console.error(`  - Agent-toolkit tools: ${agentToolkitInstances.length}`);
  console.error('');
  console.error('Custom Business Tools:');
  for (const tool of customBusinessTools) {
    console.error(`  - ${tool.name}: ${tool.description.split('\n')[0]}`);
  }
  console.error('');
  console.error('Note: All agent-toolkit tools are available for full monday.com functionality');
}

main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
