import React, { useEffect } from 'react';
import { Flame, Clock, WifiOff } from 'lucide-react';
import { BATTLE_CHOICE_TIMEOUT_MS } from '../game/rules';
import type { BattleViewState, RpsChoice } from '../game/types';
import { AvatarCanvas } from './AvatarCanvas';
import { RpsHandSvg } from './Icons';

interface BattleModalProps {
  battle: BattleViewState;
  myName: string;
  myColor: string;
  myScore: number;
  onSelectChoice: (choice: RpsChoice) => void;
}

const CHOICE_META: Array<{
  choice: RpsChoice;
  label: string;
  keyHint: string;
}> = [
  { choice: 'SCISSORS', label: '가위', keyHint: '1' },
  { choice: 'ROCK', label: '바위', keyHint: '2' },
  { choice: 'PAPER', label: '보', keyHint: '3' },
];

function choiceKoreanLabel(choice: RpsChoice | null): string {
  if (choice === 'SCISSORS') return '가위';
  if (choice === 'ROCK') return '바위';
  if (choice === 'PAPER') return '보';
  return '대기 중';
}

export function BattleModal({
  battle,
  myName,
  myColor,
  myScore,
  onSelectChoice,
}: BattleModalProps) {
  // Bind keyboard shortcuts 1 / 2 / 3 during CHOOSING phase
  useEffect(() => {
    if (battle.phase !== 'CHOOSING' || battle.myChoice) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === '1') onSelectChoice('SCISSORS');
      else if (e.key === '2') onSelectChoice('ROCK');
      else if (e.key === '3') onSelectChoice('PAPER');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [battle.phase, battle.myChoice, onSelectChoice]);

  const secondsLeft = Math.max(0, battle.timeRemainingMs / 1000);
  const pct = Math.max(0, Math.min(100, (battle.timeRemainingMs / BATTLE_CHOICE_TIMEOUT_MS) * 100));

  const renderOutcomeBanner = () => {
    if (battle.outcome === 'WIN') {
      return (
        <div className="rounded-xl bg-[#ECFDF5] border-2 border-[#059669] px-4 py-3 text-center">
          <div className="text-xl font-extrabold text-[#047857]">
            승리! <span className="font-mono-num">+{battle.stake}점</span> 획득
          </div>
          <p className="text-xs font-semibold text-[#065F46] mt-0.5">
            종료 후 3초간 무적 보호막이 부여됩니다.
          </p>
        </div>
      );
    }
    if (battle.outcome === 'LOSE') {
      return (
        <div className="rounded-xl bg-[#FEF2F2] border-2 border-[#DC2626] px-4 py-3 text-center">
          <div className="text-xl font-extrabold text-[#B91C1C]">
            패배... <span className="font-mono-num">-{battle.stake}점</span> 차감
          </div>
          <p className="text-xs font-semibold text-[#991B1B] mt-0.5">
            {myScore <= -100
              ? '점수가 -100점에 도달하여 탈락했습니다!'
              : '종료 후 3초간 무적 보호막이 부여됩니다.'}
          </p>
        </div>
      );
    }
    if (battle.outcome === 'DRAW_REMATCH') {
      return (
        <div className="rounded-xl bg-[#FEF3C7] border-2 border-[#D97706] px-4 py-3 text-center">
          <div className="text-lg font-extrabold text-[#92400E]">
            무승부! 잠시 후 1회 재대결 진행
          </div>
        </div>
      );
    }
    if (battle.outcome === 'DRAW_FINAL') {
      return (
        <div className="rounded-xl bg-[#F1F5F9] border-2 border-[#475569] px-4 py-3 text-center">
          <div className="text-lg font-extrabold text-[#1E293B]">
            2연속 무승부 — 점수 변동 없이 종료
          </div>
        </div>
      );
    }
    if (battle.outcome === 'FORFEIT_WIN') {
      return (
        <div className="rounded-xl bg-[#E0F2FE] border-2 border-[#0284C7] px-4 py-3 text-center">
          <div className="text-lg font-extrabold text-[#0369A1]">
            상대 연결 끊김 — 부전승 (점수 변동 없음)
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="battle-modal-title"
      data-testid="battle-modal"
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#1B2432]/50 pointer-events-auto"
    >
      <div className="w-full max-w-md tactile-panel rounded-2xl p-5 sm:p-6 space-y-4">
        {/* Stake Highlight Header (PRD FR-4) */}
        <div className="rounded-xl bg-[#1B2432] text-white px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Flame className="w-5 h-5 text-[#F59E0B] shrink-0" aria-hidden="true" />
            <h2 id="battle-modal-title" className="text-base sm:text-lg font-extrabold tracking-tight">
              이번 대결 배점:{' '}
              <span className="font-mono-num text-[#FBBF24]">±{battle.stake}점</span>
            </h2>
          </div>
          {battle.roundNumber > 1 && (
            <span className="text-xs font-extrabold text-[#FCA5A5] whitespace-nowrap">
              재대결
            </span>
          )}
        </div>

        {/* Opponent Disconnect Warning */}
        {battle.opponentDisconnected && (
          <div className="rounded-lg bg-[#E0F2FE] border border-[#0284C7] px-3 py-2 text-xs font-bold text-[#0369A1] flex items-center gap-2">
            <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>상대방 연결이 끊어졌습니다. 3초 후 부전승으로 복귀합니다.</span>
          </div>
        )}

        {/* Combatants Face-off Strip */}
        <div className="grid grid-cols-3 items-center gap-2 py-1">
          <div className="flex flex-col items-center text-center">
            <AvatarCanvas
              color={myColor}
              score={myScore}
              size={72}
              dirX={1}
              dirY={0}
              radiusOverride={24}
              animate={false}
            />
            <div className="text-sm font-extrabold text-[#1B2432] truncate max-w-full">
              {myName}
            </div>
            <div className="text-xs font-mono-num font-bold text-[#475569]">
              {Math.round(myScore)}점
            </div>
          </div>

          <div className="flex flex-col items-center justify-center">
            <div className="text-xl font-black text-[#E84855] tracking-wider">VS</div>
            {battle.phase === 'CHOOSING' && (
              <div className="mt-1 flex items-center gap-1 text-sm font-mono-num font-extrabold text-[#1B2432]">
                <Clock className="w-3.5 h-3.5 text-[#E84855]" aria-hidden="true" />
                <span>{secondsLeft.toFixed(1)}s</span>
              </div>
            )}
          </div>

          <div className="flex flex-col items-center text-center">
            <AvatarCanvas
              color={battle.opponentColor}
              score={battle.opponentScore}
              size={72}
              dirX={-1}
              dirY={0}
              radiusOverride={24}
              animate={false}
            />
            <div className="text-sm font-extrabold text-[#1B2432] truncate max-w-full">
              {battle.opponentName}
            </div>
            <div className="text-xs font-mono-num font-bold text-[#475569]">
              {Math.round(battle.opponentScore)}점
            </div>
          </div>
        </div>

        {/* Countdown Progress Bar (compositor-only scaleX) */}
        {battle.phase === 'CHOOSING' && (
          <div className="w-full h-2.5 rounded-full bg-[#E2E8D8] overflow-hidden border border-[#1B2432]/30">
            <div
              className="h-full w-full origin-left"
              style={{
                transform: `scaleX(${Math.max(0, Math.min(1, pct / 100))})`,
                backgroundColor: secondsLeft <= 2 ? '#E84855' : '#F59E0B',
              }}
            />
          </div>
        )}

        {/* Phase Content: Choice Buttons OR Reveal Matchup */}
        {battle.phase === 'CHOOSING' ? (
          <div className="space-y-2.5">
            <div className="grid grid-cols-3 gap-2.5">
              {CHOICE_META.map((item) => {
                const selected = battle.myChoice === item.choice;
                return (
                  <button
                    key={item.choice}
                    type="button"
                    disabled={battle.myChoice !== null}
                    onClick={() => onSelectChoice(item.choice)}
                    className={`flex flex-col items-center justify-center py-3 px-2 rounded-xl tactile-btn ${
                      selected
                        ? 'bg-[#FEF3C7] ring-2 ring-[#F59E0B]'
                        : battle.myChoice !== null
                        ? 'bg-[#F1F5F9] opacity-55 cursor-not-allowed'
                        : 'bg-white hover:bg-[#F8FAF5]'
                    }`}
                  >
                    <RpsHandSvg choice={item.choice} className="w-12 h-12 sm:w-14 sm:h-14" />
                    <span className="mt-1.5 text-sm font-extrabold text-[#1B2432]">
                      {item.label}
                    </span>
                    <span className="text-[11px] font-mono-num font-bold text-[#64748B]">
                      키 [{item.keyHint}]
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="text-center text-xs font-semibold text-[#475569]">
              {battle.myChoice
                ? `'${choiceKoreanLabel(battle.myChoice)}' 선택 완료 — 상대의 선택을 기다리는 중...`
                : '5초 내에 선택하지 않으면 무작위로 자동 선택됩니다.'}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3 items-center py-2 px-3 rounded-xl bg-[#F3F5EE] border border-[#CBD5C0]">
              <div className="flex flex-col items-center">
                <span className="text-xs font-bold text-[#475569] mb-1">내 선택</span>
                {battle.myChoice && <RpsHandSvg choice={battle.myChoice} className="w-14 h-14" />}
                <span className="mt-1 text-sm font-extrabold text-[#1B2432]">
                  {choiceKoreanLabel(battle.myChoice)}
                </span>
              </div>
              <div className="flex flex-col items-center">
                <span className="text-xs font-bold text-[#475569] mb-1">상대 선택</span>
                {battle.opponentChoice && (
                  <RpsHandSvg choice={battle.opponentChoice} className="w-14 h-14" />
                )}
                <span className="mt-1 text-sm font-extrabold text-[#1B2432]">
                  {choiceKoreanLabel(battle.opponentChoice)}
                </span>
              </div>
            </div>
            {renderOutcomeBanner()}
          </div>
        )}
      </div>
    </div>
  );
}
