import { CARD_MAP, ENEMY_DECKS } from './cards';
import {
  BotDifficulty,
  CardDef,
  DeckRuntime,
  GameState,
  OpponentMode,
  Projectile,
  Team,
  Tower,
  Unit,
  VisualEffect,
} from './types';

export const ARENA_W = 18;
export const ARENA_H = 30;
export const RIVER_Y = 15;
export const BRIDGE_LEFT_X = 4.2;
export const BRIDGE_RIGHT_X = 13.8;
export const BRIDGE_HALF_W = 1.25;
export const MAX_ELIXIR = 10;
const BASE_ELIXIR_PER_SEC = 1 / 2.6; // ~2.6s per elixir at 1x

let nextEntityId = 1;
function uid(prefix: string): string {
  nextEntityId += 1;
  return `${prefix}_${nextEntityId}`;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function makeDeckRuntime(cards: string[]): DeckRuntime {
  const s = shuffle(cards);
  return {
    hand: s.slice(0, 4),
    queue: s.slice(4),
  };
}

function createInitialTowers(): Tower[] {
  return [
    {
      id: 'enemy_king',
      team: 'enemy',
      kind: 'king',
      lane: 'center',
      x: 9,
      y: 3.1,
      hp: 3600,
      maxHp: 3600,
      range: 6.8,
      damage: 105,
      hitSpeed: 1.0,
      cooldown: 0,
      radius: 1.55,
      active: false,
      destroyed: false,
      hitFlash: 0,
    },
    {
      id: 'enemy_left',
      team: 'enemy',
      kind: 'princess',
      lane: 'left',
      x: BRIDGE_LEFT_X,
      y: 6.6,
      hp: 2100,
      maxHp: 2100,
      range: 7.2,
      damage: 88,
      hitSpeed: 0.85,
      cooldown: 0,
      radius: 1.22,
      active: true,
      destroyed: false,
      hitFlash: 0,
    },
    {
      id: 'enemy_right',
      team: 'enemy',
      kind: 'princess',
      lane: 'right',
      x: BRIDGE_RIGHT_X,
      y: 6.6,
      hp: 2100,
      maxHp: 2100,
      range: 7.2,
      damage: 88,
      hitSpeed: 0.85,
      cooldown: 0,
      radius: 1.22,
      active: true,
      destroyed: false,
      hitFlash: 0,
    },
    {
      id: 'player_left',
      team: 'player',
      kind: 'princess',
      lane: 'left',
      x: BRIDGE_LEFT_X,
      y: 23.4,
      hp: 2100,
      maxHp: 2100,
      range: 7.2,
      damage: 88,
      hitSpeed: 0.85,
      cooldown: 0,
      radius: 1.22,
      active: true,
      destroyed: false,
      hitFlash: 0,
    },
    {
      id: 'player_right',
      team: 'player',
      kind: 'princess',
      lane: 'right',
      x: BRIDGE_RIGHT_X,
      y: 23.4,
      hp: 2100,
      maxHp: 2100,
      range: 7.2,
      damage: 88,
      hitSpeed: 0.85,
      cooldown: 0,
      radius: 1.22,
      active: true,
      destroyed: false,
      hitFlash: 0,
    },
    {
      id: 'player_king',
      team: 'player',
      kind: 'king',
      lane: 'center',
      x: 9,
      y: 26.9,
      hp: 3600,
      maxHp: 3600,
      range: 6.8,
      damage: 105,
      hitSpeed: 1.0,
      cooldown: 0,
      radius: 1.55,
      active: false,
      destroyed: false,
      hitFlash: 0,
    },
  ];
}

export function createInitialGameState(
  playerDeckCards: string[],
  phase: 'ready' | 'playing' = 'playing'
): GameState {
  const enemyCards = ENEMY_DECKS[Math.floor(Math.random() * ENEMY_DECKS.length)];
  return {
    phase,
    timeRemaining: 180,
    overtime: false,
    elixirRate: 1,
    playerElixir: 5,
    enemyElixir: 5,
    playerCrowns: 0,
    enemyCrowns: 0,
    towers: createInitialTowers(),
    units: [],
    projectiles: [],
    effects: [],
    playerDeck: makeDeckRuntime(playerDeckCards),
    enemyDeck: makeDeckRuntime(enemyCards),
    winner: null,
    endReason: '',
    botCooldown: 1.8,
    playerCardsPlayed: 0,
    enemyCardsPlayed: 0,
    elapsedTime: 0,
  };
}

export function isValidDeployPos(
  state: GameState,
  team: Team,
  cardId: string,
  x: number,
  y: number
): boolean {
  const card = CARD_MAP[cardId];
  if (!card) return false;
  if (x < 0.7 || x > ARENA_W - 0.7 || y < 1.0 || y > ARENA_H - 1.0) return false;
  if (card.type === 'spell') return true;

  if (team === 'player') {
    if (y >= RIVER_Y + 0.9) return true;
    const enemyLeftDown = state.towers.find((t) => t.id === 'enemy_left')?.destroyed;
    const enemyRightDown = state.towers.find((t) => t.id === 'enemy_right')?.destroyed;
    if (enemyLeftDown && x <= ARENA_W / 2 && y >= 10.2) return true;
    if (enemyRightDown && x >= ARENA_W / 2 && y >= 10.2) return true;
    return false;
  } else {
    if (y <= RIVER_Y - 0.9) return true;
    const playerLeftDown = state.towers.find((t) => t.id === 'player_left')?.destroyed;
    const playerRightDown = state.towers.find((t) => t.id === 'player_right')?.destroyed;
    if (playerLeftDown && x <= ARENA_W / 2 && y <= 19.8) return true;
    if (playerRightDown && x >= ARENA_W / 2 && y <= 19.8) return true;
    return false;
  }
}

export function clampDeployPos(
  state: GameState,
  team: Team,
  cardId: string,
  x: number,
  y: number
): { x: number; y: number } {
  const card = CARD_MAP[cardId];
  let cx = Math.max(0.9, Math.min(ARENA_W - 0.9, x));
  let cy = Math.max(1.2, Math.min(ARENA_H - 1.2, y));

  if (card && card.type !== 'spell') {
    if (!isValidDeployPos(state, team, cardId, cx, cy)) {
      if (team === 'player') {
        cy = Math.max(RIVER_Y + 1.0, cy);
      } else {
        cy = Math.min(RIVER_Y - 1.0, cy);
      }
    }
    // Push out of any intact tower footprint
    for (const t of state.towers) {
      if (t.destroyed) continue;
      const dx = cx - t.x;
      const dy = cy - t.y;
      const d = Math.hypot(dx, dy);
      const minD = t.radius + (card.radius ?? 0.6) + 0.25;
      if (d < minD) {
        const ang = d > 0.01 ? Math.atan2(dy, dx) : team === 'player' ? -Math.PI / 2 : Math.PI / 2;
        cx = Math.max(0.9, Math.min(ARENA_W - 0.9, t.x + Math.cos(ang) * minD));
        cy = Math.max(1.2, Math.min(ARENA_H - 1.2, t.y + Math.sin(ang) * minD));
      }
    }
  }
  return { x: cx, y: cy };
}

function spawnUnitsFromCard(
  state: GameState,
  team: Team,
  card: CardDef,
  x: number,
  y: number,
  deployDelay = 0.55
): void {
  const count = card.count ?? 1;
  const spread = count > 5 ? 1.35 : count > 1 ? 0.8 : 0;

  for (let i = 0; i < count; i++) {
    let ox = 0;
    let oy = 0;
    if (count > 1) {
      const angle = (Math.PI * 2 * i) / count + (team === 'player' ? 0 : Math.PI);
      const ring = count > 6 && i < 3 ? spread * 0.45 : spread;
      ox = Math.cos(angle) * ring;
      oy = Math.sin(angle) * ring * 0.75;
    }
    const ux = Math.max(0.8, Math.min(ARENA_W - 0.8, x + ox));
    const uy = Math.max(1.0, Math.min(ARENA_H - 1.0, y + oy));

    const unit: Unit = {
      id: uid('u'),
      cardId: card.id,
      team,
      x: ux,
      y: uy,
      hp: card.hp ?? 500,
      maxHp: card.hp ?? 500,
      damage: card.damage ?? 80,
      hitSpeed: card.hitSpeed ?? 1.2,
      range: card.range ?? 1.2,
      speed: card.speed ?? 1.8,
      movement: card.movement ?? 'ground',
      targets: card.targets ?? 'ground',
      splashRadius: card.splashRadius ?? 0,
      radius: card.radius ?? 0.55,
      isBuilding: card.type === 'building',
      lifetime: card.buildingLifetime,
      maxLifetime: card.buildingLifetime,
      cooldown: 0.2,
      deployTimer: deployDelay,
      stunTimer: 0,
      slowTimer: 0,
      hitFlash: 0,
      facing: team === 'player' ? -1 : 1,
      chargeTimer: 0,
      charging: false,
      chargeSpeed: card.chargeSpeed,
      chargeMult: card.chargeMult,
      rampTargetId: null,
      rampTime: 0,
      rampMaxMult: card.rampMaxMult,
      spawnCardId: card.spawnCardId,
      spawnInterval: card.spawnInterval,
      spawnTimer: card.spawnInterval ? 2.2 : 0,
      deathDamage: card.deathDamage,
      deathRadius: card.deathRadius,
      attackAnim: 0,
      walkPhase: Math.random() * Math.PI * 2,
    };
    state.units.push(unit);
  }

  state.effects.push({
    id: uid('fx'),
    kind: 'spawn',
    x,
    y,
    radius: card.type === 'building' ? 1.4 : count > 4 ? 1.8 : 1.0,
    color: team === 'player' ? '#0EA5E9' : '#EF4444',
    age: 0,
    duration: 0.45,
  });
}

export function deployCard(
  state: GameState,
  team: Team,
  handIndex: number,
  rawX: number,
  rawY: number
): boolean {
  if (state.phase !== 'playing') return false;
  const deck = team === 'player' ? state.playerDeck : state.enemyDeck;
  if (handIndex < 0 || handIndex >= deck.hand.length) return false;
  const cardId = deck.hand[handIndex];
  const card = CARD_MAP[cardId];
  if (!card) return false;

  const elixir = team === 'player' ? state.playerElixir : state.enemyElixir;
  if (elixir < card.cost) return false;

  const { x, y } = clampDeployPos(state, team, cardId, rawX, rawY);

  // Spend elixir
  if (team === 'player') {
    state.playerElixir -= card.cost;
    state.playerCardsPlayed += 1;
  } else {
    state.enemyElixir -= card.cost;
    state.enemyCardsPlayed += 1;
  }

  // Cycle deck
  const nextCard = deck.queue.shift();
  if (nextCard) {
    deck.hand[handIndex] = nextCard;
    deck.queue.push(cardId);
  }

  if (card.type === 'spell') {
    const king = state.towers.find((t) => t.team === team && t.kind === 'king');
    const sx = king ? king.x : 9;
    const sy = king ? king.y : team === 'player' ? 27 : 3;

    if (card.id === 'zap') {
      // Instant spell
      applySpellImpact(state, team, card, x, y);
    } else {
      state.projectiles.push({
        id: uid('p'),
        team,
        x: sx,
        y: sy,
        startX: sx,
        startY: sy,
        targetX: x,
        targetY: y,
        speed: card.projectileSpeed ?? 16,
        damage: card.spellDamage ?? 300,
        splashRadius: card.spellRadius ?? 2.5,
        color: card.projectileColor ?? '#F97316',
        radius: card.id === 'fireball' ? 0.55 : 0.4,
        isSpell: true,
        crownTowerMult: card.crownTowerMult ?? 0.35,
        stunDuration: card.stunDuration,
        knockback: card.knockback,
        arcHeight: card.id === 'fireball' ? 3.2 : 2.2,
        progress: 0,
      });
    }
  } else {
    spawnUnitsFromCard(state, team, card, x, y);
  }

  return true;
}

function damageTower(state: GameState, tower: Tower, dmg: number): void {
  if (tower.destroyed) return;
  tower.hp = Math.max(0, tower.hp - dmg);
  tower.hitFlash = 0.16;

  // King tower activates when hit
  if (tower.kind === 'king' && !tower.active) {
    tower.active = true;
  }

  if (tower.hp <= 0) {
    tower.destroyed = true;
    state.effects.push({
      id: uid('fx'),
      kind: 'explosion',
      x: tower.x,
      y: tower.y,
      radius: 2.6,
      color: '#F59E0B',
      age: 0,
      duration: 0.75,
    });
    state.effects.push({
      id: uid('fx'),
      kind: 'text',
      x: tower.x,
      y: tower.y - 1,
      radius: 1,
      color: '#F59E0B',
      text: '👑 摧毁!',
      age: 0,
      duration: 1.4,
    });

    // Wake own King Tower if a Princess tower fell
    const king = state.towers.find((t) => t.team === tower.team && t.kind === 'king');
    if (king) king.active = true;

    // Award crowns
    if (tower.kind === 'king') {
      if (tower.team === 'enemy') {
        state.playerCrowns = 3;
        state.winner = 'player';
        state.endReason = '三冠完胜！成功摧毁敌方国王塔';
      } else {
        state.enemyCrowns = 3;
        state.winner = 'enemy';
        state.endReason = '我方国王塔沦陷';
      }
      state.phase = 'ended';
    } else {
      if (tower.team === 'enemy') {
        state.playerCrowns = Math.min(3, state.playerCrowns + 1);
      } else {
        state.enemyCrowns = Math.min(3, state.enemyCrowns + 1);
      }
      // Sudden death overtime ends immediately upon taking a tower
      if (state.overtime && state.playerCrowns !== state.enemyCrowns) {
        state.winner = state.playerCrowns > state.enemyCrowns ? 'player' : 'enemy';
        state.endReason =
          state.winner === 'player'
            ? '加时赛绝杀！率先攻破敌方防御塔'
            : '加时赛惜败，敌方率先破塔';
        state.phase = 'ended';
      }
    }
  }
}

function damageUnit(
  state: GameState,
  unit: Unit,
  dmg: number,
  options?: {
    stunDuration?: number;
    slowDuration?: number;
    knockbackFrom?: { x: number; y: number; force: number };
  }
): void {
  if (unit.hp <= 0) return;
  unit.hp -= dmg;
  unit.hitFlash = 0.14;

  if (options?.stunDuration && options.stunDuration > 0) {
    unit.stunTimer = Math.max(unit.stunTimer, options.stunDuration);
    unit.charging = false;
    unit.chargeTimer = 0;
    unit.rampTime = 0;
    unit.rampTargetId = null;
  }
  if (options?.slowDuration && options.slowDuration > 0) {
    unit.slowTimer = Math.max(unit.slowTimer, options.slowDuration);
  }
  if (options?.knockbackFrom && !unit.isBuilding && unit.radius < 0.8) {
    const dx = unit.x - options.knockbackFrom.x;
    const dy = unit.y - options.knockbackFrom.y;
    const d = Math.hypot(dx, dy) || 1;
    unit.x = Math.max(0.8, Math.min(ARENA_W - 0.8, unit.x + (dx / d) * options.knockbackFrom.force));
    unit.y = Math.max(1.0, Math.min(ARENA_H - 1.0, unit.y + (dy / d) * options.knockbackFrom.force));
  }
}

function applySpellImpact(
  state: GameState,
  team: Team,
  card: CardDef,
  x: number,
  y: number
): void {
  const radius = card.spellRadius ?? 2.5;
  const dmg = card.spellDamage ?? 200;
  const towerDmg = Math.round(dmg * (card.crownTowerMult ?? 0.35));

  state.effects.push({
    id: uid('fx'),
    kind: card.id === 'zap' ? 'zap' : 'explosion',
    x,
    y,
    radius,
    color: card.projectileColor ?? '#F97316',
    age: 0,
    duration: card.id === 'zap' ? 0.35 : 0.55,
  });

  for (const u of state.units) {
    if (u.team === team || u.hp <= 0) continue;
    const d = Math.hypot(u.x - x, u.y - y);
    if (d <= radius + u.radius) {
      damageUnit(state, u, dmg, {
        stunDuration: card.stunDuration,
        knockbackFrom: card.knockback ? { x, y, force: card.knockback } : undefined,
      });
    }
  }

  for (const t of state.towers) {
    if (t.team === team || t.destroyed) continue;
    const d = Math.hypot(t.x - x, t.y - y);
    if (d <= radius + t.radius) {
      damageTower(state, t, towerDmg);
    }
  }
}

function applySplashDamage(
  state: GameState,
  attackerTeam: Team,
  x: number,
  y: number,
  radius: number,
  dmg: number,
  targets: 'all' | 'ground' | 'buildings',
  options?: {
    crownTowerMult?: number;
    stunDuration?: number;
    slowDuration?: number;
    knockback?: number;
    color?: string;
  }
): void {
  state.effects.push({
    id: uid('fx'),
    kind: options?.slowDuration ? 'freeze' : 'explosion',
    x,
    y,
    radius,
    color: options?.color ?? '#F97316',
    age: 0,
    duration: 0.4,
  });

  const towerMult = options?.crownTowerMult ?? 1;

  for (const u of state.units) {
    if (u.team === attackerTeam || u.hp <= 0) continue;
    if (targets === 'ground' && u.movement === 'air') continue;
    if (targets === 'buildings' && !u.isBuilding) continue;
    const d = Math.hypot(u.x - x, u.y - y);
    if (d <= radius + u.radius) {
      damageUnit(state, u, dmg, {
        stunDuration: options?.stunDuration,
        slowDuration: options?.slowDuration,
        knockbackFrom: options?.knockback ? { x, y, force: options.knockback } : undefined,
      });
    }
  }

  for (const t of state.towers) {
    if (t.team === attackerTeam || t.destroyed) continue;
    const d = Math.hypot(t.x - x, t.y - y);
    if (d <= radius + t.radius) {
      damageTower(state, t, Math.round(dmg * towerMult));
    }
  }
}

interface TargetRef {
  kind: 'unit' | 'tower';
  id: string;
  x: number;
  y: number;
  radius: number;
  unit?: Unit;
  tower?: Tower;
}

function findUnitTarget(state: GameState, unit: Unit): TargetRef | null {
  const sightRange = Math.max(6.2, unit.range + 1.2);
  let best: TargetRef | null = null;
  let bestDist = Infinity;

  // 1. Check enemy units (or buildings if unit targets buildings)
  for (const other of state.units) {
    if (other.team === unit.team || other.hp <= 0) continue;
    if (unit.targets === 'buildings' && !other.isBuilding) continue;
    if (unit.targets === 'ground' && other.movement === 'air') continue;

    const d = Math.hypot(other.x - unit.x, other.y - unit.y) - other.radius;
    if (d <= sightRange && d < bestDist) {
      bestDist = d;
      best = {
        kind: 'unit',
        id: other.id,
        x: other.x,
        y: other.y,
        radius: other.radius,
        unit: other,
      };
    }
  }

  if (best) return best;

  // 2. Otherwise target nearest enemy tower (prefer same lane princess tower, then king)
  const enemyTowers = state.towers.filter((t) => t.team !== unit.team && !t.destroyed);
  if (enemyTowers.length === 0) return null;

  let bestTower: Tower | null = null;
  let bestTowerScore = Infinity;
  for (const t of enemyTowers) {
    const d = Math.hypot(t.x - unit.x, t.y - unit.y) - t.radius;
    // Slight preference for princess towers before king tower unless king is closer
    const bias = t.kind === 'king' ? 1.5 : 0;
    if (d + bias < bestTowerScore) {
      bestTowerScore = d + bias;
      bestTower = t;
    }
  }

  if (!bestTower) return null;
  return {
    kind: 'tower',
    id: bestTower.id,
    x: bestTower.x,
    y: bestTower.y,
    radius: bestTower.radius,
    tower: bestTower,
  };
}

function getWaypoint(unit: Unit, tx: number, ty: number): { x: number; y: number } {
  if (unit.movement === 'air') return { x: tx, y: ty };
  // Check if unit needs to cross river
  const unitAbove = unit.y < RIVER_Y - 0.6;
  const unitBelow = unit.y > RIVER_Y + 0.6;
  const targetAbove = ty < RIVER_Y - 0.6;
  const targetBelow = ty > RIVER_Y + 0.6;

  if ((unitBelow && targetAbove) || (unitAbove && targetBelow)) {
    const bridgeX =
      Math.abs(unit.x - BRIDGE_LEFT_X) <= Math.abs(unit.x - BRIDGE_RIGHT_X)
        ? BRIDGE_LEFT_X
        : BRIDGE_RIGHT_X;
    // If not yet aligned with bridge, walk to bridge entrance
    if (Math.abs(unit.x - bridgeX) > BRIDGE_HALF_W * 0.75) {
      const entryY = unitBelow ? RIVER_Y + 1.15 : RIVER_Y - 1.15;
      return { x: bridgeX, y: entryY };
    }
    return { x: bridgeX, y: RIVER_Y };
  }
  return { x: tx, y: ty };
}

function runLocalBotAI(state: GameState, difficulty: BotDifficulty, dt: number): void {
  state.botCooldown -= dt;
  if (state.botCooldown > 0) return;

  const deck = state.enemyDeck;
  const elixir = state.enemyElixir;

  // Difficulty pacing
  const baseDelay =
    difficulty === 'casual' ? 3.8 : difficulty === 'standard' ? 2.1 : 1.15;

  // Inspect player threats on enemy half or approaching bridge
  const playerUnits = state.units.filter((u) => u.team === 'player' && u.hp > 0);
  const leftThreats = playerUnits.filter((u) => u.x < ARENA_W / 2 && u.y < 19.5);
  const rightThreats = playerUnits.filter((u) => u.x >= ARENA_W / 2 && u.y < 19.5);

  const leftThreatPower = leftThreats.reduce((s, u) => s + u.hp + u.damage * 2, 0);
  const rightThreatPower = rightThreats.reduce((s, u) => s + u.hp + u.damage * 2, 0);

  const affordable = deck.hand
    .map((id, idx) => ({ idx, card: CARD_MAP[id] }))
    .filter((item) => item.card && item.card.cost <= elixir);

  if (affordable.length === 0) {
    state.botCooldown = 0.6;
    return;
  }

  // Decide defense vs offense
  const needDefense = leftThreatPower > 450 || rightThreatPower > 450;

  if (needDefense) {
    const lane: 'left' | 'right' = leftThreatPower >= rightThreatPower ? 'left' : 'right';
    const laneThreats = lane === 'left' ? leftThreats : rightThreats;
    const primary = laneThreats.reduce((a, b) => (b.y < a.y ? b : a), laneThreats[0]);
    const hasAir = laneThreats.some((u) => u.movement === 'air');
    const isSwarm = laneThreats.length >= 4;
    const hasBigTank = laneThreats.some((u) => u.hp >= 1500);

    let chosen = affordable[0];
    let bestScore = -999;

    for (const item of affordable) {
      const c = item.card;
      let score = 0;
      if (hasAir && (c.targets === 'all' || c.type === 'spell')) score += 45;
      if (hasAir && c.targets === 'ground') score -= 35;
      if (isSwarm && ((c.splashRadius ?? 0) > 0 || c.id === 'arrows' || c.id === 'zap' || c.id === 'fireball')) {
        score += 55;
      }
      if (hasBigTank && (c.id === 'inferno_tower' || c.id === 'inferno_dragon' || c.id === 'skeleton_army' || c.id === 'mini_pekka' || c.id === 'pekka')) {
        score += 60;
      }
      if (c.type === 'building' && laneThreats.some((u) => u.targets === 'buildings')) {
        score += 50;
      }
      if (difficulty === 'casual') score += Math.random() * 40;
      else if (difficulty === 'standard') score += Math.random() * 14;
      else score += Math.random() * 5;

      if (score > bestScore) {
        bestScore = score;
        chosen = item;
      }
    }

    const deployX =
      chosen.card.type === 'spell'
        ? primary.x
        : chosen.card.type === 'building'
          ? 9 + (lane === 'left' ? -1.4 : 1.4)
          : lane === 'left'
            ? BRIDGE_LEFT_X + (Math.random() - 0.5) * 1.4
            : BRIDGE_RIGHT_X + (Math.random() - 0.5) * 1.4;
    const deployY =
      chosen.card.type === 'spell'
        ? primary.y
        : chosen.card.type === 'building'
          ? 10.4
          : Math.min(13.2, Math.max(7.2, primary.y - 2.6));

    deployCard(state, 'enemy', chosen.idx, deployX, deployY);
    state.botCooldown = baseDelay * (0.75 + Math.random() * 0.45);
    return;
  }

  // Offense: wait until enough elixir (avoid leaking at 9.5+)
  const minOffenseElixir = difficulty === 'casual' ? 7.5 : difficulty === 'standard' ? 6.5 : 5.8;
  if (elixir < minOffenseElixir && elixir < 9.4) {
    state.botCooldown = 0.5;
    return;
  }

  // Prefer tanks/win-conditions or ranged support behind existing push
  const enemyLeftPush = state.units.some((u) => u.team === 'enemy' && u.x < ARENA_W / 2 && u.hp > 900);
  const enemyRightPush = state.units.some((u) => u.team === 'enemy' && u.x >= ARENA_W / 2 && u.hp > 900);

  const playerLeftTower = state.towers.find((t) => t.id === 'player_left');
  const playerRightTower = state.towers.find((t) => t.id === 'player_right');

  let targetLane: 'left' | 'right' = Math.random() < 0.5 ? 'left' : 'right';
  if (enemyLeftPush && !enemyRightPush) targetLane = 'left';
  else if (enemyRightPush && !enemyLeftPush) targetLane = 'right';
  else if (playerLeftTower && playerRightTower) {
    if (!playerLeftTower.destroyed && playerLeftTower.hp < playerRightTower.hp) targetLane = 'left';
    else if (!playerRightTower.destroyed && playerRightTower.hp < playerLeftTower.hp) targetLane = 'right';
  }

  const troopChoices = affordable.filter((a) => a.card.type === 'troop');
  if (troopChoices.length === 0) {
    // Only spells/buildings in hand while near max elixir -> cycle spell on tower or place building
    const pick = affordable[0];
    if (pick.card.type === 'spell') {
      const targetTower =
        targetLane === 'left' && playerLeftTower && !playerLeftTower.destroyed
          ? playerLeftTower
          : playerRightTower && !playerRightTower.destroyed
            ? playerRightTower
            : state.towers.find((t) => t.id === 'player_king')!;
      deployCard(state, 'enemy', pick.idx, targetTower.x, targetTower.y);
    } else {
      deployCard(state, 'enemy', pick.idx, 9, 10.6);
    }
    state.botCooldown = baseDelay;
    return;
  }

  // Pick tank from back, or fast win-con / support at bridge
  const chosen =
    troopChoices.find((t) => (enemyLeftPush || enemyRightPush) && t.card.category === 'ranged') ||
    troopChoices.find((t) => t.card.targets === 'buildings' || t.card.category === 'tank') ||
    troopChoices[Math.floor(Math.random() * troopChoices.length)];

  const isHeavyTank = chosen.card.cost >= 5 && (chosen.card.speed ?? 2) <= 1.8;
  const deployX = targetLane === 'left' ? BRIDGE_LEFT_X : BRIDGE_RIGHT_X;
  const deployY = isHeavyTank ? 4.8 : 13.0;

  deployCard(state, 'enemy', chosen.idx, deployX + (Math.random() - 0.5) * 1.1, deployY);
  state.botCooldown = baseDelay * (0.9 + Math.random() * 0.5);
}

export function stepGameState(
  state: GameState,
  dt: number,
  opponentMode: OpponentMode,
  botDifficulty: BotDifficulty
): void {
  if (state.phase !== 'playing') return;

  const clampedDt = Math.min(dt, 0.05);
  state.elapsedTime += clampedDt;

  // 1. Timer & Elixir rate
  state.timeRemaining = Math.max(0, state.timeRemaining - clampedDt);
  if (!state.overtime) {
    state.elixirRate = state.timeRemaining <= 60 ? 2 : 1;
    if (state.timeRemaining <= 0) {
      if (state.playerCrowns !== state.enemyCrowns) {
        state.winner = state.playerCrowns > state.enemyCrowns ? 'player' : 'enemy';
        state.endReason =
          state.winner === 'player'
            ? `时间结束！以 ${state.playerCrowns}:${state.enemyCrowns} 皇冠优势获胜`
            : `时间结束，敌方以 ${state.enemyCrowns}:${state.playerCrowns} 皇冠胜出`;
        state.phase = 'ended';
        return;
      } else {
        // Enter 60s Sudden Death Overtime (3x Elixir!)
        state.overtime = true;
        state.timeRemaining = 60;
        state.elixirRate = 3;
        state.effects.push({
          id: uid('fx'),
          kind: 'text',
          x: ARENA_W / 2,
          y: RIVER_Y,
          radius: 2,
          color: '#0284C7',
          text: '⚡ 加时骤死赛 · 3倍圣水!',
          age: 0,
          duration: 2.2,
        });
      }
    }
  } else {
    state.elixirRate = 3;
    if (state.timeRemaining <= 0) {
      // Tiebreaker by lowest remaining tower HP / total HP
      const pTotal = state.towers
        .filter((t) => t.team === 'player' && !t.destroyed)
        .reduce((s, t) => s + t.hp, 0);
      const eTotal = state.towers
        .filter((t) => t.team === 'enemy' && !t.destroyed)
        .reduce((s, t) => s + t.hp, 0);
      if (pTotal > eTotal) {
        state.winner = 'player';
        state.endReason = '加时赛决胜判定！我方防御塔剩余总血量更高';
      } else if (eTotal > pTotal) {
        state.winner = 'enemy';
        state.endReason = '加时赛决胜判定，敌方防御塔剩余总血量更高';
      } else {
        state.winner = 'draw';
        state.endReason = '势均力敌，双方握手言和';
      }
      state.phase = 'ended';
      return;
    }
  }

  // 2. Regenerate Elixir
  const elixirGain = BASE_ELIXIR_PER_SEC * state.elixirRate * clampedDt;
  state.playerElixir = Math.min(MAX_ELIXIR, state.playerElixir + elixirGain);
  state.enemyElixir = Math.min(MAX_ELIXIR, state.enemyElixir + elixirGain);

  // 3. Local Bot AI (runs in 'bot' mode; in 'llm' mode, also acts as emergency defense if enemy elixir hits 9.8 so LLM latency never causes AFK)
  if (opponentMode === 'bot') {
    runLocalBotAI(state, botDifficulty, clampedDt);
  } else if (state.enemyElixir >= 9.7) {
    runLocalBotAI(state, 'standard', clampedDt);
  }

  // 4. Update Towers
  for (const t of state.towers) {
    if (t.hitFlash > 0) t.hitFlash = Math.max(0, t.hitFlash - clampedDt);
    if (t.destroyed || !t.active) continue;
    if (t.cooldown > 0) {
      t.cooldown -= clampedDt;
      continue;
    }

    // Find closest enemy unit in range
    let target: Unit | null = null;
    let bestD = Infinity;
    for (const u of state.units) {
      if (u.team === t.team || u.hp <= 0 || u.deployTimer > 0) continue;
      const d = Math.hypot(u.x - t.x, u.y - t.y);
      if (d <= t.range + u.radius && d < bestD) {
        bestD = d;
        target = u;
      }
    }

    if (target) {
      t.cooldown = t.hitSpeed;
      state.projectiles.push({
        id: uid('p'),
        team: t.team,
        x: t.x,
        y: t.y - 0.6,
        startX: t.x,
        startY: t.y - 0.6,
        targetX: target.x,
        targetY: target.y,
        targetId: target.id,
        speed: 19,
        damage: t.damage,
        splashRadius: 0,
        color: t.team === 'player' ? '#0284C7' : '#DC2626',
        radius: 0.24,
        progress: 0,
      });
    }
  }

  // 5. Update Units
  const newlySpawned: { team: Team; cardId: string; x: number; y: number }[] = [];

  for (const u of state.units) {
    if (u.hp <= 0) continue;
    if (u.hitFlash > 0) u.hitFlash = Math.max(0, u.hitFlash - clampedDt);
    if (u.attackAnim > 0) u.attackAnim = Math.max(0, u.attackAnim - clampedDt * 3.5);

    if (u.deployTimer > 0) {
      u.deployTimer = Math.max(0, u.deployTimer - clampedDt);
      continue;
    }

    // Building decay
    if (u.isBuilding && u.lifetime !== undefined && u.maxLifetime) {
      u.lifetime -= clampedDt;
      const decayDmg = (u.maxHp / u.maxLifetime) * clampedDt;
      u.hp -= decayDmg;
      if (u.hp <= 0 || u.lifetime <= 0) {
        u.hp = 0;
        continue;
      }
    }

    if (u.stunTimer > 0) {
      u.stunTimer = Math.max(0, u.stunTimer - clampedDt);
      continue;
    }

    const slowFactor = u.slowTimer > 0 ? 0.65 : 1.0;
    if (u.slowTimer > 0) {
      u.slowTimer = Math.max(0, u.slowTimer - clampedDt);
    }

    // Witch periodic skeleton spawn
    if (u.spawnCardId && u.spawnInterval) {
      u.spawnTimer -= clampedDt;
      if (u.spawnTimer <= 0) {
        u.spawnTimer = u.spawnInterval;
        newlySpawned.push({
          team: u.team,
          cardId: u.spawnCardId,
          x: u.x,
          y: u.y + (u.team === 'player' ? -0.9 : 0.9),
        });
      }
    }

    if (u.cooldown > 0) {
      u.cooldown -= clampedDt * slowFactor;
    }

    const target = findUnitTarget(state, u);
    if (!target) {
      u.rampTargetId = null;
      u.rampTime = 0;
      continue;
    }

    const dx = target.x - u.x;
    const dy = target.y - u.y;
    const distEdge = Math.hypot(dx, dy) - target.radius - u.radius;
    u.facing = dy < 0 ? -1 : 1;

    if (distEdge <= u.range) {
      // Attack!
      if (u.rampMaxMult) {
        // Inferno continuous beam ramping
        if (u.rampTargetId === target.id) {
          u.rampTime = Math.min(4.0, u.rampTime + clampedDt);
        } else {
          u.rampTargetId = target.id;
          u.rampTime = 0;
        }
        // Emit beam visual every frame
        state.effects.push({
          id: uid('fx'),
          kind: 'beam',
          x: u.x,
          y: u.y,
          x2: target.x,
          y2: target.y,
          radius: 0.14 + (u.rampTime / 4.0) * 0.28,
          color: u.rampTime > 2.2 ? '#EF4444' : '#F97316',
          age: 0,
          duration: 0.07,
        });
      }

      if (u.cooldown <= 0) {
        u.cooldown = u.hitSpeed;
        u.attackAnim = 1;

        let dmg = u.damage;
        if (u.charging && u.chargeMult) {
          dmg = Math.round(dmg * u.chargeMult);
          u.charging = false;
          u.chargeTimer = 0;
          state.effects.push({
            id: uid('fx'),
            kind: 'text',
            x: target.x,
            y: target.y - 0.8,
            radius: 1,
            color: '#D97706',
            text: '⚡ 冲锋暴击!',
            age: 0,
            duration: 0.85,
          });
        } else if (u.rampMaxMult) {
          const mult = 1 + (u.rampTime / 4.0) * (u.rampMaxMult - 1);
          dmg = Math.round(dmg * mult);
        }

        const card = CARD_MAP[u.cardId];
        const isRanged = u.range > 1.8 && !u.rampMaxMult;

        if (isRanged) {
          state.projectiles.push({
            id: uid('p'),
            team: u.team,
            x: u.x,
            y: u.y,
            startX: u.x,
            startY: u.y,
            targetX: target.x,
            targetY: target.y,
            targetId: target.id,
            speed: card?.projectileSpeed ?? 15,
            damage: dmg,
            splashRadius: u.splashRadius,
            color: card?.projectileColor ?? '#38BDF8',
            radius: u.splashRadius > 0 ? 0.34 : 0.2,
            slowDuration: card?.slowDuration,
            progress: 0,
          });
        } else {
          // Melee or Beam instant hit
          if (u.splashRadius > 0) {
            applySplashDamage(state, u.team, u.x, u.y, u.splashRadius, dmg, u.targets, {
              color: '#F97316',
            });
          } else {
            if (target.kind === 'unit' && target.unit) {
              damageUnit(state, target.unit, dmg);
            } else if (target.kind === 'tower' && target.tower) {
              damageTower(state, target.tower, dmg);
            }
            if (!u.rampMaxMult) {
              state.effects.push({
                id: uid('fx'),
                kind: 'slash',
                x: target.x,
                y: target.y,
                radius: 0.55,
                color: u.team === 'player' ? '#0EA5E9' : '#EF4444',
                age: 0,
                duration: 0.2,
              });
            }
          }
        }
      }
    } else if (!u.isBuilding && u.speed > 0) {
      // Move toward waypoint
      u.rampTargetId = null;
      u.rampTime = 0;

      if (u.chargeSpeed) {
        u.chargeTimer += clampedDt * slowFactor;
        if (u.chargeTimer >= 2.1) u.charging = true;
      }

      const wp = getWaypoint(u, target.x, target.y);
      const wx = wp.x - u.x;
      const wy = wp.y - u.y;
      const wd = Math.hypot(wx, wy) || 1;
      const moveSpeed = (u.charging && u.chargeSpeed ? u.chargeSpeed : u.speed) * slowFactor;
      const step = Math.min(wd, moveSpeed * clampedDt);

      u.x += (wx / wd) * step;
      u.y += (wy / wd) * step;
      u.walkPhase += clampedDt * moveSpeed * 4.5;
    }
  }

  // Spawn witch skeletons
  for (const s of newlySpawned) {
    const token = CARD_MAP[s.cardId];
    if (token) {
      spawnUnitsFromCard(state, s.team, token, s.x, s.y, 0.25);
    }
  }

  // Gentle unit separation so units don't stack identically
  for (let i = 0; i < state.units.length; i++) {
    const a = state.units[i];
    if (a.hp <= 0 || a.isBuilding) continue;
    for (let j = i + 1; j < state.units.length; j++) {
      const b = state.units[j];
      if (b.hp <= 0 || b.isBuilding || a.movement !== b.movement) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const minD = (a.radius + b.radius) * 0.85;
      if (d > 0.001 && d < minD) {
        const push = (minD - d) * 0.35;
        const nx = dx / d;
        const ny = dy / d;
        a.x = Math.max(0.7, Math.min(ARENA_W - 0.7, a.x - nx * push));
        a.y = Math.max(1.0, Math.min(ARENA_H - 1.0, a.y - ny * push));
        b.x = Math.max(0.7, Math.min(ARENA_W - 0.7, b.x + nx * push));
        b.y = Math.max(1.0, Math.min(ARENA_H - 1.0, b.y + ny * push));
      }
    }
  }

  // 6. Update Projectiles
  const aliveProjectiles: Projectile[] = [];
  for (const p of state.projectiles) {
    // Homing update if target still alive
    if (p.targetId && !p.isSpell) {
      const tu = state.units.find((u) => u.id === p.targetId && u.hp > 0);
      const tt = state.towers.find((t) => t.id === p.targetId && !t.destroyed);
      if (tu) {
        p.targetX = tu.x;
        p.targetY = tu.y;
      } else if (tt) {
        p.targetX = tt.x;
        p.targetY = tt.y;
      }
    }

    const totalDist = Math.max(0.1, Math.hypot(p.targetX - p.startX, p.targetY - p.startY));
    p.progress += (p.speed * clampedDt) / totalDist;

    if (p.progress >= 1) {
      if (p.isSpell) {
        applySplashDamage(state, p.team, p.targetX, p.targetY, p.splashRadius, p.damage, 'all', {
          crownTowerMult: p.crownTowerMult ?? 0.35,
          stunDuration: p.stunDuration,
          knockback: p.knockback,
          color: p.color,
        });
      } else if (p.splashRadius > 0) {
        applySplashDamage(state, p.team, p.targetX, p.targetY, p.splashRadius, p.damage, 'all', {
          slowDuration: p.slowDuration,
          color: p.color,
        });
      } else {
        const tu = state.units.find((u) => u.id === p.targetId && u.hp > 0);
        const tt = state.towers.find((t) => t.id === p.targetId && !t.destroyed);
        if (tu) {
          damageUnit(state, tu, p.damage, { slowDuration: p.slowDuration });
        } else if (tt) {
          damageTower(state, tt, p.damage);
        }
      }
    } else {
      p.x = p.startX + (p.targetX - p.startX) * p.progress;
      p.y = p.startY + (p.targetY - p.startY) * p.progress;
      aliveProjectiles.push(p);
    }
  }
  state.projectiles = aliveProjectiles;

  // 7. Handle Unit Deaths (including Balloon death bomb)
  const remainingUnits: Unit[] = [];
  for (const u of state.units) {
    if (u.hp <= 0) {
      if (u.deathDamage && u.deathRadius) {
        applySplashDamage(state, u.team, u.x, u.y, u.deathRadius, u.deathDamage, 'all', {
          color: '#E11D48',
        });
      } else {
        state.effects.push({
          id: uid('fx'),
          kind: 'ring',
          x: u.x,
          y: u.y,
          radius: u.radius * 1.4,
          color: u.team === 'player' ? '#7DD3FC' : '#FCA5A5',
          age: 0,
          duration: 0.28,
        });
      }
    } else {
      remainingUnits.push(u);
    }
  }
  state.units = remainingUnits;

  // 8. Update Visual Effects
  const nextFx: VisualEffect[] = [];
  for (const fx of state.effects) {
    fx.age += clampedDt;
    if (fx.age < fx.duration) {
      nextFx.push(fx);
    }
  }
  state.effects = nextFx;
}
