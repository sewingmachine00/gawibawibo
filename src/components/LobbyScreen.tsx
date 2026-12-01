import React, { useEffect, useRef, useState } from 'react';
import { Play, PlusCircle, LogIn, Users, Clock, AlertCircle } from 'lucide-react';
import {
  AVATAR_COLORS,
  validateNickname,
  validateRoomCode,
} from '../game/rules';
import type { AvatarExpression } from '../game/types';
import { AvatarCanvas } from './AvatarCanvas';
import { TitleEmblem } from './Icons';

interface LobbyScreenProps {
  nickname: string;
  color: string;
  roundDurationSec: number;
  isConnecting: boolean;
  networkError: string | null;
  onChangeNickname: (val: string) => void;
  onChangeColor: (hex: string) => void;
  onChangeDuration: (sec: number) => void;
  onStartPractice: (cleanName: string) => void;
  onHostRoom: (cleanName: string) => void;
  onJoinRoom: (cleanName: string, roomCode: string) => void;
}

const PREVIEW_PRESETS: Array<{
  id: AvatarExpression;
  label: string;
  score: number;
  radius: number;
  isLeader: boolean;
  desc: string;
}> = [
  { id: 'calm', label: '기본 (100점)', score: 100, radius: 34, isLeader: false, desc: '평온 표정 · 기본 크기' },
  { id: 'confident', label: '1위 (180점)', score: 180, radius: 44, isLeader: true, desc: '황금 왕관 · 자신감 표정' },
  { id: 'worried', label: '위기 (-60점)', score: -60, radius: 24, isLeader: false, desc: '식은땀 · 투명화 (-100점 탈락)' },
];

const DURATION_OPTIONS = [
  { sec: 60, label: '1분' },
  { sec: 120, label: '2분' },
  { sec: 180, label: '3분' },
];

