export type PlayerStatus = 'NORMAL' | 'BATTLING' | 'SHIELD' | 'GAME_OVER';

export type RpsChoice = 'ROCK' | 'PAPER' | 'SCISSORS';

export type AvatarExpression = 'confident' | 'calm' | 'worried';

export type BotArchetype = 'hunter' | 'cautious' | 'wanderer';

export type GameMode = 'practice' | 'host' | 'client';

export type AppScreenState = 'title' | 'playing' | 'paused' | 'gameover';

export interface PlayerState {
  id: string;
  name: string;
  color: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  dirX: number;
  dirY: number;
  score: number;
  radius: number;
  alpha: number;
  status: PlayerStatus;
  shieldUntil: number; // epoch ms (or simulation ms)
  isBot?: boolean;
  botArchetype?: BotArchetype;
  wins: number;
  losses: number;
  draws: number;
  gaitPhase: number;
  hitFlashUntil: number;
}

export interface NetworkPlayerSnapshot {
  name: string;
  color: string;
  x: number;
  y: number;
  dirX: number;
  dirY: number;
  score: number;
  radius: number;
  alpha: number;
  status: PlayerStatus;
  shieldRemainingMs?: number;
  isBot?: boolean;
  wins?: number;
  losses?: number;
  draws?: number;
}

export interface BattleViewState {
  battleId: string;
  stake: number;
  opponentId: string;
  opponentName: string;
  opponentColor: string;
  opponentScore: number;
  myChoice: RpsChoice | null;
  opponentChoice: RpsChoice | null;
  timeRemainingMs: number;
  roundNumber: number; // 1 = initial, 2 = rematch after 1st draw
  phase: 'CHOOSING' | 'REVEAL';
  outcome: 'WIN' | 'LOSE' | 'DRAW_REMATCH' | 'DRAW_FINAL' | 'FORFEIT_WIN' | null;
  scoreDelta: number;
  opponentDisconnected?: boolean;
}

export interface FloatingText {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface MatchSummary {
  reason: 'TIME_UP' | 'LAST_SURVIVOR' | 'HOST_ENDED';
  rankings: Array<{
    id: string;
    name: string;
    color: string;
    score: number;
    status: PlayerStatus;
    wins: number;
    losses: number;
    draws: number;
    isLocal: boolean;
  }>;
  localRank: number;
  localStats: {
    score: number;
    wins: number;
    losses: number;
    draws: number;
    survived: boolean;
  };
  durationSeconds: number;
}

export interface HudSnapshot {
  remainingTimeSec: number;
  survivorCount: number;
  totalPlayers: number;
  leaderId: string | null;
  localPlayer: {
    id: string;
    name: string;
    color: string;
    score: number;
    rank: number;
    status: PlayerStatus;
    marginToGameOver: number;
    shieldRemainingSec: number;
    wins: number;
    losses: number;
    draws: number;
  } | null;
  leaderboard: Array<{
    id: string;
    name: string;
    color: string;
    score: number;
    isLeader: boolean;
    isLocal: boolean;
  }>;
  spectatingTargetName: string | null;
}

// PeerJS Protocol Messages (PRD Section 6)
export type ClientToHostMessage =
  | {
      type: 'JOIN';
      id: string;
      name: string;
      color: string;
    }
  | {
      type: 'PLAYER_MOVE';
      id: string;
      x: number;
      y: number;
      dirX: number;
      dirY: number;
    }
  | {
      type: 'BATTLE_CHOICE';
      battleId: string;
      choice: RpsChoice;
    };

export type HostToClientMessage =
  | {
      type: 'JOIN_ACK';
      playerId: string;
      roomCode: string;
      roundDurationSec: number;
    }
  | {
      type: 'ROOM_ERROR';
      reason: 'ROOM_FULL' | 'INVALID_STATE';
      message: string;
    }
  | {
      type: 'WORLD_STATE';
      remainingTime: number;
      leaderId: string | null;
      players: Record<string, NetworkPlayerSnapshot>;
    }
  | {
      type: 'BATTLE_START';
      battleId: string;
      stake: number;
      opponentId: string;
      opponentName: string;
      opponentColor: string;
      opponentScore: number;
      roundNumber: number;
      durationMs: number;
    }
  | {
      type: 'BATTLE_RESULT';
      battleId: string;
      stake: number;
      yourChoice: RpsChoice;
      opponentChoice: RpsChoice;
      outcome: 'WIN' | 'LOSE' | 'DRAW_REMATCH' | 'DRAW_FINAL' | 'FORFEIT_WIN';
      scoreDelta: number;
      newScore: number;
      roundNumber: number;
    }
  | {
      type: 'GAME_END';
      summary: MatchSummary;
    };
