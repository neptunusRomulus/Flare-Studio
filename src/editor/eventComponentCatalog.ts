/**
 * Every event component flare-engine c6772106 loads, in Studio language.
 * Labels are what the card says; the raw Flare key and the engine description
 * stay in the tooltip. Keep this list in step with EVENT_COMPONENT_KEYS.
 */

export const EVENT_COMPONENT_GROUPS = [
  'Story',
  'Requirements',
  'Rewards',
  'Travel',
  'Combat',
  'Presentation',
  'Flow',
  'Dungeon',
] as const;

export type EventComponentGroup = (typeof EVENT_COMPONENT_GROUPS)[number];

export type EventComponentKind = 'text' | 'toggle';

export type EventComponentList = 'status' | 'script' | 'book' | 'cutscene' | 'procgen';

export type EventComponentCatalogEntry = {
  key: string;
  /** Plain Studio label, used as the card title. */
  label: string;
  /** Engine meaning, shown as the card tooltip. */
  description: string;
  group: EventComponentGroup;
  kind?: EventComponentKind;
  /** Several of these components can be added to one step. */
  repeatable?: boolean;
  inputType?: 'text' | 'number';
  /** Example value shown inside an empty input. */
  placeholder?: string;
  /** Suggested values source; raw keys never appear in the UI. */
  list?: EventComponentList;
  synonyms?: string[];
};

