import React, { useState, useEffect, useMemo } from 'react';
import {
  BookOpen,
  Flame,
  Sparkles,
  PawPrint,
  Compass,
  Heart,
  ShoppingBag,
  Swords,
  Send,
  Gift,
  Coins,
  RotateCcw,
  CheckCircle2,
  MapPin,
  Leaf,
  ChevronRight,
  ScrollText,
  Zap,
  Shield,
  X,
} from 'lucide-react';
import { LLMConfig, isLLMReady } from '../../services/llm';
import { recordGameOutcome } from '../../services/stats';
import { sound } from '../../services/sound';
import {
  AlchemyRecipe,
  DualTechnique,
  EnemyDef,
  LocationId,
  PillGrade,
  PuzzleDef,
  StoryChoice,
  StoryRequirement,
  XiuxianSaveState,
} from './types';
import {
  CHARACTERS,
  getCharacterById,
  getRelationshipStage,
} from './data/characters';
import {
  DUAL_TECHNIQUES,
  ITEMS,
  LOCATIONS,
  REALMS,
  getItemById,
  getLocationById,
} from './data/world';
import { RANDOM_EVENTS, STORY_NODES } from './data/story';
import {
  ENEMIES,
  PUZZLES,
  getEnemyById,
  getPetById,
  getPuzzleById,
} from './data/gameplay';
import {
  addNPCMemory,
  appendChronicle,
  clearXiuxianSave,
  createInitialSaveState,
  loadXiuxianSave,
  saveXiuxianState,
} from './storage';
import {
  generateDualCultivationNarrative,
  generateNPCReply,
} from './ai';
import { CharacterSprite, SceneBackdrop } from './components/CharacterSprite';
import { CombatModal } from './components/CombatModal';
import { AlchemyPanel } from './components/AlchemyPanel';
import { SeclusionPanel } from './components/SeclusionPanel';
import { SpiritPetPanel } from './components/SpiritPetPanel';
import { PuzzleModal } from './components/PuzzleModal';

interface XiuxianGameProps {
  llmConfig: LLMConfig;
  onOpenLLMConfig: () => void;
  onStatsUpdated?: () => void;
}

type MainTab =
  | 'story'
  | 'seclusion'
  | 'alchemy'
  | 'pets'
  | 'explore'
  | 'companions'
  | 'bag';