export function LobbyScreen({
  nickname,
  color,
  roundDurationSec,
  isConnecting,
  networkError,
  onChangeNickname,
  onChangeColor,
  onChangeDuration,
  onStartPractice,
  onHostRoom,
  onJoinRoom,
}: LobbyScreenProps) {
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [nicknameError, setNicknameError] = useState<string | null>(null);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [previewIdx, setPreviewIdx] = useState(0);
  const [gaze, setGaze] = useState({ x: 0.45, y: 0.15 });
  const previewBoxRef = useRef<HTMLDivElement | null>(null);

  const activePreset = PREVIEW_PRESETS[previewIdx];

  // Track cursor relative to preview box so lobby avatar eyes look toward cursor
  useEffect(() => {
    const handleMove = (e: MouseEvent) => {
      const box = previewBoxRef.current;
      if (!box) return;
      const rect = box.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      const len = Math.hypot(dx, dy) || 1;
      setGaze({ x: dx / len, y: dy / len });
    };
    window.addEventListener('mousemove', handleMove, { passive: true });
    return () => window.removeEventListener('mousemove', handleMove);
  }, []);

  const requireValidNickname = (): string | null => {
    const res = validateNickname(nickname);
    if (!res.valid) {
      setNicknameError(res.error ?? '닉네임을 확인해 주세요.');
      return null;
    }
    setNicknameError(null);
    return res.cleaned;
  };

  const handlePracticeClick = () => {
    setRoomError(null);
    const cleaned = requireValidNickname();
    if (!cleaned) return;
    onStartPractice(cleaned);
  };

  const handleHostClick = () => {
    setRoomError(null);
    const cleaned = requireValidNickname();
    if (!cleaned) return;
    onHostRoom(cleaned);
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = requireValidNickname();
    const codeCheck = validateRoomCode(roomCodeInput);
    if (!codeCheck.valid) {
      setRoomError(codeCheck.error ?? '4자리 코드를 입력해 주세요.');
      return;
    }
    setRoomError(null);
    if (!cleaned) return;
    onJoinRoom(cleaned, codeCheck.cleaned);
  };

  // Allow Enter or Space when focus is on body to start practice
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON') return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        const res = validateNickname(nickname);
        if (res.valid) {
          onStartPractice(res.cleaned);
        } else {
          setNicknameError(res.error ?? '닉네임을 입력해 주세요.');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [nickname, onStartPractice]);

  return (
    <main className="fixed inset-0 z-20 flex flex-col items-center justify-between p-4 sm:p-6 overflow-y-auto pointer-events-auto bg-[#F3F5EE]/45">
      {/* Top Safe Spacing */}
      <div className="w-full max-w-4xl flex items-center justify-between px-4 py-2.5 rounded-2xl bg-[#F3F5EE]/92 border border-[#CBD5C0]">
        <TitleEmblem />
        <div className="hidden sm:flex items-center gap-2 text-xs font-semibold text-[#475569]">
          <span>최대 30명 실시간 광장</span>
          <span aria-hidden="true">·</span>
          <span>배점 ±5~30점</span>
          <span aria-hidden="true">·</span>
          <span>-100점 탈락</span>
        </div>
      </div>

      {/* Main Centered Tactile Lobby Card */}
      <section
        aria-label="게임 로비 설정"
        className="w-full max-w-4xl my-4 tactile-panel rounded-2xl p-5 sm:p-7 grid grid-cols-1 md:grid-cols-12 gap-6 sm:gap-8 items-stretch"
      >
        {/* Left Column: Live Avatar Stage & Color Selector */}
        <div className="md:col-span-5 flex flex-col justify-between gap-4">
          <div
            ref={previewBoxRef}
            className="flex-1 min-h-[190px] rounded-xl bg-[#F3F5EE] border-2 border-[#1B2432] flex flex-col items-center justify-center p-4 relative"
          >
            <AvatarCanvas
              color={color}
              score={activePreset.score}
              name={nickname.trim() || '플레이어'}
              size={140}
              dirX={gaze.x}
              dirY={gaze.y}
              isLeader={activePreset.isLeader}
              showLabel={true}
              radiusOverride={activePreset.radius}
            />
            <p className="mt-1 text-xs font-semibold text-[#475569] text-center">
              {activePreset.desc}
            </p>
          </div>

          {/* Expression Preview Segmented Buttons */}
          <div
            role="group"
            aria-label="점수 구간별 아바타 상태 미리보기"
            className="grid grid-cols-3 gap-1.5 bg-[#EEF2E8] p-1 rounded-xl border border-[#CBD5C0]"
          >
            {PREVIEW_PRESETS.map((preset, idx) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => setPreviewIdx(idx)}
                className={`py-1.5 px-2 text-xs font-bold rounded-lg transition-colors whitespace-nowrap ${
                  previewIdx === idx
                    ? 'bg-white text-[#1B2432] border border-[#1B2432]'
                    : 'text-[#475569] hover:text-[#1B2432]'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          {/* Color Palette Swatches */}
          <div>
            <span className="block text-xs font-bold text-[#334155] mb-2">
              아바타 색상 선택
            </span>
            <div className="grid grid-cols-8 gap-2" role="radiogroup" aria-label="아바타 색상">
              {AVATAR_COLORS.map((swatch) => {
                const selected = color === swatch.hex;
                return (
                  <button
                    key={swatch.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={swatch.label}
                    onClick={() => onChangeColor(swatch.hex)}
                    style={{ backgroundColor: swatch.hex }}
                    className={`w-full aspect-square rounded-full border-2 transition-transform ${
                      selected
                        ? 'border-[#1B2432] scale-110 ring-2 ring-[#1B2432] ring-offset-2'
                        : 'border-[#1B2432]/60 hover:scale-105'
                    }`}
                  />
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Column: Nickname & Mode Selection */}
        <div className="md:col-span-7 flex flex-col justify-between gap-5">
          {/* Nickname Input */}
          <div>
            <label
              htmlFor="player-nickname"
              className="block text-sm font-bold text-[#1B2432] mb-1.5"
            >
              닉네임 (최대 10자)
            </label>
            <input
              id="player-nickname"
              type="text"
              maxLength={10}
              value={nickname}
              onChange={(e) => {
                onChangeNickname(e.target.value);
                if (nicknameError) setNicknameError(null);
              }}
              placeholder="닉네임을 입력하세요 (예: 민준)"
              className="w-full h-11 px-3.5 rounded-xl bg-[#F8FAF5] border-2 border-[#1B2432] text-[#1B2432] font-bold text-base placeholder:text-[#94A3B8] placeholder:font-medium"
            />
            {nicknameError && (
              <p role="alert" className="mt-1.5 text-xs font-bold text-[#DC2626] flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{nicknameError}</span>
              </p>
            )}
          </div>

          {/* Primary Action: Solo AI Bot Practice Mode */}
          <div>
            <button
              type="button"
              data-start="true"
              disabled={isConnecting}
              onClick={handlePracticeClick}
              className="w-full h-12 px-5 rounded-xl bg-[#E84855] hover:bg-[#DC3846] text-white font-extrabold text-base tactile-btn flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <Play className="w-5 h-5 fill-current shrink-0" />
              <span>혼자 연습하기 (AI 봇 10명)</span>
            </button>
          </div>

          {/* Divider */}
          <div className="flex items-center gap-3 text-xs font-bold text-[#64748B]">
            <div className="h-px flex-1 bg-[#CBD5C0]" />
            <span>학급 멀티플레이 (PeerJS 실시간)</span>
            <div className="h-px flex-1 bg-[#CBD5C0]" />
          </div>

          {/* Host Room Section */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <button
              type="button"
              disabled={isConnecting}
              onClick={handleHostClick}
              className="flex-1 h-11 px-4 rounded-xl bg-[#F59E0B] hover:bg-[#E58E06] text-[#1B2432] font-extrabold text-sm tactile-btn flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <PlusCircle className="w-4 h-4 shrink-0" />
              <span>{isConnecting ? '방 생성 중...' : '방 만들기 (방장)'}</span>
            </button>

            <div
              role="group"
              aria-label="라운드 제한 시간"
              className="flex items-center gap-1 bg-[#EEF2E8] p-1 rounded-xl border border-[#CBD5C0] shrink-0 justify-center"
            >
              <Clock className="w-3.5 h-3.5 text-[#475569] ml-1.5 mr-0.5 shrink-0" aria-hidden="true" />
              {DURATION_OPTIONS.map((opt) => (
                <button
                  key={opt.sec}
                  type="button"
                  onClick={() => onChangeDuration(opt.sec)}
                  className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-colors whitespace-nowrap ${
                    roundDurationSec === opt.sec
                      ? 'bg-white text-[#1B2432] border border-[#1B2432]'
                      : 'text-[#475569] hover:text-[#1B2432]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Join by 4-digit Room Code */}
          <form onSubmit={handleJoinSubmit} className="space-y-1.5">
            <label htmlFor="room-code-input" className="sr-only">
              4자리 입장 코드
            </label>
            <div className="flex items-stretch gap-2">
              <input
                id="room-code-input"
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={roomCodeInput}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, '').slice(0, 4);
                  setRoomCodeInput(digits);
                  if (roomError) setRoomError(null);
                }}
                placeholder="4자리 코드 (예: 4821)"
                className="flex-1 h-11 px-3.5 rounded-xl bg-[#F8FAF5] border-2 border-[#1B2432] text-[#1B2432] font-mono-num font-bold text-base tracking-[0.2em] placeholder:tracking-normal placeholder:font-sans placeholder:font-medium placeholder:text-[#94A3B8]"
              />
              <button
                type="submit"
                disabled={isConnecting}
                className="h-11 px-4 sm:px-5 rounded-xl bg-[#1B2432] hover:bg-[#2A374C] text-white font-bold text-sm tactile-btn flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <LogIn className="w-4 h-4 shrink-0" />
                <span>코드로 입장하기</span>
              </button>
            </div>

            {roomError && (
              <p role="alert" className="text-xs font-bold text-[#DC2626] flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{roomError}</span>
              </p>
            )}
            {networkError && (
              <p role="alert" className="text-xs font-bold text-[#DC2626] flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{networkError}</span>
              </p>
            )}
          </form>

          {/* Compact Rule Summary */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-[#475569] pt-1 border-t border-[#E2E8D8]">
            <span className="inline-flex items-center gap-1">
              <Users className="w-3.5 h-3.5 text-[#1B2432]" aria-hidden="true" />
              근접 시 1:1 가위바위보
            </span>
            <span aria-hidden="true">·</span>
            <span>초기 100점</span>
            <span aria-hidden="true">·</span>
            <span>종료 후 3초 보호막</span>
          </div>
        </div>
      </section>

      {/* Bottom Clean Control Hint */}
      <footer className="pb-1 text-center text-xs font-semibold text-[#475569]">
        WASD / 방향키 이동 · 1·2·3 가위바위보 선택 · M 음소거 · Esc 일시정지
      </footer>
    </main>
  );
}
