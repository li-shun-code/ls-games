import React, { useEffect, useRef, useState } from 'react';
import { CARD_MAP } from './cards';
import {
  ARENA_H,
  ARENA_W,
  BRIDGE_HALF_W,
  BRIDGE_LEFT_X,
  BRIDGE_RIGHT_X,
  isValidDeployPos,
  RIVER_Y,
} from './engine';
import { GameState, Tower, Unit } from './types';

interface ArenaCanvasProps {
  stateRef: React.MutableRefObject<GameState>;
  selectedCardId: string | null;
  onDeployAt: (worldX: number, worldY: number) => void;
}

export const ArenaCanvas: React.FC<ArenaCanvasProps> = ({
  stateRef,
  selectedCardId,
  onDeployAt,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const selectedCardRef = useRef<string | null>(selectedCardId);
  const hoverPosRef = useRef<{ x: number; y: number } | null>(null);
  const [, setReady] = useState(false);

  useEffect(() => {
    selectedCardRef.current = selectedCardId;
  }, [selectedCardId]);

  const clientToWorld = (clientX: number, clientY: number): { x: number; y: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const nx = (clientX - rect.left) / rect.width;
    const ny = (clientY - rect.top) / rect.height;
    return {
      x: nx * ARENA_W,
      y: ny * ARENA_H,
    };
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    setReady(true);

    let rafId = 0;

    const render = () => {
      const state = stateRef.current;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const targetW = Math.max(1, Math.round(rect.width * dpr));
      const targetH = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const scaleX = canvas.width / ARENA_W;
      const scaleY = canvas.height / ARENA_H;
      const unitScale = Math.min(scaleX, scaleY);

      ctx.save();
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // 1. Grass Checkerboard Arena Floor
      const tileW = canvas.width / 12;
      const tileH = canvas.height / 20;
      for (let r = 0; r < 20; r++) {
        for (let c = 0; c < 12; c++) {
          ctx.fillStyle = (r + c) % 2 === 0 ? '#74B852' : '#69AD48';
          ctx.fillRect(c * tileW, r * tileH, Math.ceil(tileW), Math.ceil(tileH));
        }
      }

      // Subtle arena stone paths along lanes
      ctx.fillStyle = 'rgba(241, 228, 195, 0.42)';
      const laneW = 1.9 * scaleX;
      ctx.fillRect((BRIDGE_LEFT_X - 0.95) * scaleX, 5.8 * scaleY, laneW, 18.4 * scaleY);
      ctx.fillRect((BRIDGE_RIGHT_X - 0.95) * scaleX, 5.8 * scaleY, laneW, 18.4 * scaleY);
      // Connecting back paths to King Towers
      ctx.fillRect(BRIDGE_LEFT_X * scaleX, 5.8 * scaleY, (BRIDGE_RIGHT_X - BRIDGE_LEFT_X) * scaleX, 1.3 * scaleY);
      ctx.fillRect(BRIDGE_LEFT_X * scaleX, 22.9 * scaleY, (BRIDGE_RIGHT_X - BRIDGE_LEFT_X) * scaleX, 1.3 * scaleY);

      // 2. Animated Blue River
      const riverTop = (RIVER_Y - 0.85) * scaleY;
      const riverH = 1.7 * scaleY;
      const riverGrad = ctx.createLinearGradient(0, riverTop, 0, riverTop + riverH);
      riverGrad.addColorStop(0, '#0284C7');
      riverGrad.addColorStop(0.5, '#38BDF8');
      riverGrad.addColorStop(1, '#0369A1');
      ctx.fillStyle = riverGrad;
      ctx.fillRect(0, riverTop, canvas.width, riverH);

      // River banks
      ctx.fillStyle = '#B48A5A';
      ctx.fillRect(0, riverTop - 3 * dpr, canvas.width, 3 * dpr);
      ctx.fillRect(0, riverTop + riverH, canvas.width, 3 * dpr);

      // Animated water shimmer ripples
      const t = state.elapsedTime;
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.55)';
      ctx.lineWidth = 1.5 * dpr;
      for (let i = 0; i < 6; i++) {
        const rx = (((i * 3.4 + t * 0.9) % ARENA_W) * scaleX);
        const ry = (RIVER_Y + (i % 2 === 0 ? -0.25 : 0.25)) * scaleY;
        ctx.beginPath();
        ctx.moveTo(rx - 10 * dpr, ry);
        ctx.lineTo(rx + 10 * dpr, ry);
        ctx.stroke();
      }

      // 3. Two Wooden/Stone Bridges
      for (const bx of [BRIDGE_LEFT_X, BRIDGE_RIGHT_X]) {
        const x0 = (bx - BRIDGE_HALF_W) * scaleX;
        const bw = BRIDGE_HALF_W * 2 * scaleX;
        const y0 = (RIVER_Y - 1.15) * scaleY;
        const bh = 2.3 * scaleY;

        ctx.fillStyle = '#926239';
        ctx.fillRect(x0, y0, bw, bh);
        // Planks
        ctx.strokeStyle = '#6B4226';
        ctx.lineWidth = 1.5 * dpr;
        for (let p = 1; p < 5; p++) {
          const py = y0 + (bh * p) / 5;
          ctx.beginPath();
          ctx.moveTo(x0, py);
          ctx.lineTo(x0 + bw, py);
          ctx.stroke();
        }
        // Stone side rails
        ctx.fillStyle = '#CBD5E1';
        ctx.fillRect(x0 - 3 * dpr, y0, 4 * dpr, bh);
        ctx.fillRect(x0 + bw - 1 * dpr, y0, 4 * dpr, bh);
      }

      // 4. Deployment Zone Highlight when a card is selected
      const selId = selectedCardRef.current;
      const selCard = selId ? CARD_MAP[selId] : null;
      if (selCard && state.phase === 'playing') {
        if (selCard.type === 'spell') {
          ctx.fillStyle = 'rgba(14, 165, 233, 0.08)';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        } else {
          // Highlight forbidden upper zone in translucent red
          const enemyLeftDown = state.towers.find((tw) => tw.id === 'enemy_left')?.destroyed;
          const enemyRightDown = state.towers.find((tw) => tw.id === 'enemy_right')?.destroyed;

          ctx.fillStyle = 'rgba(239, 68, 68, 0.18)';
          if (!enemyLeftDown) {
            ctx.fillRect(0, 0, canvas.width / 2, (RIVER_Y + 0.85) * scaleY);
          } else {
            ctx.fillRect(0, 0, canvas.width / 2, 10.2 * scaleY);
          }
          if (!enemyRightDown) {
            ctx.fillRect(canvas.width / 2, 0, canvas.width / 2, (RIVER_Y + 0.85) * scaleY);
          } else {
            ctx.fillRect(canvas.width / 2, 0, canvas.width / 2, 10.2 * scaleY);
          }

          // Dashed boundary line on valid side
          ctx.strokeStyle = 'rgba(224, 242, 254, 0.85)';
          ctx.lineWidth = 2 * dpr;
          ctx.setLineDash([6 * dpr, 5 * dpr]);
          ctx.beginPath();
          ctx.moveTo(0, (RIVER_Y + 0.9) * scaleY);
          ctx.lineTo(canvas.width, (RIVER_Y + 0.9) * scaleY);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Hover preview reticle
        const hp = hoverPosRef.current;
        if (hp) {
          const valid = isValidDeployPos(state, 'player', selCard.id, hp.x, hp.y);
          const hx = hp.x * scaleX;
          const hy = hp.y * scaleY;
          const previewR =
            (selCard.type === 'spell'
              ? selCard.spellRadius ?? 2.5
              : selCard.type === 'building'
                ? selCard.range ?? 5.5
                : (selCard.radius ?? 0.6) * 1.9) * unitScale;

          ctx.beginPath();
          ctx.arc(hx, hy, previewR, 0, Math.PI * 2);
          ctx.fillStyle = valid ? 'rgba(56, 189, 248, 0.22)' : 'rgba(239, 68, 68, 0.24)';
          ctx.fill();
          ctx.strokeStyle = valid ? '#E0F2FE' : '#FCA5A5';
          ctx.lineWidth = 2 * dpr;
          ctx.stroke();
        }
      }

      // 5. Draw Towers
      for (const tower of state.towers) {
        drawTower(ctx, tower, scaleX, scaleY, unitScale, dpr);
      }

      // 6. Draw Ground Units (sorted by Y for depth)
      const groundUnits = state.units
        .filter((u) => u.movement === 'ground')
        .sort((a, b) => a.y - b.y);
      for (const u of groundUnits) {
        drawUnit(ctx, u, scaleX, scaleY, unitScale, dpr, false);
      }

      // 7. Draw Air Units (elevated with drop shadow)
      const airUnits = state.units
        .filter((u) => u.movement === 'air')
        .sort((a, b) => a.y - b.y);
      for (const u of airUnits) {
        drawUnit(ctx, u, scaleX, scaleY, unitScale, dpr, true);
      }

      // 8. Draw Projectiles
      for (const p of state.projectiles) {
        const px = p.x * scaleX;
        const arcOffset = p.arcHeight
          ? Math.sin(p.progress * Math.PI) * p.arcHeight * scaleY
          : 0;
        const py = p.y * scaleY - arcOffset;

        // Shadow on ground for arcing spells
        if (p.arcHeight) {
          ctx.beginPath();
          ctx.ellipse(px, p.y * scaleY, p.radius * unitScale * 0.9, p.radius * unitScale * 0.45, 0, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
          ctx.fill();
        }

        ctx.beginPath();
        ctx.arc(px, py, Math.max(3 * dpr, p.radius * unitScale), 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.4 * dpr;
        ctx.stroke();
      }

      // 9. Draw Visual Effects
      for (const fx of state.effects) {
        const prog = fx.age / fx.duration;
        const alpha = Math.max(0, 1 - prog);
        const fxX = fx.x * scaleX;
        const fxY = fx.y * scaleY;

        if (fx.kind === 'beam' && fx.x2 !== undefined && fx.y2 !== undefined) {
          ctx.save();
          ctx.strokeStyle = fx.color;
          ctx.lineWidth = Math.max(2 * dpr, fx.radius * unitScale);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(fxX, fxY);
          ctx.lineTo(fx.x2 * scaleX, fx.y2 * scaleY);
          ctx.stroke();
          ctx.strokeStyle = '#FEF08A';
          ctx.lineWidth = Math.max(1 * dpr, fx.radius * unitScale * 0.45);
          ctx.stroke();
          ctx.restore();
        } else if (fx.kind === 'explosion' || fx.kind === 'freeze') {
          const r = fx.radius * unitScale * (0.45 + prog * 0.65);
          ctx.save();
          ctx.globalAlpha = alpha * 0.55;
          ctx.beginPath();
          ctx.arc(fxX, fxY, r, 0, Math.PI * 2);
          ctx.fillStyle = fx.color;
          ctx.fill();
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = fx.kind === 'freeze' ? '#E0F2FE' : '#FEF08A';
          ctx.lineWidth = 2.5 * dpr;
          ctx.stroke();
          ctx.restore();
        } else if (fx.kind === 'zap') {
          const r = fx.radius * unitScale;
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.beginPath();
          ctx.arc(fxX, fxY, r, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(56, 189, 248, 0.32)';
          ctx.fill();
          ctx.strokeStyle = '#E0F2FE';
          ctx.lineWidth = 2.5 * dpr;
          ctx.stroke();
          // Lightning bolt lines
          ctx.beginPath();
          ctx.moveTo(fxX, fxY - r * 1.1);
          ctx.lineTo(fxX - 8 * dpr, fxY - 4 * dpr);
          ctx.lineTo(fxX + 6 * dpr, fxY + 4 * dpr);
          ctx.lineTo(fxX - 4 * dpr, fxY + r * 0.6);
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 3 * dpr;
          ctx.stroke();
          ctx.restore();
        } else if (fx.kind === 'spawn' || fx.kind === 'ring') {
          const r = fx.radius * unitScale * (0.4 + prog * 0.75);
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.beginPath();
          ctx.arc(fxX, fxY, r, 0, Math.PI * 2);
          ctx.strokeStyle = fx.color;
          ctx.lineWidth = 2.5 * dpr;
          ctx.stroke();
          ctx.restore();
        } else if (fx.kind === 'slash') {
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 2.5 * dpr;
          const r = fx.radius * unitScale;
          ctx.beginPath();
          ctx.arc(fxX, fxY, r, -0.7, 0.9);
          ctx.stroke();
          ctx.restore();
        } else if (fx.kind === 'text' && fx.text) {
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.font = `bold ${Math.round(13 * dpr)}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.lineWidth = 3 * dpr;
          ctx.strokeStyle = 'rgba(15, 23, 42, 0.75)';
          ctx.strokeText(fx.text, fxX, fxY - prog * 22 * dpr);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(fx.text, fxX, fxY - prog * 22 * dpr);
          ctx.restore();
        }
      }

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [stateRef]);

  return (
    <canvas
      ref={canvasRef}
      onPointerMove={(e) => {
        if (!selectedCardRef.current) {
          hoverPosRef.current = null;
          return;
        }
        hoverPosRef.current = clientToWorld(e.clientX, e.clientY);
      }}
      onPointerLeave={() => {
        hoverPosRef.current = null;
      }}
      onPointerDown={(e) => {
        if (!selectedCardRef.current) return;
        const pos = clientToWorld(e.clientX, e.clientY);
        if (pos) {
          onDeployAt(pos.x, pos.y);
          hoverPosRef.current = null;
        }
      }}
      className={`w-full h-full block rounded-2xl shadow-inner select-none touch-none ${
        selectedCardId ? 'cursor-crosshair' : 'cursor-default'
      }`}
    />
  );
};

function drawTower(
  ctx: CanvasRenderingContext2D,
  tower: Tower,
  scaleX: number,
  scaleY: number,
  unitScale: number,
  dpr: number
): void {
  const cx = tower.x * scaleX;
  const cy = tower.y * scaleY;
  const r = tower.radius * unitScale;

  if (tower.destroyed) {
    // Rubble crater
    ctx.save();
    ctx.fillStyle = 'rgba(71, 85, 105, 0.55)';
    ctx.beginPath();
    ctx.ellipse(cx, cy, r * 0.95, r * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#94A3B8';
    ctx.fillRect(cx - r * 0.4, cy - r * 0.2, r * 0.35, r * 0.25);
    ctx.fillRect(cx + r * 0.1, cy - r * 0.1, r * 0.3, r * 0.22);
    ctx.restore();
    return;
  }

  const isPlayer = tower.team === 'player';
  const roofColor = tower.hitFlash > 0 ? '#FFFFFF' : isPlayer ? '#0284C7' : '#DC2626';
  const rimColor = isPlayer ? '#0369A1' : '#991B1B';

  ctx.save();
  // Drop shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + r * 0.35, r * 1.05, r * 0.7, 0, 0, Math.PI * 2);
  ctx.fill();

  // Stone Base
  ctx.fillStyle = '#E2E8F0';
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 2 * dpr;
  const box = r * 1.55;
  ctx.beginPath();
  ctx.roundRect(cx - box / 2, cy - box / 2, box, box, 6 * dpr);
  ctx.fill();
  ctx.stroke();

  // Team Roof
  ctx.fillStyle = roofColor;
  ctx.strokeStyle = rimColor;
  ctx.lineWidth = 2 * dpr;
  const inner = box * 0.74;
  ctx.beginPath();
  ctx.roundRect(cx - inner / 2, cy - inner / 2, inner, inner, 4 * dpr);
  ctx.fill();
  ctx.stroke();

  // Crown or Cannon Emblem
  ctx.font = `${Math.round(r * (tower.kind === 'king' ? 0.9 : 0.75))}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(tower.kind === 'king' ? '👑' : '🏰', cx, cy + 1 * dpr);

  // HP Bar
  const barW = r * 2.15;
  const barH = 5.5 * dpr;
  const barX = cx - barW / 2;
  const barY = cy - r * 1.15 - barH;
  const ratio = Math.max(0, Math.min(1, tower.hp / tower.maxHp));

  ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
  ctx.fillRect(barX - 1 * dpr, barY - 1 * dpr, barW + 2 * dpr, barH + 2 * dpr);
  ctx.fillStyle = isPlayer ? '#38BDF8' : '#F87171';
  ctx.fillRect(barX, barY, barW * ratio, barH);

  // Numeric HP label
  ctx.font = `bold ${Math.round(8.5 * dpr)}px system-ui, sans-serif`;
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(`${Math.ceil(tower.hp)}`, cx, barY - 1 * dpr);
  ctx.restore();
}

function drawUnit(
  ctx: CanvasRenderingContext2D,
  u: Unit,
  scaleX: number,
  scaleY: number,
  unitScale: number,
  dpr: number,
  isAir: boolean
): void {
  const card = CARD_MAP[u.cardId];
  const bob = u.isBuilding ? 0 : Math.sin(u.walkPhase) * 1.8 * dpr;
  const lift = isAir ? 10 * dpr : 0;
  const cx = u.x * scaleX;
  const cy = u.y * scaleY - lift + bob;
  const r = Math.max(6 * dpr, u.radius * unitScale);
  const isPlayer = u.team === 'player';

  ctx.save();

  // Ground shadow
  ctx.fillStyle = isAir ? 'rgba(15, 23, 42, 0.22)' : 'rgba(15, 23, 42, 0.3)';
  ctx.beginPath();
  ctx.ellipse(
    cx,
    u.y * scaleY + (isAir ? 3 * dpr : r * 0.45),
    r * (isAir ? 0.85 : 0.95),
    r * 0.48,
    0,
    0,
    Math.PI * 2
  );
  ctx.fill();

  // Deploy timer ring
  if (u.deployTimer > 0) {
    ctx.globalAlpha = 0.65;
  }

  // Prince charge golden aura
  if (u.charging) {
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.28, 0, Math.PI * 2);
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 2.5 * dpr;
    ctx.stroke();
  }

  // Attack pulse scale
  const pulse = u.attackAnim > 0 ? 1 + u.attackAnim * 0.16 : 1;

  // Body badge (circle for troops, octagon/rounded square for buildings)
  ctx.fillStyle =
    u.hitFlash > 0
      ? '#FFFFFF'
      : u.slowTimer > 0
        ? '#7DD3FC'
        : isPlayer
          ? '#E0F2FE'
          : '#FEE2E2';
  ctx.strokeStyle = isPlayer ? '#0284C7' : '#DC2626';
  ctx.lineWidth = 2.2 * dpr;

  if (u.isBuilding) {
    const s = r * 1.75 * pulse;
    ctx.beginPath();
    ctx.roundRect(cx - s / 2, cy - s / 2, s, s, 5 * dpr);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(cx, cy, r * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Unit Emoji Icon
  ctx.font = `${Math.round(r * 1.25)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(card?.emoji ?? '⚔️', cx, cy + 0.5 * dpr);

  // Stun indicator
  if (u.stunTimer > 0) {
    ctx.font = `${Math.round(9 * dpr)}px system-ui, sans-serif`;
    ctx.fillText('⚡', cx + r * 0.8, cy - r * 0.8);
  }

  // Health bar (shown when damaged or for large units/buildings)
  if (u.hp < u.maxHp || u.maxHp >= 900 || u.isBuilding) {
    const barW = Math.max(18 * dpr, r * 2.1);
    const barH = 3.6 * dpr;
    const bx = cx - barW / 2;
    const by = cy - r - 6 * dpr;
    const ratio = Math.max(0, Math.min(1, u.hp / u.maxHp));

    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.fillRect(bx - 0.8 * dpr, by - 0.8 * dpr, barW + 1.6 * dpr, barH + 1.6 * dpr);
    ctx.fillStyle = isPlayer ? '#0EA5E9' : '#EF4444';
    ctx.fillRect(bx, by, barW * ratio, barH);
  }

  ctx.restore();
}
