import React, { useState, useEffect, useRef } from 'react';
import {
  BookOpen,
  Compass,
  Users,
  Sparkles,
  Heart,
  Flame,
  Send,
  Gift,
  Shirt,
  Brain,
  Save,
  RotateCcw,
  Download,
  Upload,
  Coins,
  Zap,
  Shield,
  Crown,
  Loader2,
  Image as ImageIcon,
  ShoppingBag,
  ChevronRight,
  Check,
  X,
  ScrollText,
} from 'lucide-react';
import { LLMConfig, isLLMReady } from '../../services/llm';
import { sound } from '../../services/sound';
import { recordGameOutcome } from '../../services/stats';
import {
  Expression,
  LocationId,
  OutfitId,
  StoryChoice,
  XiuxianSaveState,
} from './types';
import {
  CHARACTERS,
  HEROINES,
  SUPPORT_NPCS,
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
  addNPCMemory,
  appendChronicle,
  clearXiuxianSave,
  createInitialSaveState,
  loadXiuxianSave,
  saveXiuxianState,
} from './storage';
import { generateDualCultivationNarrative, generateNPCReply } from './ai';
import {
  CharacterSprite,
  EXPRESSION_META,
  SceneBackdrop,
} from './components/CharacterSprite';

interface XiuxianGameProps {
  llmConfig: LLMConfig;
  onOpenLLMConfig: () => void;
  onStatsUpdated?: () => void;
}

type MainTab = 'story' | 'explore' | 'npcs' | 'cultivate' | 'system';

const OUTFIT_LABELS: Record<OutfitId, string> = {
  default: '宗门常服',
  ceremony: '道侣礼服',
  casual: '洞府私服',
};

