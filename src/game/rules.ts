import type {
  AvatarExpression,
  BotArchetype,
  PlayerState,
  RpsChoice,
} from './types';

export const ARENA_WIDTH = 1600;
export const ARENA_HEIGHT = 1200;
export const INITIAL_SCORE = 100;
export const GAME_OVER_SCORE = -100;
export const MAX_PLAYERS = 30;
export const PROXIMITY_BUFFER_PX = 12;
export const SHIELD_DURATION_MS = 3000;
export const BATTLE_CHOICE_TIMEOUT_MS = 5000;
export const BATTLE_REVEAL_DURATION_MS = 1400;
export const DISCONNECT_FORFEIT_MS = 3000;
export const DEFAULT_ROUND_SECONDS = 180;
export const VALID_STAKES = [5, 10, 15, 20, 25, 30] as const;

export const AVATAR_COLORS = [
  { id: 'indigo', label: '코발트 블루', hex: '#4F46E5' },
  { id: 'coral', label: '코랄 레드', hex: '#E84855' },
  { id: 'emerald', label: '에메랄드', hex: '#10B981' },
  { id: 'amber', label: '선샤인 옐로우', hex: '#F59E0B' },
  { id: 'sky', label: '스카이 블루', hex: '#0EA5E9' },
  { id: 'violet', label: '로열 바이올렛', hex: '#8B5CF6' },
  { id: 'rose', label: '베리 핑크', hex: '#EC4899' },
  { id: 'teal', label: '딥 틸', hex: '#14B8A6' },
] as const;

export const BOT_NAMES = [
  '민준',
  '서연',
  '도윤',
  '하윤',
  '시우',
  '지우',
  '예준',
  '서윤',
  '주원',
  '지민',
  '현우',
  '수아',
  '건우',
  '채원',
  '우진',
] as const;

/**
 * PRD FR-2.3 & FR-2.4:
 * Positive score (S >= 0): r = min(60, max(16, 16 + S * 0.08))
 * Negative score (-99 <= S < 0): fixed at 16px
 */
export function calculateAvatarRadius(score: number): number {
  if (score < 0) {
    return 16;
  }
  return Math.min(60, Math.max(16, 16 + score * 0.08));
}

/**
 * PRD FR-2.3 & FR-2.4:
 * Positive score (S >= 0): alpha = 1.0
 * Negative score (S < 0): alpha = max(0.15, 1.0 + S / 115)
 */
export function calculateAvatarAlpha(score: number): number {
  if (score >= 0) {
    return 1.0;
  }
  return Math.max(0.15, 1.0 + score / 115);
}

/**
 * PRD FR-2.2:
 * S >= 150 => confident (wide smile, crescent eyes, rosy cheeks)
 * 0 <= S < 150 => calm (clear eyes, gentle smile)
 * S < 0 => worried (sky-blue sweat drop, wavy worried mouth)
 */
export function getAvatarExpression(score: number): AvatarExpression {
  if (score >= 150) return 'confident';
  if (score >= 0) return 'calm';
  return 'worried';
}

/**
 * PRD FR-2.5: Game Over when score <= -100
 */
export function isGameOverScore(score: number): boolean {
  return score <= GAME_OVER_SCORE;
}

/**
 * PRD FR-5: Margin remaining until Game Over (S - (-100))
 */
export function getMarginToGameOver(score: number): number {
  return Math.max(0, Math.round(score - GAME_OVER_SCORE));
}

/**
 * PRD FR-3: Proximity trigger d <= r1 + r2 + 12 when both players are NORMAL
 */
export function checkProximityCollision(
  p1: Pick<PlayerState, 'x' | 'y' | 'radius' | 'status'>,
  p2: Pick<PlayerState, 'x' | 'y' | 'radius' | 'status'>
): boolean {
  if (p1.status !== 'NORMAL' || p2.status !== 'NORMAL') {
    return false;
  }
  const dx = p1.x - p2.x;
  const dy = p1.y - p2.y;
  const distSq = dx * dx + dy * dy;
  const threshold = p1.radius + p2.radius + PROXIMITY_BUFFER_PX;
  return distSq <= threshold * threshold;
}

