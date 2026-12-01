import React, { useEffect, useState } from 'react';
import {
  Volume2,
  VolumeX,
  Pause,
  Copy,
  Check,
  Shield,
  Eye,
  UserPlus,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  LogOut,
  Gamepad2,
} from 'lucide-react';
import { ARENA_HEIGHT, ARENA_WIDTH } from '../game/rules';
import type { GameMode, HudSnapshot, PlayerState } from '../game/types';
import { CrownIcon } from './Icons';

interface GameHudProps {
  hud: HudSnapshot;
  mode: GameMode;
  roomCode: string | null;
  isMuted: boolean;
  minimapPlayers: Array<Pick<PlayerState, 'id' | 'x' | 'y' | 'color' | 'status'>>;
  onToggleMute: () => void;
  onPause: () => void;
  onAddBot?: () => void;
  onCycleSpectator: () => void;
  onLeaveToLobby: () => void;
  onVirtualDirectionChange: (dx: number, dy: number) => void;
}

function formatTimer(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function GameHud({
  hud,
  mode,
  roomCode,
  isMuted,
  minimapPlayers,
  onToggleMute,
  onPause,
  onAddBot,
  onCycleSpectator,
  onLeaveToLobby,
  onVirtualDirectionChange,
}: GameHudProps) {
  const [copied, setCopied] = useState(false);
  const [showDpad, setShowDpad] = useState(false);
  const [activeDirs, setActiveDirs] = useState({ up: false, down: false, left: false, right: false });

  // Auto-enable virtual D-pad on touch devices or narrow mobile viewports (PRD Section 7.3)
  useEffect(() => {
    const checkTouchOrMobile = () => {
      const isCoarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
      const isSmall = window.innerWidth < 768;
      if (isCoarse || isSmall) {
        setShowDpad(true);
      }
    };
    checkTouchOrMobile();
    window.addEventListener('resize', checkTouchOrMobile);
    return () => window.removeEventListener('resize', checkTouchOrMobile);
  }, []);

  useEffect(() => {
    const dx = (activeDirs.right ? 1 : 0) - (activeDirs.left ? 1 : 0);
    const dy = (activeDirs.down ? 1 : 0) - (activeDirs.up ? 1 : 0);
    onVirtualDirectionChange(dx, dy);
  }, [activeDirs, onVirtualDirectionChange]);

  const handleCopyCode = () => {
    if (!roomCode) return;
    navigator.clipboard?.writeText(roomCode).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const local = hud.localPlayer;
  const isDanger = local ? local.score < 0 : false;
  const marginPct = local ? Math.min(100, Math.max(0, (local.marginToGameOver / 250) * 100)) : 0;

  const setDir = (dir: keyof typeof activeDirs, pressed: boolean) => {
    setActiveDirs((prev) => (prev[dir] === pressed ? prev : { ...prev, [dir]: pressed }));
  };

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none">
      {/* TOP BAR CLUSTERS — Compact perimeter framing keeping >= 85% center viewport clear */}
      <div className="flex items-start justify-between gap-1.5 sm:gap-2 p-2 sm:p-4">
        {/* TOP-LEFT: Personal Score, Rank, Margin to Game Over (+ Room Code in Multiplayer) */}
        <div className="flex flex-col gap-1.5 sm:gap-2 pointer-events-auto min-w-0">
          {local && (
            <div
              data-testid="hud-player-card"
              className="tactile-panel-sm rounded-xl px-2.5 py-1.5 sm:px-4 sm:py-2.5 w-[134px] sm:w-auto sm:min-w-[194px]"
            >
              <div className="flex items-center justify-between gap-1.5 sm:gap-3">
                <span className="text-[10px] sm:text-[11px] font-extrabold text-[#475569] truncate">
                  {local.name} · #{local.rank}위
                </span>
                {local.status === 'SHIELD' && (
                  <span className="inline-flex items-center gap-0.5 text-[10px] sm:text-[11px] font-mono-num font-extrabold text-[#0284C7] whitespace-nowrap">
                    <Shield className="w-3 h-3 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
                    {local.shieldRemainingSec.toFixed(1)}s
                  </span>
                )}
              </div>

              <div className="flex items-baseline gap-1 sm:gap-1.5 mt-0.5">
                <span
                  data-testid="hud-score"
                  className={`text-xl sm:text-3xl font-mono-num font-extrabold leading-none ${
                    isDanger ? 'text-[#DC2626]' : 'text-[#1B2432]'
                  }`}
                >
                  {local.score}
                </span>
                <span className="text-[11px] sm:text-xs font-bold text-[#64748B]">점</span>
              </div>

              {/* Margin until -100 Game Over (PRD FR-5) */}
              <div className="mt-1.5 sm:mt-2">
                <div className="flex items-center justify-between gap-1.5 sm:gap-3 text-[10px] sm:text-[11px] font-bold whitespace-nowrap">
                  <span className={isDanger ? 'text-[#DC2626]' : 'text-[#475569]'}>
                    {isDanger ? '탈락 위기!' : '여유 점수'}
                  </span>
                  <span className="font-mono-num text-[#1B2432]">{local.marginToGameOver}점</span>
                </div>
                <div className="mt-1 h-1.5 w-full rounded-full bg-[#E2E8D8] overflow-hidden">
                  <div
                    className="h-full w-full rounded-full origin-left"
                    style={{
                      transform: `scaleX(${Math.max(0, Math.min(1, marginPct / 100))})`,
                      backgroundColor: isDanger ? '#DC2626' : '#10B981',
                    }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Large 4-Digit Room Code Display for Host & Client */}
          {roomCode && mode !== 'practice' && (
            <div className="tactile-panel-sm rounded-xl px-2.5 py-1.5 sm:px-3 sm:py-2 flex items-center justify-between gap-2 bg-[#FFFBEB]">
              <div>
                <div className="text-[10px] font-extrabold text-[#92400E]">
                  {mode === 'host' ? '입장 코드 (방장)' : '입장 방 코드'}
                </div>
                <div
                  data-testid="hud-room-code"
                  className="text-base sm:text-xl font-mono-num font-black tracking-[0.14em] text-[#1B2432] leading-tight"
                >
                  {roomCode}
                </div>
              </div>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  handleCopyCode();
                }}
                aria-label="입장 코드 복사"
                className="w-8 h-8 rounded-lg bg-white border-2 border-[#1B2432] flex items-center justify-center hover:bg-[#F3F5EE] shrink-0"
              >
                {copied ? (
                  <Check className="w-4 h-4 text-[#059669]" />
                ) : (
                  <Copy className="w-4 h-4 text-[#1B2432]" />
                )}
              </button>
            </div>
          )}
        </div>

        {/* TOP-CENTER: Timer, Survivor Count & Utility Icon Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto shrink-0">
          <div className="tactile-panel-sm rounded-xl px-2.5 py-1.5 sm:px-4 sm:py-2 flex items-center gap-2 sm:gap-3">
            <div className="text-center">
              <div className="text-[9px] sm:text-[10px] font-bold text-[#64748B] leading-none">남은 시간</div>
              <div
                data-testid="hud-timer"
                className={`text-sm sm:text-xl font-mono-num font-extrabold leading-tight ${
                  hud.remainingTimeSec <= 20 ? 'text-[#DC2626]' : 'text-[#1B2432]'
                }`}
              >
                {formatTimer(hud.remainingTimeSec)}
              </div>
            </div>
            <div className="w-px h-6 sm:h-7 bg-[#CBD5C0]" aria-hidden="true" />
            <div className="text-center">
              <div className="text-[9px] sm:text-[10px] font-bold text-[#64748B] leading-none">생존자</div>
              <div
                data-testid="hud-survivors"
                className="text-sm sm:text-lg font-mono-num font-extrabold text-[#1B2432] leading-tight"
              >
                {hud.survivorCount}
                <span className="text-[10px] sm:text-xs font-bold text-[#64748B]">/{hud.totalPlayers}</span>
              </div>
            </div>
          </div>

          {/* Host quick action: Add AI Bot */}
          {mode === 'host' && onAddBot && hud.totalPlayers < 30 && (
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onAddBot();
              }}
              aria-label="AI 봇 추가"
              title="AI 봇 1명 추가"
              className="h-9 sm:h-10 px-2 sm:px-2.5 rounded-xl bg-white tactile-btn flex items-center gap-1 text-xs font-extrabold text-[#1B2432] whitespace-nowrap"
            >
              <UserPlus className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">봇 추가</span>
            </button>
          )}

          {/* Mute Toggle */}
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={isMuted ? '소리 켜기 (M)' : '음소거 (M)'}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white tactile-btn flex items-center justify-center text-[#1B2432]"
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          {/* Virtual D-Pad Toggle (desktop convenience) */}
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              setShowDpad((v) => !v);
            }}
            aria-label="가상 방향 패드 표시 전환"
            className={`hidden sm:flex w-10 h-10 rounded-xl tactile-btn items-center justify-center ${
              showDpad ? 'bg-[#E0F2FE] text-[#0369A1]' : 'bg-white text-[#1B2432]'
            }`}
          >
            <Gamepad2 className="w-4 h-4" />
          </button>

          {/* Pause / Menu Button */}
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            aria-label="일시정지 (Esc)"
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white tactile-btn flex items-center justify-center text-[#1B2432]"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>

        {/* TOP-RIGHT: Live Top 5 Leaderboard (PRD FR-5) */}
        <aside
          aria-label="실시간 상위 5명 리더보드"
          data-testid="hud-leaderboard"
          className="hidden sm:block w-[210px] tactile-panel-sm rounded-xl px-3 py-2.5 pointer-events-auto"
        >
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-extrabold text-[#1B2432]">실시간 순위 TOP 5</span>
            <CrownIcon className="w-4 h-4" />
          </div>
          <ol className="space-y-1">
            {hud.leaderboard.map((entry, idx) => (
              <li
                key={entry.id}
                className={`flex items-center justify-between gap-2 text-xs py-0.5 px-1.5 rounded-md ${
                  entry.isLocal ? 'bg-[#FEF3C7] font-extrabold' : 'font-semibold'
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="w-4 font-mono-num font-bold text-[#64748B] shrink-0">
                    {idx + 1}
                  </span>
                  <span
                    className="w-2.5 h-2.5 rounded-full border border-[#1B2432] shrink-0"
                    style={{ backgroundColor: entry.color }}
                    aria-hidden="true"
                  />
                  <span className="truncate text-[#1B2432]">{entry.name}</span>
                </div>
                <span
                  className={`font-mono-num font-bold shrink-0 ${
                    entry.score < 0 ? 'text-[#DC2626]' : 'text-[#1B2432]'
                  }`}
                >
                  {entry.score}
                </span>
              </li>
            ))}
          </ol>
        </aside>
      </div>

      {/* SPECTATOR MODE BANNER (PRD FR-2.5 when score <= -100) */}
      {local && local.status === 'GAME_OVER' && (
        <div
          role="status"
          data-testid="spectator-banner"
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 pointer-events-auto w-[92%] max-w-lg tactile-panel rounded-2xl px-4 py-3 flex flex-col sm:flex-row items-center justify-between gap-3 bg-[#FEF2F2]"
        >
          <div className="text-center sm:text-left">
            <div className="text-sm font-extrabold text-[#B91C1C]">
              점수가 -100점에 도달하여 게임 오버되었습니다!
            </div>
            <div className="text-xs font-semibold text-[#475569] mt-0.5 flex items-center justify-center sm:justify-start gap-1">
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                관전 모드{hud.spectatingTargetName ? ` · 현재 관전: ${hud.spectatingTargetName}` : ''}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onCycleSpectator}
              className="px-3 py-1.5 rounded-lg bg-white text-[#1B2432] text-xs font-extrabold tactile-btn whitespace-nowrap"
            >
              시점 전환
            </button>
            <button
              type="button"
              onClick={onLeaveToLobby}
              className="px-3 py-1.5 rounded-lg bg-[#1B2432] text-white text-xs font-extrabold tactile-btn inline-flex items-center gap-1 whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              로비
            </button>
          </div>
        </div>
      )}

      {/* BOTTOM-LEFT: Virtual Directional Pad (Auto-enabled on Touch/Mobile, PRD Section 7.3) */}
      {showDpad && (!local || local.status !== 'GAME_OVER') && (
        <div
          aria-label="가상 방향 패드"
          data-testid="virtual-dpad"
          className="fixed bottom-4 left-4 z-20 pointer-events-auto grid grid-cols-3 grid-rows-3 gap-1.5 w-[144px] h-[144px]"
        >
          <div />
          <button
            type="button"
            tabIndex={-1}
            aria-label="위로 이동"
            onPointerDown={() => setDir('up', true)}
            onPointerUp={() => setDir('up', false)}
            onPointerLeave={() => setDir('up', false)}
            onPointerCancel={() => setDir('up', false)}
            className={`rounded-xl tactile-btn flex items-center justify-center ${
              activeDirs.up ? 'bg-[#F59E0B]' : 'bg-white/95'
            }`}
          >
            <ArrowUp className="w-5 h-5 text-[#1B2432]" />
          </button>
          <div />

          <button
            type="button"
            tabIndex={-1}
            aria-label="왼쪽으로 이동"
            onPointerDown={() => setDir('left', true)}
            onPointerUp={() => setDir('left', false)}
            onPointerLeave={() => setDir('left', false)}
            onPointerCancel={() => setDir('left', false)}
            className={`rounded-xl tactile-btn flex items-center justify-center ${
              activeDirs.left ? 'bg-[#F59E0B]' : 'bg-white/95'
            }`}
          >
            <ArrowLeft className="w-5 h-5 text-[#1B2432]" />
          </button>
          <div className="rounded-xl bg-[#1B2432]/10 border border-[#1B2432]/20" />
          <button
            type="button"
            tabIndex={-1}
            aria-label="오른쪽으로 이동"
            onPointerDown={() => setDir('right', true)}
            onPointerUp={() => setDir('right', false)}
            onPointerLeave={() => setDir('right', false)}
            onPointerCancel={() => setDir('right', false)}
            className={`rounded-xl tactile-btn flex items-center justify-center ${
              activeDirs.right ? 'bg-[#F59E0B]' : 'bg-white/95'
            }`}
          >
            <ArrowRight className="w-5 h-5 text-[#1B2432]" />
          </button>

          <div />
          <button
            type="button"
            tabIndex={-1}
            aria-label="아래로 이동"
            onPointerDown={() => setDir('down', true)}
            onPointerUp={() => setDir('down', false)}
            onPointerLeave={() => setDir('down', false)}
            onPointerCancel={() => setDir('down', false)}
            className={`rounded-xl tactile-btn flex items-center justify-center ${
              activeDirs.down ? 'bg-[#F59E0B]' : 'bg-white/95'
            }`}
          >
            <ArrowDown className="w-5 h-5 text-[#1B2432]" />
          </button>
          <div />
        </div>
      )}

      {/* BOTTOM-RIGHT: Live Arena Minimap */}
      <div
        aria-hidden="true"
        className="hidden sm:block fixed bottom-4 right-4 z-10 tactile-panel-sm rounded-xl p-1.5 bg-[#F5F7F1]"
      >
        <svg width="136" height="102" viewBox={`0 0 ${ARENA_WIDTH} ${ARENA_HEIGHT}`} className="block rounded-md bg-[#EEF2E5]">
          <rect
            x="16"
            y="16"
            width={ARENA_WIDTH - 32}
            height={ARENA_HEIGHT - 32}
            fill="none"
            stroke="#CBD5C0"
            strokeWidth="22"
          />
          <circle
            cx={ARENA_WIDTH / 2}
            cy={ARENA_HEIGHT / 2}
            r="210"
            fill="none"
            stroke="#D5DFC8"
            strokeWidth="16"
          />
          {minimapPlayers.map((p) => {
            if (p.status === 'GAME_OVER') return null;
            const isLocal = local && p.id === local.id;
            const isLeader = p.id === hud.leaderId;
            return (
              <g key={p.id}>
                {isLeader && (
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r="62"
                    fill="none"
                    stroke="#F59E0B"
                    strokeWidth="24"
                  />
                )}
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={isLocal ? 48 : 34}
                  fill={p.color}
                  stroke={isLocal ? '#1B2432' : '#FFFFFF'}
                  strokeWidth={isLocal ? 22 : 12}
                />
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
