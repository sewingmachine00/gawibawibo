import React from 'react';
import type { RpsChoice } from '../game/types';

export function TitleEmblem({ className = '' }: { className?: string }) {
  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <svg
        width="48"
        height="48"
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="3"
          y="5"
          width="42"
          height="40"
          rx="12"
          fill="#1B2432"
        />
        <rect
          x="3"
          y="3"
          width="42"
          height="39"
          rx="12"
          fill="#F59E0B"
          stroke="#1B2432"
          strokeWidth="2.5"
        />
        {/* Golden crown silhouette inside emblem */}
        <path
          d="M12 29L10.5 16.5L18.5 22L24 12.5L29.5 22L37.5 16.5L36 29H12Z"
          fill="#FFFFFF"
          stroke="#1B2432"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <circle cx="24" cy="23.5" r="2.6" fill="#E84855" />
      </svg>
      <div className="leading-tight">
        <div className="text-xs font-extrabold tracking-[0.14em] text-[#E84855]">
          RPS ARENA
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#1B2432]">
          가위바위보 광장 배틀
        </h1>
      </div>
    </div>
  );
}

export function CrownIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M3.5 18L2.5 7.5L8.2 12L12 5L15.8 12L21.5 7.5L20.5 18H3.5Z"
        fill="#F59E0B"
        stroke="#1B2432"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="13.5" r="1.5" fill="#E84855" />
    </svg>
  );
}

export function RpsHandSvg({
  choice,
  className = 'w-14 h-14',
}: {
  choice: RpsChoice;
  className?: string;
}) {
  if (choice === 'SCISSORS') {
    return (
      <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
        <circle cx="32" cy="32" r="28" fill="#FEF3C7" stroke="#1B2432" strokeWidth="2.5" />
        {/* Scissors V-fingers */}
        <path
          d="M25 32L19 14C18.3 11.8 20 10 22.2 10.5C24.2 11 25.3 12.6 26.2 15.2L31 28"
          fill="#FFFFFF"
          stroke="#1B2432"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M32 28L37.5 14.5C38.4 12.2 40.8 11.2 42.8 12.2C44.5 13.1 45 15.2 44.2 17.2L38 33"
          fill="#FFFFFF"
          stroke="#1B2432"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Palm */}
        <rect
          x="20"
          y="29"
          width="24"
          height="21"
          rx="9"
          fill="#FFFFFF"
          stroke="#1B2432"
          strokeWidth="2.6"
        />
        {/* Curled thumb */}
        <path
          d="M22 38C25 35 30 35.5 33 38.5C35.2 40.6 34.5 44 31.5 44.5H23"
          fill="#FDE68A"
          stroke="#1B2432"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (choice === 'ROCK') {
    return (
      <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
        <circle cx="32" cy="32" r="28" fill="#FFE4E6" stroke="#1B2432" strokeWidth="2.5" />
        {/* Clenched fist */}
        <rect
          x="16"
          y="21"
          width="32"
          height="27"
          rx="11"
          fill="#FFFFFF"
          stroke="#1B2432"
          strokeWidth="2.6"
        />
        {/* Knuckle lines */}
        <path
          d="M24 21V31M32 21V31M40 21V31"
          stroke="#1B2432"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        {/* Thumb wrapping across */}
        <path
          d="M17 34.5H33C35.5 34.5 37 36.2 37 38.5C37 40.8 35.2 42.5 32.5 42.5H22"
          fill="#FECDD3"
          stroke="#1B2432"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  // PAPER
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <circle cx="32" cy="32" r="28" fill="#E0F2FE" stroke="#1B2432" strokeWidth="2.5" />
      {/* Open palm + 5 fingers */}
      <path
        d="M21 34V18.5C21 16.6 22.5 15 24.4 15C26.3 15 27.8 16.6 27.8 18.5V29M27.8 29V15.5C27.8 13.6 29.3 12 31.2 12C33.1 12 34.6 13.6 34.6 15.5V29M34.6 29V17C34.6 15.1 36.1 13.5 38 13.5C39.9 13.5 41.4 15.1 41.4 17V30M41.4 30V21.5C41.4 19.7 42.8 18.2 44.6 18.2C46.4 18.2 47.8 19.7 47.8 21.5V36C47.8 44.5 41.5 51 33 51H30C22.8 51 17 45.2 17 38V31.5C17 29.5 18.6 28 20.5 28C22.2 28 23.6 29.2 23.8 30.8"
        fill="#FFFFFF"
        stroke="#1B2432"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