/**
 * PRD FR-4: Random stake in {5, 10, 15, 20, 25, 30}
 */
export function generateRandomStake(rng: () => number = Math.random): number {
  const index = Math.floor(rng() * VALID_STAKES.length);
  return VALID_STAKES[Math.min(VALID_STAKES.length - 1, Math.max(0, index))];
}

export function generateRandomRpsChoice(rng: () => number = Math.random): RpsChoice {
  const choices: RpsChoice[] = ['ROCK', 'PAPER', 'SCISSORS'];
  const idx = Math.floor(rng() * choices.length);
  return choices[Math.min(2, Math.max(0, idx))];
}

export function generateRoomCode(rng: () => number = Math.random): string {
  const num = Math.floor(1000 + rng() * 9000);
  return String(Math.min(9999, Math.max(1000, num)));
}

export function validateNickname(raw: string): { valid: boolean; cleaned: string; error?: string } {
  const cleaned = raw.trim();
  if (cleaned.length === 0) {
    return { valid: false, cleaned, error: '닉네임을 입력해 주세요.' };
  }
  if (cleaned.length > 10) {
    return { valid: false, cleaned, error: '닉네임은 10자 이내로 입력해 주세요.' };
  }
  return { valid: true, cleaned };
}

export function validateRoomCode(raw: string): { valid: boolean; cleaned: string; error?: string } {
  const cleaned = raw.replace(/\D/g, '').trim();
  if (cleaned.length !== 4) {
    return { valid: false, cleaned, error: '4자리 숫자 방 코드를 입력해 주세요.' };
  }
  const num = Number(cleaned);
  if (num < 1000 || num > 9999) {
    return { valid: false, cleaned, error: '1000~9999 사이의 방 코드를 입력해 주세요.' };
  }
  return { valid: true, cleaned };
}

/**
 * Returns 1 if c1 wins, -1 if c2 wins, 0 on draw.
 */
export function resolveRpsRound(c1: RpsChoice, c2: RpsChoice): 1 | -1 | 0 {
  if (c1 === c2) return 0;
  if (
    (c1 === 'ROCK' && c2 === 'SCISSORS') ||
    (c1 === 'SCISSORS' && c2 === 'PAPER') ||
    (c1 === 'PAPER' && c2 === 'ROCK')
  ) {
    return 1;
  }
  return -1;
}

export interface BattleSettlement {
  isRematch: boolean;
  p1Outcome: 'WIN' | 'LOSE' | 'DRAW_REMATCH' | 'DRAW_FINAL';
  p2Outcome: 'WIN' | 'LOSE' | 'DRAW_REMATCH' | 'DRAW_FINAL';
  p1NewScore: number;
  p2NewScore: number;
  p1Delta: number;
  p2Delta: number;
  p1GameOver: boolean;
  p2GameOver: boolean;
}

/**
 * PRD FR-4:
 * - Win: +stake, Lose: -stake
 * - 1st draw (roundNumber === 1): rematch (no score change, stays in battle)
 * - 2nd consecutive draw (roundNumber >= 2): final draw (no score change, ends battle)
 * - Score <= -100 => immediate GAME_OVER
 */
