import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  SHIELD_DURATION_MS,
  getAvatarExpression,
} from './rules';
import type { AvatarExpression, FloatingText, PlayerState } from './types';

export interface RenderParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface DrawAvatarOptions {
  x: number;
  y: number;
  radius: number;
  color: string;
  alpha: number;
  dirX: number;
  dirY: number;
  score: number;
  status: PlayerState['status'];
  isLeader: boolean;
  isLocal?: boolean;
  name?: string;
  showLabel?: boolean;
  nowMs: number;
  shieldRemainingMs?: number;
  gaitPhase?: number;
  hitFlash?: boolean;
  expressionOverride?: AvatarExpression;
}

function drawCrown(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  nowMs: number
): void {
  const bob = Math.sin(nowMs * 0.0055) * 2.5;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.scale(scale, scale);

  // Crown base silhouette
  ctx.beginPath();
  ctx.moveTo(-14, 6);
  ctx.lineTo(-16, -8);
  ctx.lineTo(-6, -1);
  ctx.lineTo(0, -13);
  ctx.lineTo(6, -1);
  ctx.lineTo(16, -8);
  ctx.lineTo(14, 6);
  ctx.closePath();

  ctx.fillStyle = '#F59E0B';
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = '#1B2432';
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Inner golden highlight band
  ctx.beginPath();
  ctx.moveTo(-11, 2.5);
  ctx.lineTo(11, 2.5);
  ctx.strokeStyle = '#FEF3C7';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Ruby center jewel
  ctx.beginPath();
  ctx.arc(0, -2.5, 2.4, 0, Math.PI * 2);
  ctx.fillStyle = '#E84855';
  ctx.fill();

  ctx.restore();
}

function drawSweatDrop(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  nowMs: number
): void {
  const slide = (Math.sin(nowMs * 0.008) + 1) * 0.5 * (r * 0.14);
  const dropW = Math.max(3.5, r * 0.22);
  const dropH = Math.max(5.5, r * 0.36);

  ctx.save();
  ctx.translate(x, y + slide);
  ctx.beginPath();
  ctx.moveTo(0, -dropH);
  ctx.bezierCurveTo(dropW, -dropH * 0.2, dropW, dropH * 0.55, 0, dropH * 0.55);
  ctx.bezierCurveTo(-dropW, dropH * 0.55, -dropW, -dropH * 0.2, 0, -dropH);
  ctx.closePath();

  ctx.fillStyle = '#38BDF8';
  ctx.fill();
  ctx.lineWidth = Math.max(1.2, r * 0.06);
  ctx.strokeStyle = '#0369A1';
  ctx.stroke();

  // Tiny shine
  ctx.beginPath();
  ctx.arc(-dropW * 0.22, dropH * 0.05, dropW * 0.18, 0, Math.PI * 2);
  ctx.fillStyle = '#E0F2FE';
  ctx.fill();

  ctx.restore();
}

