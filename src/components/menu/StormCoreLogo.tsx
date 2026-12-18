import React from 'react';

/**
 * Ornate Medieval Iron & Gold Plaque Crest for Storm Core
 * Matches the reference emblem with top 4-point compass star,
 * lower ruby gem, flanking lion crimson banners, and golden sculpted lettering.
 */
export function StormCoreLogo() {
  return (
    <div className="relative select-none w-[186px] sm:w-[228px] max-w-full drop-shadow-[0_10px_16px_rgba(0,0,0,0.8)]">
      <svg
        viewBox="0 0 420 156"
        className="w-full h-auto overflow-visible"
        aria-label="Storm Core"
        role="img"
      >
        <defs>
          <linearGradient id="sc-gold-bright" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fff4b8" />
            <stop offset="30%" stopColor="#fbbf24" />
            <stop offset="72%" stopColor="#d97706" />
            <stop offset="100%" stopColor="#92400e" />
          </linearGradient>

          <linearGradient id="sc-gold-text" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="42%" stopColor="#f59e0b" />
            <stop offset="85%" stopColor="#c2410c" />
            <stop offset="100%" stopColor="#7c2d12" />
          </linearGradient>

          <linearGradient id="sc-iron-plate" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#352d2a" />
            <stop offset="45%" stopColor="#211b19" />
            <stop offset="100%" stopColor="#120e0d" />
          </linearGradient>

          <linearGradient id="sc-iron-trim" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6b635e" />
            <stop offset="50%" stopColor="#3e3834" />
            <stop offset="100%" stopColor="#1d1917" />
          </linearGradient>

          <linearGradient id="sc-banner-red" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#991b1b" />
            <stop offset="65%" stopColor="#7f1d1d" />
            <stop offset="100%" stopColor="#450a0a" />
          </linearGradient>

          <linearGradient id="sc-ruby" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fca5a5" />
            <stop offset="45%" stopColor="#ef4444" />
            <stop offset="100%" stopColor="#7f1d1d" />
          </linearGradient>

          <filter id="sc-text-shadow" x="-15%" y="-15%" width="130%" height="140%">
            <feDropShadow dx="0" dy="3" stdDeviation="1.5" floodColor="#1c0d04" floodOpacity="0.95" />
          </filter>
        </defs>

        {/* Left & Right Hanging Crimson Banners with Golden Lion Silhouettes */}
        <g>
          {/* Left Banner */}
          <path
            d="M20 44 L54 44 L54 134 L37 120 L20 134 Z"
            fill="url(#sc-banner-red)"
            stroke="url(#sc-gold-bright)"
            strokeWidth="2.4"
          />
          <line x1="25" y1="48" x2="25" y2="125" stroke="#d97706" strokeWidth="1" opacity="0.7" />
          <line x1="49" y1="48" x2="49" y2="125" stroke="#d97706" strokeWidth="1" opacity="0.7" />
          {/* Rampant Lion Emblem (Left) */}
          <path
            d="M32 76 C35 72, 41 72, 43 76 L45 81 L42 84 L44 92 L41 94 L39 87 L36 89 L36 96 L33 96 L33 88 L30 92 L28 90 L31 83 Z"
            fill="#fbbf24"
          />
          <circle cx="37" cy="73" r="3" fill="#fde68a" />

          {/* Right Banner */}
          <path
            d="M366 44 L400 44 L400 134 L383 120 L366 134 Z"
            fill="url(#sc-banner-red)"
            stroke="url(#sc-gold-bright)"
            strokeWidth="2.4"
          />
          <line x1="371" y1="48" x2="371" y2="125" stroke="#d97706" strokeWidth="1" opacity="0.7" />
          <line x1="395" y1="48" x2="395" y2="125" stroke="#d97706" strokeWidth="1" opacity="0.7" />
          {/* Rampant Lion Emblem (Right) */}
          <path
            d="M388 76 C385 72, 379 72, 377 76 L375 81 L378 84 L376 92 L379 94 L381 87 L384 89 L384 96 L387 96 L387 88 L390 92 L392 90 L389 83 Z"
            fill="#fbbf24"
          />
          <circle cx="383" cy="73" r="3" fill="#fde68a" />
        </g>

        {/* Main Iron & Gold Escutcheon Plaque */}
        <path
          d="M12 40 L48 34 L170 34 L210 18 L250 34 L372 34 L408 40 L402 58 L402 96 L408 112 L370 116 L248 116 L210 134 L172 116 L50 116 L12 112 L18 96 L18 58 Z"
          fill="url(#sc-iron-trim)"
          stroke="url(#sc-gold-bright)"
          strokeWidth="3"
          strokeLinejoin="round"
        />

        {/* Inner Recessed Dark Wood/Iron Plaque */}
        <path
          d="M26 44 L172 44 L210 29 L248 44 L394 44 L394 106 L246 106 L210 122 L174 106 L26 106 Z"
          fill="url(#sc-iron-plate)"
          stroke="#473b35"
          strokeWidth="2"
        />

        {/* Horizontal Decorative Rivets */}
        {[40, 74, 346, 380].map((cx) => (
          <g key={cx}>
            <circle cx={cx} cy="40" r="2.6" fill="url(#sc-gold-bright)" />
            <circle cx={cx} cy="110" r="2.6" fill="url(#sc-gold-bright)" />
          </g>
        ))}

        {/* Top 4-Point Compass Star Crest */}
        <g transform="translate(210, 22)">
          <polygon
            points="0,-24 6,-6 24,0 6,6 0,24 -6,6 -24,0 -6,-6"
            fill="url(#sc-gold-bright)"
            stroke="#3f2108"
            strokeWidth="2"
          />
          <polygon points="0,-16 3,-3 16,0 3,3 0,16 -3,3 -16,0 -3,-3" fill="#fef08a" />
          <polygon points="0,-8 3,0 0,8 -3,0" fill="#ffffff" opacity="0.85" />
        </g>

        {/* Bottom Crimson Ruby Gem Socket */}
        <g transform="translate(210, 126)">
          <polygon
            points="0,-16 16,0 0,16 -16,0"
            fill="url(#sc-iron-trim)"
            stroke="url(#sc-gold-bright)"
            strokeWidth="2.5"
          />
          <polygon points="0,-10 10,0 0,10 -10,0" fill="url(#sc-ruby)" stroke="#450a0a" strokeWidth="1" />
          <polygon points="0,-7 4,-1 0,2 -4,-1" fill="#fecaca" opacity="0.7" />
        </g>

        {/* Golden Fantasy Storm Core Typography */}
        <g filter="url(#sc-text-shadow)">
          <text
            x="210"
            y="89"
            textAnchor="middle"
            fill="#1b0b02"
            stroke="#2a1204"
            strokeWidth="7"
            strokeLinejoin="round"
            style={{
              fontFamily: 'Georgia, "Times New Roman", serif',
              fontSize: '49px',
              fontWeight: 900,
              letterSpacing: '-0.02em',
            }}
          >
            Storm Core
          </text>
          <text
            x="210"
            y="89"
            textAnchor="middle"
            fill="url(#sc-gold-text)"
            stroke="#fff7c2"
            strokeWidth="0.9"
            strokeLinejoin="round"
            style={{
              fontFamily: 'Georgia, "Times New Roman", serif',
              fontSize: '49px',
              fontWeight: 900,
              letterSpacing: '-0.02em',
            }}
          >
            Storm Core
          </text>
        </g>
      </svg>
    </div>
  );
}
