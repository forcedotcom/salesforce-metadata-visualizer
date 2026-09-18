import type { SlashCommand } from '../slashCommands';

export const SLASH_COMMANDS: SlashCommand[] = [
  // Skills
  {
    name: 'autoplan',
    description: 'Auto-review pipeline — reads the full CEO, design, eng, and DX reviews.',
    category: 'skills',
  },
  {
    name: 'simplify',
    description: 'Review changed code for reuse, quality, and efficiency.',
    category: 'skills',
  },
  {
    name: 'debug',
    description: 'Debug your current session by reading the session debug log.',
    category: 'skills',
  },
  {
    name: 'investigate',
    description: 'Systematic debugging with root cause investigation.',
    category: 'skills',
  },
  { name: 'review', description: 'Pre-landing PR review and diff analysis.', category: 'skills' },
  {
    name: 'design-review',
    description: "Designer's eye QA for visual inconsistency and spacing issues.",
    category: 'skills',
  },
  {
    name: 'qa',
    description: 'Systematically QA test a web application and fix bugs found.',
    category: 'skills',
  },
  {
    name: 'browse',
    description: 'Fast headless browser for QA testing and site dogfooding.',
    category: 'skills',
  },
  {
    name: 'ship',
    description: 'Ship workflow: detect + merge base branch, run tests, review diff.',
    category: 'skills',
  },
  {
    name: 'health',
    description: 'Code quality dashboard with type checking and test suites.',
    category: 'skills',
  },
  {
    name: 'sf-apex',
    description: 'Generates and reviews Salesforce Apex code.',
    category: 'skills',
  },
  {
    name: 'sf-lwc',
    description: 'Lightning Web Component development with SLDS styling.',
    category: 'skills',
  },
  { name: 'sf-flow', description: 'Creates and validates Salesforce Flows.', category: 'skills' },
  {
    name: 'sf-deploy',
    description: 'Salesforce DevOps automation using sf CLI v2.',
    category: 'skills',
  },
  {
    name: 'sf-data',
    description: 'Salesforce data operations and SOQL queries.',
    category: 'skills',
  },
  {
    name: 'sf-diagram',
    description: 'Salesforce architecture diagrams using Mermaid.',
    category: 'skills',
  },
  {
    name: 'sf-testing',
    description: 'Apex test execution and coverage analysis.',
    category: 'skills',
  },
  {
    name: 'sf-permissions',
    description: 'Permission Set analysis and access auditing.',
    category: 'skills',
  },

  // Subagents
  {
    name: 'code-reviewer',
    description: 'Reviews code for style, correctness, and security issues.',
    category: 'subagents',
  },
  {
    name: 'test-writer',
    description: 'Generates unit and integration tests for your code.',
    category: 'subagents',
  },
  {
    name: 'doc-writer',
    description: 'Produces documentation from code and inline comments.',
    category: 'subagents',
  },

  // Commands
  {
    name: 'ai-exchange-profile',
    description: 'Switch MCP adaptor to use specified AI Exchange profile.',
    category: 'commands',
  },
  {
    name: 'mcp-auth',
    description: 'Run the MCP adaptor authentication command to set up keyring access.',
    category: 'commands',
  },
  {
    name: 'mcp-device-auth',
    description: 'Run the MCP adaptor device authentication command.',
    category: 'commands',
  },
  {
    name: 'checkpoint',
    description: 'Save and resume working state checkpoints.',
    category: 'commands',
  },
  {
    name: 'learn',
    description: 'Manage project learnings. Review, search, prune, and export.',
    category: 'commands',
  },
];