export const EVENT_COMPONENT_CATALOG: EventComponentCatalogEntry[] = [
  // Story
  {
    key: 'set_status',
    label: 'Turns on statuses',
    description: 'Sets one or more campaign statuses. Separate names with commas.',
    group: 'Story',
    repeatable: true,
    placeholder: 'quest_started, door_open',
    list: 'status',
    synonyms: ['flag', 'quest', 'status', 'set'],
  },
  {
    key: 'unset_status',
    label: 'Turns off statuses',
    description: 'Clears one or more campaign statuses.',
    group: 'Story',
    repeatable: true,
    placeholder: 'quest_started, door_open',
    list: 'status',
    synonyms: ['flag', 'quest', 'status', 'clear', 'unset'],
  },
  {
    key: 'random_status',
    label: 'Picks a random status',
    description: 'Adds statuses to a random pool; roll, set or unset from it.',
    group: 'Story',
    repeatable: true,
    placeholder: 'append, status_a, status_b',
    synonyms: ['random', 'pool', 'roll', 'status'],
  },

  // Requirements
  {
    key: 'requires_status',
    label: 'Needs statuses',
    description: 'Runs only when every listed campaign status is set.',
    group: 'Requirements',
    repeatable: true,
    placeholder: 'quest_started, door_open',
    list: 'status',
    synonyms: ['condition', 'flag', 'status', 'require'],
  },
  {
    key: 'requires_not_status',
    label: 'Needs statuses off',
    description: 'Runs only when every listed campaign status is not set.',
    group: 'Requirements',
    repeatable: true,
    placeholder: 'door_open',
    list: 'status',
    synonyms: ['condition', 'flag', 'status', 'not', 'require'],
  },
  {
    key: 'requires_level',
    label: 'Needs player level',
    description: 'Runs only when the hero is at least this level.',
    group: 'Requirements',
    inputType: 'number',
    placeholder: '10',
    synonyms: ['level', 'minimum', 'require'],
  },
  {
    key: 'requires_not_level',
    label: 'Needs lower level',
    description: 'Runs only when the hero is below this level.',
    group: 'Requirements',
    inputType: 'number',
    placeholder: '20',
    synonyms: ['level', 'maximum', 'not', 'require'],
  },
  {
    key: 'requires_currency',
    label: 'Needs currency',
    description: 'Runs only when the hero has at least this much currency.',
    group: 'Requirements',
    inputType: 'number',
    placeholder: '500',
    synonyms: ['gold', 'money', 'require'],
  },
  {
    key: 'requires_not_currency',
    label: 'Needs less currency',
    description: 'Runs only when the hero has no more than this much currency.',
    group: 'Requirements',
    inputType: 'number',
    placeholder: '500',
    synonyms: ['gold', 'money', 'not', 'require'],
  },
  {
    key: 'requires_item',
    label: 'Needs items',
    description: 'Runs only when the hero has the items. Append :quantity for more than one.',
    group: 'Requirements',
    repeatable: true,
    placeholder: 'apple:2',
    synonyms: ['item', 'inventory', 'require'],
  },
  {
    key: 'requires_not_item',
    label: 'Needs items absent',
    description: 'Runs only when the hero does not have the items. Append :quantity optionally.',
    group: 'Requirements',
    repeatable: true,
    placeholder: 'key',
    synonyms: ['item', 'inventory', 'not', 'require'],
  },
  {
    key: 'requires_class',
    label: 'Needs a class',
    description: 'Runs only for this base class.',
    group: 'Requirements',
    placeholder: 'warrior',
    synonyms: ['class', 'require'],
  },
  {
    key: 'requires_not_class',
    label: 'Needs another class',
    description: 'Runs only for any base class except this one.',
    group: 'Requirements',
    placeholder: 'mage',
    synonyms: ['class', 'not', 'require'],
  },
  {
    key: 'requires_tile',
    label: 'Needs a tile',
    description: 'Layer, X, Y and tile ID that must match on the map.',
    group: 'Requirements',
    repeatable: true,
    placeholder: 'background, 10, 12, 45',
    synonyms: ['tile', 'map', 'require'],
  },
  {
    key: 'requires_not_tile',
    label: 'Needs a different tile',
    description: 'Layer, X, Y and tile ID that must not match on the map.',
    group: 'Requirements',
    repeatable: true,
    placeholder: 'background, 10, 12, 45',
    synonyms: ['tile', 'map', 'not', 'require'],
  },
  {
    key: 'chance_exec',
    label: 'Chance to run',
    description: 'Percentage chance (0 to 100) that the event executes when triggered.',
    group: 'Requirements',
    inputType: 'number',
    placeholder: '100',
    synonyms: ['chance', 'random', 'percent'],
  },

  // Rewards
  {
    key: 'reward_xp',
    label: 'Rewards XP',
    description: 'Gives the hero this much experience.',
    group: 'Rewards',
    inputType: 'number',
    placeholder: '100',
    synonyms: ['xp', 'experience', 'reward'],
  },
  {
    key: 'reward_currency',
    label: 'Rewards currency',
    description: 'Gives the hero this much currency.',
    group: 'Rewards',
    inputType: 'number',
    placeholder: '100',
    synonyms: ['gold', 'money', 'reward'],
  },
  {
    key: 'reward_item',
    label: 'Rewards items',
    description: 'Gives the hero items. Append :quantity for more than one.',
    group: 'Rewards',
    repeatable: true,
    placeholder: 'potion:2',
    synonyms: ['item', 'reward'],
  },
  {
    key: 'reward_loot',
    label: 'Rewards loot',
    description: 'Gives the hero random loot from a loot table.',
    group: 'Rewards',
    repeatable: true,
    placeholder: 'loot/chest.txt',
    synonyms: ['loot', 'reward'],
  },
  {
    key: 'reward_loot_count',
    label: 'Sets reward loot amount',
    description: 'Minimum and optional maximum number of items reward loot gives.',
    group: 'Rewards',
    placeholder: '1, 3',
    synonyms: ['loot', 'count', 'reward'],
  },
  {
    key: 'loot',
    label: 'Drops loot',
    description: 'Adds items from a loot table to this event loot.',
    group: 'Rewards',
    repeatable: true,
    placeholder: 'loot/enemies.txt',
    synonyms: ['drop', 'loot', 'item'],
  },
  {
    key: 'loot_count',
    label: 'Sets loot amount',
    description: 'Minimum and optional maximum number of items this event drops.',
    group: 'Rewards',
    placeholder: '1, 3',
    synonyms: ['drop', 'loot', 'count'],
  },
  {
    key: 'remove_currency',
    label: 'Removes currency',
    description: 'Takes this much currency from the hero.',
    group: 'Rewards',
    inputType: 'number',
    placeholder: '100',
    synonyms: ['gold', 'money', 'take'],
  },
  {
    key: 'remove_item',
    label: 'Removes items',
    description: 'Takes items from the hero. Append :quantity for more than one.',
    group: 'Rewards',
    repeatable: true,
    placeholder: 'key',
    synonyms: ['item', 'take'],
  },
  {
    key: 'restore',
    label: 'Restores the hero',
    description: 'Restores HP, MP, status or all. A resource stat ID also works.',
    group: 'Rewards',
    repeatable: true,
    placeholder: 'hpmp',
    synonyms: ['heal', 'hp', 'mp', 'restore'],
  },

  // Travel
  {
    key: 'intermap',
    label: 'Travels to another map',
    description: 'Map file, X, Y and an optional spawn point ID. Use -1,-1 with a spawn ID for an intermap point.',
    group: 'Travel',
    placeholder: 'maps/cave.txt, 10, 12',
    synonyms: ['teleport', 'map', 'travel', 'portal'],
  },
  {
    key: 'intermap_id',
    label: 'Marks a spawn point',
    description: 'Identifier used by other intermap events as an alternate spawn point.',
    group: 'Travel',
    placeholder: 'cave_exit',
    synonyms: ['spawn', 'teleport', 'marker'],
  },
  {
    key: 'intermap_random',
    label: 'Travels to a random map',
    description: 'Picks a random map from a map list file and teleports there.',
    group: 'Travel',
    placeholder: 'maps/random.txt',
    synonyms: ['teleport', 'random', 'map'],
  },
  {
    key: 'intramap',
    label: 'Moves within this map',
    description: 'X and Y position to teleport to on the current map.',
    group: 'Travel',
    placeholder: '10, 12',
    synonyms: ['teleport', 'move', 'position'],
  },
  {
    key: 'mapmod',
    label: 'Changes map tiles',
    description: 'Layer, X, Y and tile ID. Repeat the group to change several tiles at once.',
    group: 'Travel',
    repeatable: true,
    placeholder: 'background, 10, 12, 45',
    synonyms: ['tile', 'map', 'modify'],
  },
  {
    key: 'mapmod_toggle',
    label: 'Alternates map tiles',
    description: 'Layer, X, Y and two tile IDs. Each run swaps between them.',
    group: 'Travel',
    repeatable: true,
    placeholder: 'background, 10, 12, 45, 46',
    synonyms: ['tile', 'map', 'toggle'],
  },
  {
    key: 'parallax_layers',
    label: 'Adds parallax layers',
    description: 'Parallax layers definition file to load.',
    group: 'Travel',
    placeholder: 'parallax/cave.txt',
    synonyms: ['background', 'parallax', 'layers'],
  },

  // Combat
  {
    key: 'power',
    label: 'Uses a power',
    description: 'Power ID this event casts.',
    group: 'Combat',
    placeholder: 'power/fireball',
    synonyms: ['power', 'spell', 'cast'],
  },
  {
    key: 'power_path',
    label: 'Sets the power path',
    description: 'Source X, source Y and destination (hero or X,Y).',
    group: 'Combat',
    placeholder: '10, 12, hero',
    synonyms: ['power', 'path', 'direction'],
  },
  {
    key: 'power_damage',
    label: 'Sets power damage',
    description: 'Minimum and maximum damage for the power.',
    group: 'Combat',
    placeholder: '10, 20',
    synonyms: ['power', 'damage'],
  },
  {
    key: 'power_stats',
    label: 'Sets power stats',
    description: 'Entity stat file for this event power spawner.',
    group: 'Combat',
    placeholder: 'stats/fireball.txt',
    synonyms: ['power', 'stats'],
  },
  {
    key: 'power_level',
    label: 'Sets power level',
    description: 'Mode, multiplier and optional primary stat.',
    group: 'Combat',
    placeholder: 'hero_level, 1.0',
    synonyms: ['power', 'level'],
  },
  {
    key: 'spawn',
    label: 'Spawns an enemy',
    description: 'Enemy category, X and Y. Repeat to spawn several.',
    group: 'Combat',
    repeatable: true,
    placeholder: 'goblin, 10, 12',
    synonyms: ['enemy', 'spawn', 'monster'],
  },
  {
    key: 'spawn_level',
    label: 'Sets spawned level',
    description: 'Mode, multiplier and optional primary stat for spawned enemies.',
    group: 'Combat',
    placeholder: 'hero_level, 1.0',
    synonyms: ['enemy', 'spawn', 'level'],
  },

  // Presentation
  {
    key: 'tooltip',
    label: 'Shows a tooltip',
    description: 'Text shown when the mouse hovers over this event on the map.',
    group: 'Presentation',
    placeholder: 'Read the sign',
    synonyms: ['hover', 'tooltip', 'text'],
  },
  {
    key: 'msg',
    label: 'Shows a message',
    description: 'Adds a message to the event log.',
    group: 'Presentation',
    repeatable: true,
    placeholder: 'The door is locked.',
    synonyms: ['message', 'log', 'text'],
  },
  {
    key: 'shakycam',
    label: 'Shakes the camera',
    description: 'Shake duration in milliseconds or seconds.',
    group: 'Presentation',
    placeholder: '500ms',
    synonyms: ['camera', 'shake'],
  },
  {
    key: 'soundfx',
    label: 'Plays a sound',
    description: 'Sound file, plus optional X, Y and a loop flag.',
    group: 'Presentation',
    repeatable: true,
    placeholder: 'soundfx/click.ogg, 0, 0',
    synonyms: ['sound', 'audio', 'effect'],
  },
  {
    key: 'music',
    label: 'Changes music',
    description: 'Music file to play.',
    group: 'Presentation',
    placeholder: 'music/cave.ogg',
    synonyms: ['music', 'audio', 'track'],
  },
  {
    key: 'cutscene',
    label: 'Shows a cutscene',
    description: 'Cutscene file to play.',
    group: 'Presentation',
    list: 'cutscene',
    placeholder: 'cutscenes/intro.txt',
    synonyms: ['cutscene', 'cinematic'],
  },
  {
    key: 'npc',
    label: 'Starts NPC dialogue',
    description: 'NPC file to start a dialogue with.',
    group: 'Presentation',
    placeholder: 'npcs/merchant.txt',
    synonyms: ['npc', 'dialogue', 'talk'],
  },
  {
    key: 'book',
    label: 'Opens a book',
    description: 'Book file to open. The word close closes the open book instead.',
    group: 'Presentation',
    list: 'book',
    placeholder: 'books/note.txt',
    synonyms: ['book', 'read', 'close'],
  },
  {
    key: 'script',
    label: 'Calls event',
    description: 'Runs another event.',
    group: 'Presentation',
    list: 'script',
    placeholder: 'Choose an event',
    synonyms: ['script', 'event', 'call', 'run'],
  },

  // Flow
  {
    key: 'stash',
    label: 'Opens the stash',
    description: 'Opens the Stash menu.',
    group: 'Flow',
    kind: 'toggle',
    synonyms: ['stash', 'inventory', 'storage'],
  },
  {
    key: 'repeat',
    label: 'Repeats the event',
    description: 'Runs the event again next time it is triggered.',
    group: 'Flow',
    kind: 'toggle',
    synonyms: ['repeat', 'again', 'loop'],
  },
  {
    key: 'save_game',
    label: 'Saves the game',
    description: 'Saves the game and sets the respawn position here.',
    group: 'Flow',
    kind: 'toggle',
    synonyms: ['save', 'checkpoint', 'respawn'],
  },
  {
    key: 'show_on_minimap',
    label: 'Shows on the minimap',
    description: 'Shows this event on the minimap when its type allows it.',
    group: 'Flow',
    kind: 'toggle',
    synonyms: ['minimap', 'map', 'marker'],
  },
  {
    key: 'respec',
    label: 'Respecs the hero',
    description: 'Resets xp, stats or powers. The second value ignores class defaults when true.',
    group: 'Flow',
    placeholder: 'stats, false',
    synonyms: ['respec', 'reset', 'stats'],
  },

  // Dungeon
  {
    key: 'procgen_filename',
    label: 'Generates a map',
    description: 'Procedural map generation rules file.',
    group: 'Dungeon',
    list: 'procgen',
    placeholder: 'procgen/cave.txt',
    synonyms: ['dungeon', 'procedural', 'procgen', 'rules'],
  },
  {
    key: 'procgen_link',
    label: 'Links a dungeon edge',
    description: 'North, south, west or east. Used by procedural link chunks.',
    group: 'Dungeon',
    placeholder: 'north',
    synonyms: ['dungeon', 'procgen', 'link', 'door'],
  },
  {
    key: 'procgen_door_level',
    label: 'Sets a door level',
    description: 'Only active on this door level in procedural chunks.',
    group: 'Dungeon',
    inputType: 'number',
    placeholder: '1',
    synonyms: ['dungeon', 'procgen', 'door', 'level'],
  },
];

const BY_KEY = new Map(EVENT_COMPONENT_CATALOG.map((entry) => [entry.key, entry]));

export function eventComponentEntry(key: string): EventComponentCatalogEntry | undefined {
  return BY_KEY.get(key);
}

export function isEventComponentToggle(key: string): boolean {
  return eventComponentEntry(key)?.kind === 'toggle';
}
