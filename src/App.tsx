import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BattleModal } from './components/BattleModal';
import { GameHud } from './components/GameHud';
import { LobbyScreen } from './components/LobbyScreen';
import { AwardsModal, DisconnectModal, PauseModal } from './components/MatchOverlays';
import { drawArenaWorld } from './game/avatarRenderer';
import { ArenaEngine } from './game/engine';
import { PeerClientManager, PeerHostManager } from './game/network';
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  AVATAR_COLORS,
  DEFAULT_ROUND_SECONDS,
  clampToArena,
  getMarginToGameOver,
} from './game/rules';
import { soundEngine } from './game/sound';
import type {
  AppScreenState,
  BattleViewState,
  GameMode,
  HudSnapshot,
  MatchSummary,
  NetworkPlayerSnapshot,
  PlayerState,
  RpsChoice,
} from './game/types';

const INITIAL_HUD: HudSnapshot = {
  remainingTimeSec: DEFAULT_ROUND_SECONDS,
  survivorCount: 0,
  totalPlayers: 0,
  leaderId: null,
  localPlayer: null,
  leaderboard: [],
  spectatingTargetName: null,
};

interface ClientWorldState {
  localId: string;
  remainingTime: number;
  leaderId: string | null;
  players: Map<string, PlayerState>;
  cameraX: number;
  cameraY: number;
  spectatingTargetId: string | null;
  battle: BattleViewState | null;
  battleEndEpochMs: number;
}

