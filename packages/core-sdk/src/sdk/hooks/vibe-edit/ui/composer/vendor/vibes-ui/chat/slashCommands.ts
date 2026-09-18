export type SlashCommandCategory = 'modes' | 'skills' | 'commands' | 'subagents';

export interface SlashCommand {
  name: string;
  description: string;
  category: SlashCommandCategory;
}

// Catalog surfaces Modes + Skills + Commands. The 'subagents' category stays
// in the type union and the SlashCommandMenu section config so it can be
// re-enabled (or new sections added) without a component change.
export const SLASH_COMMAND_CATEGORIES: { key: SlashCommandCategory; label: string }[] = [
  { key: 'modes', label: 'Modes' },
  { key: 'skills', label: 'SKILLS' },
  { key: 'commands', label: 'COMMANDS' },
];

/** Max rows shown per collapsible section before a "Show N more" toggle appears. */
export const SECTION_COLLAPSED_COUNT = 3;
