import React, { useEffect } from 'react';
import confetti from 'canvas-confetti';
import { Play, RotateCcw, Home, Trophy, WifiOff } from 'lucide-react';
import type { GameMode, MatchSummary } from '../game/types';
import { AvatarCanvas } from './AvatarCanvas';
import { CrownIcon } from './Icons';

interface PauseModalProps {
  mode: GameMode;
  onResume: () => void;
  onRestart: () => void;
  onLeave: () => void;
}

export function PauseModal({ mode, onResume, onRestart, onLeave }: PauseModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-title"
      data-testid="pause-modal"
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#1B2432]/50 pointer-events-auto"
    >
      <div className="w-full max-w-sm tactile-panel rounded-2xl p-6 space-y-5 text-center">
        <div>
          <h2 id="pause-title" className="text-2xl font-extrabold text-[#1B2432]">
            일시정지
          </h2>
          <p className="mt-1 text-xs font-semibold text-[#475569]">
            {mode === 'practice'
              ? '연습 게임이 일시 정지되었습니다.'
              : '멀티플레이 광장은 실시간으로 계속 진행됩니다.'}
          </p>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full h-11 rounded-xl bg-[#E84855] hover:bg-[#DC3846] text-white font-extrabold text-sm tactile-btn flex items-center justify-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>계속하기</span>
          </button>

          {mode !== 'client' && (
            <button
              type="button"
              onClick={onRestart}
              className="w-full h-11 rounded-xl bg-[#F59E0B] hover:bg-[#E58E06] text-[#1B2432] font-extrabold text-sm tactile-btn flex items-center justify-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              <span>새 라운드 시작</span>
            </button>
          )}

          <button
            type="button"
            onClick={onLeave}
            className="w-full h-11 rounded-xl bg-white hover:bg-[#F3F5EE] text-[#1B2432] font-extrabold text-sm tactile-btn flex items-center justify-center gap-2"
          >
            <Home className="w-4 h-4" />
            <span>로비로 돌아가기</span>
          </button>
        </div>
      </div>
    </div>
  );
}

interface AwardsModalProps {
  summary: MatchSummary;
  canRestart: boolean;
  onPlayAgain: () => void;
  onBackToLobby: () => void;
}

