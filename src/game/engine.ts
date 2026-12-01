import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  AVATAR_COLORS,
  BATTLE_CHOICE_TIMEOUT_MS,
  BATTLE_REVEAL_DURATION_MS,
  BOT_NAMES,
  DEFAULT_ROUND_SECONDS,
  DISCONNECT_FORFEIT_MS,
  INITIAL_SCORE,
  MAX_PLAYERS,
  SHIELD_DURATION_MS,
  assignBotArchetype,
  calculateAvatarAlpha,
  calculateAvatarRadius,
  checkMatchEnd,
  checkProximityCollision,
  clampToArena,
  determineLeaderId,
  findSafeSpawnPosition,
  generateRandomRpsChoice,
  generateRandomStake,
  getMarginToGameOver,
  settleRpsBattle,
} from './rules';
import type { RenderParticle } from './avatarRenderer';
import { soundEngine } from './sound';
import type {
  BattleViewState,
  FloatingText,
  HudSnapshot,
  MatchSummary,
  NetworkPlayerSnapshot,
  PlayerState,
  RpsChoice,
} from './types';

interface ActiveBattle {
  id: string;
  p1Id: string;
  p2Id: string;
  stake: number;
  roundNumber: number;
  phase: 'CHOOSING' | 'REVEAL';
  phaseEndMs: number;
  p1Choice: RpsChoice | null;
  p2Choice: RpsChoice | null;
  p1BotPickAtMs?: number;
  p2BotPickAtMs?: number;
  p1Outcome: BattleViewState['outcome'];
  p2Outcome: BattleViewState['outcome'];
  p1Delta: number;
  p2Delta: number;
  disconnectedPeerId: string | null;
  forfeitAtMs: number;
  pendingRematch: boolean;
}

interface BotBrain {
  waypointX: number;
  waypointY: number;
  nextDecisionMs: number;
}

export interface EngineCallbacks {
  onBattleStart?: (
    targetId: string,
    payload: {
      battleId: string;
      stake: number;
      opponentId: string;
      opponentName: string;
      opponentColor: string;
      opponentScore: number;
      roundNumber: number;
      durationMs: number;
    }
  ) => void;
  onBattleResult?: (
    targetId: string,
    payload: {
      battleId: string;
      stake: number;
      yourChoice: RpsChoice;
      opponentChoice: RpsChoice;
      outcome: 'WIN' | 'LOSE' | 'DRAW_REMATCH' | 'DRAW_FINAL' | 'FORFEIT_WIN';
      scoreDelta: number;
      newScore: number;
      roundNumber: number;
    }
  ) => void;
  onLocalBattleChange?: (battle: BattleViewState | null) => void;
  onLocalGameOver?: () => void;
  onMatchEnd?: (summary: MatchSummary) => void;
}

const PARTICLE_POOL_SIZE = 140;
const PLAYER_SPEED = 245;
const BOT_BASE_SPEED = 178;

export class ArenaEngine {
  public players = new Map<string, PlayerState>();
  public particles: RenderParticle[] = [];
  public floatingTexts: FloatingText[] = [];
  public remainingTimeSec: number = DEFAULT_ROUND_SECONDS;
  public totalDurationSec: number = DEFAULT_ROUND_SECONDS;
  public leaderId: string | null = null;
  public localPlayerId: string | null = null;
  public isRunning = false;
  public isEnded = false;

  public cameraX = ARENA_WIDTH / 2;
  public cameraY = ARENA_HEIGHT / 2;
  public trauma = 0;

  private battles = new Map<string, ActiveBattle>();
  private botBrains = new Map<string, BotBrain>();
  private simTimeMs = 0;
  private hitstopRemainingSec = 0;
  private nextBattleSeq = 1;
  private nextFloatSeq = 1;
  private particleCursor = 0;
  private callbacks: EngineCallbacks;
  private lastTickSecond = -1;
  private spectatingTargetId: string | null = null;
  private botCounter = 0;