export const XiuxianGame: React.FC<XiuxianGameProps> = ({
  llmConfig,
  onOpenLLMConfig,
  onStatsUpdated,
}) => {
  const [save, setSave] = useState<XiuxianSaveState>(() => loadXiuxianSave());
  const [activeTab, setActiveTab] = useState<MainTab>('story');
  const [toast, setToast] = useState<string | null>(null);
  const [activeEnemy, setActiveEnemy] = useState<EnemyDef | null>(null);
  const [activePuzzle, setActivePuzzle] = useState<PuzzleDef | null>(null);
  const [selectedCharId, setSelectedCharId] = useState<string>('su_qingxue');
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [dualResult, setDualResult] = useState<{
    charName: string;
    techName: string;
    narrative: string;
    expGain: number;
  } | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  useEffect(() => {
    saveXiuxianState(save);
  }, [save]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 3200);
  };

  const realm = REALMS[save.realmIndex] ?? REALMS[0];
  const currentLoc = getLocationById(save.currentLocation);
  const storyNode =
    STORY_NODES[save.currentStoryNodeId] ?? STORY_NODES.ch1_start;
  const storyLoc = getLocationById(storyNode.location);
  const storySpeaker = storyNode.speakerId
    ? getCharacterById(storyNode.speakerId)
    : undefined;

  const activePet = useMemo(
    () => save.pets.find((p) => p.id === save.activePetId) ?? null,
    [save.pets, save.activePetId]
  );
  const activePetDef = activePet ? getPetById(activePet.id) : null;

  const daoCompanionCount = useMemo(
    () => Object.values(save.npcs).filter((n) => n.isDaoCompanion).length,
    [save.npcs]
  );

  // Check if current story node's gameplay requirement is met
  const isRequirementMet = (req?: StoryRequirement): boolean => {
    if (!req) return true;
    if (req.type === 'puzzle' && req.targetId) {
      return save.solvedPuzzles.includes(req.targetId);
    }
    if (req.type === 'combat' && req.targetId) {
      return (save.defeatedEnemies[req.targetId] || 0) > 0;
    }
    if (req.type === 'alchemy' && req.targetId) {
      return (save.craftedPills[req.targetId] || 0) > 0;
    }
    if (req.type === 'realm' && req.minRealmIndex !== undefined) {
      return save.realmIndex >= req.minRealmIndex;
    }
    return true;
  };

  const storyReqMet = isRequirementMet(storyNode.requirement);

  // ==================== STORY PROGRESSION ====================
  const handleTriggerRequirement = (req: StoryRequirement) => {
    sound.playStoneClick(120);
    if (req.type === 'puzzle' && req.targetId) {
      const p = getPuzzleById(req.targetId);
      if (p) setActivePuzzle(p);
    } else if (req.type === 'combat' && req.targetId) {
      const e = getEnemyById(req.targetId);
      if (e) setActiveEnemy(e);
    } else if (req.type === 'alchemy') {
      setActiveTab('alchemy');
      showToast('已切换至丹霞青铜丹鼎，请控火炼制所需灵丹！');
    } else if (req.type === 'realm') {
      setActiveTab('seclusion');
      showToast('已前往清虚洞府闭关室，服丹打坐后即可渡劫突破！');
    }
  };

  const advanceToNode = (nextNodeId: string, extra?: Partial<XiuxianSaveState>) => {
    const target = STORY_NODES[nextNodeId];
    if (!target) return;
    sound.playStoneClick(110);
    setSave((prev) => {
      const merged: XiuxianSaveState = {
        ...prev,
        ...extra,
        currentStoryNodeId: nextNodeId,
        currentLocation: target.location,
        completedStoryNodes: prev.completedStoryNodes.includes(prev.currentStoryNodeId)
          ? prev.completedStoryNodes
          : [...prev.completedStoryNodes, prev.currentStoryNodeId],
      };
      if (target.isEnding) {
        recordGameOutcome('xiuxian', 'win');
        onStatsUpdated?.();
      }
      return merged;
    });
  };

  const handleStoryChoice = (choice: StoryChoice) => {
    if (choice.requireRealmIndex && save.realmIndex < choice.requireRealmIndex) {
      showToast(`需要达到「${REALMS[choice.requireRealmIndex]?.name}」才可选择此项！`);
      return;
    }
    setSave((prev) => {
      const nextNpcs = { ...prev.npcs };
      if (choice.affectionChanges) {
        Object.entries(choice.affectionChanges).forEach(([cid, delta]) => {
          if (nextNpcs[cid]) {
            nextNpcs[cid] = {
              ...nextNpcs[cid],
              affection: Math.max(0, Math.min(100, nextNpcs[cid].affection + delta)),
            };
          }
        });
      }
      const nextInv = { ...prev.inventory };
      if (choice.giveItem) {
        nextInv[choice.giveItem.id] = (nextInv[choice.giveItem.id] || 0) + choice.giveItem.count;
      }
      let nextPets = prev.pets;
      let nextActivePet = prev.activePetId;
      if (choice.givePetId && !prev.pets.some((p) => p.id === choice.givePetId)) {
        nextPets = [...prev.pets, { id: choice.givePetId, level: 1, exp: 0, bond: 25 }];
        if (!nextActivePet) nextActivePet = choice.givePetId;
        const pDef = getPetById(choice.givePetId);
        if (pDef) showToast(`恭喜收服灵宠【${pDef.name}】并已自动设为出战！`);
      }
      const nextFlags = choice.setFlag
        ? { ...prev.flags, [choice.setFlag]: true }
        : prev.flags;
      const targetNode = STORY_NODES[choice.nextNodeId] ?? storyNode;
      const nextChronicles = appendChronicle(
        prev.chronicles,
        prev.day,
        `【${storyNode.chapterTitle}】做出抉择：${choice.text.slice(0, 26)}`,
        'story'
      );
      if (targetNode.isEnding) {
        recordGameOutcome('xiuxian', 'win');
        onStatsUpdated?.();
      }
      return {
        ...prev,
        exp: prev.exp + (choice.expGain || 0),
        spiritStones: prev.spiritStones + (choice.stonesGain || 0),
        inventory: nextInv,
        npcs: nextNpcs,
        pets: nextPets,
        activePetId: nextActivePet,
        flags: nextFlags,
        currentStoryNodeId: choice.nextNodeId,
        currentLocation: targetNode.location,
        completedStoryNodes: prev.completedStoryNodes.includes(prev.currentStoryNodeId)
          ? prev.completedStoryNodes
          : [...prev.completedStoryNodes, prev.currentStoryNodeId],
        chronicles: nextChronicles,
      };
    });
    sound.playStoneClick(125);
  };

  // ==================== COMBAT HANDLERS ====================
  const handleCombatVictory = (result: {
    remainingHp: number;
    remainingMp: number;
    usedItems: Record<string, number>;
  }) => {
    if (!activeEnemy) return;
    const defeated = activeEnemy;
    setActiveEnemy(null);
    setSave((prev) => {
      const nextInv = { ...prev.inventory };
      Object.entries(result.usedItems).forEach(([id, used]) => {
        nextInv[id] = Math.max(0, (nextInv[id] || 0) - used);
      });
      defeated.dropItems.forEach((d) => {
        nextInv[d.id] = (nextInv[d.id] || 0) + d.count;
      });
      // Active pet gains XP from battle
      const nextPets = prev.pets.map((p) => {
        if (p.id !== prev.activePetId) return p;
        let pExp = p.exp + 25;
        let pLvl = p.level;
        while (pExp >= pLvl * 50 && pLvl < 10) {
          pExp -= pLvl * 50;
          pLvl += 1;
        }
        return { ...p, level: pLvl, exp: pExp, bond: Math.min(100, p.bond + 4) };
      });
      return {
        ...prev,
        hp: result.remainingHp,
        mp: result.remainingMp,
        exp: prev.exp + defeated.expReward,
        spiritStones: prev.spiritStones + defeated.stonesReward,
        inventory: nextInv,
        pets: nextPets,
        defeatedEnemies: {
          ...prev.defeatedEnemies,
          [defeated.id]: (prev.defeatedEnemies[defeated.id] || 0) + 1,
        },
        chronicles: appendChronicle(
          prev.chronicles,
          prev.day,
          `在${getLocationById(defeated.location).name}激战击败【${defeated.name}】，获修为 +${defeated.expReward}、灵石 +${defeated.stonesReward}！`,
          'combat'
        ),
      };
    });
    showToast(`大胜【${defeated.name}】！战利品已收入行囊。`);
  };

  const handleCombatRetreat = (
    remainingHp: number,
    remainingMp: number,
    usedItems: Record<string, number>
  ) => {
    setActiveEnemy(null);
    setSave((prev) => {
      const nextInv = { ...prev.inventory };
      Object.entries(usedItems).forEach(([id, used]) => {
        nextInv[id] = Math.max(0, (nextInv[id] || 0) - used);
      });
      return {
        ...prev,
        hp: Math.max(30, remainingHp),
        mp: Math.max(20, remainingMp),
        inventory: nextInv,
      };
    });
    showToast('已撤出战圈，可在洞府闭关回满气血灵力再战。');
  };

  // ==================== PUZZLE HANDLER ====================
  const handlePuzzleSolved = (puzzle: PuzzleDef) => {
    setActivePuzzle(null);
    setSave((prev) => {
      const already = prev.solvedPuzzles.includes(puzzle.id);
      const nextInv = { ...prev.inventory };
      if (!already) {
        puzzle.rewardItems.forEach((it) => {
          nextInv[it.id] = (nextInv[it.id] || 0) + it.count;
        });
      }
      return {
        ...prev,
        exp: prev.exp + (already ? 15 : puzzle.rewardExp),
        spiritStones: prev.spiritStones + (already ? 10 : puzzle.rewardStones),
        inventory: nextInv,
        solvedPuzzles: already ? prev.solvedPuzzles : [...prev.solvedPuzzles, puzzle.id],
        flags: { ...prev.flags, [puzzle.flagOnSolve]: true },
        chronicles: appendChronicle(
          prev.chronicles,
          prev.day,
          `成功破解【${puzzle.title}】，收获秘境机缘！`,
          'adventure'
        ),
      };
    });
    showToast(`古阵【${puzzle.title}】已破！主线剧情已解锁推进。`);
  };

  // ==================== ALCHEMY HANDLERS ====================
  const handleCraftComplete = ({
    recipe,
    grade,
    yieldCount,
    alchemyExpGain,
  }: {
    recipe: AlchemyRecipe;
    grade: PillGrade;
    yieldCount: number;
    alchemyExpGain: number;
  }) => {
    setSave((prev) => {
      const nextInv = { ...prev.inventory };
      Object.entries(recipe.ingredients).forEach(([id, need]) => {
        nextInv[id] = Math.max(0, (nextInv[id] || 0) - need);
      });
      nextInv[recipe.pillId] = (nextInv[recipe.pillId] || 0) + yieldCount;

      let nextAlchExp = prev.alchemyExp + alchemyExpGain;
      let nextAlchLvl = prev.alchemyLevel;
      while (nextAlchExp >= nextAlchLvl * 80) {
        nextAlchExp -= nextAlchLvl * 80;
        nextAlchLvl += 1;
      }

      return {
        ...prev,
        alchemyLevel: nextAlchLvl,
        alchemyExp: nextAlchExp,
        inventory: nextInv,
        craftedPills: {
          ...prev.craftedPills,
          [recipe.pillId]: (prev.craftedPills[recipe.pillId] || 0) + yieldCount,
        },
        chronicles: appendChronicle(
          prev.chronicles,
          prev.day,
          `开炉炼丹成功！凝出【${grade}】${recipe.name} ×${yieldCount}。`,
          'alchemy'
        ),
      };
    });
    showToast(`成丹！【${grade}】${recipe.name} ×${yieldCount} 已入囊！`);
  };

  const handleForageHerbs = () => {
    if (save.stamina < 10) {
      showToast('精力不足，请先去「闭关」休整回满精力！');
      return;
    }
    const pool = currentLoc.forageHerbs.length > 0 ? currentLoc.forageHerbs : ['spirit_grass', 'frost_dew'];
    const picked = pool[Math.floor(Math.random() * pool.length)];
    const bonus = activePetDef?.forageBonus ?? 0;
    const count = 1 + (Math.random() < 0.45 ? 1 : 0) + bonus;
    const item = getItemById(picked);

    sound.playStoneClick(130);
    setSave((prev) => ({
      ...prev,
      stamina: Math.max(0, prev.stamina - 10),
      inventory: {
        ...prev.inventory,
        [picked]: (prev.inventory[picked] || 0) + count,
      },
      chronicles: appendChronicle(
        prev.chronicles,
        prev.day,
        `在${currentLoc.name}山野采药，采得【${item?.name ?? picked}】×${count}。`,
        'adventure'
      ),
    }));
    showToast(`在${currentLoc.name}采得【${item?.name ?? picked}】×${count}！`);
  };

  // ==================== SECLUSION & BREAKTHROUGH ====================
  const handleMeditate = (days: number, useJuliPill: boolean) => {
    const petBonus = activePetDef?.seclusionBonus ?? 0;
    const pillMult = useJuliPill ? 1.65 : 1.0;
    const roll = Math.random();
    let eventTitle = '静心入定 · 吐纳天地灵气';
    let eventDesc = `你在${currentLoc.name}静坐 ${days} 日，周天搬运顺畅无阻。`;
    let eventMult = 1.0;

    if (roll < 0.25) {
      eventTitle = '天人合一 · 灵台顿悟！';
      eventDesc = '闭关途中忽有所感，混沌灵根自主吞吐天地灵气，修为收益大涨！';
      eventMult = 1.45;
    } else if (roll < 0.48) {
      eventTitle = '灵脉潮汐 · 灵泉涌动';
      eventDesc = '恰逢山间灵脉潮汐爆发，灵气如潮涌入经脉，丹田充盈。';
      eventMult = 1.25;
    }

    const expGained = Math.round(
      days * 28 * currentLoc.qiBonus * (1 + petBonus) * pillMult * eventMult
    );

    sound.playStoneClick(125);
    setSave((prev) => {
      const nextInv = { ...prev.inventory };
      if (useJuliPill && (nextInv['juli_pill'] || 0) > 0) {
        nextInv['juli_pill'] -= 1;
      }
      return {
        ...prev,
        day: prev.day + days,
        exp: prev.exp + expGained,
        hp: realm.maxHp,
        mp: realm.maxMp,
        stamina: prev.maxStamina,
        inventory: nextInv,
        chronicles: appendChronicle(
          prev.chronicles,
          prev.day + days,
          `于${currentLoc.name}闭关 ${days} 日，${eventTitle}，修为 +${expGained}。`,
          'cultivation'
        ),
      };
    });

    return { expGained, eventTitle, eventDesc };
  };

  const handleBreakthrough = () => {
    if (save.realmIndex >= REALMS.length - 1) {
      return { success: false, message: '你已达九洲绝巅，可前往终局飞升！' };
    }
    if (save.exp < realm.maxExp) {
      return { success: false, message: '修为尚未圆满，请先闭关或服丹积累修为。' };
    }

    const petBreakBonus = activePet?.id === 'jade_tiger' ? 0.06 : 0;
    const companionBreakBonus = Math.min(0.15, daoCompanionCount * 0.05);
    const rate = Math.min(
      0.98,
      realm.breakthroughRate + save.breakthroughBonus + petBreakBonus + companionBreakBonus
    );
    const success = Math.random() <= rate;

    if (success) {
      const nextRealm = REALMS[save.realmIndex + 1];
      sound.playStoneClick(180);
      setSave((prev) => ({
        ...prev,
        realmIndex: prev.realmIndex + 1,
        exp: Math.max(0, prev.exp - realm.maxExp),
        hp: nextRealm.maxHp,
        mp: nextRealm.maxMp,
        breakthroughBonus: 0,
        chronicles: appendChronicle(
          prev.chronicles,
          prev.day,
          `渡劫成功！正式踏入【${nextRealm.name}】，气血上限升至 ${nextRealm.maxHp}，战力暴涨！`,
          'cultivation'
        ),
      }));
      showToast(`破境成功！晋升【${nextRealm.name}】！`);
      return {
        success: true,
        message: `九霄劫云散去，你正式晋升【${nextRealm.name}】！气血上限提升至 ${nextRealm.maxHp}，攻击提升至 ${nextRealm.atk}！`,
      };
    } else {
      sound.playStoneClick(60);
      const loss = Math.round(realm.maxExp * 0.12);
      setSave((prev) => ({
        ...prev,
        exp: Math.max(0, prev.exp - loss),
        breakthroughBonus: Math.min(0.4, prev.breakthroughBonus + 0.12),
      }));
      return {
        success: false,
        message: `雷劫余威震荡丹田，修为微损 ${loss} 点，但道心愈发稳固，下次破境成功率额外 +12%！`,
      };
    }
  };

  // ==================== SPIRIT PETS ====================
  const handleAdoptPet = (petId: string) => {
    const def = getPetById(petId);
    if (!def) return;
    if (save.pets.some((p) => p.id === petId)) return;
    if (save.spiritStones < def.adoptPrice) {
      showToast('灵石不足！');
      return;
    }
    sound.playStoneClick(150);
    setSave((prev) => ({
      ...prev,
      spiritStones: prev.spiritStones - def.adoptPrice,
      pets: [...prev.pets, { id: petId, level: 1, exp: 0, bond: 30 }],
      activePetId: prev.activePetId ?? petId,
      chronicles: appendChronicle(
        prev.chronicles,
        prev.day,
        `耗费 ${def.adoptPrice} 灵石与灵兽【${def.name}】缔结契约！`,
        'adventure'
      ),
    }));
    showToast(`成功契约灵宠【${def.name}】！`);
  };

  const handleSetActivePet = (petId: string) => {
    sound.playStoneClick(120);
    setSave((prev) => ({ ...prev, activePetId: petId }));
    const def = getPetById(petId);
    if (def) showToast(`已将【${def.name}】设为当前出战灵宠！`);
  };

  const handleFeedPet = (petId: string, itemId: 'spirit_grass' | 'demon_core') => {
    if ((save.inventory[itemId] || 0) <= 0) return;
    const gain = itemId === 'demon_core' ? 45 : 18;
    sound.playStoneClick(140);
    setSave((prev) => {
      const nextPets = prev.pets.map((p) => {
        if (p.id !== petId) return p;
        let pExp = p.exp + gain;
        let pLvl = p.level;
        while (pExp >= pLvl * 50 && pLvl < 10) {
          pExp -= pLvl * 50;
          pLvl += 1;
        }
        return { ...p, level: pLvl, exp: pExp, bond: Math.min(100, p.bond + 5) };
      });
      return {
        ...prev,
        inventory: {
          ...prev.inventory,
          [itemId]: Math.max(0, (prev.inventory[itemId] || 0) - 1),
        },
        pets: nextPets,
      };
    });
    const def = getPetById(petId);
    showToast(`投喂成功，【${def?.name}】灵力大涨！`);
  };

  // ==================== EXPLORATION ====================
  const handleTriggerRandomEvent = () => {
    if (save.stamina < 15) {
      showToast('精力不足，请先闭关休整！');
      return;
    }
    const matching = RANDOM_EVENTS.filter(
      (e) => !e.location || e.location === save.currentLocation
    );
    const ev =
      matching[Math.floor(Math.random() * matching.length)] ?? RANDOM_EVENTS[0];
    sound.playStoneClick(135);
    setSave((prev) => {
      const nextInv = { ...prev.inventory };
      if (ev.itemReward) {
        nextInv[ev.itemReward.id] = (nextInv[ev.itemReward.id] || 0) + ev.itemReward.count;
      }
      const nextNpcs = { ...prev.npcs };
      if (ev.charId && ev.affectionGain && nextNpcs[ev.charId]) {
        nextNpcs[ev.charId] = {
          ...nextNpcs[ev.charId],
          affection: Math.min(100, nextNpcs[ev.charId].affection + ev.affectionGain),
        };
      }
      return {
        ...prev,
        stamina: Math.max(0, prev.stamina - 15),
        exp: prev.exp + (ev.expGain || 0),
        spiritStones: prev.spiritStones + (ev.stonesGain || 0),
        inventory: nextInv,
        npcs: nextNpcs,
        chronicles: appendChronicle(
          prev.chronicles,
          prev.day,
          `【游历奇遇 · ${ev.title}】${ev.text}`,
          'adventure'
        ),
      };
    });
    showToast(`【${ev.title}】${ev.text}`);
  };

  // ==================== COMPANIONS: CHAT / GIFT / VOW / DUAL ====================
  const selectedChar = getCharacterById(selectedCharId) ?? CHARACTERS[0];
  const selectedNpcState = save.npcs[selectedChar.id];

  const handleSendChat = async () => {
    const text = chatInput.trim();
    if (!text || chatLoading || !selectedNpcState) return;
    setChatInput('');
    setChatLoading(true);

    const playerTurn = {
      id: `u_${Date.now()}`,
      role: 'player' as const,
      text,
      timestamp: Date.now(),
    };

    setSave((prev) => ({
      ...prev,
      npcs: {
        ...prev.npcs,
        [selectedChar.id]: {
          ...prev.npcs[selectedChar.id],
          chatHistory: [...prev.npcs[selectedChar.id].chatHistory, playerTurn].slice(-30),
        },
      },
    }));

    const res = await generateNPCReply(
      selectedChar,
      selectedNpcState,
      save,
      text,
      llmConfig
    );

    const npcTurn = {
      id: `n_${Date.now()}`,
      role: 'npc' as const,
      text: res.reply,
      expression: res.expression,
      timestamp: Date.now(),
    };

    setSave((prev) => {
      let nextNpcs = {
        ...prev.npcs,
        [selectedChar.id]: {
          ...prev.npcs[selectedChar.id],
          affection: Math.max(
            0,
            Math.min(100, prev.npcs[selectedChar.id].affection + res.affectionDelta)
          ),
          currentExpression: res.expression,
          chatHistory: [...prev.npcs[selectedChar.id].chatHistory, npcTurn].slice(-30),
        },
      };
      if (res.newMemory) {
        nextNpcs = addNPCMemory(nextNpcs, selectedChar.id, prev.day, res.newMemory);
      }
      return { ...prev, npcs: nextNpcs };
    });
    setChatLoading(false);
  };

  const handleGiveGift = (itemId: string) => {
    const item = getItemById(itemId);
    if (!item || (save.inventory[itemId] || 0) <= 0 || !selectedNpcState) return;

    const isFav = selectedChar.favoriteGifts.includes(itemId);
    const gain = (item.affectionGain || 8) + (isFav ? 8 : 0);

    // Special: Dao Companion Vow with Tongxin Jade
    if (
      itemId === 'tongxin_jade' &&
      selectedChar.roleType === 'heroine' &&
      !selectedNpcState.isDaoCompanion &&
      selectedNpcState.affection >= 80
    ) {
      sound.playStoneClick(180);
      setSave((prev) => {
        const nextNpcs = addNPCMemory(
          {
            ...prev.npcs,
            [selectedChar.id]: {
              ...prev.npcs[selectedChar.id],
              affection: 100,
              isDaoCompanion: true,
              currentExpression: 'shy',
            },
          },
          selectedChar.id,
          prev.day,
          `与${prev.playerName}在青冥宗正式结为生死道侣！`,
          'milestone'
        );
        return {
          ...prev,
          inventory: {
            ...prev.inventory,
            [itemId]: Math.max(0, (prev.inventory[itemId] || 0) - 1),
          },
          npcs: nextNpcs,
          chronicles: appendChronicle(
            prev.chronicles,
            prev.day,
            `红绸漫天！你以同心结道玉佩与【${selectedChar.name}】正式结为道侣！`,
            'romance'
          ),
        };
      });
      showToast(`礼成！你与【${selectedChar.name}】正式结为生死道侣！`);
      return;
    }

    sound.playStoneClick(135);
    setSave((prev) => ({
      ...prev,
      inventory: {
        ...prev.inventory,
        [itemId]: Math.max(0, (prev.inventory[itemId] || 0) - 1),
      },
      npcs: addNPCMemory(
        {
          ...prev.npcs,
          [selectedChar.id]: {
            ...prev.npcs[selectedChar.id],
            affection: Math.min(100, prev.npcs[selectedChar.id].affection + gain),
            currentExpression: 'happy',
          },
        },
        selectedChar.id,
        prev.day,
        `收到${prev.playerName}赠予的${item.name}，欣喜不已。`
      ),
    }));
    showToast(`赠予【${item.name}】，${selectedChar.name}好感度 +${gain}${isFav ? '（投其所好！）' : ''}！`);
  };

  const handleDualCultivate = async (tech: DualTechnique) => {
    if (!selectedNpcState || selectedChar.roleType !== 'heroine') return;
    if (selectedNpcState.affection < tech.minAffection) {
      showToast(`需好感度达到 ${tech.minAffection} 方可共修《${tech.name}》`);
      return;
    }
    if (tech.requireDaoCompanion && !selectedNpcState.isDaoCompanion) {
      showToast('需先赠予【同心结道玉佩】结为道侣方可修习此双修秘典！');
      return;
    }
    const narrative = await generateDualCultivationNarrative(
      selectedChar,
      selectedNpcState,
      tech,
      save,
      llmConfig
    );
    const expGain = Math.round(75 * tech.expMultiplier);
    const breakBonus = tech.id === 'hongchen_dual' ? 0.15 : 0;

    sound.playStoneClick(160);
    setSave((prev) => ({
      ...prev,
      day: prev.day + 1,
      exp: prev.exp + expGain,
      hp: realm.maxHp,
      mp: realm.maxMp,
      stamina: prev.maxStamina,
      breakthroughBonus: Math.min(0.45, prev.breakthroughBonus + breakBonus),
      npcs: addNPCMemory(
        {
          ...prev.npcs,
          [selectedChar.id]: {
            ...prev.npcs[selectedChar.id],
            affection: Math.min(100, prev.npcs[selectedChar.id].affection + tech.affectionGain),
            dualCount: prev.npcs[selectedChar.id].dualCount + 1,
            currentExpression: 'shy',
          },
        },
        selectedChar.id,
        prev.day + 1,
        `与${prev.playerName}共运《${tech.name}》双修悟道。`,
        'milestone'
      ),
      chronicles: appendChronicle(
        prev.chronicles,
        prev.day + 1,
        `与【${selectedChar.name}】共修《${tech.name}》，修为 +${expGain}，情意渐深。`,
        'romance'
      ),
    }));
    setDualResult({
      charName: selectedChar.name,
      techName: tech.name,
      narrative,
      expGain,
    });
  };

  // ==================== BAG & MARKET ====================
  const handleUseBagPill = (itemId: string) => {
    const item = getItemById(itemId);
    if (!item || item.category !== 'pill' || (save.inventory[itemId] || 0) <= 0) return;
    sound.playStoneClick(140);
    setSave((prev) => ({
      ...prev,
      exp: prev.exp + (item.expGain || 0),
      hp: Math.min(realm.maxHp, prev.hp + (item.hpGain || 0)),
      mp: Math.min(realm.maxMp, prev.mp + (item.mpGain || 0)),
      stamina: Math.min(prev.maxStamina, prev.stamina + (item.hpGain ? 40 : 0)),
      breakthroughBonus: Math.min(
        0.5,
        prev.breakthroughBonus + (item.breakthroughBonus || 0)
      ),
      inventory: {
        ...prev.inventory,
        [itemId]: Math.max(0, (prev.inventory[itemId] || 0) - 1),
      },
    }));
    showToast(`服下【${item.name}】，灵力充盈！`);
  };

  const handleBuyItem = (itemId: string) => {
    const item = getItemById(itemId);
    if (!item) return;
    if (save.spiritStones < item.price) {
      showToast('灵石不足，可通过游历降妖或破阵赚取！');
      return;
    }
    sound.playStoneClick(125);
    setSave((prev) => ({
      ...prev,
      spiritStones: prev.spiritStones - item.price,
      inventory: {
        ...prev.inventory,
        [itemId]: (prev.inventory[itemId] || 0) + 1,
      },
    }));
    showToast(`购入【${item.name}】×1！`);
  };

  const handleConfirmReset = () => {
    clearXiuxianSave();
    setSave(createInitialSaveState());
    setConfirmResetOpen(false);
    setActiveTab('story');
    showToast('已重开仙途存档！');
  };

  const navItems: { id: MainTab; label: string; icon: React.ReactNode }[] = [
    { id: 'story', label: '主线剧情', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'seclusion', label: '闭关突破', icon: <Sparkles className="w-4 h-4" /> },
    { id: 'alchemy', label: '控火炼丹', icon: <Flame className="w-4 h-4" /> },
    { id: 'pets', label: '灵宠阁', icon: <PawPrint className="w-4 h-4" /> },
    { id: 'explore', label: '游历降妖', icon: <Compass className="w-4 h-4" /> },
    { id: 'companions', label: '红颜道侣', icon: <Heart className="w-4 h-4" /> },
    { id: 'bag', label: '坊市行囊', icon: <ShoppingBag className="w-4 h-4" /> },
  ];

  return (
    <div className="h-[100dvh] w-full bg-slate-950 text-slate-100 flex flex-col overflow-hidden select-none">
      {/* Top Compact Status HUD (with safe padding for floating 大厅 & 音效 buttons) */}
      <header className="shrink-0 z-20 bg-slate-950/90 backdrop-blur-md border-b border-white/10 px-16 sm:px-20 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <div className="font-serif font-bold text-sm sm:text-base text-white truncate">
            青冥仙途
          </div>
          <span className="px-2 py-0.5 rounded-full bg-sky-500/20 border border-sky-400/35 text-[11px] font-bold text-sky-200 shrink-0">
            {realm.name}
          </span>
          <span className="hidden md:inline text-xs text-slate-400">
            第 {save.day} 日 · {currentLoc.name}
          </span>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 text-xs">
          <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
            <Shield className="w-3.5 h-3.5" />
            {save.hp}/{realm.maxHp}
          </span>
          <span className="inline-flex items-center gap-1 text-sky-300 font-semibold">
            <Zap className="w-3.5 h-3.5" />
            {save.exp}/{realm.maxExp}
          </span>
          <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
            <Coins className="w-3.5 h-3.5" />
            {save.spiritStones}
          </span>
          {activePetDef && (
            <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-800 border border-white/10 text-[11px] text-sky-200">
              <PawPrint className="w-3 h-3 text-sky-400" />
              {activePetDef.name}
            </span>
          )}
          <button
            type="button"
            onClick={() => setConfirmResetOpen(true)}
            title="重开仙途"
            className="p-1.5 rounded-lg bg-slate-900 border border-white/10 text-slate-400 hover:text-rose-300 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Main Content Stage */}
      <div className="flex-1 min-h-0 relative overflow-hidden">
        {/* ==================== TAB 1: MAIN STORY (REAL-WORLD SCENE + LIVE-ACTION PORTRAIT) ==================== */}
        {activeTab === 'story' && (
          <SceneBackdrop
            bgPath={storyLoc.bgPath}
            fallbackGradient={storyLoc.fallbackGradient}
            locationName={storyLoc.name}
          >
            <div className="relative z-10 h-full max-w-5xl mx-auto px-3 sm:px-6 pt-3 pb-4 flex flex-col justify-between">
              {/* Top Story Chapter & Location Pill */}
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-950/75 backdrop-blur-md border border-white/15 text-xs">
                  <span className="font-bold text-amber-300">{storyNode.chapterTitle}</span>
                  <span className="text-slate-400">|</span>
                  <span className="inline-flex items-center gap-1 text-sky-200">
                    <MapPin className="w-3 h-3" />
                    {storyLoc.name}
                  </span>
                </div>
                {storyNode.isEnding && (
                  <span className="px-3 py-1 rounded-full bg-amber-500/25 border border-amber-400/50 text-xs font-bold text-amber-200">
                    {storyNode.endingTitle}
                  </span>
                )}
              </div>

              {/* Center Live-Action Transparent Character Standing in Real-World Scene */}
              <div className="flex-1 min-h-0 flex items-end justify-center gap-4 overflow-hidden py-1">
                {storySpeaker && (
                  <CharacterSprite
                    character={storySpeaker}
                    expression={storyNode.expression ?? 'neutral'}
                    className="h-full max-h-[340px] sm:max-h-[420px] w-56 sm:w-72"
                  />
                )}
              </div>

              {/* Bottom Dialogue Box + Gameplay Requirement Gate */}
              <div className="shrink-0 rounded-3xl border border-white/15 bg-slate-950/85 backdrop-blur-xl p-4 sm:p-5 shadow-2xl space-y-3">
                {storySpeaker && (
                  <div className="flex items-center gap-2">
                    <span className="px-3 py-0.5 rounded-full bg-sky-500/25 border border-sky-400/40 text-xs font-bold text-sky-100">
                      {storySpeaker.name}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {storySpeaker.title} · {storySpeaker.realm}
                    </span>
                  </div>
                )}

                <p className="text-sm sm:text-base text-slate-100 leading-relaxed font-serif">
                  {storyNode.text}
                </p>

                {/* Gameplay-Driven Story Requirement Banner */}
                {storyNode.requirement && (
                  <div
                    className={`rounded-2xl border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                      storyReqMet
                        ? 'border-emerald-400/45 bg-emerald-950/40'
                        : 'border-amber-400/45 bg-amber-950/35'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold">
                      {storyReqMet ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      ) : (
                        <Swords className="w-4 h-4 text-amber-400 shrink-0" />
                      )}
                      <span className={storyReqMet ? 'text-emerald-200' : 'text-amber-100'}>
                        {storyNode.requirement.label}
                        {storyReqMet ? '（已达成！）' : ''}
                      </span>
                    </div>
                    {!storyReqMet && (
                      <button
                        type="button"
                        onClick={() => handleTriggerRequirement(storyNode.requirement!)}
                        className="shrink-0 px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs inline-flex items-center justify-center gap-1.5 shadow-md transition-colors"
                      >
                        <span>{storyNode.requirement.actionText}</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                )}

                {/* Choices OR Continue Button */}
                {storyReqMet && (
                  <div className="space-y-2 pt-1">
                    {storyNode.choices && storyNode.choices.length > 0 ? (
                      storyNode.choices.map((ch, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => handleStoryChoice(ch)}
                          className="w-full text-left px-4 py-2.5 rounded-2xl border border-sky-400/35 bg-slate-900/80 hover:bg-sky-950/70 hover:border-sky-300 text-xs sm:text-sm text-slate-100 font-medium transition-all flex items-center justify-between gap-2"
                        >
                          <span>{ch.text}</span>
                          <ChevronRight className="w-4 h-4 text-sky-400 shrink-0" />
                        </button>
                      ))
                    ) : storyNode.nextNodeId ? (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => advanceToNode(storyNode.nextNodeId!)}
                          className="px-6 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-sm inline-flex items-center gap-1.5 transition-colors shadow-lg"
                        >
                          <span>继续剧情</span>
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    ) : null}
                  </div>
                )}
              </div>
            </div>
          </SceneBackdrop>
        )}

        {/* ==================== TAB 2: SECLUSION & BREAKTHROUGH ==================== */}
        {activeTab === 'seclusion' && (
          <SceneBackdrop
            bgPath="./assets/xiuxian/scenes/scene_cave_abode.webp"
            fallbackGradient="from-slate-950 via-teal-950 to-slate-950"
            locationName="清虚洞府"
          >
            <div className="relative z-10 h-full overflow-y-auto px-3 sm:px-6 py-4">
              <div className="max-w-3xl mx-auto">
                <SeclusionPanel
                  realm={realm}
                  exp={save.exp}
                  stamina={save.stamina}
                  location={currentLoc}
                  breakthroughBonus={save.breakthroughBonus}
                  inventory={save.inventory}
                  activePet={activePet}
                  daoCompanionCount={daoCompanionCount}
                  onMeditate={handleMeditate}
                  onBreakthrough={handleBreakthrough}
                />
              </div>
            </div>
          </SceneBackdrop>
        )}

        {/* ==================== TAB 3: ALCHEMY FURNACE ==================== */}
        {activeTab === 'alchemy' && (
          <SceneBackdrop
            bgPath="./assets/xiuxian/scenes/scene_alchemy_peak.webp"
            fallbackGradient="from-slate-950 via-emerald-950 to-slate-950"
            locationName="丹霞药园"
          >
            <div className="relative z-10 h-full overflow-y-auto px-3 sm:px-6 py-4">
              <div className="max-w-3xl mx-auto">
                <AlchemyPanel
                  alchemyLevel={save.alchemyLevel}
                  alchemyExp={save.alchemyExp}
                  inventory={save.inventory}
                  onCraftComplete={handleCraftComplete}
                  onForageHerbs={handleForageHerbs}
                />
              </div>
            </div>
          </SceneBackdrop>
        )}

        {/* ==================== TAB 4: SPIRIT PETS ==================== */}
        {activeTab === 'pets' && (
          <SceneBackdrop
            bgPath="./assets/xiuxian/scenes/scene_moon_valley.webp"
            fallbackGradient="from-slate-950 via-sky-950 to-slate-950"
            locationName="青冥灵兽阁"
          >
            <div className="relative z-10 h-full overflow-y-auto px-3 sm:px-6 py-4">
              <div className="max-w-4xl mx-auto">
                <SpiritPetPanel
                  pets={save.pets}
                  activePetId={save.activePetId}
                  spiritStones={save.spiritStones}
                  inventory={save.inventory}
                  onAdoptPet={handleAdoptPet}
                  onSetActivePet={handleSetActivePet}
                  onFeedPet={handleFeedPet}
                />
              </div>
            </div>
          </SceneBackdrop>
        )}

        {/* ==================== TAB 5: EXPLORE / COMBAT / PUZZLES ==================== */}
        {activeTab === 'explore' && (
          <div className="h-full overflow-y-auto px-3 sm:px-6 py-4 bg-slate-950">
            <div className="max-w-5xl mx-auto space-y-5">
              {/* Current Location Action Banner */}
              <div className="relative rounded-3xl overflow-hidden border border-sky-400/30 min-h-[180px] flex flex-col justify-between p-4 sm:p-5">
                <img
                  src={currentLoc.bgPath}
                  alt={currentLoc.name}
                  className="absolute inset-0 w-full h-full object-cover opacity-70"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/55 to-slate-950/35" />
                <div className="relative z-10 space-y-1">
                  <div className="text-xs text-sky-300 font-semibold">
                    当前所在 · 灵脉倍率 ×{currentLoc.qiBonus.toFixed(2)}
                  </div>
                  <h2 className="text-xl font-serif font-bold text-white">
                    {currentLoc.name} · {currentLoc.subtitle}
                  </h2>
                  <p className="text-xs text-slate-300 max-w-2xl">{currentLoc.desc}</p>
                </div>

                <div className="relative z-10 flex flex-wrap gap-2 pt-3">
                  <button
                    type="button"
                    onClick={handleForageHerbs}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
                  >
                    <Leaf className="w-3.5 h-3.5" />
                    山野采药 (-10精力)
                  </button>
                  <button
                    type="button"
                    onClick={handleTriggerRandomEvent}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold"
                  >
                    <Compass className="w-3.5 h-3.5" />
                    四处历练奇遇 (-15精力)
                  </button>
                  {currentLoc.enemyIds.map((eid) => {
                    const e = getEnemyById(eid);
                    if (!e) return null;
                    return (
                      <button
                        key={eid}
                        type="button"
                        onClick={() => setActiveEnemy(e)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold"
                      >
                        <Swords className="w-3.5 h-3.5" />
                        挑战 {e.name}
                      </button>
                    );
                  })}
                  {PUZZLES.filter((p) => p.location === currentLoc.id).map((pz) => (
                    <button
                      key={pz.id}
                      type="button"
                      onClick={() => setActivePuzzle(pz)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold"
                    >
                      <ScrollText className="w-3.5 h-3.5" />
                      {save.solvedPuzzles.includes(pz.id) ? `重温 ${pz.title}` : `解密 ${pz.title}`}
                    </button>
                  ))}
                </div>
              </div>

              {/* 8 Real-World Location Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {LOCATIONS.map((loc) => {
                  const active = loc.id === save.currentLocation;
                  return (
                    <button
                      key={loc.id}
                      type="button"
                      onClick={() => {
                        sound.playStoneClick(105);
                        setSave((prev) => ({ ...prev, currentLocation: loc.id as LocationId }));
                      }}
                      className={`group relative rounded-2xl overflow-hidden border text-left h-28 flex flex-col justify-end p-2.5 transition-all ${
                        active
                          ? 'border-sky-400 ring-2 ring-sky-400/50'
                          : 'border-white/10 hover:border-white/30'
                      }`}
                    >
                      <img
                        src={loc.bgPath}
                        alt={loc.name}
                        className="absolute inset-0 w-full h-full object-cover opacity-80 group-hover:scale-105 transition-transform duration-300"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/30 to-transparent" />
                      <div className="relative z-10">
                        <div className="font-serif font-bold text-sm text-white">
                          {loc.name}
                        </div>
                        <div className="text-[10px] text-sky-200/90 truncate">
                          {loc.subtitle}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Quick Boss / Demon Hunting Board */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                  <Swords className="w-3.5 h-3.5 text-rose-400" />
                  青冥悬赏榜 · 随时降妖切磋（刷妖兽内丹、灵草与修为）
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {ENEMIES.map((enemy) => (
                    <div
                      key={enemy.id}
                      className="rounded-2xl border border-white/10 bg-slate-900/80 p-3 flex items-center justify-between gap-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={enemy.imagePath}
                          alt={enemy.name}
                          className="w-14 h-14 object-contain rounded-xl bg-slate-950/70 p-1 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="font-bold text-sm text-white truncate">
                            {enemy.name}
                          </div>
                          <div className="text-[10px] text-rose-300">
                            {enemy.realmLabel} · 血{enemy.maxHp}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            修为+{enemy.expReward} 灵石+{enemy.stonesReward}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveEnemy(enemy)}
                        className="shrink-0 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold"
                      >
                        开战
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB 6: COMPANIONS (AI CHAT, GIFTS, DAO VOW, DUAL CULTIVATION) ==================== */}
        {activeTab === 'companions' && selectedNpcState && (
          <div className="h-full overflow-y-auto px-3 sm:px-6 py-4 bg-slate-950">
            <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Left Character Selector Grid */}
              <div className="lg:col-span-4 space-y-2">
                <div className="text-xs font-bold text-slate-400">
                  青冥人物志（点击真人立绘对话、赠礼、双修）
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-2 gap-2">
                  {CHARACTERS.map((ch) => {
                    const st = save.npcs[ch.id];
                    const active = ch.id === selectedChar.id;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => setSelectedCharId(ch.id)}
                        className={`rounded-2xl border p-2 text-left flex items-center gap-2 transition-all ${
                          active
                            ? 'border-sky-400 bg-sky-950/50'
                            : 'border-white/10 bg-slate-900/70 hover:border-white/25'
                        }`}
                      >
                        <img
                          src={ch.singlePortraitPath || ch.outfits?.default.spriteSheetPath}
                          alt={ch.name}
                          className="w-10 h-12 object-contain object-top rounded-lg bg-slate-950 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">
                            {ch.name}
                          </div>
                          <div className="text-[10px] text-rose-300">
                            {st?.isDaoCompanion ? '道侣 ♥' : `好感 ${st?.affection ?? 0}`}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Right Character Showcase + AI Chat + Dual Cultivation */}
              <div className="lg:col-span-8 space-y-3">
                <div className="rounded-3xl border border-white/10 bg-slate-900/80 p-4 flex flex-col sm:flex-row gap-4 items-center sm:items-end">
                  <CharacterSprite
                    character={selectedChar}
                    expression={selectedNpcState.currentExpression}
                    className="w-40 h-52 shrink-0"
                  />
                  <div className="flex-1 space-y-2 w-full">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-serif font-bold text-white">
                        {selectedChar.name}
                      </h3>
                      <span className="px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-200 text-[11px] border border-sky-400/30">
                        {selectedChar.title}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-200 text-[11px] border border-rose-400/30">
                        {getRelationshipStage(
                          selectedNpcState.affection,
                          selectedNpcState.isDaoCompanion
                        ).label}{' '}
                        ({selectedNpcState.affection}/100)
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {selectedChar.backstory}
                    </p>

                    {/* Quick Gifts */}
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {ITEMS.filter(
                        (i) =>
                          (i.category === 'gift' || i.category === 'token') &&
                          (save.inventory[i.id] || 0) > 0
                      ).map((g) => (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => handleGiveGift(g.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-[11px] text-amber-200 font-semibold"
                        >
                          <Gift className="w-3 h-3" />
                          赠 {g.name} ({save.inventory[g.id]})
                        </button>
                      ))}
                    </div>

                    {/* Dual Cultivation Buttons for Heroines */}
                    {selectedChar.roleType === 'heroine' && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {DUAL_TECHNIQUES.map((tech) => (
                          <button
                            key={tech.id}
                            type="button"
                            onClick={() => handleDualCultivate(tech)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-[11px] text-rose-100 font-semibold"
                          >
                            <Heart className="w-3 h-3" />
                            双修 · {tech.name}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* AI Chat Panel */}
                <div className="rounded-3xl border border-white/10 bg-slate-900/75 p-4 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-sky-200">
                      与 {selectedChar.name} 自由传音对话（记忆持久保存在浏览器）
                    </span>
                    <button
                      type="button"
                      onClick={onOpenLLMConfig}
                      className="text-[11px] text-amber-300 hover:underline"
                    >
                      {isLLMReady(llmConfig) ? `大模型在线 · ${llmConfig.model}` : '配置大模型增强对话'}
                    </button>
                  </div>

                  <div className="h-44 overflow-y-auto space-y-2 pr-1">
                    {selectedNpcState.chatHistory.length === 0 ? (
                      <div className="text-xs text-slate-400 italic py-6 text-center">
                        {selectedChar.greetings.neutral}
                      </div>
                    ) : (
                      selectedNpcState.chatHistory.map((turn) => (
                        <div
                          key={turn.id}
                          className={`flex ${
                            turn.role === 'player' ? 'justify-end' : 'justify-start'
                          }`}
                        >
                          <div
                            className={`max-w-[82%] rounded-2xl px-3 py-2 text-xs leading-relaxed ${
                              turn.role === 'player'
                                ? 'bg-sky-600 text-white'
                                : 'bg-slate-800 border border-white/10 text-slate-100'
                            }`}
                          >
                            {turn.text}
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSendChat();
                      }}
                      placeholder={`对${selectedChar.name}说点什么（表白、约双修、问秘境、聊炼丹）...`}
                      className="flex-1 px-3.5 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                    />
                    <button
                      type="button"
                      disabled={chatLoading || !chatInput.trim()}
                      onClick={handleSendChat}
                      className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-45 text-slate-950 font-bold text-xs inline-flex items-center gap-1"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {chatLoading ? '传音中' : '发送'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB 7: BAG & WANBAO MARKET ==================== */}
        {activeTab === 'bag' && (
          <div className="h-full overflow-y-auto px-3 sm:px-6 py-4 bg-slate-950">
            <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* My Bag */}
              <div className="rounded-3xl border border-white/10 bg-slate-900/80 p-4 space-y-3">
                <h3 className="font-serif font-bold text-base text-white">
                  我的储物袋（丹药可直接服用）
                </h3>
                <div className="space-y-2">
                  {ITEMS.filter((it) => (save.inventory[it.id] || 0) > 0).map((it) => (
                    <div
                      key={it.id}
                      className="rounded-2xl border border-white/10 bg-slate-950/70 p-3 flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="text-xs font-bold text-white">
                          {it.name}{' '}
                          <span className="text-sky-300">×{save.inventory[it.id]}</span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">{it.desc}</div>
                      </div>
                      {it.category === 'pill' && (
                        <button
                          type="button"
                          onClick={() => handleUseBagPill(it.id)}
                          className="shrink-0 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
                        >
                          服用
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Wanbao Market */}
              <div className="rounded-3xl border border-amber-400/25 bg-slate-900/80 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-serif font-bold text-base text-amber-200">
                    红尘坊市 · 万宝阁
                  </h3>
                  <span className="text-xs font-bold text-amber-300">
                    灵石：{save.spiritStones}
                  </span>
                </div>
                <div className="space-y-2 max-h-[60vh] overflow-y-auto pr-1">
                  {ITEMS.map((it) => (
                    <div
                      key={it.id}
                      className="rounded-2xl border border-white/10 bg-slate-950/70 p-3 flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="text-xs font-bold text-white">{it.name}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">{it.desc}</div>
                      </div>
                      <button
                        type="button"
                        disabled={save.spiritStones < it.price}
                        onClick={() => handleBuyItem(it.id)}
                        className="shrink-0 px-3 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-xs font-bold"
                      >
                        {it.price} 灵石
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Toast Notification */}
        {toast && (
          <div className="pointer-events-none fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-slate-900/95 border border-sky-400/50 text-sky-100 text-xs font-semibold shadow-2xl">
            {toast}
          </div>
        )}
      </div>

      {/* Bottom Navigation Bar */}
      <nav className="shrink-0 z-20 bg-slate-950/95 border-t border-white/10 px-2 py-1.5">
        <div className="max-w-4xl mx-auto grid grid-cols-7 gap-1">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] sm:text-xs font-semibold transition-all ${
                  active
                    ? 'bg-sky-500/20 text-sky-300 border border-sky-400/40'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {item.icon}
                <span className="truncate max-w-full">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Turn-Based Combat Modal */}
      {activeEnemy && (
        <CombatModal
          enemy={activeEnemy}
          realm={realm}
          playerName={save.playerName}
          initialHp={save.hp}
          initialMp={save.mp}
          inventory={save.inventory}
          activePet={activePet}
          daoCompanionCount={daoCompanionCount}
          onVictory={handleCombatVictory}
          onRetreat={handleCombatRetreat}
        />
      )}

      {/* Ancient Array Puzzle Modal */}
      {activePuzzle && (
        <PuzzleModal
          puzzle={activePuzzle}
          onSolved={handlePuzzleSolved}
          onClose={() => setActivePuzzle(null)}
        />
      )}

      {/* Dual Cultivation Narrative Modal */}
      {dualResult && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl border border-rose-400/40 bg-slate-900 p-5 space-y-3 text-center shadow-2xl">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setDualResult(null)}
                className="p-1 rounded-full text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-base font-serif font-bold text-rose-200">
              {dualResult.charName} · 《{dualResult.techName}》
            </div>
            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed font-serif">
              {dualResult.narrative}
            </p>
            <div className="text-xs font-bold text-emerald-300">
              修为 +{dualResult.expGain} · 气血灵力全满
            </div>
            <button
              type="button"
              onClick={() => setDualResult(null)}
              className="px-6 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs"
            >
              收功起身
            </button>
          </div>
        </div>
      )}

      {/* In-App Reset Confirmation Modal */}
      {confirmResetOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl border border-white/15 bg-slate-900 p-5 space-y-4 text-center shadow-2xl">
            <div className="font-serif font-bold text-base text-white">
              确定重开仙途存档？
            </div>
            <p className="text-xs text-slate-400">
              将清空当前修为、炼丹等级、灵宠与红颜记忆，重新从青冥山门第一章启程。
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                className="flex-1 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleConfirmReset}
                className="flex-1 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white"
              >
                确认重开
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