export function AwardsModal({
  summary,
  canRestart,
  onPlayAgain,
  onBackToLobby,
}: AwardsModalProps) {
  useEffect(() => {
    try {
      void confetti({
        particleCount: 85,
        spread: 72,
        origin: { y: 0.58 },
        colors: ['#F59E0B', '#E84855', '#10B981', '#0EA5E9', '#4F46E5'],
      });
    } catch {
      // ignore in environments without canvas confetti support
    }
  }, []);

  const top3 = summary.rankings.slice(0, 3);
  const podiumOrder = [top3[1], top3[0], top3[2]]; // 2nd, 1st, 3rd visual podium

  const reasonLabel =
    summary.reason === 'LAST_SURVIVOR'
      ? '최후의 1인 생존으로 경기 종료!'
      : '라운드 제한 시간이 종료되었습니다!';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="awards-title"
      data-testid="awards-modal"
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#1B2432]/55 pointer-events-auto overflow-y-auto"
    >
      <div className="w-full max-w-lg tactile-panel rounded-2xl p-5 sm:p-7 space-y-5 my-auto">
        {/* Header */}
        <div className="text-center">
          <div className="inline-flex items-center justify-center gap-1.5 text-xs font-extrabold text-[#D97706]">
            <Trophy className="w-4 h-4" aria-hidden="true" />
            <span>{reasonLabel}</span>
          </div>
          <h2 id="awards-title" className="text-2xl sm:text-3xl font-extrabold text-[#1B2432] mt-1">
            최종 순위 시상식
          </h2>
        </div>

        {/* Top 3 Podium */}
        <div className="grid grid-cols-3 items-end gap-2.5 pt-2">
          {podiumOrder.map((entry, colIdx) => {
            const rank = colIdx === 1 ? 1 : colIdx === 0 ? 2 : 3;
            const heightClass = rank === 1 ? 'h-24 bg-[#FEF3C7]' : rank === 2 ? 'h-16 bg-[#F1F5F9]' : 'h-12 bg-[#FFEDD5]';
            if (!entry) {
              return <div key={rank} className="h-24" />;
            }
            return (
              <div key={entry.id} className="flex flex-col items-center">
                <div className="relative">
                  <AvatarCanvas
                    color={entry.color}
                    score={entry.score}
                    size={rank === 1 ? 82 : 68}
                    isLeader={rank === 1}
                    radiusOverride={rank === 1 ? 26 : 21}
                    animate={false}
                  />
                </div>
                <div className="text-xs sm:text-sm font-extrabold text-[#1B2432] truncate max-w-full text-center">
                  {entry.name}
                </div>
                <div className="text-xs font-mono-num font-bold text-[#475569] mb-1.5">
                  {entry.score}점
                </div>
                <div
                  className={`w-full ${heightClass} rounded-t-xl border-2 border-[#1B2432] flex flex-col items-center justify-center`}
                >
                  {rank === 1 && <CrownIcon className="w-5 h-5 mb-0.5" />}
                  <span className="font-mono-num text-lg font-black text-[#1B2432]">
                    {rank}위
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Local Player Summary Metrics (2-3 tabular stat tiles) */}
        <div className="grid grid-cols-3 gap-2.5 pt-1">
          <div className="rounded-xl bg-[#F3F5EE] border border-[#CBD5C0] p-3 text-center">
            <div className="text-[11px] font-bold text-[#475569]">내 최종 순위</div>
            <div className="text-xl font-mono-num font-extrabold text-[#1B2432] mt-0.5">
              #{summary.localRank}
            </div>
          </div>
          <div className="rounded-xl bg-[#F3F5EE] border border-[#CBD5C0] p-3 text-center">
            <div className="text-[11px] font-bold text-[#475569]">최종 점수</div>
            <div
              className={`text-xl font-mono-num font-extrabold mt-0.5 ${
                summary.localStats.score < 0 ? 'text-[#DC2626]' : 'text-[#1B2432]'
              }`}
            >
              {summary.localStats.score}점
            </div>
          </div>
          <div className="rounded-xl bg-[#F3F5EE] border border-[#CBD5C0] p-3 text-center">
            <div className="text-[11px] font-bold text-[#475569]">대결 전적</div>
            <div className="text-base font-mono-num font-extrabold text-[#1B2432] mt-1">
              {summary.localStats.wins}승 {summary.localStats.losses}패
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-col sm:flex-row items-stretch gap-2.5 pt-1">
          {canRestart && (
            <button
              type="button"
              data-start="true"
              onClick={onPlayAgain}
              className="flex-1 h-12 rounded-xl bg-[#E84855] hover:bg-[#DC3846] text-white font-extrabold text-sm tactile-btn flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              <span>다시 플레이</span>
            </button>
          )}
          <button
            type="button"
            onClick={onBackToLobby}
            className="flex-1 h-12 rounded-xl bg-white hover:bg-[#F3F5EE] text-[#1B2432] font-extrabold text-sm tactile-btn flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <Home className="w-4 h-4" />
            <span>로비로 돌아가기</span>
          </button>
        </div>
      </div>
    </div>
  );
}

interface DisconnectModalProps {
  message: string;
  onBackToLobby: () => void;
}

export function DisconnectModal({ message, onBackToLobby }: DisconnectModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="disconnect-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1B2432]/55 pointer-events-auto"
    >
      <div className="w-full max-w-sm tactile-panel rounded-2xl p-6 text-center space-y-4">
        <div className="w-12 h-12 mx-auto rounded-full bg-[#FEF2F2] border-2 border-[#DC2626] flex items-center justify-center">
          <WifiOff className="w-6 h-6 text-[#DC2626]" aria-hidden="true" />
        </div>
        <div>
          <h2 id="disconnect-title" className="text-xl font-extrabold text-[#1B2432]">
            연결이 종료되었습니다
          </h2>
          <p className="mt-1.5 text-sm font-semibold text-[#475569]">{message}</p>
        </div>
        <button
          type="button"
          onClick={onBackToLobby}
          className="w-full h-11 rounded-xl bg-[#1B2432] hover:bg-[#2A374C] text-white font-extrabold text-sm tactile-btn"
        >
          로비로 돌아가기
        </button>
      </div>
    </div>
  );
}
