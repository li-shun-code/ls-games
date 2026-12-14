import React, { useState } from 'react';
import {
  Swords,
  Shield,
  Sparkles,
  Heart,
  Zap,
  Pill,
  PawPrint,
  X,
  Trophy,
  RotateCcw,
} from 'lucide-react';
import {
  EnemyDef,
  OwnedPet,
  PlayerSkill,
  RealmDef,
} from '../types';
import { PLAYER_SKILLS, getPetById } from '../data/gameplay';
import { getItemById, getLocationById } from '../data/world';
import { sound } from '../../../services/sound';

interface CombatModalProps {
  enemy: EnemyDef;
  realm: RealmDef;
  playerName: string;
  initialHp: number;
  initialMp: number;
  inventory: Record<string, number>;
  activePet: OwnedPet | null;
  daoCompanionCount: number;
  onVictory: (result: {
    remainingHp: number;
    remainingMp: number;
    usedItems: Record<string, number>;
  }) => void;
  onRetreat: (remainingHp: number, remainingMp: number, usedItems: Record<string, number>) => void;
}

export const CombatModal: React.FC<CombatModalProps> = ({
  enemy,
  realm,
  playerName,
  initialHp,
  initialMp,
  inventory,
  activePet,
  daoCompanionCount,
  onVictory,
  onRetreat,
}) => {
  const location = getLocationById(enemy.location);
  const petDef = activePet ? getPetById(activePet.id) : null;

  // Player stats boosted by Dao companions & pet level
  const petAtkBonus = activePet && petDef ? Math.round(petDef.baseAtk * 0.25 + activePet.level * 2) : 0;
  const companionBonus = daoCompanionCount * 5;
  const playerAtk = realm.atk + petAtkBonus + companionBonus;
  const playerDef = realm.def + (activePet?.id === 'jade_tiger' ? 6 + activePet.level * 2 : 0);

  const [playerHp, setPlayerHp] = useState(Math.max(40, initialHp));
  const [playerMp, setPlayerMp] = useState(Math.max(30, initialMp));
  const [playerShield, setPlayerShield] = useState(0);
  const [enemyHp, setEnemyHp] = useState(enemy.maxHp);
  const [enemyWeakened, setEnemyWeakened] = useState(false);
  const [turn, setTurn] = useState(1);
  const [petCooldown, setPetCooldown] = useState(0);
  const [busy, setBusy] = useState(false);
  const [enemyHit, setEnemyHit] = useState(false);
  const [playerHit, setPlayerHit] = useState(false);
  const [showPills, setShowPills] = useState(false);
  const [usedItems, setUsedItems] = useState<Record<string, number>>({});
  const [outcome, setOutcome] = useState<'fighting' | 'win' | 'lose'>('fighting');
  const [logs, setLogs] = useState<string[]>([
    `你在${location.name}遭遇【${enemy.name}】（${enemy.realmLabel}），战斗开始！`,
  ]);

  const nextEnemySkill = enemy.skills[(turn - 1) % enemy.skills.length];

  const pushLog = (line: string) => {
    setLogs((prev) => [line, ...prev].slice(0, 12));
  };

  const getAvailCount = (itemId: string) =>
    Math.max(0, (inventory[itemId] || 0) - (usedItems[itemId] || 0));

  const runEnemyTurn = (
    curPlayerHp: number,
    curPlayerShield: number,
    curWeakened: boolean
  ) => {
    setTimeout(() => {
      const skill = enemy.skills[(turn - 1) % enemy.skills.length];
      const raw = Math.round(
        enemy.atk * skill.multiplier * (curWeakened ? 0.78 : 1) * (0.92 + Math.random() * 0.16)
      );
      const mitigated = Math.max(5, raw - Math.round(playerDef * 0.65));
      let remainShield = curPlayerShield;
      let hpDmg = mitigated;
      if (remainShield > 0) {
        const absorbed = Math.min(remainShield, hpDmg);
        remainShield -= absorbed;
        hpDmg -= absorbed;
      }
      const nextHp = Math.max(0, curPlayerHp - hpDmg);
      setPlayerShield(remainShield);
      setPlayerHp(nextHp);
      setEnemyWeakened(false);
      setPlayerHit(true);
      sound.playStoneClick(60);
      setTimeout(() => setPlayerHit(false), 260);

      pushLog(
        `【${enemy.name}】施展「${skill.name}」，造成 ${mitigated} 点伤害${
          curPlayerShield > remainShield ? `（护盾吸收 ${curPlayerShield - remainShield}）` : ''
        }！`
      );

      if (nextHp <= 0) {
        setOutcome('lose');
        pushLog('你灵力耗竭、气血重创，暂且撤出战圈调息……');
      } else {
        setTurn((t) => t + 1);
        setPetCooldown((cd) => Math.max(0, cd - 1));
      }
      setBusy(false);
    }, 460);
  };

  const handleUseSkill = (skill: PlayerSkill) => {
    if (busy || outcome !== 'fighting') return;
    if (skill.minRealmIndex && realm.index < skill.minRealmIndex) return;
    if (playerMp < skill.mpCost) return;

    setBusy(true);
    setShowPills(false);

    let nextMp = Math.min(realm.maxMp, playerMp - skill.mpCost + (skill.mpCost === 0 ? 12 : 0));
    let nextHp = playerHp;
    let nextShield = playerShield;
    let nextEnemyHp = enemyHp;

    if (skill.shieldGain) {
      nextShield += skill.shieldGain;
    }
    if (skill.healAmount) {
      nextHp = Math.min(realm.maxHp, nextHp + skill.healAmount);
    }

    let dmg = 0;
    if (skill.multiplier > 0) {
      const crit = Math.random() < 0.16;
      const raw = playerAtk * skill.multiplier * (crit ? 1.45 : 1) * (0.94 + Math.random() * 0.12);
      dmg = Math.max(8, Math.round(raw - enemy.def * 0.45));
      nextEnemyHp = Math.max(0, enemyHp - dmg);
      setEnemyHit(true);
      sound.playStoneClick(125);
      setTimeout(() => setEnemyHit(false), 260);
      pushLog(
        `${playerName}施展「${skill.name}」${crit ? '【暴击！】' : ''}对${enemy.name}造成 ${dmg} 点伤害${
          skill.shieldGain ? `，并获 ${skill.shieldGain} 点护盾` : ''
        }${skill.healAmount ? `，回血 ${skill.healAmount}` : ''}！`
      );
    }

    setPlayerMp(nextMp);
    setPlayerHp(nextHp);
    setPlayerShield(nextShield);
    setEnemyHp(nextEnemyHp);

    if (nextEnemyHp <= 0) {
      setOutcome('win');
      setBusy(false);
      pushLog(`大获全胜！你成功击败【${enemy.name}】！`);
      return;
    }

    runEnemyTurn(nextHp, nextShield, enemyWeakened);
  };

  const handlePetSkill = () => {
    if (busy || outcome !== 'fighting' || !activePet || !petDef || petCooldown > 0) return;
    setBusy(true);
    setShowPills(false);

    const lvlScale = 1 + (activePet.level - 1) * 0.18;
    const dmg = Math.max(10, Math.round(petDef.baseAtk * lvlScale - enemy.def * 0.25));
    const heal = petDef.baseHeal ? Math.round(petDef.baseHeal * lvlScale) : 0;
    const shield = petDef.baseShield ? Math.round(petDef.baseShield * lvlScale) : 0;

    const nextEnemyHp = Math.max(0, enemyHp - dmg);
    const nextHp = Math.min(realm.maxHp, playerHp + heal);
    const nextShield = playerShield + shield;
    const weakened = petDef.id === 'snow_fox';

    setEnemyHp(nextEnemyHp);
    setPlayerHp(nextHp);
    setPlayerShield(nextShield);
    setEnemyWeakened(weakened);
    setPetCooldown(2);
    setEnemyHit(true);
    sound.playStoneClick(150);
    setTimeout(() => setEnemyHit(false), 260);

    pushLog(
      `灵宠【${petDef.name} Lv.${activePet.level}】跃出释放「${petDef.combatSkillName}」，造成 ${dmg} 伤害${
        heal ? `，为你回复 ${heal} 气血` : ''
      }${shield ? `，加持 ${shield} 护盾` : ''}${weakened ? '，并冰寒削弱敌方攻击！' : '！'}`
    );

    if (nextEnemyHp <= 0) {
      setOutcome('win');
      setBusy(false);
      pushLog(`灵宠建功！你与【${petDef.name}】携手击败【${enemy.name}】！`);
      return;
    }

    runEnemyTurn(nextHp, nextShield, weakened);
  };

  const handleUsePill = (pillId: string) => {
    if (busy || outcome !== 'fighting') return;
    if (getAvailCount(pillId) <= 0) return;
    const item = getItemById(pillId);
    if (!item) return;

    setBusy(true);
    setShowPills(false);
    setUsedItems((prev) => ({ ...prev, [pillId]: (prev[pillId] || 0) + 1 }));

    const nextHp = Math.min(realm.maxHp, playerHp + (item.hpGain || 0));
    const nextMp = Math.min(realm.maxMp, playerMp + (item.mpGain || 0));
    const nextShield = playerShield + (item.combatShield || 0);
    setPlayerHp(nextHp);
    setPlayerMp(nextMp);
    setPlayerShield(nextShield);
    sound.playStoneClick(140);
    pushLog(
      `你服下【${item.name}】${item.hpGain ? `，回复 ${item.hpGain} 气血` : ''}${
        item.mpGain ? `，回复 ${item.mpGain} 灵力` : ''
      }${item.combatShield ? `，获得 ${item.combatShield} 护盾` : ''}！`
    );

    runEnemyTurn(nextHp, nextShield, enemyWeakened);
  };

  const combatPills = ['huichun_pill', 'bidu_pill', 'jiuzhuan_pill'];

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-2 sm:p-4">
      <div className="relative w-full max-w-3xl max-h-[94dvh] rounded-3xl border border-sky-400/30 bg-slate-900 text-slate-100 shadow-2xl overflow-hidden flex flex-col">
        {/* Top Real-World Scene Arena */}
        <div className="relative h-56 sm:h-64 shrink-0 overflow-hidden bg-slate-950">
          <img
            src={location.bgPath}
            alt={location.name}
            className="absolute inset-0 w-full h-full object-cover opacity-75"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-900 via-slate-950/35 to-slate-950/60" />

          {/* Header Bar */}
          <div className="relative z-10 px-4 pt-3 flex items-center justify-between">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-950/75 border border-white/15 text-xs font-semibold">
              <Swords className="w-3.5 h-3.5 text-amber-400" />
              <span>{location.name} · 第 {turn} 回合</span>
            </div>
            {outcome === 'fighting' && (
              <button
                type="button"
                onClick={() => onRetreat(playerHp, playerMp, usedItems)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-950/75 border border-white/15 text-xs text-slate-300 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
                撤离
              </button>
            )}
          </div>

          {/* Enemy Center Display */}
          <div className="relative z-10 h-[calc(100%-36px)] px-4 pb-3 flex items-end justify-between gap-3">
            {/* Active Spirit Pet Badge on Left */}
            <div className="hidden sm:flex flex-col items-center gap-1.5 bg-slate-950/70 backdrop-blur-md border border-sky-400/30 rounded-2xl p-2.5 w-32">
              {petDef && activePet ? (
                <>
                  <img
                    src={petDef.imagePath}
                    alt={petDef.name}
                    className="w-16 h-16 object-contain drop-shadow-lg"
                  />
                  <div className="text-[11px] font-bold text-sky-200 truncate w-full text-center">
                    {petDef.name} Lv.{activePet.level}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {petCooldown === 0 ? '协战就绪' : `冷却 ${petCooldown} 回合`}
                  </div>
                </>
              ) : (
                <div className="py-5 text-center text-[11px] text-slate-400">
                  暂无出战灵宠
                </div>
              )}
            </div>

            {/* Enemy Portrait + HP Bar */}
            <div className="flex-1 flex flex-col items-center justify-end h-full">
              <img
                src={enemy.imagePath}
                alt={enemy.name}
                className={`h-36 sm:h-44 object-contain drop-shadow-[0_12px_24px_rgba(0,0,0,0.85)] transition-transform duration-200 ${
                  enemyHit ? 'scale-95 translate-x-2 brightness-150' : ''
                }`}
              />
            </div>

            {/* Enemy Status Panel on Right */}
            <div className="w-44 sm:w-52 bg-slate-950/80 backdrop-blur-md border border-rose-400/35 rounded-2xl p-3 space-y-1.5">
              <div className="flex items-center justify-between gap-1">
                <span className="font-serif font-bold text-sm text-white truncate">
                  {enemy.name}
                </span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-500/25 text-rose-200 border border-rose-400/30 shrink-0">
                  {enemy.realmLabel}
                </span>
              </div>
              <div className="space-y-0.5">
                <div className="flex justify-between text-[11px] text-rose-200">
                  <span>气血</span>
                  <span>
                    {enemyHp} / {enemy.maxHp}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-rose-600 to-amber-500 transition-all duration-300"
                    style={{ width: `${Math.round((enemyHp / enemy.maxHp) * 100)}%` }}
                  />
                </div>
              </div>
              <div className="text-[10px] text-amber-200/90 bg-amber-500/10 border border-amber-400/20 rounded-lg px-2 py-1">
                敌方蓄势：{nextEnemySkill.name}
                {enemyWeakened ? '（已削弱）' : ''}
              </div>
            </div>
          </div>
        </div>

        {/* Body: Player Bars + Combat Log + Action Controls */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-3">
          {/* Player Vital Bars */}
          <div
            className={`grid grid-cols-3 gap-2 rounded-2xl border p-2.5 bg-slate-950/70 transition-all ${
              playerHit ? 'border-rose-500 bg-rose-950/30' : 'border-white/10'
            }`}
          >
            <div>
              <div className="flex items-center justify-between text-[11px] text-emerald-300 mb-1">
                <span className="inline-flex items-center gap-1">
                  <Heart className="w-3 h-3" /> 气血
                </span>
                <span>
                  {playerHp}/{realm.maxHp}
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-emerald-500 transition-all"
                  style={{ width: `${Math.round((playerHp / realm.maxHp) * 100)}%` }}
                />
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between text-[11px] text-sky-300 mb-1">
                <span className="inline-flex items-center gap-1">
                  <Zap className="w-3 h-3" /> 灵力
                </span>
                <span>
                  {playerMp}/{realm.maxMp}
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-sky-500 transition-all"
                  style={{ width: `${Math.round((playerMp / realm.maxMp) * 100)}%` }}
                />
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between text-[11px] text-amber-300 mb-1">
                <span className="inline-flex items-center gap-1">
                  <Shield className="w-3 h-3" /> 护盾 / 战力
                </span>
                <span>
                  {playerShield} / 攻{playerAtk}
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-amber-400 transition-all"
                  style={{ width: `${Math.min(100, Math.round((playerShield / 120) * 100))}%` }}
                />
              </div>
            </div>
          </div>

          {/* Combat Log */}
          <div className="rounded-2xl bg-slate-950/60 border border-white/10 p-2.5 max-h-24 overflow-y-auto space-y-1">
            {logs.map((line, i) => (
              <div
                key={i}
                className={`text-xs leading-relaxed ${
                  i === 0 ? 'text-amber-200 font-medium' : 'text-slate-400'
                }`}
              >
                {line}
              </div>
            ))}
          </div>

          {/* Outcome Banners OR Action Buttons */}
          {outcome === 'win' ? (
            <div className="rounded-2xl border border-emerald-400/40 bg-emerald-950/40 p-4 space-y-3 text-center">
              <div className="inline-flex items-center gap-2 text-emerald-300 font-serif font-bold text-lg">
                <Trophy className="w-5 h-5 text-amber-400" />
                斩敌告捷 · 战利品入手！
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
                <span className="px-2.5 py-1 rounded-full bg-sky-500/20 text-sky-200 border border-sky-400/30">
                  修为 +{enemy.expReward}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-200 border border-amber-400/30">
                  灵石 +{enemy.stonesReward}
                </span>
                {enemy.dropItems.map((d) => (
                  <span
                    key={d.id}
                    className="px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-200 border border-emerald-400/30"
                  >
                    {getItemById(d.id)?.name ?? d.id} ×{d.count}
                  </span>
                ))}
              </div>
              <button
                type="button"
                onClick={() =>
                  onVictory({
                    remainingHp: Math.max(20, playerHp),
                    remainingMp: playerMp,
                    usedItems,
                  })
                }
                className="px-6 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-sm transition-colors"
              >
                收剑归鞘 · 继续仙途
              </button>
            </div>
          ) : outcome === 'lose' ? (
            <div className="rounded-2xl border border-rose-400/40 bg-rose-950/40 p-4 space-y-3 text-center">
              <div className="text-rose-200 font-serif font-bold text-base">
                此番交锋惜败，建议先回洞府闭关突破或炼制回春丹再战！
              </div>
              <div className="flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => onRetreat(Math.round(realm.maxHp * 0.5), Math.round(realm.maxMp * 0.5), usedItems)}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  撤回调息
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {/* Skills Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {PLAYER_SKILLS.map((sk) => {
                  const locked = (sk.minRealmIndex ?? 0) > realm.index;
                  const noMp = playerMp < sk.mpCost;
                  return (
                    <button
                      key={sk.id}
                      type="button"
                      disabled={busy || locked || noMp}
                      onClick={() => handleUseSkill(sk)}
                      className={`text-left rounded-2xl border p-2.5 transition-all ${
                        locked || noMp
                          ? 'border-white/10 bg-slate-950/40 opacity-45 cursor-not-allowed'
                          : 'border-sky-400/30 bg-slate-800/80 hover:bg-sky-900/50 hover:border-sky-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold text-white">{sk.name}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-200">
                          {sk.mpCost === 0 ? '+12灵力' : `${sk.mpCost}灵力`}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-400 mt-1 line-clamp-2">{sk.desc}</p>
                    </button>
                  );
                })}
              </div>

              {/* Bottom Utility Bar: Pet Assist + Mid-Combat Pill Bag */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busy || !activePet || !petDef || petCooldown > 0}
                  onClick={handlePetSkill}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-bold border transition-all ${
                    activePet && petDef && petCooldown === 0 && !busy
                      ? 'bg-sky-600 hover:bg-sky-500 text-white border-sky-400'
                      : 'bg-slate-800/60 text-slate-400 border-white/10 cursor-not-allowed'
                  }`}
                >
                  <PawPrint className="w-4 h-4" />
                  {petDef && activePet
                    ? petCooldown === 0
                      ? `灵宠协战 · ${petDef.combatSkillName}`
                      : `${petDef.name}蓄力中(${petCooldown})`
                    : '未出战灵宠'}
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setShowPills((s) => !s)}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold border border-emerald-400/40 bg-emerald-950/60 hover:bg-emerald-900/70 text-emerald-200 transition-colors"
                >
                  <Pill className="w-4 h-4" />
                  丹药袋
                </button>
              </div>

              {showPills && (
                <div className="grid grid-cols-3 gap-2 p-2.5 rounded-2xl bg-slate-950/80 border border-emerald-400/30">
                  {combatPills.map((pid) => {
                    const item = getItemById(pid);
                    const cnt = getAvailCount(pid);
                    if (!item) return null;
                    return (
                      <button
                        key={pid}
                        type="button"
                        disabled={cnt <= 0 || busy}
                        onClick={() => handleUsePill(pid)}
                        className={`rounded-xl border p-2 text-left transition-all ${
                          cnt > 0
                            ? 'border-emerald-400/35 bg-emerald-950/50 hover:bg-emerald-900/60 text-white'
                            : 'border-white/10 bg-slate-900/40 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span>{item.name}</span>
                          <span className="text-emerald-300">×{cnt}</span>
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5 line-clamp-1">
                          {item.hpGain ? `血+${item.hpGain} ` : ''}
                          {item.mpGain ? `蓝+${item.mpGain} ` : ''}
                          {item.combatShield ? `盾+${item.combatShield}` : ''}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
