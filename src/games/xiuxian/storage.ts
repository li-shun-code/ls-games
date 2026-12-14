import {
  ChronicleEntry,
  NPCMemoryItem,
  NPCState,
  XiuxianSaveState,
} from './types';
import { CHARACTERS } from './data/characters';
import { REALMS } from './data/world';

const STORAGE_KEY = 'yijing_xiuxian_save_v2';

export function createInitialSaveState(playerName = '林青玄'): XiuxianSaveState {
  const npcs: Record<string, NPCState> = {};
  for (const ch of CHARACTERS) {
    npcs[ch.id] = {
      affection: ch.initialAffection,
      isDaoCompanion: false,
      dualCount: 0,
      currentOutfit: 'default',
      unlockedOutfits: ['default'],
      currentExpression: 'neutral',
      memories: [
        {
          id: `init_${ch.id}`,
          day: 1,
          summary: `初次与${playerName}在青冥修真界结缘。`,
          importance: 'normal',
        },
      ],
      chatHistory: [],
    };
  }

  const r0 = REALMS[0];
  return {
    version: 2,
    playerName,
    day: 1,
    realmIndex: 0,
    exp: 20,
    hp: r0.maxHp,
    mp: r0.maxMp,
    spiritStones: 160,
    stamina: 100,
    maxStamina: 100,
    breakthroughBonus: 0,
    alchemyLevel: 1,
    alchemyExp: 0,
    craftedPills: {},
    defeatedEnemies: {},
    solvedPuzzles: [],
    pets: [],
    activePetId: null,
    currentLocation: 'sect_gate',
    currentStoryNodeId: 'ch1_start',
    completedStoryNodes: [],
    flags: {},
    inventory: {
      juli_pill: 2,
      huichun_pill: 2,
      spirit_grass: 4,
      frost_dew: 2,
      crimson_lotus: 1,
      spirit_tea: 1,
      ice_jade: 1,
    },
    npcs,
    chronicles: [
      {
        id: 'chr_init',
        day: 1,
        text: `${playerName}踏上青冥山门白玉石阶，正式开启炼丹、御剑、驯宠与问道长生之旅。`,
        kind: 'story',
      },
    ],
    unlockedCGs: [],
    lastSavedAt: Date.now(),
  };
}

export function loadXiuxianSave(): XiuxianSaveState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialSaveState();
    const parsed = JSON.parse(raw) as Partial<XiuxianSaveState>;
    const base = createInitialSaveState(parsed.playerName || '林青玄');
    const mergedNpcs: Record<string, NPCState> = { ...base.npcs };
    if (parsed.npcs) {
      for (const id of Object.keys(base.npcs)) {
        if (parsed.npcs[id]) {
          mergedNpcs[id] = {
            ...base.npcs[id],
            ...parsed.npcs[id],
            unlockedOutfits:
              parsed.npcs[id].unlockedOutfits?.length
                ? parsed.npcs[id].unlockedOutfits
                : ['default'],
            memories: parsed.npcs[id].memories || base.npcs[id].memories,
            chatHistory: parsed.npcs[id].chatHistory || [],
          };
        }
      }
    }
    const realm = REALMS[parsed.realmIndex ?? 0] ?? REALMS[0];
    return {
      ...base,
      ...parsed,
      hp: parsed.hp ?? realm.maxHp,
      mp: parsed.mp ?? realm.maxMp,
      alchemyLevel: parsed.alchemyLevel ?? 1,
      alchemyExp: parsed.alchemyExp ?? 0,
      craftedPills: { ...(parsed.craftedPills || {}) },
      defeatedEnemies: { ...(parsed.defeatedEnemies || {}) },
      solvedPuzzles: parsed.solvedPuzzles || [],
      pets: parsed.pets || [],
      activePetId: parsed.activePetId ?? null,
      npcs: mergedNpcs,
      inventory: { ...base.inventory, ...(parsed.inventory || {}) },
      flags: { ...(parsed.flags || {}) },
      chronicles: parsed.chronicles || base.chronicles,
      unlockedCGs: parsed.unlockedCGs || [],
    };
  } catch {
    return createInitialSaveState();
  }
}

export function saveXiuxianState(state: XiuxianSaveState): void {
  try {
    const toSave: XiuxianSaveState = {
      ...state,
      lastSavedAt: Date.now(),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
  } catch {
    // Ignore quota errors
  }
}

export function clearXiuxianSave(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function addNPCMemory(
  npcs: Record<string, NPCState>,
  charId: string,
  day: number,
  summary: string,
  importance: 'normal' | 'milestone' = 'normal'
): Record<string, NPCState> {
  const target = npcs[charId];
  if (!target) return npcs;
  const trimmed = summary.trim();
  if (!trimmed) return npcs;
  if (target.memories.some((m) => m.summary === trimmed)) return npcs;
  const entry: NPCMemoryItem = {
    id: `mem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    day,
    summary: trimmed,
    importance,
  };
  const nextMemories = [...target.memories, entry].slice(-25);
  return {
    ...npcs,
    [charId]: {
      ...target,
      memories: nextMemories,
    },
  };
}

export function appendChronicle(
  chronicles: ChronicleEntry[],
  day: number,
  text: string,
  kind: ChronicleEntry['kind']
): ChronicleEntry[] {
  return [
    {
      id: `chr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      day,
      text,
      kind,
    },
    ...chronicles,
  ].slice(0, 80);
}