export function settleRpsBattle(params: {
  p1Score: number;
  p2Score: number;
  p1Choice: RpsChoice;
  p2Choice: RpsChoice;
  stake: number;
  roundNumber: number;
}): BattleSettlement {
  const result = resolveRpsRound(params.p1Choice, params.p2Choice);

  if (result === 0) {
    if (params.roundNumber < 2) {
      return {
        isRematch: true,
        p1Outcome: 'DRAW_REMATCH',
        p2Outcome: 'DRAW_REMATCH',
        p1NewScore: params.p1Score,
        p2NewScore: params.p2Score,
        p1Delta: 0,
        p2Delta: 0,
        p1GameOver: false,
        p2GameOver: false,
      };
    }
    return {
      isRematch: false,
      p1Outcome: 'DRAW_FINAL',
      p2Outcome: 'DRAW_FINAL',
      p1NewScore: params.p1Score,
      p2NewScore: params.p2Score,
      p1Delta: 0,
      p2Delta: 0,
      p1GameOver: false,
      p2GameOver: false,
    };
  }

  const p1Delta = result === 1 ? params.stake : -params.stake;
  const p2Delta = result === 1 ? -params.stake : params.stake;
  const p1NewScore = params.p1Score + p1Delta;
  const p2NewScore = params.p2Score + p2Delta;

  return {
    isRematch: false,
    p1Outcome: result === 1 ? 'WIN' : 'LOSE',
    p2Outcome: result === 1 ? 'LOSE' : 'WIN',
    p1NewScore,
    p2NewScore,
    p1Delta,
    p2Delta,
    p1GameOver: isGameOverScore(p1NewScore),
    p2GameOver: isGameOverScore(p2NewScore),
  };
}

/**
 * PRD FR-2.2: 1st place among surviving (non-GAME_OVER) players gets the Golden Crown.
 */
export function determineLeaderId(
  players: Iterable<Pick<PlayerState, 'id' | 'score' | 'status'>>
): string | null {
  let leaderId: string | null = null;
  let maxScore = -Infinity;
  for (const p of players) {
    if (p.status === 'GAME_OVER') continue;
    if (p.score > maxScore) {
      maxScore = p.score;
      leaderId = p.id;
    }
  }
  return leaderId;
}

/**
 * PRD Section 4.6: Game ends when round timer reaches 0 OR <= 1 survivor remains
 * (when there were at least 2 participants).
 */
export function checkMatchEnd(
  remainingTimeSec: number,
  players: Array<Pick<PlayerState, 'status'>>
): 'TIME_UP' | 'LAST_SURVIVOR' | null {
  if (remainingTimeSec <= 0) {
    return 'TIME_UP';
  }
  if (players.length >= 2) {
    const alive = players.filter((p) => p.status !== 'GAME_OVER').length;
    if (alive <= 1) {
      return 'LAST_SURVIVOR';
    }
  }
  return null;
}

/**
 * Finds a safe random spawn coordinate inside the 1600x1200 arena
 * keeping generous separation from walls and existing players.
 */
export function findSafeSpawnPosition(
  existingPlayers: Array<Pick<PlayerState, 'x' | 'y' | 'radius' | 'status'>>,
  minClearance = 130,
  rng: () => number = Math.random
): { x: number; y: number } {
  const margin = 110;
  let best = {
    x: margin + rng() * (ARENA_WIDTH - margin * 2),
    y: margin + rng() * (ARENA_HEIGHT - margin * 2),
  };
  let bestMinDist = -1;

  for (let attempt = 0; attempt < 25; attempt++) {
    const x = margin + rng() * (ARENA_WIDTH - margin * 2);
    const y = margin + rng() * (ARENA_HEIGHT - margin * 2);

    let minDist = Infinity;
    for (const p of existingPlayers) {
      if (p.status === 'GAME_OVER') continue;
      const d = Math.hypot(x - p.x, y - p.y) - p.radius;
      if (d < minDist) minDist = d;
    }

    if (minDist >= minClearance) {
      return { x, y };
    }
    if (minDist > bestMinDist) {
      bestMinDist = minDist;
      best = { x, y };
    }
  }
  return best;
}

export function assignBotArchetype(index: number): BotArchetype {
  const archetypes: BotArchetype[] = ['hunter', 'cautious', 'wanderer'];
  return archetypes[index % archetypes.length];
}

export function clampToArena(
  x: number,
  y: number,
  radius: number
): { x: number; y: number } {
  const pad = radius + 8;
  return {
    x: Math.min(ARENA_WIDTH - pad, Math.max(pad, x)),
    y: Math.min(ARENA_HEIGHT - pad, Math.max(pad, y)),
  };
}