export const XiuxianGame: React.FC<XiuxianGameProps> = ({
  llmConfig,
  onOpenLLMConfig,
  onStatsUpdated,
}) => {
  const [save, setSave] = useState<XiuxianSaveState>(() => loadXiuxianSave());
  const [activeTab, setActiveTab] = useState<MainTab>('story');
  const [selectedNpcId, setSelectedNpcId] = useState<string>('su_qingxue');
  const [npcFilter, setNpcFilter] = useState<'all' | 'heroine' | 'npc'>('all');
  const [npcSubTab, setNpcSubTab] = useState<'chat' | 'gift' | 'wardrobe' | 'memory'>('chat');
  const [chatInput, setChatInput] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const [dualBusy, setDualBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [shopOpen, setShopOpen] = useState(false);
  const [cgModal, setCgModal] = useState<{ path: string; title: string; text: string } | null>(null);
  const [nameInput, setNameInput] = useState(save.playerName);
  const [importText, setImportText] = useState('');

  const chatEndRef = useRef<HTMLDivElement>(null);
  const llmReady = isLLMReady(llmConfig);

  // Auto-save to browser localStorage on every state update
  useEffect(() => {
    saveXiuxianState(save);
  }, [save]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [save.npcs[selectedNpcId]?.chatHistory.length, activeTab, npcSubTab]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  const currentRealm = REALMS[save.realmIndex] ?? REALMS[0];
  const nextRealm = REALMS[save.realmIndex + 1];
  const currentLocation = getLocationById(save.currentLocation);
  const currentStoryNode = STORY_NODES[save.currentStoryNodeId] ?? STORY_NODES.ch1_start;
  const selectedChar = getCharacterById(selectedNpcId) ?? CHARACTERS[0];
  const selectedNpcState = save.npcs[selectedChar.id];
  const daoCompanions = HEROINES.filter((h) => save.npcs[h.id]?.isDaoCompanion);

  const unlockOutfitsIfEligible = (
    npcs: XiuxianSaveState['npcs'],
    charId: string
  ): XiuxianSaveState['npcs'] => {
    const st = npcs[charId];
    const def = getCharacterById(charId);
    if (!st || !def?.hasSpriteSheet) return npcs;
    const unlocked = new Set<OutfitId>(st.unlockedOutfits);
    if (st.affection >= 60 || st.dualCount >= 1) unlocked.add('casual');
    if (st.affection >= 80 || st.isDaoCompanion) unlocked.add('ceremony');
    return {
      ...npcs,
      [charId]: {
        ...st,
        unlockedOutfits: Array.from(unlocked),
      },
    };
  };

  /* ==================== STORY PROGRESSION ==================== */
  const advanceStory = (nextNodeId: string, choice?: StoryChoice) => {
    sound.playStoneClick(120);
    setSave((prev) => {
      let nextNpcs = { ...prev.npcs };
      let nextInv = { ...prev.inventory };
      let nextFlags = { ...prev.flags };
      let nextChronicles = prev.chronicles;
      let nextExp = prev.exp + (choice?.expGain ?? 0);
      let nextStones = prev.spiritStones + (choice?.stonesGain ?? 0);

      if (choice?.affectionChanges) {
        for (const [cid, delta] of Object.entries(choice.affectionChanges)) {
          if (nextNpcs[cid]) {
            nextNpcs[cid] = {
              ...nextNpcs[cid],
              affection: Math.max(0, Math.min(100, nextNpcs[cid].affection + delta)),
            };
            nextNpcs = unlockOutfitsIfEligible(nextNpcs, cid);
          }
        }
      }

      if (choice?.giveItem) {
        nextInv[choice.giveItem.id] = (nextInv[choice.giveItem.id] ?? 0) + choice.giveItem.count;
      }

      if (choice?.setFlag) {
        nextFlags[choice.setFlag] = true;
      }

      if (choice?.unlockOutfit && nextNpcs[choice.unlockOutfit.charId]) {
        const cid = choice.unlockOutfit.charId;
        const set = new Set(nextNpcs[cid].unlockedOutfits);
        set.add(choice.unlockOutfit.outfit);
        nextNpcs[cid] = { ...nextNpcs[cid], unlockedOutfits: Array.from(set) };
      }

      const targetNode = STORY_NODES[nextNodeId] ?? prev.currentStoryNodeId;
      const nodeObj = STORY_NODES[nextNodeId];
      if (nodeObj?.speakerId && nextNpcs[nodeObj.speakerId]) {
        nextNpcs[nodeObj.speakerId] = {
          ...nextNpcs[nodeObj.speakerId],
          currentExpression: nodeObj.expression ?? 'neutral',
        };
      }

      if (nodeObj?.isEnding) {
        recordGameOutcome('xiuxian', 'win');
        onStatsUpdated?.();
        nextChronicles = appendChronicle(
          nextChronicles,
          prev.day + 1,
          `达成结局【${nodeObj.endingTitle || nodeObj.chapterTitle}】！`,
          'story'
        );
      } else if (choice) {
        nextChronicles = appendChronicle(
          nextChronicles,
          prev.day + 1,
          `【${currentStoryNode.chapterTitle}】抉择：${choice.text.slice(0, 28)}`,
          'story'
        );
      }

      const nextUnlockedCGs =
        nodeObj?.cgPath && !prev.unlockedCGs.includes(nodeObj.cgPath)
          ? [...prev.unlockedCGs, nodeObj.cgPath]
          : prev.unlockedCGs;

      return {
        ...prev,
        day: prev.day + 1,
        exp: nextExp,
        spiritStones: nextStones,
        currentLocation: nodeObj?.location ?? prev.currentLocation,
        currentStoryNodeId: typeof targetNode === 'string' ? targetNode : nodeObj.id,
        completedStoryNodes: prev.completedStoryNodes.includes(prev.currentStoryNodeId)
          ? prev.completedStoryNodes
          : [...prev.completedStoryNodes, prev.currentStoryNodeId],
        flags: nextFlags,
        inventory: nextInv,
        npcs: nextNpcs,
        chronicles: nextChronicles,
        unlockedCGs: nextUnlockedCGs,
      };
    });
  };

  /* ==================== EXPLORATION & SHOP ==================== */
  const travelTo = (locId: LocationId) => {
    sound.playPieceMove();
    setSave((prev) => ({
      ...prev,
      currentLocation: locId,
    }));
    const loc = getLocationById(locId);
    showToast(`已御剑抵达【${loc.name}】`);
  };

  const triggerRandomAdventure = () => {
    if (save.stamina < 15) {
      showToast('精力不足（需 15 点），请在洞府打坐休整或服丹恢复');
      return;
    }
    sound.playDay();
    const locEvents = RANDOM_EVENTS.filter((e) => e.location === save.currentLocation);
    const pool = locEvents.length > 0 && Math.random() < 0.7 ? locEvents : RANDOM_EVENTS;
    const ev = pool[Math.floor(Math.random() * pool.length)];

    setSave((prev) => {
      let nextNpcs = { ...prev.npcs };
      const nextInv = { ...prev.inventory };
      if (ev.itemReward) {
        nextInv[ev.itemReward.id] = (nextInv[ev.itemReward.id] ?? 0) + ev.itemReward.count;
      }
      if (ev.charId && ev.affectionGain && nextNpcs[ev.charId]) {
        nextNpcs[ev.charId] = {
          ...nextNpcs[ev.charId],
          affection: Math.min(100, nextNpcs[ev.charId].affection + ev.affectionGain),
        };
        nextNpcs = addNPCMemory(
          nextNpcs,
          ev.charId,
          prev.day + 1,
          `在${currentLocation.name}偶遇并经历奇遇「${ev.title}」。`
        );
        nextNpcs = unlockOutfitsIfEligible(nextNpcs, ev.charId);
      }
      return {
        ...prev,
        day: prev.day + 1,
        stamina: Math.max(0, prev.stamina - 15),
        exp: prev.exp + (ev.expGain ?? 0),
        spiritStones: prev.spiritStones + (ev.stonesGain ?? 0),
        inventory: nextInv,
        npcs: nextNpcs,
        chronicles: appendChronicle(prev.chronicles, prev.day + 1, `【奇遇·${ev.title}】${ev.text}`, 'adventure'),
      };
    });
    showToast(`【奇遇 · ${ev.title}】${ev.text}`);
  };

  const buyItem = (itemId: string) => {
    const item = getItemById(itemId);
    if (!item) return;
    if (save.spiritStones < item.price) {
      showToast('灵石不足！可通过探索奇遇或推进剧情获取灵石');
      return;
    }
    sound.playStoneClick(150);
    setSave((prev) => ({
      ...prev,
      spiritStones: prev.spiritStones - item.price,
      inventory: {
        ...prev.inventory,
        [item.id]: (prev.inventory[item.id] ?? 0) + 1,
      },
    }));
    showToast(`购得【${item.name}】×1`);
  };

  /* ==================== CULTIVATION & BREAKTHROUGH ==================== */
  const handleMeditate = () => {
    sound.playStoneClick(90);
    const companionBonus = daoCompanions.length * 12;
    const gain = Math.round((28 + save.realmIndex * 10 + companionBonus) * currentLocation.qiBonus);
    setSave((prev) => ({
      ...prev,
      day: prev.day + 1,
      exp: prev.exp + gain,
      stamina: Math.min(prev.maxStamina, prev.stamina + 35),
      chronicles: appendChronicle(
        prev.chronicles,
        prev.day + 1,
        `在${currentLocation.name}吐纳打坐，修为 +${gain}，精力恢复。`,
        'cultivation'
      ),
    }));
    showToast(`吐纳周天完毕：修为 +${gain}，精力恢复 +35`);
  };

  const handleUsePill = (itemId: string) => {
    const item = getItemById(itemId);
    if (!item || (save.inventory[itemId] ?? 0) <= 0) return;
    sound.playDay();
    setSave((prev) => ({
      ...prev,
      exp: prev.exp + (item.expGain ?? 0),
      stamina: Math.min(prev.maxStamina, prev.stamina + (item.hpGain ?? 0)),
      breakthroughBonus: prev.breakthroughBonus + (item.breakthroughBonus ?? 0),
      inventory: {
        ...prev.inventory,
        [itemId]: Math.max(0, (prev.inventory[itemId] ?? 0) - 1),
      },
      chronicles: appendChronicle(
        prev.chronicles,
        prev.day,
        `服下【${item.name}】，修为精进 +${item.expGain ?? 0}。`,
        'cultivation'
      ),
    }));
    showToast(`服下【${item.name}】！修为 +${item.expGain ?? 0}${item.breakthroughBonus ? `，突破率 +${Math.round(item.breakthroughBonus * 100)}%` : ''}`);
  };

  const handleBreakthrough = () => {
    if (!nextRealm) {
      showToast('你已登临九天飞升之境，万古独尊！');
      return;
    }
    if (save.exp < currentRealm.maxExp) {
      showToast(`修为尚未圆满（${save.exp}/${currentRealm.maxExp}），请继续打坐、服丹或双修`);
      return;
    }
    const rate = Math.min(0.98, currentRealm.breakthroughRate + save.breakthroughBonus + daoCompanions.length * 0.04);
    const success = Math.random() <= rate;
    if (success) {
      sound.playWin();
      setSave((prev) => ({
        ...prev,
        day: prev.day + 3,
        realmIndex: prev.realmIndex + 1,
        exp: prev.exp - currentRealm.maxExp,
        breakthroughBonus: 0,
        stamina: prev.maxStamina,
        chronicles: appendChronicle(
          prev.chronicles,
          prev.day + 3,
          `天劫雷鸣，破境成功！晋升【${nextRealm.name}】！`,
          'cultivation'
        ),
      }));
      showToast(`🎉 破境成功！恭喜晋升【${nextRealm.name}】！`);
    } else {
      sound.playCapture();
      setSave((prev) => ({
        ...prev,
        day: prev.day + 2,
        exp: Math.max(0, prev.exp - Math.round(currentRealm.maxExp * 0.25)),
        breakthroughBonus: prev.breakthroughBonus + 0.12,
        chronicles: appendChronicle(
          prev.chronicles,
          prev.day + 2,
          `冲击【${nextRealm.name}】遭遇心魔反噬，略有顿悟（下次突破率 +12%）。`,
          'cultivation'
        ),
      }));
      showToast('破境惜败，略有顿悟（下次突破率 +12%，可服用破境灵丹辅助）');
    }
  };

  /* ==================== NPC DIALOGUE, GIFT, DAO COMPANION & DUAL CULTIVATION ==================== */
  const handleSendChat = async () => {
    const msg = chatInput.trim();
    if (!msg || chatBusy) return;
    setChatInput('');
    setChatBusy(true);

    const playerTurn = {
      id: `t_p_${Date.now()}`,
      role: 'player' as const,
      text: msg,
      timestamp: Date.now(),
    };

    setSave((prev) => ({
      ...prev,
      npcs: {
        ...prev.npcs,
        [selectedChar.id]: {
          ...prev.npcs[selectedChar.id],
          chatHistory: [...prev.npcs[selectedChar.id].chatHistory, playerTurn].slice(-40),
        },
      },
    }));

    try {
      const res = await generateNPCReply(
        selectedChar,
        selectedNpcState,
        save,
        msg,
        llmConfig
      );
      sound.playStoneClick(res.affectionDelta >= 0 ? 130 : -60);

      setSave((prev) => {
        const cur = prev.npcs[selectedChar.id];
        const nextAff = Math.max(0, Math.min(100, cur.affection + res.affectionDelta));
        const npcTurn = {
          id: `t_n_${Date.now()}`,
          role: 'npc' as const,
          text: res.reply,
          expression: res.expression,
          timestamp: Date.now(),
        };
        let nextNpcs: XiuxianSaveState['npcs'] = {
          ...prev.npcs,
          [selectedChar.id]: {
            ...cur,
            affection: nextAff,
            currentExpression: res.expression,
            chatHistory: [...cur.chatHistory, npcTurn].slice(-40),
          },
        };
        if (res.newMemory) {
          nextNpcs = addNPCMemory(nextNpcs, selectedChar.id, prev.day, res.newMemory);
        }
        nextNpcs = unlockOutfitsIfEligible(nextNpcs, selectedChar.id);
        return {
          ...prev,
          npcs: nextNpcs,
        };
      });
    } finally {
      setChatBusy(false);
    }
  };

  const handleGiveGift = (itemId: string) => {
    const item = getItemById(itemId);
    if (!item || (save.inventory[itemId] ?? 0) <= 0) return;

    const isFav = selectedChar.favoriteGifts.includes(itemId);
    const gain = Math.round((item.affectionGain ?? 8) * (isFav ? 1.5 : 1));
    sound.playDay();

    setSave((prev) => {
      const cur = prev.npcs[selectedChar.id];
      const nextAff = Math.min(100, cur.affection + gain);
      const replyText = isFav
        ? `${selectedChar.name}眼中闪过惊喜之色：「${item.name}正是我心仪之物！多谢${prev.playerName}费心。」（好感 +${gain}）`
        : `${selectedChar.name}微笑收下【${item.name}】：「有劳你挂念了。」（好感 +${gain}）`;

      let nextNpcs: XiuxianSaveState['npcs'] = {
        ...prev.npcs,
        [selectedChar.id]: {
          ...cur,
          affection: nextAff,
          currentExpression: isFav ? 'shy' : 'happy',
          chatHistory: [
            ...cur.chatHistory,
            {
              id: `gift_${Date.now()}`,
              role: 'npc' as const,
              text: replyText,
              expression: (isFav ? 'shy' : 'happy') as Expression,
              timestamp: Date.now(),
            },
          ].slice(-40),
        },
      };
      nextNpcs = addNPCMemory(
        nextNpcs,
        selectedChar.id,
        prev.day,
        `收到了${prev.playerName}赠送的【${item.name}】${isFav ? '（非常喜爱）' : ''}。`
      );
      nextNpcs = unlockOutfitsIfEligible(nextNpcs, selectedChar.id);

      return {
        ...prev,
        inventory: {
          ...prev.inventory,
          [itemId]: Math.max(0, (prev.inventory[itemId] ?? 0) - 1),
        },
        npcs: nextNpcs,
      };
    });
    showToast(`赠予【${item.name}】成功，${selectedChar.name}好感度 +${gain}${isFav ? '（挚爱礼物！）' : ''}`);
  };

  const handleFormDaoCompanion = (charId: string) => {
    const char = getCharacterById(charId);
    const st = save.npcs[charId];
    if (!char || !st || char.roleType !== 'heroine') return;
    if (st.isDaoCompanion) {
      showToast(`你已与${char.name}结为道侣`);
      return;
    }
    if (st.affection < 80) {
      showToast(`需好感度达到 80 才可结为道侣（当前 ${st.affection}/80）`);
      return;
    }
    if ((save.inventory.tongxin_jade ?? 0) <= 0) {
      showToast('需持有定情信物【同心结道玉佩】（可在红尘坊市购买或推进第五章获得）');
      return;
    }

    sound.playWin();
    const vow = char.daoVowLine || `「天道为证，${char.name}愿与你结为生死道侣！」`;
    const ceremonyCG = './assets/xiuxian/cg/cg_dao_ceremony.png';

    setSave((prev) => {
      const cur = prev.npcs[charId];
      const unlocked = new Set<OutfitId>(cur.unlockedOutfits);
      unlocked.add('ceremony');
      unlocked.add('casual');
      let nextNpcs: XiuxianSaveState['npcs'] = {
        ...prev.npcs,
        [charId]: {
          ...cur,
          affection: 100,
          isDaoCompanion: true,
          currentOutfit: 'ceremony',
          unlockedOutfits: Array.from(unlocked),
          currentExpression: 'shy',
          chatHistory: [
            ...cur.chatHistory,
            {
              id: `vow_${Date.now()}`,
              role: 'npc' as const,
              text: vow,
              expression: 'shy' as const,
              timestamp: Date.now(),
            },
          ].slice(-40),
        },
      };
      nextNpcs = addNPCMemory(
        nextNpcs,
        charId,
        prev.day,
        `与${prev.playerName}举行道侣大典，正式结为生死道侣！`,
        'milestone'
      );

      return {
        ...prev,
        inventory: {
          ...prev.inventory,
          tongxin_jade: Math.max(0, (prev.inventory.tongxin_jade ?? 0) - 1),
        },
        npcs: nextNpcs,
        chronicles: appendChronicle(
          prev.chronicles,
          prev.day,
          `🎉 仙乐齐鸣！你与【${char.name}】举行道侣大典，正式结为道侣！`,
          'romance'
        ),
        unlockedCGs: prev.unlockedCGs.includes(ceremonyCG)
          ? prev.unlockedCGs
          : [...prev.unlockedCGs, ceremonyCG],
      };
    });

    setCgModal({
      path: ceremonyCG,
      title: `道侣大典 · ${char.name}`,
      text: vow,
    });
  };

  const handleDualCultivate = async (charId: string, techId: string) => {
    const char = getCharacterById(charId);
    const st = save.npcs[charId];
    const tech = DUAL_TECHNIQUES.find((t) => t.id === techId);
    if (!char || !st || !tech || dualBusy) return;

    if (st.affection < tech.minAffection) {
      showToast(`修习《${tech.name}》需好感度 ≥ ${tech.minAffection}`);
      return;
    }
    if (tech.requireDaoCompanion && !st.isDaoCompanion) {
      showToast(`《${tech.name}》为道侣专属功法，请先与${char.name}结为道侣`);
      return;
    }
    if (save.stamina < 20) {
      showToast('精力不足（需 20 点），请先打坐调息');
      return;
    }

    setDualBusy(true);
    try {
      const narrative = await generateDualCultivationNarrative(
        char,
        st,
        tech,
        save,
        llmConfig
      );
      sound.playDay();

      const expGain = Math.round((55 + save.realmIndex * 18) * tech.expMultiplier);
      const bonusRate = tech.id === 'hongchen_dual' ? 0.15 : 0.05;

      setSave((prev) => {
        const cur = prev.npcs[charId];
        const unlocked = new Set<OutfitId>(cur.unlockedOutfits);
        unlocked.add('casual');
        let nextNpcs: XiuxianSaveState['npcs'] = {
          ...prev.npcs,
          [charId]: {
            ...cur,
            affection: Math.min(100, cur.affection + tech.affectionGain),
            dualCount: cur.dualCount + 1,
            unlockedOutfits: Array.from(unlocked),
            currentOutfit: 'casual',
            currentExpression: 'shy',
          },
        };
        nextNpcs = addNPCMemory(
          nextNpcs,
          charId,
          prev.day + 1,
          `与${prev.playerName}在清虚洞府共修《${tech.name}》（第${cur.dualCount + 1}次）。`,
          cur.dualCount === 0 ? 'milestone' : 'normal'
        );
        return {
          ...prev,
          day: prev.day + 1,
          stamina: Math.max(0, prev.stamina - 20),
          exp: prev.exp + expGain,
          breakthroughBonus: prev.breakthroughBonus + bonusRate,
          currentLocation: 'cave_abode',
          npcs: nextNpcs,
          chronicles: appendChronicle(
            prev.chronicles,
            prev.day + 1,
            `与【${char.name}】在洞府双修《${tech.name}》，修为 +${expGain}，情意更深。`,
            'romance'
          ),
          unlockedCGs: prev.unlockedCGs.includes(tech.cgPath)
            ? prev.unlockedCGs
            : [...prev.unlockedCGs, tech.cgPath],
        };
      });

      setCgModal({
        path: tech.cgPath,
        title: `洞府双修 · ${char.name}（${tech.name}）`,
        text: `${narrative}\n\n【双修收获】修为 +${expGain} · 好感 +${tech.affectionGain} · 突破成功率 +${Math.round(bonusRate * 100)}%`,
      });
    } finally {
      setDualBusy(false);
    }
  };

  /* ==================== STAGE DISPLAY RESOLUTION ==================== */
  const stageChar =
    activeTab === 'story'
      ? currentStoryNode.speakerId
        ? getCharacterById(currentStoryNode.speakerId)
        : undefined
      : activeTab === 'npcs'
      ? selectedChar
      : undefined;

  const stageExpression: Expression =
    activeTab === 'story'
      ? currentStoryNode.expression ?? 'neutral'
      : selectedNpcState?.currentExpression ?? 'neutral';

  const stageOutfit: OutfitId =
    activeTab === 'story'
      ? currentStoryNode.outfitOverride ??
        (stageChar ? save.npcs[stageChar.id]?.currentOutfit ?? 'default' : 'default')
      : selectedNpcState?.currentOutfit ?? 'default';

  const stageLocation =
    activeTab === 'story' ? getLocationById(currentStoryNode.location) : currentLocation;

  const filteredRoster = CHARACTERS.filter((c) => {
    if (npcFilter === 'heroine') return c.roleType === 'heroine';
    if (npcFilter === 'npc') return c.roleType === 'npc';
    return true;
  });

  const expPct = Math.min(100, Math.round((save.exp / currentRealm.maxExp) * 100));

  return (
    <div className="relative h-full w-full bg-slate-950 text-slate-100 flex flex-col overflow-hidden">
      {/* Top Cultivation HUD (Clears global floating Lobby & Mute buttons on left/right) */}
      <header className="shrink-0 pt-11 sm:pt-2.5 pb-2 px-2.5 sm:px-24 bg-slate-950/95 border-b border-white/10 flex flex-wrap items-center justify-between gap-2 z-20">
        <div className="flex items-center gap-2 min-w-0">
          <div className="px-2.5 py-1 rounded-xl bg-gradient-to-r from-amber-500/20 to-rose-500/20 border border-amber-400/40 text-amber-200 text-xs font-serif font-bold shrink-0">
            {save.playerName} · {currentRealm.name}
          </div>
          <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-300">
            <div className="w-24 h-2 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-emerald-400 to-amber-400 transition-all"
                style={{ width: `${expPct}%` }}
              />
            </div>
            <span className="text-[11px] font-mono text-emerald-300">
              {save.exp}/{currentRealm.maxExp}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/15 border border-amber-400/30 text-amber-200 font-semibold">
            <Coins className="w-3.5 h-3.5 text-amber-400" />
            {save.spiritStones}
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-sky-500/15 border border-sky-400/30 text-sky-200 font-semibold">
            <Zap className="w-3.5 h-3.5 text-sky-400" />
            {save.stamina}/{save.maxStamina}
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-500/15 border border-rose-400/30 text-rose-200 font-semibold">
            <Heart className="w-3.5 h-3.5 text-rose-400 fill-rose-400" />
            道侣 {daoCompanions.length}
          </span>
          <span className="hidden md:inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/5 border border-white/10 text-slate-300">
            第 {save.day} 日 · {currentLocation.name}
          </span>
        </div>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 max-w-[92vw] px-4 py-2 rounded-2xl bg-slate-900/95 border border-amber-400/50 text-amber-100 text-xs sm:text-sm font-medium shadow-2xl backdrop-blur-md">
          {toast}
        </div>
      )}

      {/* Main Content Workspace */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* ==================== TAB 1: 主线剧情 (Visual Novel Stage) ==================== */}
        {activeTab === 'story' && (
          <SceneBackdrop
            bgPath={stageLocation.bgPath}
            fallbackGradient={stageLocation.fallbackGradient}
            locationName={stageLocation.name}
          >
            <div className="relative z-10 h-full w-full max-w-5xl mx-auto flex flex-col justify-between p-3 sm:p-5">
              {/* Chapter & Location Header */}
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/50 backdrop-blur-md border border-white/15 text-xs font-semibold text-amber-200">
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>{currentStoryNode.chapterTitle}</span>
                  <span className="text-white/40">|</span>
                  <span className="text-slate-200">{stageLocation.name}</span>
                </div>
                {currentStoryNode.cgPath && (
                  <button
                    type="button"
                    onClick={() =>
                      setCgModal({
                        path: currentStoryNode.cgPath!,
                        title: currentStoryNode.cgCaption || currentStoryNode.chapterTitle,
                        text: currentStoryNode.text,
                      })
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-rose-600/85 hover:bg-rose-500 text-white text-xs font-semibold shadow-lg"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    查看剧情 CG
                  </button>
                )}
              </div>

              {/* Center Character Cutout Stage */}
              <div className="flex-1 min-h-0 flex items-end justify-center py-2">
                {stageChar ? (
                  <CharacterSprite
                    character={stageChar}
                    expression={stageExpression}
                    outfit={stageOutfit}
                    className="w-48 h-64 sm:w-64 sm:h-80 drop-shadow-[0_12px_28px_rgba(0,0,0,0.65)]"
                  />
                ) : (
                  <div className="my-auto text-center px-6 py-4 rounded-3xl bg-black/35 backdrop-blur-sm border border-white/10 max-w-md">
                    <div className="text-amber-300 font-serif text-lg sm:text-xl font-bold">
                      {stageLocation.name}
                    </div>
                    <div className="text-xs text-slate-300 mt-1">{stageLocation.subtitle}</div>
                  </div>
                )}
              </div>

              {/* Bottom Galgame Dialogue Box */}
              <div className="shrink-0 rounded-3xl bg-slate-950/88 backdrop-blur-xl border border-amber-300/25 p-4 sm:p-5 shadow-2xl space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-3 py-1 rounded-xl bg-gradient-to-r from-amber-500/25 to-rose-500/25 border border-amber-400/40 text-amber-200 text-sm font-serif font-bold">
                      {stageChar ? stageChar.name : '旁白 · 仙途纪事'}
                    </span>
                    {stageChar && (
                      <span className="text-xs text-slate-400">
                        {stageChar.title} · {EXPRESSION_META[stageExpression].label}
                      </span>
                    )}
                  </div>
                  {currentStoryNode.isEnding && (
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-500 text-slate-950 text-xs font-black">
                      {currentStoryNode.endingTitle}
                    </span>
                  )}
                </div>

                <p className="text-sm sm:text-base text-slate-100 leading-relaxed font-normal">
                  {currentStoryNode.text}
                </p>

                {/* Choices or Continue */}
                {currentStoryNode.choices && currentStoryNode.choices.length > 0 ? (
                  <div className="grid grid-cols-1 gap-2 pt-1">
                    {currentStoryNode.choices.map((ch, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => advanceStory(ch.nextNodeId, ch)}
                        className="w-full text-left px-4 py-3 rounded-2xl bg-white/8 hover:bg-amber-500/20 border border-white/15 hover:border-amber-400/60 text-sm text-slate-100 font-medium flex items-center justify-between gap-2 transition-all active:scale-[0.99]"
                      >
                        <span>{ch.text}</span>
                        <ChevronRight className="w-4 h-4 text-amber-400 shrink-0" />
                      </button>
                    ))}
                  </div>
                ) : currentStoryNode.nextNodeId ? (
                  <div className="flex justify-end pt-1">
                    <button
                      type="button"
                      onClick={() => advanceStory(currentStoryNode.nextNodeId!)}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-rose-500 hover:from-amber-400 hover:to-rose-400 text-slate-950 font-bold text-sm shadow-lg"
                    >
                      继续剧情
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
          </SceneBackdrop>
        )}

        {/* ==================== TAB 2: 游历探索 (World Map + Market) ==================== */}
        {activeTab === 'explore' && (
          <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-5 max-w-6xl w-full mx-auto space-y-4">
            {/* Current Location Banner */}
            <div className="relative rounded-3xl overflow-hidden border border-white/15 min-h-[160px]">
              <SceneBackdrop
                bgPath={currentLocation.bgPath}
                fallbackGradient={currentLocation.fallbackGradient}
                locationName={currentLocation.name}
              >
                <div className="relative z-10 p-4 sm:p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-semibold">
                      <Compass className="w-3.5 h-3.5" />
                      当前所在 · 灵气倍率 ×{currentLocation.qiBonus}
                    </div>
                    <h2 className="text-xl sm:text-2xl font-serif font-bold text-white">
                      {currentLocation.name}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-200/90 max-w-xl">
                      {currentLocation.desc}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={triggerRandomAdventure}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm shadow-lg"
                    >
                      <Sparkles className="w-4 h-4" />
                      探寻奇遇 (-15精力)
                    </button>
                    <button
                      type="button"
                      onClick={() => setShopOpen(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-white font-semibold text-sm backdrop-blur-md"
                    >
                      <ShoppingBag className="w-4 h-4 text-amber-300" />
                      万宝阁坊市
                    </button>
                  </div>
                </div>
              </SceneBackdrop>
            </div>

            {/* NPCs Present Here */}
            <div className="rounded-2xl bg-white/5 border border-white/10 p-3.5 space-y-2.5">
              <div className="text-xs font-bold text-amber-300 uppercase tracking-wider">
                此地常驻人物（点击前往对话 / 互动）
              </div>
              <div className="flex flex-wrap gap-2">
                {currentLocation.residentIds.map((rid) => {
                  const ch = getCharacterById(rid);
                  if (!ch) return null;
                  const st = save.npcs[rid];
                  return (
                    <button
                      key={rid}
                      type="button"
                      onClick={() => {
                        setSelectedNpcId(rid);
                        setActiveTab('npcs');
                      }}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-white/15 transition-all"
                    >
                      <div
                        className={`w-9 h-9 rounded-full bg-gradient-to-br ${ch.accentGradient} flex items-center justify-center font-serif font-bold text-sm`}
                      >
                        {ch.name.slice(0, 1)}
                      </div>
                      <div className="text-left">
                        <div className="text-sm font-bold text-white flex items-center gap-1">
                          {ch.name}
                          {st?.isDaoCompanion && (
                            <Heart className="w-3.5 h-3.5 text-rose-400 fill-rose-400" />
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {ch.title} · 好感 {st?.affection ?? 0}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 8 World Locations Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {LOCATIONS.map((loc) => {
                const isHere = loc.id === save.currentLocation;
                return (
                  <button
                    key={loc.id}
                    type="button"
                    onClick={() => travelTo(loc.id)}
                    className={`text-left rounded-2xl p-3.5 border transition-all bg-gradient-to-br ${loc.fallbackGradient} ${
                      isHere
                        ? 'border-amber-400 ring-2 ring-amber-400/40 shadow-lg'
                        : 'border-white/10 hover:border-white/30'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-serif font-bold text-base text-white">{loc.name}</span>
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-black/40 text-amber-200">
                        灵气×{loc.qiBonus}
                      </span>
                    </div>
                    <div className="text-[11px] text-amber-200/80 mt-0.5">{loc.subtitle}</div>
                    <p className="text-xs text-slate-300 mt-1.5 line-clamp-2">{loc.desc}</p>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {loc.residentIds.map((rid) => (
                        <span
                          key={rid}
                          className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-slate-200"
                        >
                          {getCharacterById(rid)?.name}
                        </span>
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* ==================== TAB 3: 红颜众生 (12 Characters + AI Chat + Bond + Dual) ==================== */}
        {activeTab === 'npcs' && (
          <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden max-w-7xl w-full mx-auto">
            {/* Left/Top Character Roster */}
            <div className="shrink-0 lg:w-72 border-b lg:border-b-0 lg:border-r border-white/10 bg-slate-900/60 p-2.5 flex flex-col gap-2">
              <div className="flex items-center gap-1 bg-black/30 p-1 rounded-xl">
                {(
                  [
                    ['all', `全部 (${CHARACTERS.length})`],
                    ['heroine', `红颜 (${HEROINES.length})`],
                    ['npc', `众生 (${SUPPORT_NPCS.length})`],
                  ] as const
                ).map(([f, label]) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setNpcFilter(f)}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      npcFilter === f ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex lg:flex-col gap-1.5 overflow-x-auto lg:overflow-y-auto no-scrollbar pb-1 lg:pb-0">
                {filteredRoster.map((ch) => {
                  const st = save.npcs[ch.id];
                  const active = ch.id === selectedChar.id;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => setSelectedNpcId(ch.id)}
                      className={`shrink-0 lg:shrink flex items-center gap-2.5 px-2.5 py-2 rounded-xl border text-left transition-all ${
                        active
                          ? 'bg-amber-500/20 border-amber-400 text-white'
                          : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <div
                        className={`w-9 h-9 rounded-full bg-gradient-to-br ${ch.accentGradient} flex items-center justify-center font-serif font-bold text-sm shrink-0`}
                      >
                        {ch.name.slice(0, 1)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs sm:text-sm font-bold flex items-center gap-1 truncate">
                          {ch.name}
                          {st?.isDaoCompanion && (
                            <Heart className="w-3.5 h-3.5 text-rose-400 fill-rose-400 shrink-0" />
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {ch.roleType === 'heroine' ? `好感 ${st?.affection ?? 0}` : ch.title}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right Interactive Character Stage & Chat/Bond Panel */}
            <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
              {/* Character Portrait Showcase */}
              <div className="shrink-0 md:w-64 lg:w-72 bg-gradient-to-b from-slate-900 to-slate-950 border-b md:border-b-0 md:border-r border-white/10 p-3 flex md:flex-col items-center justify-between gap-3 overflow-y-auto">
                <CharacterSprite
                  character={selectedChar}
                  expression={selectedNpcState.currentExpression}
                  outfit={selectedNpcState.currentOutfit}
                  className="w-32 h-44 md:w-52 md:h-68 shrink-0"
                />

                <div className="flex-1 md:flex-none w-full space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-serif font-bold text-base text-white">
                      {selectedChar.name}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        getRelationshipStage(
                          selectedNpcState.affection,
                          selectedNpcState.isDaoCompanion
                        ).color
                      }`}
                    >
                      {
                        getRelationshipStage(
                          selectedNpcState.affection,
                          selectedNpcState.isDaoCompanion
                        ).label
                      }
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {selectedChar.sect} · {selectedChar.realm} · 好感 {selectedNpcState.affection}/100
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-rose-500 to-amber-400"
                      style={{ width: `${selectedNpcState.affection}%` }}
                    />
                  </div>

                  {/* Quick Expression Previewer for Sprite Sheet Characters */}
                  {selectedChar.hasSpriteSheet && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {(['neutral', 'happy', 'shy', 'angry'] as Expression[]).map((ex) => (
                        <button
                          key={ex}
                          type="button"
                          onClick={() =>
                            setSave((prev) => ({
                              ...prev,
                              npcs: {
                                ...prev.npcs,
                                [selectedChar.id]: {
                                  ...prev.npcs[selectedChar.id],
                                  currentExpression: ex,
                                },
                              },
                            }))
                          }
                          className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${
                            selectedNpcState.currentExpression === ex
                              ? 'bg-amber-500 text-slate-950 border-amber-400'
                              : 'bg-white/5 text-slate-300 border-white/10'
                          }`}
                        >
                          {EXPRESSION_META[ex].label}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Dao Companion & Quick Dual Cultivation Buttons */}
                  {selectedChar.roleType === 'heroine' && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {!selectedNpcState.isDaoCompanion ? (
                        <button
                          type="button"
                          onClick={() => handleFormDaoCompanion(selectedChar.id)}
                          className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl bg-gradient-to-r from-rose-600 to-pink-600 hover:from-rose-500 hover:to-pink-500 text-white text-xs font-bold shadow"
                        >
                          <Crown className="w-3.5 h-3.5" />
                          结为道侣
                        </button>
                      ) : (
                        <span className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl bg-rose-500/20 border border-rose-400/50 text-rose-200 text-xs font-bold">
                          <Heart className="w-3.5 h-3.5 fill-rose-400 text-rose-400" />
                          已结道侣
                        </span>
                      )}
                      <button
                        type="button"
                        disabled={dualBusy}
                        onClick={() =>
                          handleDualCultivate(
                            selectedChar.id,
                            selectedNpcState.isDaoCompanion ? 'taiyin_dual' : 'qinglian_dual'
                          )
                        }
                        className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold shadow disabled:opacity-50"
                      >
                        <Flame className="w-3.5 h-3.5" />
                        双修 ({selectedNpcState.dualCount})
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Sub-tabs: AI Chat / Gift / Wardrobe / Browser Memory */}
              <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-slate-950">
                <div className="shrink-0 flex items-center gap-1 px-3 py-2 border-b border-white/10 bg-slate-900/50 overflow-x-auto">
                  {(
                    [
                      { id: 'chat', label: '自由对话', icon: Send },
                      { id: 'gift', label: '赠礼定情', icon: Gift },
                      ...(selectedChar.hasSpriteSheet
                        ? [{ id: 'wardrobe' as const, label: '更衣换装', icon: Shirt }]
                        : []),
                      {
                        id: 'memory',
                        label: `记忆 (${selectedNpcState.memories.length})`,
                        icon: Brain,
                      },
                    ] as const
                  ).map((t) => {
                    const Icon = t.icon;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setNpcSubTab(t.id)}
                        className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                          npcSubTab === t.id
                            ? 'bg-amber-500 text-slate-950'
                            : 'text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {t.label}
                      </button>
                    );
                  })}
                  <div className="ml-auto hidden sm:flex items-center gap-1 text-[11px] text-slate-400">
                    {llmReady ? (
                      <span className="text-emerald-400">● 大模型在线</span>
                    ) : (
                      <button
                        type="button"
                        onClick={onOpenLLMConfig}
                        className="text-amber-300 hover:underline"
                      >
                        本地剧本模式（可配置大模型）
                      </button>
                    )}
                  </div>
                </div>

                {/* Subtab: Free Chat */}
                {npcSubTab === 'chat' && (
                  <div className="flex-1 min-h-0 flex flex-col">
                    <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2.5">
                      {/* Character Intro Greeting */}
                      <div className="rounded-2xl bg-white/5 border border-white/10 p-3 text-xs sm:text-sm text-slate-200 leading-relaxed">
                        <span className="font-bold text-amber-300 mr-1.5">
                          {selectedChar.name}：
                        </span>
                        {selectedChar.greetings[selectedNpcState.currentExpression]}
                      </div>

                      {selectedNpcState.chatHistory.map((turn) => (
                        <div
                          key={turn.id}
                          className={`flex ${
                            turn.role === 'player' ? 'justify-end' : 'justify-start'
                          }`}
                        >
                          <div
                            className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                              turn.role === 'player'
                                ? 'bg-amber-500 text-slate-950 font-medium'
                                : 'bg-slate-800/90 border border-white/10 text-slate-100'
                            }`}
                          >
                            {turn.role === 'npc' && turn.expression && (
                              <div className="text-[10px] text-amber-300/90 mb-0.5">
                                {selectedChar.name} · [{EXPRESSION_META[turn.expression].label}]
                              </div>
                            )}
                            {turn.text}
                          </div>
                        </div>
                      ))}
                      {chatBusy && (
                        <div className="flex items-center gap-2 text-xs text-amber-300 px-2">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          {selectedChar.name}正在沉思回应...
                        </div>
                      )}
                      <div ref={chatEndRef} />
                    </div>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleSendChat();
                      }}
                      className="shrink-0 p-2.5 border-t border-white/10 bg-slate-900/70 flex items-center gap-2"
                    >
                      <input
                        type="text"
                        value={chatInput}
                        onChange={(e) => setChatInput(e.target.value)}
                        placeholder={`对${selectedChar.name}说点什么（对话与记忆将自动存入浏览器）...`}
                        className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-slate-950 border border-white/15 text-base sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                      />
                      <button
                        type="submit"
                        disabled={!chatInput.trim() || chatBusy}
                        className="inline-flex items-center gap-1 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm disabled:opacity-40 shrink-0"
                      >
                        <Send className="w-4 h-4" />
                        发送
                      </button>
                    </form>
                  </div>
                )}

                {/* Subtab: Gifts */}
                {npcSubTab === 'gift' && (
                  <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3">
                    <div className="text-xs text-slate-400">
                      {selectedChar.name}偏爱的宝物：
                      <span className="text-amber-300 font-semibold">
                        {selectedChar.favoriteGifts
                          .map((gid) => getItemById(gid)?.name)
                          .filter(Boolean)
                          .join('、') || '暂无特别偏好'}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {ITEMS.filter((i) => i.category === 'gift' || i.category === 'token').map(
                        (item) => {
                          const count = save.inventory[item.id] ?? 0;
                          return (
                            <div
                              key={item.id}
                              className="rounded-2xl bg-white/5 border border-white/10 p-3 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="text-sm font-bold text-white flex items-center gap-1.5">
                                  {item.name}
                                  <span className="text-xs text-amber-300">×{count}</span>
                                </div>
                                <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">
                                  {item.desc}
                                </p>
                              </div>
                              <button
                                type="button"
                                disabled={count <= 0}
                                onClick={() => handleGiveGift(item.id)}
                                className="shrink-0 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold disabled:opacity-30"
                              >
                                赠送
                              </button>
                            </div>
                          );
                        }
                      )}
                    </div>
                  </div>
                )}

                {/* Subtab: Wardrobe (Multi-Outfit Switching) */}
                {npcSubTab === 'wardrobe' && selectedChar.outfits && (
                  <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3">
                    <div className="text-xs text-slate-400">
                      每套服装均对应一张独立的 2×2 多表情透明精灵图，切换后实时生效。
                    </div>
                    <div className="grid grid-cols-1 gap-2.5">
                      {(['default', 'casual', 'ceremony'] as OutfitId[]).map((oid) => {
                        const meta = selectedChar.outfits![oid];
                        const unlocked = selectedNpcState.unlockedOutfits.includes(oid);
                        const active = selectedNpcState.currentOutfit === oid;
                        return (
                          <div
                            key={oid}
                            className={`rounded-2xl p-3.5 border flex items-center justify-between gap-3 ${
                              active
                                ? 'bg-amber-500/15 border-amber-400'
                                : 'bg-white/5 border-white/10'
                            }`}
                          >
                            <div className="space-y-0.5">
                              <div className="text-sm font-bold text-white flex items-center gap-2">
                                {meta.name}
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-slate-300">
                                  {OUTFIT_LABELS[oid]}
                                </span>
                              </div>
                              <p className="text-xs text-slate-300">{meta.desc}</p>
                              <div className="text-[10px] text-slate-400 font-mono">
                                素材：{meta.spriteSheetPath}
                              </div>
                              {!unlocked && (
                                <div className="text-[11px] text-amber-300">
                                  解锁条件：{meta.unlockHint}
                                </div>
                              )}
                            </div>
                            <button
                              type="button"
                              disabled={!unlocked || active}
                              onClick={() =>
                                setSave((prev) => ({
                                  ...prev,
                                  npcs: {
                                    ...prev.npcs,
                                    [selectedChar.id]: {
                                      ...prev.npcs[selectedChar.id],
                                      currentOutfit: oid,
                                    },
                                  },
                                }))
                              }
                              className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-bold ${
                                active
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                                  : unlocked
                                  ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                                  : 'bg-white/10 text-slate-500 cursor-not-allowed'
                              }`}
                            >
                              {active ? '穿着中' : unlocked ? '换装' : '未解锁'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Subtab: Browser Saved Memories */}
                {npcSubTab === 'memory' && (
                  <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-2.5">
                    <div className="text-xs text-slate-400">
                      以下为【{selectedChar.name}】对你的长期记忆（已自动持久化保存在浏览器 localStorage，AI 对话时将自动读取）：
                    </div>
                    {selectedNpcState.memories.map((mem) => (
                      <div
                        key={mem.id}
                        className={`rounded-xl p-3 border text-xs sm:text-sm ${
                          mem.importance === 'milestone'
                            ? 'bg-rose-500/15 border-rose-400/40 text-rose-100'
                            : 'bg-white/5 border-white/10 text-slate-200'
                        }`}
                      >
                        <span className="text-[11px] text-amber-300 font-mono mr-2">
                          第 {mem.day} 日
                        </span>
                        {mem.summary}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB 4: 洞府修炼 (Cultivation + Breakthrough + Dual Chamber) ==================== */}
        {activeTab === 'cultivate' && (
          <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-5 max-w-5xl w-full mx-auto space-y-4">
            {/* Realm & Breakthrough Panel */}
            <div className="rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950/70 to-slate-900 border border-amber-400/30 p-4 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs text-amber-300 font-semibold">
                    {currentRealm.stage} · {currentRealm.titleReward}
                  </div>
                  <h2 className="text-2xl font-serif font-bold text-white mt-0.5">
                    {currentRealm.name}
                  </h2>
                  <div className="text-xs text-slate-400 mt-1">
                    寿元 {currentRealm.lifespan} 载 · 道侣加持突破率 +
                    {daoCompanions.length * 4}% · 丹药/双修额外加成 +
                    {Math.round(save.breakthroughBonus * 100)}%
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleMeditate}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm shadow"
                  >
                    <Sparkles className="w-4 h-4" />
                    打坐吐纳
                  </button>
                  <button
                    type="button"
                    onClick={handleBreakthrough}
                    disabled={!nextRealm || save.exp < currentRealm.maxExp}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-rose-500 hover:from-amber-400 hover:to-rose-400 text-slate-950 font-bold text-sm shadow disabled:opacity-40"
                  >
                    <Shield className="w-4 h-4" />
                    {nextRealm ? `突破 ${nextRealm.name}` : '已达巅峰'}
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs text-slate-300">
                  <span>当前修为进度</span>
                  <span className="font-mono text-amber-300">
                    {save.exp} / {currentRealm.maxExp} ({expPct}%)
                  </span>
                </div>
                <div className="w-full h-3 rounded-full bg-black/40 overflow-hidden border border-white/10">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-400 via-amber-400 to-rose-400 transition-all duration-300"
                    style={{ width: `${expPct}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Dual Cultivation Chamber */}
            <div className="rounded-3xl bg-rose-950/25 border border-rose-400/25 p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Heart className="w-5 h-5 text-rose-400 fill-rose-400" />
                  <h3 className="font-serif font-bold text-base text-white">
                    清虚洞府 · 红颜双修密室
                  </h3>
                </div>
                <span className="text-xs text-rose-200/80">好感 ≥ 60 可初试双修 · 结道侣解锁绝学</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {HEROINES.map((h) => {
                  const st = save.npcs[h.id];
                  const eligible = st.affection >= 60;
                  return (
                    <div
                      key={h.id}
                      className="rounded-2xl bg-slate-900/80 border border-white/10 p-3 flex flex-col justify-between gap-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`w-10 h-10 rounded-full bg-gradient-to-br ${h.accentGradient} flex items-center justify-center font-serif font-bold`}
                          >
                            {h.name.slice(0, 1)}
                          </div>
                          <div>
                            <div className="text-sm font-bold text-white flex items-center gap-1.5">
                              {h.name}
                              {st.isDaoCompanion && (
                                <span className="px-1.5 py-0.5 rounded bg-rose-500/25 text-rose-200 text-[10px]">
                                  道侣
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              好感 {st.affection}/100 · 双修 {st.dualCount} 次
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {DUAL_TECHNIQUES.map((tech) => {
                          const canRun =
                            eligible &&
                            st.affection >= tech.minAffection &&
                            (!tech.requireDaoCompanion || st.isDaoCompanion);
                          return (
                            <button
                              key={tech.id}
                              type="button"
                              disabled={!canRun || dualBusy}
                              onClick={() => handleDualCultivate(h.id, tech.id)}
                              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                                canRun
                                  ? 'bg-rose-600/80 hover:bg-rose-500 text-white border-rose-400/50'
                                  : 'bg-white/5 text-slate-500 border-white/10 cursor-not-allowed'
                              }`}
                            >
                              {tech.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Inventory Pills & Chronicles */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-2.5">
                <div className="text-sm font-bold text-amber-200">储物袋 · 灵丹妙药</div>
                <div className="space-y-2">
                  {ITEMS.filter((i) => i.category === 'pill').map((pill) => {
                    const cnt = save.inventory[pill.id] ?? 0;
                    return (
                      <div
                        key={pill.id}
                        className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-900/70 border border-white/10"
                      >
                        <div>
                          <div className="text-sm font-bold text-white">
                            {pill.name} <span className="text-amber-300 text-xs">×{cnt}</span>
                          </div>
                          <div className="text-[11px] text-slate-400">{pill.desc}</div>
                        </div>
                        <button
                          type="button"
                          disabled={cnt <= 0}
                          onClick={() => handleUsePill(pill.id)}
                          className="shrink-0 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold disabled:opacity-30"
                        >
                          服用
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-2.5">
                <div className="text-sm font-bold text-amber-200 flex items-center gap-1.5">
                  <ScrollText className="w-4 h-4" />
                  仙途纪事
                </div>
                <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                  {save.chronicles.map((c) => (
                    <div
                      key={c.id}
                      className="text-xs text-slate-300 bg-slate-900/60 rounded-lg px-2.5 py-2 border border-white/5"
                    >
                      <span className="text-amber-400 font-mono mr-1.5">第{c.day}日</span>
                      {c.text}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB 5: 存档与素材清单 ==================== */}
        {activeTab === 'system' && (
          <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-5 max-w-4xl w-full mx-auto space-y-4">
            {/* Browser Save Management */}
            <div className="rounded-3xl bg-white/5 border border-white/10 p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Save className="w-5 h-5 text-emerald-400" />
                  <h3 className="font-serif font-bold text-base text-white">
                    浏览器本地存档与记忆管理
                  </h3>
                </div>
                <span className="text-xs text-emerald-300">● 已自动实时保存至 localStorage</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  maxLength={10}
                  className="px-3 py-2 rounded-xl bg-slate-900 border border-white/15 text-base sm:text-sm text-white"
                  placeholder="修改道号"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!nameInput.trim()) return;
                    setSave((prev) => ({ ...prev, playerName: nameInput.trim() }));
                    showToast(`道号已更改为【${nameInput.trim()}】`);
                  }}
                  className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs"
                >
                  更新道号
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const dataStr = JSON.stringify(save, null, 2);
                    navigator.clipboard?.writeText(dataStr);
                    showToast('存档 JSON 已复制到剪贴板！');
                  }}
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold"
                >
                  <Download className="w-3.5 h-3.5" />
                  复制导出存档
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearXiuxianSave();
                    const fresh = createInitialSaveState(nameInput.trim() || '林青玄');
                    setSave(fresh);
                    setActiveTab('story');
                    showToast('已转世重修，开启全新仙途！');
                  }}
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-rose-600/80 hover:bg-rose-500 text-white text-xs font-semibold"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  转世重修（清空存档）
                </button>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  placeholder="粘贴导出的 JSON 存档字符串以恢复进度..."
                  className="flex-1 px-3 py-2 rounded-xl bg-slate-900 border border-white/15 text-base sm:text-xs text-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    try {
                      const parsed = JSON.parse(importText) as XiuxianSaveState;
                      if (!parsed || typeof parsed.realmIndex !== 'number') {
                        throw new Error('invalid');
                      }
                      setSave(parsed);
                      setImportText('');
                      showToast('存档导入成功！');
                    } catch {
                      showToast('存档 JSON 格式无效，请检查后重试');
                    }
                  }}
                  className="inline-flex items-center justify-center gap-1 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                >
                  <Upload className="w-3.5 h-3.5" />
                  导入存档
                </button>
              </div>
            </div>

            {/* In-game Quick Asset Spec Reference */}
            <div className="rounded-3xl bg-white/5 border border-white/10 p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-2">
                <ImageIcon className="w-5 h-5 text-amber-400" />
                <h3 className="font-serif font-bold text-base text-white">
                  立绘与场景素材规范（放入 public/assets/xiuxian/ 即自动加载）
                </h3>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                完整的中英文 AI 绘图提示词与文件夹清单已写入项目文档{' '}
                <code className="px-1.5 py-0.5 rounded bg-black/50 text-amber-300">
                  docs/xiuxian-assets-prompts.md
                </code>
                。6 位核心红颜每套服装均采用 <strong>2×2 四宫格透明无背景 PNG 精灵图</strong>
                （左上=平静，右上=欣喜，左下=害羞，右下=嗔怒），游戏前端会自动无损切割显示。
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] font-mono text-slate-300">
                <div className="p-2.5 rounded-xl bg-black/35 border border-white/10">
                  <div className="text-amber-300 font-bold mb-1">
                    核心红颜 2×2 切图（6人 × 3套服装 = 18张）
                  </div>
                  public/assets/xiuxian/characters/&lt;id&gt;_&lt;default|ceremony|casual&gt;_sheet.png
                </div>
                <div className="p-2.5 rounded-xl bg-black/35 border border-white/10">
                  <div className="text-amber-300 font-bold mb-1">
                    剧情 NPC 透明立绘（6张）
                  </div>
                  public/assets/xiuxian/characters/npc_&lt;id&gt;.png
                </div>
                <div className="p-2.5 rounded-xl bg-black/35 border border-white/10">
                  <div className="text-amber-300 font-bold mb-1">
                    仙侠场景背景图（8张 16:9）
                  </div>
                  public/assets/xiuxian/scenes/scene_&lt;location&gt;.png
                </div>
                <div className="p-2.5 rounded-xl bg-black/35 border border-white/10">
                  <div className="text-amber-300 font-bold mb-1">
                    核心剧情/大典/双修 CG（6张 16:9）
                  </div>
                  public/assets/xiuxian/cg/cg_&lt;name&gt;.png
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Navigation Bar */}
      <nav className="shrink-0 bg-slate-950/95 border-t border-white/10 px-2 py-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] z-20">
        <div className="max-w-3xl mx-auto grid grid-cols-5 gap-1">
          {(
            [
              { id: 'story', label: '主线剧情', icon: BookOpen },
              { id: 'explore', label: '游历探索', icon: Compass },
              { id: 'npcs', label: '红颜众生', icon: Users },
              { id: 'cultivate', label: '洞府修炼', icon: Sparkles },
              { id: 'system', label: '存档素材', icon: Save },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[11px] sm:text-xs font-semibold transition-all ${
                  active
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Market Shop Modal */}
      {shopOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-3"
          onClick={() => setShopOpen(false)}
        >
          <div
            className="w-full max-w-xl max-h-[85dvh] rounded-3xl bg-slate-900 border border-amber-400/30 flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10">
              <div className="font-serif font-bold text-base text-amber-200 flex items-center gap-2">
                <ShoppingBag className="w-4 h-4" />
                万宝阁坊市 · 灵石 {save.spiritStones}
              </div>
              <button
                type="button"
                onClick={() => setShopOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {ITEMS.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl bg-white/5 border border-white/10 p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white flex items-center gap-2">
                      {item.name}
                      <span className="text-[11px] text-slate-400">
                        已拥有 {save.inventory[item.id] ?? 0}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">{item.desc}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => buyItem(item.id)}
                    className="shrink-0 inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold"
                  >
                    <Coins className="w-3.5 h-3.5" />
                    {item.price}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* CG & Dual Cultivation Event Modal */}
      {cgModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-3"
          onClick={() => setCgModal(null)}
        >
          <div
            className="w-full max-w-2xl rounded-3xl bg-slate-900 border border-rose-400/40 overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative h-52 sm:h-64 bg-gradient-to-br from-rose-950 via-purple-950 to-indigo-950 flex items-center justify-center overflow-hidden">
              <img
                src={cgModal.path}
                alt={cgModal.title}
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                }}
                className="w-full h-full object-cover"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-900 via-transparent to-black/30" />
              <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between">
                <span className="font-serif font-bold text-lg text-amber-200 drop-shadow">
                  {cgModal.title}
                </span>
                <span className="text-[10px] font-mono text-white/60 bg-black/40 px-2 py-0.5 rounded">
                  {cgModal.path.split('/').pop()}
                </span>
              </div>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-sm text-slate-100 leading-relaxed whitespace-pre-line">
                {cgModal.text}
              </p>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setCgModal(null)}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm"
                >
                  <Check className="w-4 h-4" />
                  收下感悟
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