  constructor(callbacks: EngineCallbacks = {}) {
    this.callbacks = callbacks;
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 4,
        color: '#F59E0B',
        life: 0,
        maxLife: 0.5,
      });
    }
  }

  public getSimTimeMs(): number {
    return this.simTimeMs;
  }

  public reset(durationSec = DEFAULT_ROUND_SECONDS): void {
    this.players.clear();
    this.battles.clear();
    this.botBrains.clear();
    this.floatingTexts = [];
    this.remainingTimeSec = durationSec;
    this.totalDurationSec = durationSec;
    this.leaderId = null;
    this.localPlayerId = null;
    this.simTimeMs = 0;
    this.hitstopRemainingSec = 0;
    this.trauma = 0;
    this.isEnded = false;
    this.isRunning = true;
    this.spectatingTargetId = null;
    this.botCounter = 0;
    this.lastTickSecond = -1;

    for (let i = 0; i < this.particles.length; i++) {
      this.particles[i].active = false;
    }
    this.callbacks.onLocalBattleChange?.(null);
  }

  public addPlayer(params: {
    id: string;
    name: string;
    color: string;
    isLocal?: boolean;
    isBot?: boolean;
    botIndex?: number;
  }): PlayerState | null {
    if (this.players.has(params.id)) {
      return this.players.get(params.id)!;
    }
    if (this.players.size >= MAX_PLAYERS) {
      return null;
    }

    const existing = Array.from(this.players.values());
    const spawn = findSafeSpawnPosition(existing, params.isLocal ? 210 : 140);
    const radius = calculateAvatarRadius(INITIAL_SCORE);
    const angle = Math.random() * Math.PI * 2;

    const player: PlayerState = {
      id: params.id,
      name: params.name,
      color: params.color,
      x: spawn.x,
      y: spawn.y,
      vx: 0,
      vy: 0,
      dirX: Math.cos(angle),
      dirY: Math.sin(angle),
      score: INITIAL_SCORE,
      radius,
      alpha: calculateAvatarAlpha(INITIAL_SCORE),
      status: 'NORMAL',
      shieldUntil: 0,
      isBot: params.isBot ?? false,
      botArchetype: params.isBot ? assignBotArchetype(params.botIndex ?? this.botCounter) : undefined,
      wins: 0,
      losses: 0,
      draws: 0,
      gaitPhase: Math.random() * Math.PI * 2,
      hitFlashUntil: 0,
    };

    this.players.set(player.id, player);

    if (params.isLocal) {
      this.localPlayerId = player.id;
      this.cameraX = player.x;
      this.cameraY = player.y;
    }

    if (params.isBot) {
      this.botBrains.set(player.id, {
        waypointX: 160 + Math.random() * (ARENA_WIDTH - 320),
        waypointY: 160 + Math.random() * (ARENA_HEIGHT - 320),
        nextDecisionMs: this.simTimeMs + 400 + Math.random() * 900,
      });
    }

    this.leaderId = determineLeaderId(this.players.values());
    return player;
  }

  public spawnAiBots(count: number): void {
    const usedNames = new Set(Array.from(this.players.values()).map((p) => p.name));
    for (let i = 0; i < count; i++) {
      if (this.players.size >= MAX_PLAYERS) break;
      const idx = this.botCounter++;
      let candidate: string = BOT_NAMES[idx % BOT_NAMES.length];
      let suffix = 2;
      while (usedNames.has(candidate)) {
        candidate = `${BOT_NAMES[(idx + suffix) % BOT_NAMES.length]}${suffix}`;
        suffix++;
      }
      usedNames.add(candidate);
      const color = AVATAR_COLORS[(idx + 1) % AVATAR_COLORS.length].hex;
      this.addPlayer({
        id: `bot-${idx + 1}`,
        name: candidate,
        color,
        isBot: true,
        botIndex: idx,
      });
    }
  }

  public removePlayer(id: string): void {
    const player = this.players.get(id);
    if (!player) return;

    // Check if player is currently in an active battle (PRD Section 7.1: 3s disconnect forfeit)
    for (const battle of this.battles.values()) {
      if (battle.p1Id === id || battle.p2Id === id) {
        if (!battle.disconnectedPeerId) {
          battle.disconnectedPeerId = id;
          battle.forfeitAtMs = this.simTimeMs + DISCONNECT_FORFEIT_MS;
          this.emitLocalBattleUpdate();
        }
      }
    }

    this.players.delete(id);
    this.botBrains.delete(id);
    this.leaderId = determineLeaderId(this.players.values());
  }

  public updateRemotePlayerMove(
    id: string,
    x: number,
    y: number,
    dirX: number,
    dirY: number
  ): void {
    const p = this.players.get(id);
    if (!p || p.status === 'GAME_OVER' || p.status === 'BATTLING') return;
    const clamped = clampToArena(x, y, p.radius);
    const dist = Math.hypot(clamped.x - p.x, clamped.y - p.y);
    p.x = clamped.x;
    p.y = clamped.y;
    if (Math.hypot(dirX, dirY) > 0.01) {
      p.dirX = dirX;
      p.dirY = dirY;
    }
    p.gaitPhase += dist * 0.14;
  }

  public submitBattleChoice(playerId: string, battleId: string, choice: RpsChoice): void {
    const battle = this.battles.get(battleId);
    if (!battle || battle.phase !== 'CHOOSING') return;

    if (battle.p1Id === playerId && !battle.p1Choice) {
      battle.p1Choice = choice;
    } else if (battle.p2Id === playerId && !battle.p2Choice) {
      battle.p2Choice = choice;
    }

    if (battle.p1Id === this.localPlayerId || battle.p2Id === this.localPlayerId) {
      soundEngine.playSelect();
      this.emitLocalBattleUpdate();
    }

    if (battle.p1Choice && battle.p2Choice) {
      this.resolveBattleChoices(battle);
    }
  }

  public cycleSpectatorTarget(): void {
    const alive = Array.from(this.players.values()).filter((p) => p.status !== 'GAME_OVER');
    if (alive.length === 0) {
      this.spectatingTargetId = null;
      return;
    }
    const idx = alive.findIndex((p) => p.id === this.spectatingTargetId);
    const next = alive[(idx + 1) % alive.length];
    this.spectatingTargetId = next.id;
  }

  public step(rawDt: number, localInputX: number, localInputY: number): void {
    if (!this.isRunning || this.isEnded) return;

    const dt = Math.min(rawDt, 0.05);

    // Decay trauma and update particles even during hitstop
    this.trauma = Math.max(0, this.trauma - dt * 1.9);
    this.updateParticles(dt);
    this.updateFloatingTexts(dt);

    if (this.hitstopRemainingSec > 0) {
      this.hitstopRemainingSec = Math.max(0, this.hitstopRemainingSec - dt);
      return;
    }

    this.simTimeMs += dt * 1000;
    this.remainingTimeSec = Math.max(0, this.remainingTimeSec - dt);

    // Expire shields
    for (const p of this.players.values()) {
      if (p.status === 'SHIELD' && this.simTimeMs >= p.shieldUntil) {
        p.status = 'NORMAL';
      }
    }

    // Move local player
    if (this.localPlayerId) {
      const local = this.players.get(this.localPlayerId);
      if (local && (local.status === 'NORMAL' || local.status === 'SHIELD')) {
        const len = Math.hypot(localInputX, localInputY);
        if (len > 0.01) {
          const nx = localInputX / len;
          const ny = localInputY / len;
          const speedMod = local.status === 'SHIELD' ? 1.08 : 1.0;
          const stepDist = PLAYER_SPEED * speedMod * dt;
          const next = clampToArena(local.x + nx * stepDist, local.y + ny * stepDist, local.radius);
          local.vx = (next.x - local.x) / Math.max(dt, 0.001);
          local.vy = (next.y - local.y) / Math.max(dt, 0.001);
          local.x = next.x;
          local.y = next.y;
          // Smooth directional eye vector
          local.dirX += (nx - local.dirX) * Math.min(1, dt * 14);
          local.dirY += (ny - local.dirY) * Math.min(1, dt * 14);
          local.gaitPhase += stepDist * 0.14;
        } else {
          local.vx = 0;
          local.vy = 0;
        }
      }
    }

    // Move AI bots across 3 archetypes
    this.updateBots(dt);

    // Detect proximity battles among NORMAL players
    this.detectProximityBattles();

    // Update active battles
    this.updateBattles();

    // Refresh leader
    this.leaderId = determineLeaderId(this.players.values());

    // Smooth camera tracking
    this.updateCamera(dt);

    // Check match end condition
    const endReason = checkMatchEnd(this.remainingTimeSec, Array.from(this.players.values()));
    if (endReason) {
      this.finishMatch(endReason);
    }
  }

  private updateBots(dt: number): void {
    const allPlayers = Array.from(this.players.values());
    const introGrace = this.simTimeMs < 3500;

    for (const bot of allPlayers) {
      if (!bot.isBot) continue;
      if (bot.status !== 'NORMAL' && bot.status !== 'SHIELD') continue;

      const brain = this.botBrains.get(bot.id);
      if (!brain) continue;

      let targetX = brain.waypointX;
      let targetY = brain.waypointY;
      let speed = BOT_BASE_SPEED;

      // Evaluate nearest threat / target
      let nearestTarget: PlayerState | null = null;
      let nearestDist = Infinity;

      for (const other of allPlayers) {
        if (other.id === bot.id || other.status === 'GAME_OVER') continue;
        // During opening 3.5s, bots avoid locking onto the local player so player survives without input
        if (introGrace && other.id === this.localPlayerId) continue;
        const d = Math.hypot(other.x - bot.x, other.y - bot.y);
        if (d < nearestDist) {
          nearestDist = d;
          nearestTarget = other;
        }
      }

      if (bot.botArchetype === 'hunter') {
        if (nearestTarget && nearestTarget.status === 'NORMAL' && nearestDist < 360 && bot.status === 'NORMAL') {
          targetX = nearestTarget.x;
          targetY = nearestTarget.y;
          speed = BOT_BASE_SPEED * 1.12;
        }
      } else if (bot.botArchetype === 'cautious') {
        if (nearestTarget && nearestDist < 230) {
          if (nearestTarget.score > bot.score + 20 || bot.score < 20) {
            // Flee away from bigger opponent
            targetX = bot.x + (bot.x - nearestTarget.x);
            targetY = bot.y + (bot.y - nearestTarget.y);
            speed = BOT_BASE_SPEED * 1.15;
          } else if (nearestTarget.status === 'NORMAL' && bot.status === 'NORMAL') {
            targetX = nearestTarget.x;
            targetY = nearestTarget.y;
          }
        }
      } else {
        // wanderer / flanker: curves toward waypoints and occasionally darts at nearby rivals
        if (nearestTarget && nearestTarget.status === 'NORMAL' && nearestDist < 190 && bot.status === 'NORMAL') {
          targetX = nearestTarget.x + Math.sin(this.simTimeMs * 0.004) * 55;
          targetY = nearestTarget.y + Math.cos(this.simTimeMs * 0.004) * 55;
        }
      }

      // If intro grace and bot gets too close to local player, steer away gently
      if (introGrace && this.localPlayerId) {
        const local = this.players.get(this.localPlayerId);
        if (local) {
          const distLocal = Math.hypot(bot.x - local.x, bot.y - local.y);
          if (distLocal < 180) {
            targetX = bot.x + (bot.x - local.x) * 2;
            targetY = bot.y + (bot.y - local.y) * 2;
          }
        }
      }

      const dx = targetX - bot.x;
      const dy = targetY - bot.y;
      const dist = Math.hypot(dx, dy);

      if (dist < 42 || this.simTimeMs >= brain.nextDecisionMs) {
        brain.waypointX = 130 + Math.random() * (ARENA_WIDTH - 260);
        brain.waypointY = 130 + Math.random() * (ARENA_HEIGHT - 260);
        brain.nextDecisionMs = this.simTimeMs + 1800 + Math.random() * 2400;
      }

      if (dist > 4) {
        const nx = dx / dist;
        const ny = dy / dist;
        const stepDist = speed * dt;
        const next = clampToArena(bot.x + nx * stepDist, bot.y + ny * stepDist, bot.radius);
        bot.x = next.x;
        bot.y = next.y;
        bot.dirX += (nx - bot.dirX) * Math.min(1, dt * 8);
        bot.dirY += (ny - bot.dirY) * Math.min(1, dt * 8);
        bot.gaitPhase += stepDist * 0.14;
      }
    }
  }

  private detectProximityBattles(): void {
    const list = Array.from(this.players.values());
    for (let i = 0; i < list.length; i++) {
      const p1 = list[i];
      if (p1.status !== 'NORMAL') continue;
      for (let j = i + 1; j < list.length; j++) {
        const p2 = list[j];
        if (p2.status !== 'NORMAL') continue;

        if (checkProximityCollision(p1, p2)) {
          this.startBattle(p1, p2);
          break;
        }
      }
    }
  }

  private startBattle(p1: PlayerState, p2: PlayerState): void {
    p1.status = 'BATTLING';
    p2.status = 'BATTLING';
    p1.vx = 0;
    p1.vy = 0;
    p2.vx = 0;
    p2.vy = 0;

    // Face each other!
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy) || 1;
    p1.dirX = dx / len;
    p1.dirY = dy / len;
    p2.dirX = -dx / len;
    p2.dirY = -dy / len;

    const battleId = `b-${this.nextBattleSeq++}`;
    const stake = generateRandomStake();
    const battle: ActiveBattle = {
      id: battleId,
      p1Id: p1.id,
      p2Id: p2.id,
      stake,
      roundNumber: 1,
      phase: 'CHOOSING',
      phaseEndMs: this.simTimeMs + BATTLE_CHOICE_TIMEOUT_MS,
      p1Choice: null,
      p2Choice: null,
      p1BotPickAtMs: p1.isBot ? this.simTimeMs + 500 + Math.random() * 750 : undefined,
      p2BotPickAtMs: p2.isBot ? this.simTimeMs + 500 + Math.random() * 750 : undefined,
      p1Outcome: null,
      p2Outcome: null,
      p1Delta: 0,
      p2Delta: 0,
      disconnectedPeerId: null,
      forfeitAtMs: 0,
      pendingRematch: false,
    };

    this.battles.set(battleId, battle);

    // Visual clash burst at midpoint
    const midX = (p1.x + p2.x) * 0.5;
    const midY = (p1.y + p2.y) * 0.5;
    this.spawnParticles(midX, midY, '#F59E0B', 10);

    const involvesLocal = p1.id === this.localPlayerId || p2.id === this.localPlayerId;
    if (involvesLocal) {
      soundEngine.playMatchAlert();
      this.trauma = Math.min(1, this.trauma + 0.25);
      this.lastTickSecond = -1;
      this.emitLocalBattleUpdate();
    }

    // Notify remote peers if host
    if (!p1.isBot && p1.id !== this.localPlayerId) {
      this.callbacks.onBattleStart?.(p1.id, {
        battleId,
        stake,
        opponentId: p2.id,
        opponentName: p2.name,
        opponentColor: p2.color,
        opponentScore: p2.score,
        roundNumber: 1,
        durationMs: BATTLE_CHOICE_TIMEOUT_MS,
      });
    }
    if (!p2.isBot && p2.id !== this.localPlayerId) {
      this.callbacks.onBattleStart?.(p2.id, {
        battleId,
        stake,
        opponentId: p1.id,
        opponentName: p1.name,
        opponentColor: p1.color,
        opponentScore: p1.score,
        roundNumber: 1,
        durationMs: BATTLE_CHOICE_TIMEOUT_MS,
      });
    }
  }

  private updateBattles(): void {
    for (const battle of Array.from(this.battles.values())) {
      const involvesLocal =
        battle.p1Id === this.localPlayerId || battle.p2Id === this.localPlayerId;

      // Handle opponent disconnect forfeit (3 seconds)
      if (battle.disconnectedPeerId && this.simTimeMs >= battle.forfeitAtMs) {
        this.finalizeForfeitBattle(battle);
        continue;
      }

      if (battle.phase === 'CHOOSING') {
        // AI bot delayed choice
        if (battle.p1BotPickAtMs !== undefined && !battle.p1Choice && this.simTimeMs >= battle.p1BotPickAtMs) {
          battle.p1Choice = generateRandomRpsChoice();
        }
        if (battle.p2BotPickAtMs !== undefined && !battle.p2Choice && this.simTimeMs >= battle.p2BotPickAtMs) {
          battle.p2Choice = generateRandomRpsChoice();
        }

        // Countdown tick sound for local player on final 3 seconds
        if (involvesLocal) {
          const secsLeft = Math.ceil((battle.phaseEndMs - this.simTimeMs) / 1000);
          if (secsLeft <= 3 && secsLeft >= 1 && secsLeft !== this.lastTickSecond) {
            this.lastTickSecond = secsLeft;
            soundEngine.playTick();
          }
        }

        // Auto-select if 5s elapsed
        if (this.simTimeMs >= battle.phaseEndMs) {
          if (!battle.p1Choice) battle.p1Choice = generateRandomRpsChoice();
          if (!battle.p2Choice) battle.p2Choice = generateRandomRpsChoice();
        }

        if (battle.p1Choice && battle.p2Choice) {
          this.resolveBattleChoices(battle);
        }
      } else if (battle.phase === 'REVEAL') {
        if (this.simTimeMs >= battle.phaseEndMs) {
          if (battle.pendingRematch) {
            this.startRematchRound(battle);
          } else {
            this.finishBattleCleanup(battle);
          }
        }
      }
    }
  }

  private resolveBattleChoices(battle: ActiveBattle): void {
    const p1 = this.players.get(battle.p1Id);
    const p2 = this.players.get(battle.p2Id);
    if (!p1 || !p2) {
      this.finalizeForfeitBattle(battle);
      return;
    }

    const c1 = battle.p1Choice ?? generateRandomRpsChoice();
    const c2 = battle.p2Choice ?? generateRandomRpsChoice();
    battle.p1Choice = c1;
    battle.p2Choice = c2;

    const settled = settleRpsBattle({
      p1Score: p1.score,
      p2Score: p2.score,
      p1Choice: c1,
      p2Choice: c2,
      stake: battle.stake,
      roundNumber: battle.roundNumber,
    });

    battle.phase = 'REVEAL';
    battle.phaseEndMs = this.simTimeMs + (settled.isRematch ? 1100 : BATTLE_REVEAL_DURATION_MS);
    battle.p1Outcome = settled.p1Outcome;
    battle.p2Outcome = settled.p2Outcome;
    battle.p1Delta = settled.p1Delta;
    battle.p2Delta = settled.p2Delta;
    battle.pendingRematch = settled.isRematch;

    if (!settled.isRematch) {
      p1.score = settled.p1NewScore;
      p2.score = settled.p2NewScore;
      p1.radius = calculateAvatarRadius(p1.score);
      p2.radius = calculateAvatarRadius(p2.score);
      p1.alpha = calculateAvatarAlpha(p1.score);
      p2.alpha = calculateAvatarAlpha(p2.score);

      if (settled.p1Outcome === 'WIN') {
        p1.wins += 1;
        p2.losses += 1;
        p2.hitFlashUntil = this.simTimeMs + 90;
        this.addFloatingText(p1.x, p1.y - p1.radius - 10, `+${battle.stake}점`, '#059669');
        this.addFloatingText(p2.x, p2.y - p2.radius - 10, `-${battle.stake}점`, '#DC2626');
        this.spawnParticles(p1.x, p1.y, '#10B981', 14);
      } else if (settled.p2Outcome === 'WIN') {
        p2.wins += 1;
        p1.losses += 1;
        p1.hitFlashUntil = this.simTimeMs + 90;
        this.addFloatingText(p2.x, p2.y - p2.radius - 10, `+${battle.stake}점`, '#059669');
        this.addFloatingText(p1.x, p1.y - p1.radius - 10, `-${battle.stake}점`, '#DC2626');
        this.spawnParticles(p2.x, p2.y, '#10B981', 14);
      } else {
        p1.draws += 1;
        p2.draws += 1;
        this.addFloatingText((p1.x + p2.x) * 0.5, (p1.y + p2.y) * 0.5 - 30, '무승부', '#475569');
      }

      if (settled.p1GameOver) {
        p1.status = 'GAME_OVER';
        this.spawnParticles(p1.x, p1.y, p1.color, 24);
        this.addFloatingText(p1.x, p1.y - 20, '탈락!', '#DC2626');
      }
      if (settled.p2GameOver) {
        p2.status = 'GAME_OVER';
        this.spawnParticles(p2.x, p2.y, p2.color, 24);
        this.addFloatingText(p2.x, p2.y - 20, '탈락!', '#DC2626');
      }
    }

    const involvesLocal = p1.id === this.localPlayerId || p2.id === this.localPlayerId;
    if (involvesLocal) {
      const localOutcome = p1.id === this.localPlayerId ? settled.p1Outcome : settled.p2Outcome;
      const localGameOver = p1.id === this.localPlayerId ? settled.p1GameOver : settled.p2GameOver;
      if (localGameOver) {
        soundEngine.playGameOver();
        this.trauma = Math.min(1, this.trauma + 0.55);
        this.hitstopRemainingSec = 0.06;
        this.callbacks.onLocalGameOver?.();
      } else if (localOutcome === 'WIN') {
        soundEngine.playWin();
        this.trauma = Math.min(1, this.trauma + 0.25);
        this.hitstopRemainingSec = 0.04;
      } else if (localOutcome === 'LOSE') {
        soundEngine.playLose();
        this.trauma = Math.min(1, this.trauma + 0.35);
        this.hitstopRemainingSec = 0.05;
      } else {
        soundEngine.playDraw();
      }
      this.emitLocalBattleUpdate();
    }

    // Notify remote peers
    if (!p1.isBot && p1.id !== this.localPlayerId) {
      this.callbacks.onBattleResult?.(p1.id, {
        battleId: battle.id,
        stake: battle.stake,
        yourChoice: c1,
        opponentChoice: c2,
        outcome: settled.p1Outcome,
        scoreDelta: settled.p1Delta,
        newScore: p1.score,
        roundNumber: battle.roundNumber,
      });
    }
    if (!p2.isBot && p2.id !== this.localPlayerId) {
      this.callbacks.onBattleResult?.(p2.id, {
        battleId: battle.id,
        stake: battle.stake,
        yourChoice: c2,
        opponentChoice: c1,
        outcome: settled.p2Outcome,
        scoreDelta: settled.p2Delta,
        newScore: p2.score,
        roundNumber: battle.roundNumber,
      });
    }
  }

  private startRematchRound(battle: ActiveBattle): void {
    const p1 = this.players.get(battle.p1Id);
    const p2 = this.players.get(battle.p2Id);
    if (!p1 || !p2) {
      this.finalizeForfeitBattle(battle);
      return;
    }

    battle.roundNumber += 1;
    battle.phase = 'CHOOSING';
    battle.phaseEndMs = this.simTimeMs + BATTLE_CHOICE_TIMEOUT_MS;
    battle.p1Choice = null;
    battle.p2Choice = null;
    battle.p1Outcome = null;
    battle.p2Outcome = null;
    battle.pendingRematch = false;
    battle.p1BotPickAtMs = p1.isBot ? this.simTimeMs + 450 + Math.random() * 700 : undefined;
    battle.p2BotPickAtMs = p2.isBot ? this.simTimeMs + 450 + Math.random() * 700 : undefined;

    if (p1.id === this.localPlayerId || p2.id === this.localPlayerId) {
      this.lastTickSecond = -1;
      this.emitLocalBattleUpdate();
    }

    if (!p1.isBot && p1.id !== this.localPlayerId) {
      this.callbacks.onBattleStart?.(p1.id, {
        battleId: battle.id,
        stake: battle.stake,
        opponentId: p2.id,
        opponentName: p2.name,
        opponentColor: p2.color,
        opponentScore: p2.score,
        roundNumber: battle.roundNumber,
        durationMs: BATTLE_CHOICE_TIMEOUT_MS,
      });
    }
    if (!p2.isBot && p2.id !== this.localPlayerId) {
      this.callbacks.onBattleStart?.(p2.id, {
        battleId: battle.id,
        stake: battle.stake,
        opponentId: p1.id,
        opponentName: p1.name,
        opponentColor: p1.color,
        opponentScore: p1.score,
        roundNumber: battle.roundNumber,
        durationMs: BATTLE_CHOICE_TIMEOUT_MS,
      });
    }
  }

  private finishBattleCleanup(battle: ActiveBattle): void {
    const p1 = this.players.get(battle.p1Id);
    const p2 = this.players.get(battle.p2Id);
    const involvesLocal =
      battle.p1Id === this.localPlayerId || battle.p2Id === this.localPlayerId;

    // Gentle separation knockback + 3s SHIELD for survivors
    if (p1 && p2) {
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = dx / dist;
      const ny = dy / dist;
      const push = 38;
      if (p1.status !== 'GAME_OVER') {
        const pos = clampToArena(p1.x - nx * push, p1.y - ny * push, p1.radius);
        p1.x = pos.x;
        p1.y = pos.y;
      }
      if (p2.status !== 'GAME_OVER') {
        const pos = clampToArena(p2.x + nx * push, p2.y + ny * push, p2.radius);
        p2.x = pos.x;
        p2.y = pos.y;
      }
    }

    if (p1 && p1.status !== 'GAME_OVER') {
      p1.status = 'SHIELD';
      p1.shieldUntil = this.simTimeMs + SHIELD_DURATION_MS;
    }
    if (p2 && p2.status !== 'GAME_OVER') {
      p2.status = 'SHIELD';
      p2.shieldUntil = this.simTimeMs + SHIELD_DURATION_MS;
    }

    this.battles.delete(battle.id);

    if (involvesLocal) {
      const local = this.localPlayerId ? this.players.get(this.localPlayerId) : null;
      if (local && local.status === 'SHIELD') {
        soundEngine.playShield();
      }
      this.callbacks.onLocalBattleChange?.(null);
    }
  }

  private finalizeForfeitBattle(battle: ActiveBattle): void {
    const survivorId = battle.disconnectedPeerId === battle.p1Id ? battle.p2Id : battle.p1Id;
    const survivor = this.players.get(survivorId);
    if (survivor && survivor.status !== 'GAME_OVER') {
      // PRD Section 7.1: 0 score change and return to NORMAL
      survivor.status = 'NORMAL';
      this.addFloatingText(survivor.x, survivor.y - survivor.radius - 12, '상대 연결 끊김 (부전승)', '#0284C7');
      if (!survivor.isBot && survivor.id !== this.localPlayerId) {
        this.callbacks.onBattleResult?.(survivor.id, {
          battleId: battle.id,
          stake: battle.stake,
          yourChoice: 'ROCK',
          opponentChoice: 'ROCK',
          outcome: 'FORFEIT_WIN',
          scoreDelta: 0,
          newScore: survivor.score,
          roundNumber: battle.roundNumber,
        });
      }
    }
    this.battles.delete(battle.id);
    if (battle.p1Id === this.localPlayerId || battle.p2Id === this.localPlayerId) {
      this.callbacks.onLocalBattleChange?.(null);
    }
  }

  public getLocalBattleView(): BattleViewState | null {
    if (!this.localPlayerId) return null;
    for (const battle of this.battles.values()) {
      if (battle.p1Id === this.localPlayerId || battle.p2Id === this.localPlayerId) {
        const isP1 = battle.p1Id === this.localPlayerId;
        const oppId = isP1 ? battle.p2Id : battle.p1Id;
        const opp = this.players.get(oppId);
        return {
          battleId: battle.id,
          stake: battle.stake,
          opponentId: oppId,
          opponentName: opp?.name ?? '연결 끊긴 상대',
          opponentColor: opp?.color ?? '#94A3B8',
          opponentScore: opp?.score ?? 0,
          myChoice: isP1 ? battle.p1Choice : battle.p2Choice,
          opponentChoice:
            battle.phase === 'REVEAL' ? (isP1 ? battle.p2Choice : battle.p1Choice) : null,
          timeRemainingMs: Math.max(0, battle.phaseEndMs - this.simTimeMs),
          roundNumber: battle.roundNumber,
          phase: battle.phase,
          outcome: isP1 ? battle.p1Outcome : battle.p2Outcome,
          scoreDelta: isP1 ? battle.p1Delta : battle.p2Delta,
          opponentDisconnected: battle.disconnectedPeerId === oppId,
        };
      }
    }
    return null;
  }

  private emitLocalBattleUpdate(): void {
    this.callbacks.onLocalBattleChange?.(this.getLocalBattleView());
  }

  private updateCamera(dt: number): void {
    let target: PlayerState | undefined;
    const local = this.localPlayerId ? this.players.get(this.localPlayerId) : undefined;

    if (local && local.status !== 'GAME_OVER') {
      target = local;
    } else {
      // Spectator mode: follow chosen survivor or current 1st place leader
      if (this.spectatingTargetId) {
        const spec = this.players.get(this.spectatingTargetId);
        if (spec && spec.status !== 'GAME_OVER') {
          target = spec;
        }
      }
      if (!target && this.leaderId) {
        target = this.players.get(this.leaderId);
        this.spectatingTargetId = this.leaderId;
      }
    }

    if (target) {
      const smooth = 1 - Math.exp(-8.5 * dt);
      this.cameraX += (target.x - this.cameraX) * smooth;
      this.cameraY += (target.y - this.cameraY) * smooth;
    }
  }

  public spawnParticles(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const pt = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % PARTICLE_POOL_SIZE;
      const angle = Math.random() * Math.PI * 2;
      const speed = 60 + Math.random() * 170;
      pt.active = true;
      pt.x = x;
      pt.y = y;
      pt.vx = Math.cos(angle) * speed;
      pt.vy = Math.sin(angle) * speed;
      pt.size = 3 + Math.random() * 4.5;
      pt.color = color;
      pt.maxLife = 0.35 + Math.random() * 0.35;
      pt.life = pt.maxLife;
    }
  }

  private updateParticles(dt: number): void {
    for (let i = 0; i < this.particles.length; i++) {
      const pt = this.particles[i];
      if (!pt.active) continue;
      pt.life -= dt;
      if (pt.life <= 0) {
        pt.active = false;
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.92;
      pt.vy *= 0.92;
    }
  }

  private addFloatingText(x: number, y: number, text: string, color: string): void {
    this.floatingTexts.push({
      id: this.nextFloatSeq++,
      x,
      y,
      text,
      color,
      life: 1.25,
      maxLife: 1.25,
    });
  }

  private updateFloatingTexts(dt: number): void {
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      this.floatingTexts[i].life -= dt;
      if (this.floatingTexts[i].life <= 0) {
        this.floatingTexts.splice(i, 1);
      }
    }
  }

  public finishMatch(reason: MatchSummary['reason']): void {
    if (this.isEnded) return;
    this.isEnded = true;
    this.isRunning = false;

    const all = Array.from(this.players.values());
    const sorted = all.sort((a, b) => {
      // Surviving players rank above eliminated players, then by score desc
      const aAlive = a.status !== 'GAME_OVER' ? 1 : 0;
      const bAlive = b.status !== 'GAME_OVER' ? 1 : 0;
      if (aAlive !== bAlive) return bAlive - aAlive;
      return b.score - a.score;
    });

    const rankings = sorted.map((p) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      score: Math.round(p.score),
      status: p.status,
      wins: p.wins,
      losses: p.losses,
      draws: p.draws,
      isLocal: p.id === this.localPlayerId,
    }));

    const localIdx = rankings.findIndex((r) => r.isLocal);
    const localEntry = localIdx >= 0 ? rankings[localIdx] : null;

    const summary: MatchSummary = {
      reason,
      rankings,
      localRank: localIdx >= 0 ? localIdx + 1 : rankings.length,
      localStats: {
        score: localEntry?.score ?? 0,
        wins: localEntry?.wins ?? 0,
        losses: localEntry?.losses ?? 0,
        draws: localEntry?.draws ?? 0,
        survived: localEntry ? localEntry.status !== 'GAME_OVER' : false,
      },
      durationSeconds: Math.round(this.totalDurationSec - this.remainingTimeSec),
    };

    soundEngine.playVictoryFanfare();
    this.callbacks.onLocalBattleChange?.(null);
    this.callbacks.onMatchEnd?.(summary);
  }

  public buildWorldStatePayload(): {
    type: 'WORLD_STATE';
    remainingTime: number;
    leaderId: string | null;
    players: Record<string, NetworkPlayerSnapshot>;
  } {
    const playersObj: Record<string, NetworkPlayerSnapshot> = {};
    for (const p of this.players.values()) {
      playersObj[p.id] = {
        name: p.name,
        color: p.color,
        x: Math.round(p.x * 10) / 10,
        y: Math.round(p.y * 10) / 10,
        dirX: Math.round(p.dirX * 100) / 100,
        dirY: Math.round(p.dirY * 100) / 100,
        score: Math.round(p.score),
        radius: Math.round(p.radius * 10) / 10,
        alpha: Math.round(p.alpha * 100) / 100,
        status: p.status,
        shieldRemainingMs: p.status === 'SHIELD' ? Math.max(0, Math.round(p.shieldUntil - this.simTimeMs)) : 0,
        isBot: p.isBot,
        wins: p.wins,
        losses: p.losses,
        draws: p.draws,
      };
    }

    return {
      type: 'WORLD_STATE',
      remainingTime: Math.ceil(this.remainingTimeSec),
      leaderId: this.leaderId,
      players: playersObj,
    };
  }

  public getHudSnapshot(): HudSnapshot {
    const all = Array.from(this.players.values());
    const survivors = all
      .filter((p) => p.status !== 'GAME_OVER')
      .sort((a, b) => b.score - a.score);

    const local = this.localPlayerId ? this.players.get(this.localPlayerId) ?? null : null;
    let localRank = 0;
    if (local) {
      if (local.status !== 'GAME_OVER') {
        localRank = survivors.findIndex((p) => p.id === local.id) + 1;
      } else {
        localRank = survivors.length + 1;
      }
    }

    const specTarget = this.spectatingTargetId
      ? this.players.get(this.spectatingTargetId) ?? null
      : null;

    return {
      remainingTimeSec: Math.ceil(this.remainingTimeSec),
      survivorCount: survivors.length,
      totalPlayers: all.length,
      leaderId: this.leaderId,
      localPlayer: local
        ? {
            id: local.id,
            name: local.name,
            color: local.color,
            score: Math.round(local.score),
            rank: localRank,
            status: local.status,
            marginToGameOver: getMarginToGameOver(local.score),
            shieldRemainingSec:
              local.status === 'SHIELD'
                ? Math.max(0, (local.shieldUntil - this.simTimeMs) / 1000)
                : 0,
            wins: local.wins,
            losses: local.losses,
            draws: local.draws,
          }
        : null,
      leaderboard: survivors.slice(0, 5).map((p) => ({
        id: p.id,
        name: p.name,
        color: p.color,
        score: Math.round(p.score),
        isLeader: p.id === this.leaderId,
        isLocal: p.id === this.localPlayerId,
      })),
      spectatingTargetName:
        local && local.status === 'GAME_OVER' && specTarget ? specTarget.name : null,
    };
  }
}