export default function App() {
  const [screenState, setScreenState] = useState<AppScreenState>('title');
  const [mode, setMode] = useState<GameMode>('practice');
  const [nickname, setNickname] = useState('민준');
  const [color, setColor] = useState<string>(AVATAR_COLORS[0].hex);
  const [roundDurationSec, setRoundDurationSec] = useState<number>(DEFAULT_ROUND_SECONDS);
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [networkError, setNetworkError] = useState<string | null>(null);
  const [disconnectMessage, setDisconnectMessage] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(false);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [minimapPlayers, setMinimapPlayers] = useState<
    Array<Pick<PlayerState, 'id' | 'x' | 'y' | 'color' | 'status'>>
  >([]);
  const [activeBattle, setActiveBattle] = useState<BattleViewState | null>(null);
  const [matchSummary, setMatchSummary] = useState<MatchSummary | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<ArenaEngine | null>(null);
  const hostNetRef = useRef<PeerHostManager | null>(null);
  const clientNetRef = useRef<PeerClientManager | null>(null);
  const clientWorldRef = useRef<ClientWorldState | null>(null);

  const screenStateRef = useRef<AppScreenState>('title');
  const modeRef = useRef<GameMode>('practice');
  const keysPressedRef = useRef<Set<string>>(new Set());
  const virtualDirRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lastBroadcastMsRef = useRef(0);
  const lastClientMoveSentMsRef = useRef(0);
  const lastHudSyncMsRef = useRef(0);
  const titleCameraAngleRef = useRef(0);

  // Sync body dataset state for accessibility & automated testing
  useEffect(() => {
    screenStateRef.current = screenState;
    document.body.dataset.state = screenState;
  }, [screenState]);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  const teardownNetwork = useCallback(() => {
    if (hostNetRef.current) {
      hostNetRef.current.destroy();
      hostNetRef.current = null;
    }
    if (clientNetRef.current) {
      clientNetRef.current.destroy();
      clientNetRef.current = null;
    }
    clientWorldRef.current = null;
  }, []);

  const clearInputs = useCallback(() => {
    keysPressedRef.current.clear();
    virtualDirRef.current = { x: 0, y: 0 };
  }, []);

  const buildEngine = useCallback(() => {
    const engine = new ArenaEngine({
      onBattleStart: (targetId, payload) => {
        hostNetRef.current?.sendToPeer(targetId, {
          type: 'BATTLE_START',
          ...payload,
        });
      },
      onBattleResult: (targetId, payload) => {
        hostNetRef.current?.sendToPeer(targetId, {
          type: 'BATTLE_RESULT',
          ...payload,
        });
      },
      onLocalBattleChange: (battle) => {
        setActiveBattle(battle);
      },
      onMatchEnd: (summary) => {
        if (modeRef.current === 'host') {
          hostNetRef.current?.broadcast({ type: 'GAME_END', summary });
        }
        setActiveBattle(null);
        setMatchSummary(summary);
        setScreenState('gameover');
        clearInputs();
      },
    });
    engineRef.current = engine;
    return engine;
  }, [clearInputs]);

  const startAmbientTitleWorld = useCallback(() => {
    const engine = buildEngine();
    engine.reset(9999);
    engine.spawnAiBots(10);
  }, [buildEngine]);

  const startPracticeMatch = useCallback(
    (cleanName: string, chosenColor?: string, duration?: number) => {
      teardownNetwork();
      clearInputs();
      (document.activeElement as HTMLElement | null)?.blur?.();

      const useColor = chosenColor ?? color;
      const useDuration = duration ?? roundDurationSec;
      const engine = buildEngine();
      engine.reset(useDuration);
      engine.addPlayer({
        id: 'local-player',
        name: cleanName,
        color: useColor,
        isLocal: true,
      });
      engine.spawnAiBots(10);

      setMode('practice');
      modeRef.current = 'practice';
      setRoomCode(null);
      setNetworkError(null);
      setDisconnectMessage(null);
      setMatchSummary(null);
      setActiveBattle(null);
      setHud(engine.getHudSnapshot());
      setScreenState('playing');
      screenStateRef.current = 'playing';
      document.body.dataset.state = 'playing';
    },
    [buildEngine, clearInputs, color, roundDurationSec, teardownNetwork]
  );

  const startHostRoom = useCallback(
    (cleanName: string) => {
      teardownNetwork();
      clearInputs();
      setIsConnecting(true);
      setNetworkError(null);
      setDisconnectMessage(null);

      const engine = buildEngine();
      engine.reset(roundDurationSec);
      engine.addPlayer({
        id: 'host-player',
        name: cleanName,
        color,
        isLocal: true,
      });

      const hostManager = new PeerHostManager(
        {
          onReady: (code) => {
            setIsConnecting(false);
            setRoomCode(code);
            setMode('host');
            modeRef.current = 'host';
            setMatchSummary(null);
            setActiveBattle(null);
            setHud(engine.getHudSnapshot());
            setScreenState('playing');
            screenStateRef.current = 'playing';
            document.body.dataset.state = 'playing';
            (document.activeElement as HTMLElement | null)?.blur?.();
          },
          onError: (msg) => {
            setIsConnecting(false);
            setNetworkError(msg);
            teardownNetwork();
            startAmbientTitleWorld();
          },
          onPlayerJoined: (peerId, peerName, peerColor) => {
            const added = engine.addPlayer({
              id: peerId,
              name: peerName,
              color: peerColor,
            });
            return added !== null;
          },
          onPlayerLeft: (peerId) => {
            engine.removePlayer(peerId);
          },
          onPlayerMove: (peerId, x, y, dirX, dirY) => {
            engine.updateRemotePlayerMove(peerId, x, y, dirX, dirY);
          },
          onBattleChoice: (peerId, battleId, choice) => {
            engine.submitBattleChoice(peerId, battleId, choice);
          },
        },
        roundDurationSec
      );

      hostNetRef.current = hostManager;
      hostManager.start();
    },
    [buildEngine, clearInputs, color, roundDurationSec, startAmbientTitleWorld, teardownNetwork]
  );

  const joinRoomByCode = useCallback(
    (cleanName: string, targetCode: string) => {
      teardownNetwork();
      clearInputs();
      setIsConnecting(true);
      setNetworkError(null);
      setDisconnectMessage(null);

      const clientManager = new PeerClientManager({
        onJoined: (playerId, joinedCode, durationSec) => {
          setIsConnecting(false);
          setRoomCode(joinedCode);
          setMode('client');
          modeRef.current = 'client';
          setMatchSummary(null);
          setActiveBattle(null);

          clientWorldRef.current = {
            localId: playerId,
            remainingTime: durationSec,
            leaderId: null,
            players: new Map(),
            cameraX: ARENA_WIDTH / 2,
            cameraY: ARENA_HEIGHT / 2,
            spectatingTargetId: null,
            battle: null,
            battleEndEpochMs: 0,
          };

          setScreenState('playing');
          screenStateRef.current = 'playing';
          document.body.dataset.state = 'playing';
          (document.activeElement as HTMLElement | null)?.blur?.();
        },
        onWorldState: (payload) => {
          const cw = clientWorldRef.current;
          if (!cw) return;
          cw.remainingTime = payload.remainingTime;
          cw.leaderId = payload.leaderId;

          const now = performance.now();
          const incomingIds = new Set(Object.keys(payload.players));

          // Remove departed players
          for (const id of Array.from(cw.players.keys())) {
            if (!incomingIds.has(id)) {
              cw.players.delete(id);
            }
          }

          // Reconcile players
          for (const [id, snap] of Object.entries<NetworkPlayerSnapshot>(payload.players)) {
            const existing = cw.players.get(id);
            if (!existing) {
              cw.players.set(id, {
                id,
                name: snap.name,
                color: snap.color,
                x: snap.x,
                y: snap.y,
                vx: 0,
                vy: 0,
                dirX: snap.dirX,
                dirY: snap.dirY,
                score: snap.score,
                radius: snap.radius,
                alpha: snap.alpha,
                status: snap.status,
                shieldUntil: snap.shieldRemainingMs ? now + snap.shieldRemainingMs : 0,
                isBot: snap.isBot,
                wins: snap.wins ?? 0,
                losses: snap.losses ?? 0,
                draws: snap.draws ?? 0,
                gaitPhase: 0,
                hitFlashUntil: 0,
              });
              if (id === cw.localId) {
                cw.cameraX = snap.x;
                cw.cameraY = snap.y;
              }
            } else {
              const isLocalMovable =
                id === cw.localId && (snap.status === 'NORMAL' || snap.status === 'SHIELD');
              // Smoothly reconcile local player only if drifted significantly, otherwise keep snappy prediction
              if (isLocalMovable) {
                const drift = Math.hypot(snap.x - existing.x, snap.y - existing.y);
                if (drift > 65) {
                  existing.x = snap.x;
                  existing.y = snap.y;
                }
              } else {
                const dist = Math.hypot(snap.x - existing.x, snap.y - existing.y);
                existing.x += (snap.x - existing.x) * 0.45;
                existing.y += (snap.y - existing.y) * 0.45;
                existing.dirX = snap.dirX;
                existing.dirY = snap.dirY;
                existing.gaitPhase += dist * 0.14;
              }
              existing.score = snap.score;
              existing.radius = snap.radius;
              existing.alpha = snap.alpha;
              existing.status = snap.status;
              existing.shieldUntil = snap.shieldRemainingMs ? now + snap.shieldRemainingMs : 0;
              existing.wins = snap.wins ?? existing.wins;
              existing.losses = snap.losses ?? existing.losses;
              existing.draws = snap.draws ?? existing.draws;
            }
          }
        },
        onBattleStart: (msg) => {
          const cw = clientWorldRef.current;
          if (!cw) return;
          soundEngine.playMatchAlert();
          const battle: BattleViewState = {
            battleId: msg.battleId,
            stake: msg.stake,
            opponentId: msg.opponentId,
            opponentName: msg.opponentName,
            opponentColor: msg.opponentColor,
            opponentScore: msg.opponentScore,
            myChoice: null,
            opponentChoice: null,
            timeRemainingMs: msg.durationMs,
            roundNumber: msg.roundNumber,
            phase: 'CHOOSING',
            outcome: null,
            scoreDelta: 0,
          };
          cw.battle = battle;
          cw.battleEndEpochMs = performance.now() + msg.durationMs;
          setActiveBattle(battle);
        },
        onBattleResult: (msg) => {
          const cw = clientWorldRef.current;
          if (!cw || !cw.battle) return;
          if (msg.outcome === 'WIN') soundEngine.playWin();
          else if (msg.outcome === 'LOSE') {
            if (msg.newScore <= -100) soundEngine.playGameOver();
            else soundEngine.playLose();
          } else {
            soundEngine.playDraw();
          }

          const revealed: BattleViewState = {
            ...cw.battle,
            myChoice: msg.yourChoice,
            opponentChoice: msg.opponentChoice,
            phase: 'REVEAL',
            outcome: msg.outcome,
            scoreDelta: msg.scoreDelta,
            timeRemainingMs: 0,
          };
          cw.battle = revealed;
          setActiveBattle(revealed);

          if (msg.outcome !== 'DRAW_REMATCH') {
            window.setTimeout(() => {
              if (clientWorldRef.current?.battle?.battleId === msg.battleId) {
                clientWorldRef.current.battle = null;
                setActiveBattle(null);
              }
            }, 1350);
          }
        },
        onGameEnd: (summary) => {
          // Remap isLocal for this client
          const localId = clientWorldRef.current?.localId;
          const mappedRankings = summary.rankings.map((r) => ({
            ...r,
            isLocal: r.id === localId,
          }));
          const localIdx = mappedRankings.findIndex((r) => r.isLocal);
          const localEntry = localIdx >= 0 ? mappedRankings[localIdx] : null;
          soundEngine.playVictoryFanfare();
          setActiveBattle(null);
          setMatchSummary({
            ...summary,
            rankings: mappedRankings,
            localRank: localIdx >= 0 ? localIdx + 1 : mappedRankings.length,
            localStats: {
              score: localEntry?.score ?? 0,
              wins: localEntry?.wins ?? 0,
              losses: localEntry?.losses ?? 0,
              draws: localEntry?.draws ?? 0,
              survived: localEntry ? localEntry.status !== 'GAME_OVER' : false,
            },
          });
          setScreenState('gameover');
          clearInputs();
        },
        onHostDisconnected: (reason) => {
          setActiveBattle(null);
          setDisconnectMessage(reason);
          teardownNetwork();
          clearInputs();
        },
        onError: (msg) => {
          setIsConnecting(false);
          setNetworkError(msg);
          teardownNetwork();
        },
      });

      clientNetRef.current = clientManager;
      clientManager.connect(targetCode, cleanName, color);
    },
    [clearInputs, color, teardownNetwork]
  );

  const handleBackToLobby = useCallback(() => {
    teardownNetwork();
    clearInputs();
    setActiveBattle(null);
    setMatchSummary(null);
    setDisconnectMessage(null);
    setRoomCode(null);
    setNetworkError(null);
    setScreenState('title');
    startAmbientTitleWorld();
  }, [clearInputs, startAmbientTitleWorld, teardownNetwork]);

  const handleRestartMatch = useCallback(() => {
    if (modeRef.current === 'practice') {
      startPracticeMatch(nickname.trim() || '플레이어');
    } else if (modeRef.current === 'host') {
      // Restart host round keeping connected peers in the same room!
      const engine = engineRef.current;
      if (!engine) return;
      const existingPeers = Array.from(engine.players.values()).map((p) => ({
        id: p.id,
        name: p.name,
        color: p.color,
        isLocal: p.id === engine.localPlayerId,
        isBot: p.isBot,
      }));
      engine.reset(roundDurationSec);
      existingPeers.forEach((p, idx) => {
        engine.addPlayer({
          id: p.id,
          name: p.name,
          color: p.color,
          isLocal: p.isLocal,
          isBot: p.isBot,
          botIndex: idx,
        });
      });
      setMatchSummary(null);
      setActiveBattle(null);
      setScreenState('playing');
      clearInputs();
    }
  }, [clearInputs, nickname, roundDurationSec, startPracticeMatch]);

  const handleSelectBattleChoice = useCallback((choice: RpsChoice) => {
    if (modeRef.current === 'client') {
      const cw = clientWorldRef.current;
      if (!cw?.battle || cw.battle.myChoice || cw.battle.phase !== 'CHOOSING') return;
      soundEngine.playSelect();
      cw.battle = { ...cw.battle, myChoice: choice };
      setActiveBattle({ ...cw.battle });
      clientNetRef.current?.sendBattleChoice(cw.battle.battleId, choice);
      return;
    }

    const engine = engineRef.current;
    if (!engine || !engine.localPlayerId) return;
    const localBattle = engine.getLocalBattleView();
    if (!localBattle) return;
    engine.submitBattleChoice(engine.localPlayerId, localBattle.battleId, choice);
  }, []);

  const handleToggleMute = useCallback(() => {
    const muted = soundEngine.toggleMute();
    setIsMuted(muted);
  }, []);

  const handlePauseToggle = useCallback(() => {
    if (screenStateRef.current === 'playing') {
      clearInputs();
      setScreenState('paused');
    } else if (screenStateRef.current === 'paused') {
      setScreenState('playing');
    }
  }, [clearInputs]);

  const handleAddBot = useCallback(() => {
    if (modeRef.current === 'host' && engineRef.current) {
      engineRef.current.spawnAiBots(1);
    }
  }, []);

  const handleCycleSpectator = useCallback(() => {
    if (modeRef.current === 'client') {
      const cw = clientWorldRef.current;
      if (!cw) return;
      const alive = Array.from(cw.players.values()).filter((p) => p.status !== 'GAME_OVER');
      if (alive.length === 0) return;
      const idx = alive.findIndex((p) => p.id === cw.spectatingTargetId);
      cw.spectatingTargetId = alive[(idx + 1) % alive.length].id;
    } else {
      engineRef.current?.cycleSpectatorTarget();
    }
  }, []);

  const handleVirtualDirectionChange = useCallback((dx: number, dy: number) => {
    virtualDirRef.current = { x: dx, y: dy };
  }, []);

  // Boot: Check ?autostart=1 or launch live ambient courtyard for Title Screen
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      startPracticeMatch('민준', AVATAR_COLORS[0].hex, DEFAULT_ROUND_SECONDS);
    } else {
      startAmbientTitleWorld();
    }
    return () => {
      teardownNetwork();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Global Keyboard Input Listeners (WASD / Arrows / M / Esc / P) + Focus-loss hygiene
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      const code = e.code;
      if (
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'KeyW' ||
        code === 'KeyA' ||
        code === 'KeyS' ||
        code === 'KeyD'
      ) {
        if (screenStateRef.current === 'playing') {
          e.preventDefault();
          keysPressedRef.current.add(code);
        }
      } else if (code === 'KeyM' && !e.repeat) {
        handleToggleMute();
      } else if ((code === 'Escape' || code === 'KeyP') && !e.repeat) {
        if (screenStateRef.current === 'playing' || screenStateRef.current === 'paused') {
          e.preventDefault();
          handlePauseToggle();
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysPressedRef.current.delete(e.code);
    };

    const onBlur = () => {
      clearInputs();
    };

    const onVisibility = () => {
      if (document.hidden) clearInputs();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [clearInputs, handlePauseToggle, handleToggleMute]);

  // Isolated 60FPS Simulation & Canvas2D Render Loop (Mounted Once)
  useEffect(() => {
    let rafId = 0;
    let lastFrameMs = performance.now();

    const readInputVector = () => {
      const keys = keysPressedRef.current;
      let dx = virtualDirRef.current.x;
      let dy = virtualDirRef.current.y;
      if (keys.has('ArrowLeft') || keys.has('KeyA')) dx -= 1;
      if (keys.has('ArrowRight') || keys.has('KeyD')) dx += 1;
      if (keys.has('ArrowUp') || keys.has('KeyW')) dy -= 1;
      if (keys.has('ArrowDown') || keys.has('KeyS')) dy += 1;
      return { dx, dy };
    };

    const frame = (nowMs: number) => {
      const rawDt = Math.max(0, (nowMs - lastFrameMs) / 1000);
      lastFrameMs = nowMs;
      const dt = Math.min(rawDt, 0.05);

      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = window.devicePixelRatio || 1;
        const rect = canvas.getBoundingClientRect();
        const cssW = Math.max(1, Math.round(rect.width));
        const cssH = Math.max(1, Math.round(rect.height));
        const targetW = Math.round(cssW * dpr);
        const targetH = Math.round(cssH * dpr);

        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.scale(dpr, dpr);

          const curScreen = screenStateRef.current;
          const curMode = modeRef.current;

          if (curScreen === 'title') {
            // Ambient Title Screen World Camera Tour
            const engine = engineRef.current;
            if (engine) {
              engine.step(dt, 0, 0);
              titleCameraAngleRef.current += dt * 0.18;
              const camX = ARENA_WIDTH / 2 + Math.cos(titleCameraAngleRef.current) * 260;
              const camY = ARENA_HEIGHT / 2 + Math.sin(titleCameraAngleRef.current * 0.8) * 180;
              drawArenaWorld({
                ctx,
                width: cssW,
                height: cssH,
                cameraX: camX,
                cameraY: camY,
                shakeX: 0,
                shakeY: 0,
                players: Array.from(engine.players.values()),
                localPlayerId: null,
                leaderId: engine.leaderId,
                particles: engine.particles,
                floatingTexts: engine.floatingTexts,
                nowMs,
              });
            }
          } else if (curMode === 'client') {
            const cw = clientWorldRef.current;
            if (cw) {
              const local = cw.players.get(cw.localId);
              if (curScreen === 'playing' && local && (local.status === 'NORMAL' || local.status === 'SHIELD')) {
                const { dx, dy } = readInputVector();
                const len = Math.hypot(dx, dy);
                if (len > 0.01) {
                  const nx = dx / len;
                  const ny = dy / len;
                  const speed = local.status === 'SHIELD' ? 245 * 1.08 : 245;
                  const stepDist = speed * dt;
                  const next = clampToArena(local.x + nx * stepDist, local.y + ny * stepDist, local.radius);
                  local.x = next.x;
                  local.y = next.y;
                  local.dirX += (nx - local.dirX) * Math.min(1, dt * 14);
                  local.dirY += (ny - local.dirY) * Math.min(1, dt * 14);
                  local.gaitPhase += stepDist * 0.14;
                }
                if (nowMs - lastClientMoveSentMsRef.current >= 50) {
                  lastClientMoveSentMsRef.current = nowMs;
                  clientNetRef.current?.sendMove(local.id, local.x, local.y, local.dirX, local.dirY);
                }
              }

              // Client camera follow (local or spectator)
              let camTarget = local && local.status !== 'GAME_OVER' ? local : undefined;
              if (!camTarget && cw.spectatingTargetId) {
                const spec = cw.players.get(cw.spectatingTargetId);
                if (spec && spec.status !== 'GAME_OVER') camTarget = spec;
              }
              if (!camTarget && cw.leaderId) {
                camTarget = cw.players.get(cw.leaderId);
                cw.spectatingTargetId = cw.leaderId;
              }
              if (camTarget) {
                const smooth = 1 - Math.exp(-8.5 * dt);
                cw.cameraX += (camTarget.x - cw.cameraX) * smooth;
                cw.cameraY += (camTarget.y - cw.cameraY) * smooth;
              }

              const playerList = Array.from(cw.players.values());
              drawArenaWorld({
                ctx,
                width: cssW,
                height: cssH,
                cameraX: cw.cameraX,
                cameraY: cw.cameraY,
                shakeX: 0,
                shakeY: 0,
                players: playerList,
                localPlayerId: cw.localId,
                leaderId: cw.leaderId,
                particles: [],
                floatingTexts: [],
                nowMs,
              });

              // Throttled HUD & Battle timer sync (~10Hz)
              if (nowMs - lastHudSyncMsRef.current >= 100) {
                lastHudSyncMsRef.current = nowMs;
                const survivors = playerList
                  .filter((p) => p.status !== 'GAME_OVER')
                  .sort((a, b) => b.score - a.score);
                const rank = local
                  ? local.status !== 'GAME_OVER'
                    ? survivors.findIndex((p) => p.id === local.id) + 1
                    : survivors.length + 1
                  : 0;
                const specTarget = cw.spectatingTargetId ? cw.players.get(cw.spectatingTargetId) : null;
                setHud({
                  remainingTimeSec: cw.remainingTime,
                  survivorCount: survivors.length,
                  totalPlayers: playerList.length,
                  leaderId: cw.leaderId,
                  localPlayer: local
                    ? {
                        id: local.id,
                        name: local.name,
                        color: local.color,
                        score: Math.round(local.score),
                        rank,
                        status: local.status,
                        marginToGameOver: getMarginToGameOver(local.score),
                        shieldRemainingSec:
                          local.status === 'SHIELD'
                            ? Math.max(0, (local.shieldUntil - nowMs) / 1000)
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
                    isLeader: p.id === cw.leaderId,
                    isLocal: p.id === cw.localId,
                  })),
                  spectatingTargetName:
                    local && local.status === 'GAME_OVER' && specTarget ? specTarget.name : null,
                });
                setMinimapPlayers(
                  playerList.map((p) => ({
                    id: p.id,
                    x: p.x,
                    y: p.y,
                    color: p.color,
                    status: p.status,
                  }))
                );
                if (cw.battle && cw.battle.phase === 'CHOOSING') {
                  setActiveBattle({
                    ...cw.battle,
                    timeRemainingMs: Math.max(0, cw.battleEndEpochMs - nowMs),
                  });
                }
              }
            }
          } else {
            // Practice or Host Authoritative Simulation
            const engine = engineRef.current;
            if (engine) {
              const shouldStep =
                curScreen === 'playing' || (curScreen === 'paused' && curMode === 'host');
              if (shouldStep) {
                const { dx, dy } = curScreen === 'playing' ? readInputVector() : { dx: 0, dy: 0 };
                engine.step(dt, dx, dy);
              }

              // Host broadcasts WORLD_STATE every 60ms (PRD Section 3.1.3)
              if (curMode === 'host' && hostNetRef.current && nowMs - lastBroadcastMsRef.current >= 60) {
                lastBroadcastMsRef.current = nowMs;
                hostNetRef.current.broadcast(engine.buildWorldStatePayload());
              }

              const shakeMag = engine.trauma * engine.trauma * 10;
              const shakeX = shakeMag > 0.1 ? (Math.random() * 2 - 1) * shakeMag : 0;
              const shakeY = shakeMag > 0.1 ? (Math.random() * 2 - 1) * shakeMag : 0;

              const playerList = Array.from(engine.players.values());
              drawArenaWorld({
                ctx,
                width: cssW,
                height: cssH,
                cameraX: engine.cameraX,
                cameraY: engine.cameraY,
                shakeX,
                shakeY,
                players: playerList,
                localPlayerId: engine.localPlayerId,
                leaderId: engine.leaderId,
                particles: engine.particles,
                floatingTexts: engine.floatingTexts,
                nowMs: engine.getSimTimeMs(),
              });

              // Throttled HUD & Battle timer sync (~5Hz for HUD/minimap)
              if (nowMs - lastHudSyncMsRef.current >= 200) {
                lastHudSyncMsRef.current = nowMs;
                setHud(engine.getHudSnapshot());
                setMinimapPlayers(
                  playerList.map((p) => ({
                    id: p.id,
                    x: p.x,
                    y: p.y,
                    color: p.color,
                    status: p.status,
                  }))
                );
                const localBattle = engine.getLocalBattleView();
                if (localBattle) {
                  setActiveBattle(localBattle);
                }
              }
            }
          }

          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#E4EAE0]">
      {/* Isolated Full-Viewport 2D Arena Canvas */}
      <canvas
        ref={canvasRef}
        data-testid="arena-canvas"
        className="block w-full h-full"
      />

      {/* Screen 1: Title / Lobby */}
      {screenState === 'title' && (
        <LobbyScreen
          nickname={nickname}
          color={color}
          roundDurationSec={roundDurationSec}
          isConnecting={isConnecting}
          networkError={networkError}
          onChangeNickname={setNickname}
          onChangeColor={setColor}
          onChangeDuration={setRoundDurationSec}
          onStartPractice={(cleanName) => startPracticeMatch(cleanName)}
          onHostRoom={startHostRoom}
          onJoinRoom={joinRoomByCode}
        />
      )}

      {/* Screen 2: Active Playing HUD */}
      {screenState !== 'title' && (
        <GameHud
          hud={hud}
          mode={mode}
          roomCode={roomCode}
          isMuted={isMuted}
          minimapPlayers={minimapPlayers}
          onToggleMute={handleToggleMute}
          onPause={handlePauseToggle}
          onAddBot={mode === 'host' ? handleAddBot : undefined}
          onCycleSpectator={handleCycleSpectator}
          onLeaveToLobby={handleBackToLobby}
          onVirtualDirectionChange={handleVirtualDirectionChange}
        />
      )}

      {/* Screen 3: 1:1 Random-Stake RPS Battle Modal */}
      {screenState === 'playing' && activeBattle && hud.localPlayer && (
        <BattleModal
          battle={activeBattle}
          myName={hud.localPlayer.name}
          myColor={hud.localPlayer.color}
          myScore={hud.localPlayer.score}
          onSelectChoice={handleSelectBattleChoice}
        />
      )}

      {/* Screen 4: Pause Modal */}
      {screenState === 'paused' && (
        <PauseModal
          mode={mode}
          onResume={() => setScreenState('playing')}
          onRestart={handleRestartMatch}
          onLeave={handleBackToLobby}
        />
      )}

      {/* Screen 5: Final Match Awards Podium */}
      {screenState === 'gameover' && matchSummary && (
        <AwardsModal
          summary={matchSummary}
          canRestart={mode !== 'client'}
          onPlayAgain={handleRestartMatch}
          onBackToLobby={handleBackToLobby}
        />
      )}

      {/* Edge Case: Host Disconnected Modal (PRD Section 7.2) */}
      {disconnectMessage && (
        <DisconnectModal
          message={disconnectMessage}
          onBackToLobby={handleBackToLobby}
        />
      )}
    </div>
  );
}