export function drawAvatar(
  ctx: CanvasRenderingContext2D,
  opts: DrawAvatarOptions
): void {
  const {
    x,
    y,
    radius,
    color,
    alpha,
    dirX,
    dirY,
    score,
    status,
    isLeader,
    isLocal = false,
    name = '',
    showLabel = true,
    nowMs,
    shieldRemainingMs = 0,
    gaitPhase = 0,
    hitFlash = false,
    expressionOverride,
  } = opts;

  if (status === 'GAME_OVER') return;

  // Normalize gaze direction
  const dirLen = Math.hypot(dirX, dirY);
  const nx = dirLen > 0.01 ? dirX / dirLen : 0;
  const ny = dirLen > 0.01 ? dirY / dirLen : 0.15;

  // Subtle squash-and-stretch tied to movement gait
  const bob = Math.sin(gaitPhase) * 0.04;
  const scaleX = 1 + bob;
  const scaleY = 1 - bob;

  ctx.save();
  ctx.globalAlpha = Math.max(0.15, Math.min(1, alpha));

  // Soft ground shadow
  ctx.beginPath();
  ctx.ellipse(x, y + radius * 0.88, radius * 0.88, radius * 0.34, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(27, 36, 50, 0.16)';
  ctx.fill();

  // Local player subtle ring marker on ground
  if (isLocal) {
    ctx.beginPath();
    ctx.arc(x, y, radius + 7, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(27, 36, 50, 0.28)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // BATTLING status aura
  if (status === 'BATTLING') {
    const pulse = 1 + Math.sin(nowMs * 0.014) * 0.09;
    ctx.beginPath();
    ctx.arc(x, y, (radius + 9) * pulse, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(232, 72, 85, 0.16)';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#E84855';
    ctx.stroke();
  }

  // Body transform for squash & stretch
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scaleX, scaleY);

  // Main circular body
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fillStyle = hitFlash ? '#FFFFFF' : color;
  ctx.fill();

  // Soft top-left highlight arc for crisp tactile 2D look
  if (!hitFlash) {
    ctx.beginPath();
    ctx.arc(-radius * 0.28, -radius * 0.3, radius * 0.32, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.fill();
  }

  // Crisp ink outline
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.lineWidth = Math.max(2.2, radius * 0.09);
  ctx.strokeStyle = status === 'BATTLING' ? '#E84855' : '#1B2432';
  ctx.stroke();

  // Facial features scaled proportionally with radius
  const expression = expressionOverride ?? getAvatarExpression(score);
  const faceShiftX = nx * radius * 0.18;
  const faceShiftY = ny * radius * 0.16;
  const eyeSpacing = radius * 0.32;
  const eyeBaseY = -radius * 0.08 + faceShiftY;
  const eyeR = Math.max(3.2, radius * 0.2);

  if (expression === 'confident') {
    // Rosy cheeks
    const cheekR = radius * 0.15;
    ctx.fillStyle = 'rgba(251, 113, 133, 0.55)';
    ctx.beginPath();
    ctx.arc(faceShiftX - eyeSpacing * 1.45, eyeBaseY + radius * 0.24, cheekR, 0, Math.PI * 2);
    ctx.arc(faceShiftX + eyeSpacing * 1.45, eyeBaseY + radius * 0.24, cheekR, 0, Math.PI * 2);
    ctx.fill();

    // Happy crescent eyes shifted along gaze direction
    ctx.strokeStyle = '#1B2432';
    ctx.lineWidth = Math.max(2.2, radius * 0.1);
    ctx.lineCap = 'round';
    [-1, 1].forEach((side) => {
      const ex = faceShiftX + side * eyeSpacing;
      ctx.beginPath();
      ctx.arc(ex, eyeBaseY + eyeR * 0.2, eyeR * 0.85, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
    });

    // Wide cheerful open smile
    const mouthY = eyeBaseY + radius * 0.26;
    ctx.beginPath();
    ctx.arc(faceShiftX, mouthY, radius * 0.26, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.closePath();
    ctx.fillStyle = '#1B2432';
    ctx.fill();
    // Little tongue accent
    ctx.beginPath();
    ctx.arc(faceShiftX, mouthY + radius * 0.16, radius * 0.12, Math.PI, Math.PI * 2);
    ctx.fillStyle = '#FB7185';
    ctx.fill();
  } else {
    // Directional white sclera + dark pupils (calm & worried)
    const pupilR = expression === 'worried' ? eyeR * 0.44 : eyeR * 0.52;
    const pupilShift = eyeR * 0.36;
    const tremorX = expression === 'worried' ? Math.sin(nowMs * 0.045) * 0.8 : 0;

    [-1, 1].forEach((side) => {
      const ex = faceShiftX + side * eyeSpacing;
      const ey = eyeBaseY;

      // Sclera
      ctx.beginPath();
      ctx.arc(ex, ey, eyeR, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = Math.max(1.4, radius * 0.06);
      ctx.strokeStyle = '#1B2432';
      ctx.stroke();

      // Pupil tracking movement vector
      const px = ex + nx * pupilShift + tremorX;
      const py = ey + ny * pupilShift;
      ctx.beginPath();
      ctx.arc(px, py, pupilR, 0, Math.PI * 2);
      ctx.fillStyle = '#1B2432';
      ctx.fill();

      // Bright eye catchlight
      ctx.beginPath();
      ctx.arc(px - pupilR * 0.32, py - pupilR * 0.32, Math.max(1, pupilR * 0.28), 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
    });

    const mouthY = eyeBaseY + radius * 0.34;
    ctx.strokeStyle = '#1B2432';
    ctx.lineWidth = Math.max(1.8, radius * 0.08);
    ctx.lineCap = 'round';

    if (expression === 'calm') {
      // Friendly calm smile
      ctx.beginPath();
      ctx.arc(faceShiftX, mouthY - radius * 0.06, radius * 0.18, 0.18 * Math.PI, 0.82 * Math.PI);
      ctx.stroke();
    } else {
      // Worried wavy mouth + sky-blue sweat drop
      const mw = radius * 0.28;
      ctx.beginPath();
      ctx.moveTo(faceShiftX - mw, mouthY + radius * 0.03);
      ctx.quadraticCurveTo(faceShiftX - mw * 0.5, mouthY - radius * 0.1, faceShiftX, mouthY + radius * 0.03);
      ctx.quadraticCurveTo(faceShiftX + mw * 0.5, mouthY + radius * 0.12, faceShiftX + mw, mouthY + radius * 0.01);
      ctx.stroke();

      // Sweat drop on side of face
      drawSweatDrop(ctx, radius * 0.72, -radius * 0.35, radius, nowMs);
    }
  }

  ctx.restore(); // end squash/stretch body transform

  // SHIELD status protective bubble (3s invulnerability)
  if (status === 'SHIELD') {
    const shieldRadius = radius + 8;
    const ratio = Math.max(0, Math.min(1, shieldRemainingMs / SHIELD_DURATION_MS));

    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, shieldRadius, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(14, 165, 233, 0.16)';
    ctx.fill();

    // Rotating dashed sky-blue ring
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(nowMs * 0.0022);
    ctx.beginPath();
    ctx.arc(0, 0, shieldRadius, 0, Math.PI * 2);
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([7, 5]);
    ctx.stroke();
    ctx.restore();

    // Solid countdown arc
    if (ratio > 0) {
      ctx.beginPath();
      ctx.arc(x, y, shieldRadius + 3.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
      ctx.strokeStyle = '#0284C7';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
    ctx.restore();
  }

  // 1st Place Golden Crown directly overhead
  if (isLeader) {
    const crownScale = Math.max(0.75, Math.min(1.55, radius / 26));
    drawCrown(ctx, x, y - radius - 11 * crownScale, crownScale, nowMs);
  }

  // Overhead Nameplate: "닉네임 (점수점)"
  if (showLabel && name) {
    const crownOffset = isLeader ? 24 * Math.max(0.8, radius / 26) : 0;
    const labelY = y - radius - 12 - crownOffset;
    const text = `${name} (${Math.round(score)}점)`;

    ctx.font = '700 12px "Outfit", "Noto Sans KR", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';

    // Crisp white halo stroke for maximum readability on courtyard grid
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
    ctx.lineJoin = 'round';
    ctx.strokeText(text, x, labelY);

    ctx.fillStyle = score < 0 ? '#B91C1C' : '#1B2432';
    ctx.fillText(text, x, labelY);
  }

  ctx.restore();
}

export function drawArenaWorld(params: {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  cameraX: number;
  cameraY: number;
  shakeX: number;
  shakeY: number;
  players: PlayerState[];
  localPlayerId: string | null;
  leaderId: string | null;
  particles: RenderParticle[];
  floatingTexts: FloatingText[];
  nowMs: number;
}): void {
  const {
    ctx,
    width,
    height,
    cameraX,
    cameraY,
    shakeX,
    shakeY,
    players,
    localPlayerId,
    leaderId,
    particles,
    floatingTexts,
    nowMs,
  } = params;

  // Outside-court surround
  ctx.fillStyle = '#E4EAE0';
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  const offsetX = Math.round(width / 2 - cameraX + shakeX);
  const offsetY = Math.round(height / 2 - cameraY + shakeY);
  ctx.translate(offsetX, offsetY);

  // Main courtyard floor (1600x1200)
  ctx.fillStyle = '#F5F7F1';
  ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

  // Architectural courtyard grid (80px spacing)
  const gridSize = 80;
  ctx.strokeStyle = '#E2E8D8';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let gx = gridSize; gx < ARENA_WIDTH; gx += gridSize) {
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, ARENA_HEIGHT);
  }
  for (let gy = gridSize; gy < ARENA_HEIGHT; gy += gridSize) {
    ctx.moveTo(0, gy);
    ctx.lineTo(ARENA_WIDTH, gy);
  }
  ctx.stroke();

  // Subtle decorative court zones & center plaza circle
  const cx = ARENA_WIDTH / 2;
  const cy = ARENA_HEIGHT / 2;

  ctx.save();
  ctx.strokeStyle = '#D5DFC8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 210, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 84, 0, Math.PI * 2);
  ctx.fillStyle = '#EDF2E5';
  ctx.fill();
  ctx.stroke();

  // Crosshair plaza paths
  ctx.setLineDash([12, 12]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(80, cy);
  ctx.lineTo(cx - 210, cy);
  ctx.moveTo(cx + 210, cy);
  ctx.lineTo(ARENA_WIDTH - 80, cy);
  ctx.moveTo(cx, 80);
  ctx.lineTo(cx, cy - 210);
  ctx.moveTo(cx, cy + 210);
  ctx.lineTo(cx, ARENA_HEIGHT - 80);
  ctx.stroke();
  ctx.setLineDash([]);

  // Corner court markers
  const corners = [
    [160, 160],
    [ARENA_WIDTH - 160, 160],
    [160, ARENA_HEIGHT - 160],
    [ARENA_WIDTH - 160, ARENA_HEIGHT - 160],
  ];
  ctx.strokeStyle = '#D8E1CD';
  ctx.lineWidth = 2;
  corners.forEach(([kx, ky]) => {
    ctx.beginPath();
    ctx.arc(kx, ky, 46, 0, Math.PI * 2);
    ctx.stroke();
  });
  ctx.restore();

  // Arena outer wall border
  ctx.strokeStyle = '#1B2432';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, ARENA_WIDTH - 6, ARENA_HEIGHT - 6);

  // Inner safety court line
  ctx.strokeStyle = 'rgba(232, 72, 85, 0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, ARENA_WIDTH - 40, ARENA_HEIGHT - 40);

  // Draw pooled particles behind/around avatars
  for (let i = 0; i < particles.length; i++) {
    const pt = particles[i];
    if (!pt.active) continue;
    const t = Math.max(0, pt.life / pt.maxLife);
    ctx.save();
    ctx.globalAlpha = t;
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size * (0.4 + 0.6 * t), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Sort players by Y so lower characters cleanly overlap higher ones, keeping local/leader sharp
  const alivePlayers = players
    .filter((p) => p.status !== 'GAME_OVER')
    .sort((a, b) => a.y - b.y);

  for (let i = 0; i < alivePlayers.length; i++) {
    const p = alivePlayers[i];
    drawAvatar(ctx, {
      x: p.x,
      y: p.y,
      radius: p.radius,
      color: p.color,
      alpha: p.alpha,
      dirX: p.dirX,
      dirY: p.dirY,
      score: p.score,
      status: p.status,
      isLeader: p.id === leaderId,
      isLocal: p.id === localPlayerId,
      name: p.name,
      showLabel: true,
      nowMs,
      shieldRemainingMs: Math.max(0, p.shieldUntil - nowMs),
      gaitPhase: p.gaitPhase,
      hitFlash: nowMs < p.hitFlashUntil,
    });
  }

  // Floating score delta popups (+25, -20, 탈락!)
  for (let i = 0; i < floatingTexts.length; i++) {
    const ft = floatingTexts[i];
    const progress = 1 - ft.life / ft.maxLife;
    const alpha = Math.max(0, Math.min(1, ft.life / (ft.maxLife * 0.45)));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '800 18px "JetBrains Mono", "Noto Sans KR", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fy = ft.y - progress * 44;
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineJoin = 'round';
    ctx.strokeText(ft.text, ft.x, fy);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, fy);
    ctx.restore();
  }

  ctx.restore();
}
