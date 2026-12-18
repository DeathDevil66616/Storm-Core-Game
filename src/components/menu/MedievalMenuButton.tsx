import React from 'react';

export type MedievalButtonIconType = 'play' | 'character' | 'blockbench' | 'settings';

export interface MedievalMenuButtonProps {
  label: string;
  icon: MedievalButtonIconType;
  onClick: () => void;
}

function MenuButtonIcon({ icon }: { icon: MedievalButtonIconType }) {
  if (icon === 'play') {
    return (
      <svg viewBox="0 0 32 32" className="w-5 h-5 shrink-0 drop-shadow-[0_2px_2px_rgba(0,0,0,0.85)]">
        <defs>
          <linearGradient id="btn-play-green" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#a3e635" />
            <stop offset="50%" stopColor="#65a30d" />
            <stop offset="100%" stopColor="#365314" />
          </linearGradient>
        </defs>
        <polygon
          points="7,4 27,16 7,28"
          fill="url(#btn-play-green)"
          stroke="#1a2e05"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <polygon points="9,7 22,15 9,15" fill="#d9f99d" opacity="0.45" />
      </svg>
    );
  }

  if (icon === 'character') {
    return (
      <svg viewBox="0 0 32 32" className="w-5 h-5 shrink-0 drop-shadow-[0_2px_2px_rgba(0,0,0,0.85)]">
        <circle cx="16" cy="10" r="5.5" fill="#e7d9c4" stroke="#3b2f26" strokeWidth="1.4" />
        <path
          d="M5.5 27 C5.5 20.5, 10 17.5, 16 17.5 C22 17.5, 26.5 20.5, 26.5 27 Z"
          fill="#e7d9c4"
          stroke="#3b2f26"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <circle cx="15" cy="9" r="2.2" fill="#f5efe6" opacity="0.55" />
      </svg>
    );
  }

  if (icon === 'blockbench') {
    return (
      <svg viewBox="0 0 32 32" className="w-5 h-5 shrink-0 drop-shadow-[0_2px_2px_rgba(0,0,0,0.85)]">
        <g fill="none" stroke="#f5efe6" strokeWidth="1.8" strokeLinejoin="round">
          <polygon points="16,4 27,10 27,22 16,28 5,22 5,10" />
          <line x1="16" y1="16" x2="16" y2="28" />
          <line x1="16" y1="16" x2="5" y2="10" />
          <line x1="16" y1="16" x2="27" y2="10" />
          <line x1="16" y1="4" x2="16" y2="16" strokeWidth="1.2" opacity="0.7" />
          <line x1="5" y1="22" x2="16" y2="16" strokeWidth="1.2" opacity="0.7" />
          <line x1="27" y1="22" x2="16" y2="16" strokeWidth="1.2" opacity="0.7" />
        </g>
        <circle cx="16" cy="16" r="1.8" fill="#ffffff" />
      </svg>
    );
  }

  // settings cog
  return (
    <svg viewBox="0 0 32 32" className="w-5 h-5 shrink-0 drop-shadow-[0_2px_2px_rgba(0,0,0,0.85)]">
      <path
        d="M13.5 3.5 L18.5 3.5 L19.4 6.6 A10 10 0 0 1 22.1 7.8 L24.9 6.2 L28.4 9.7 L26.8 12.5 A10 10 0 0 1 28 15.2 L31 16.1 L31 20.9 L28 21.8 A10 10 0 0 1 26.8 24.5 L28.4 27.3 L24.9 30.8 L22.1 29.2 A10 10 0 0 1 19.4 30.4 L18.5 33.5 L13.5 33.5 L12.6 30.4 A10 10 0 0 1 9.9 29.2 L7.1 30.8 L3.6 27.3 L5.2 24.5 A10 10 0 0 1 4 21.8 L1 20.9 L1 16.1 L4 15.2 A10 10 0 0 1 5.2 12.5 L3.6 9.7 L7.1 6.2 L9.9 7.8 A10 10 0 0 1 12.6 6.6 Z"
        transform="translate(0, -2.5) scale(1, 1)"
        fill="#dcd4c6"
        stroke="#2f261e"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <circle cx="16" cy="16" r="4.5" fill="#231a14" stroke="#2f261e" strokeWidth="1.4" />
    </svg>
  );
}

/**
 * Carved Dark-Wood & Riveted Gold-Trimmed Medieval Plaque Button
 */
export function MedievalMenuButton({ label, icon, onClick }: MedievalMenuButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group relative w-[186px] sm:w-[224px] max-w-full h-[39px] sm:h-[43px] flex items-center gap-2.5 px-3.5 text-left cursor-pointer transition-all duration-150 hover:brightness-110 hover:-translate-y-0.5 active:translate-y-0.5 select-none focus:outline-none"
    >
      {/* Outer beveled gold & bronze metal frame */}
      <div
        className="absolute inset-0 rounded-[4px] border-2 border-[#c88a32] shadow-[0_5px_12px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,235,165,0.65)] group-hover:border-[#f5b951]"
        style={{
          background:
            'linear-gradient(180deg, #9b6a2c 0%, #613f18 48%, #472d10 100%)',
        }}
      />

      {/* Inner dark espresso carved wood plaque */}
      <div
        className="absolute inset-[3px] rounded-[2px] border border-[#24160e] shadow-[inset_0_2px_4px_rgba(0,0,0,0.85)]"
        style={{
          background:
            'linear-gradient(180deg, #3a2b22 0%, #261b14 45%, #19110c 100%)',
        }}
      />

      {/* Decorative Corner Gold Rivets & Bracket Caps */}
      <span className="absolute top-[4px] left-[4px] w-1 h-1 rounded-full bg-[#e6b355] shadow-[0_1px_1px_rgba(0,0,0,0.8)] pointer-events-none" />
      <span className="absolute top-[4px] right-[4px] w-1 h-1 rounded-full bg-[#e6b355] shadow-[0_1px_1px_rgba(0,0,0,0.8)] pointer-events-none" />
      <span className="absolute bottom-[4px] left-[4px] w-1 h-1 rounded-full bg-[#e6b355] shadow-[0_1px_1px_rgba(0,0,0,0.8)] pointer-events-none" />
      <span className="absolute bottom-[4px] right-[4px] w-1 h-1 rounded-full bg-[#e6b355] shadow-[0_1px_1px_rgba(0,0,0,0.8)] pointer-events-none" />

      {/* Center top/bottom gold accent notches */}
      <span className="absolute -top-[1px] left-1/2 -translate-x-1/2 w-4 h-[2px] bg-[#eab354] rounded-b-sm pointer-events-none" />
      <span className="absolute -bottom-[1px] left-1/2 -translate-x-1/2 w-4 h-[2px] bg-[#eab354] rounded-t-sm pointer-events-none" />

      {/* Button Content */}
      <div className="relative z-10 flex items-center gap-2.5 w-full">
        <div className="w-6 flex items-center justify-center">
          <MenuButtonIcon icon={icon} />
        </div>
        <span
          className="text-[#efe7d8] group-hover:text-white font-semibold tracking-wide text-[13.5px] sm:text-[15px] leading-none drop-shadow-[0_2px_2px_rgba(0,0,0,0.95)]"
          style={{ fontFamily: 'ui-sans-serif, system-ui, -apple-system, sans-serif' }}
        >
          {label}
        </span>
      </div>
    </button>
  );
}
