import React from 'react';
import { Flame, Snowflake } from 'lucide-react';

interface ThermometerProps {
  temperature: number; // Value from 0.0 (extreme cold) to 1.0 (extreme heat)
  compact?: boolean;
}

/**
 * Classic Spirit/Mercury Thermometer Asset.
 * Features:
 * - Classic rounded backing plate with vintage brass/wood framing.
 * - Cylindrical glass tube and spherical bulb at base.
 * - Dynamic fluid column that rises/falls based on engine temperature.
 * - Etched graduated tick marks WITHOUT any numbering.
 * - Distinct Cold (❄️ Frio) and Heat (🔥 Calor) indicators.
 * - Glass specular reflection for an authentic physical appearance.
 */
export const Thermometer = React.memo(function Thermometer({ temperature, compact = false }: ThermometerProps) {
  // Clamp temperature between 0.0 and 1.0
  const temp = Math.max(0.0, Math.min(1.0, isNaN(temperature) ? 0.5 : temperature));

  // Dynamic fluid color gradient based on temperature:
  // Cold (< 0.28): Ice Cyan / Blue
  // Mild (0.28 - 0.65): Warm Gold / Orange
  // Hot (> 0.65): Crimson / Ruby Red
  let fluidGradient = {
    start: '#0284c7', // Sky-600
    mid: '#38bdf8',   // Sky-400
    glow: 'rgba(56, 189, 248, 0.4)',
    status: 'Frio',
    statusColor: 'text-sky-400',
  };

  if (temp > 0.65) {
    fluidGradient = {
      start: '#dc2626', // Red-600
      mid: '#f87171',   // Red-400
      glow: 'rgba(239, 68, 68, 0.4)',
      status: 'Calor',
      statusColor: 'text-red-400',
    };
  } else if (temp >= 0.28) {
    fluidGradient = {
      start: '#d97706', // Amber-600
      mid: '#fbbf24',   // Amber-400
      glow: 'rgba(245, 158, 11, 0.4)',
      status: 'Ameno',
      statusColor: 'text-amber-400',
    };
  }

  // Capillary column dimensions in SVG viewBox
  // Total tube height: 110px. Min fill (cold): 10px. Max fill (hot): 102px.
  const maxStemHeight = 100;
  const currentStemHeight = Math.round(10 + temp * 88);

  if (compact) {
    return (
      <div 
        className="flex items-center gap-2 px-2 py-1 bg-black/40 rounded-lg border border-white/10 select-none"
        title={`Ambiente: ${fluidGradient.status}`}
      >
        <Snowflake size={12} className="text-sky-400 shrink-0" />
        {/* Mini horizontal / vertical thermometer bar */}
        <div className="w-16 h-2 bg-neutral-900 rounded-full overflow-hidden border border-white/20 relative">
          <div 
            className="h-full rounded-full transition-all duration-500"
            style={{ 
              width: `${Math.round(temp * 100)}%`,
              backgroundColor: fluidGradient.mid,
              boxShadow: `0 0 6px ${fluidGradient.glow}`,
            }}
          />
        </div>
        <Flame size={12} className="text-red-400 shrink-0" />
      </div>
    );
  }

  return (
    <div 
      className="relative flex flex-col items-center select-none"
      title={`Temperatura Ambiental: ${fluidGradient.status}`}
    >
      {/* Classic Thermometer SVG Asset */}
      <div className="relative w-14 h-48 flex items-center justify-center">
        <svg 
          viewBox="0 0 60 190" 
          className="w-full h-full overflow-visible"
        >
          <defs>
            {/* Backing plate gradient (vintage enameled dark brass) */}
            <linearGradient id="woodBacking" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#1e1e24" />
              <stop offset="50%" stopColor="#2b2b36" />
              <stop offset="100%" stopColor="#141419" />
            </linearGradient>

            {/* Brass border rim gradient */}
            <linearGradient id="brassRim" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#b45309" />
              <stop offset="50%" stopColor="#fbbf24" />
              <stop offset="100%" stopColor="#92400e" />
            </linearGradient>

            {/* Glass tube reflection */}
            <linearGradient id="glassReflection" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="rgba(255,255,255,0.4)" />
              <stop offset="25%" stopColor="rgba(255,255,255,0.1)" />
              <stop offset="70%" stopColor="rgba(0,0,0,0.2)" />
              <stop offset="100%" stopColor="rgba(255,255,255,0.2)" />
            </linearGradient>

            {/* Dynamic liquid gradient */}
            <linearGradient id="fluidGradient" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={fluidGradient.start} />
              <stop offset="45%" stopColor={fluidGradient.mid} />
              <stop offset="100%" stopColor={fluidGradient.start} />
            </linearGradient>

            {/* Liquid bulb radial gradient */}
            <radialGradient id="bulbGradient" cx="35%" cy="35%" r="65%">
              <stop offset="0%" stopColor={fluidGradient.mid} />
              <stop offset="70%" stopColor={fluidGradient.start} />
              <stop offset="100%" stopColor="#7f1d1d" />
            </radialGradient>
          </defs>

          {/* 1. Classic Rounded Backing Board */}
          <rect 
            x="8" 
            y="6" 
            width="44" 
            height="178" 
            rx="14" 
            fill="url(#woodBacking)" 
            stroke="url(#brassRim)" 
            strokeWidth="1.5"
          />
          {/* Inner groove accent */}
          <rect 
            x="11" 
            y="9" 
            width="38" 
            height="172" 
            rx="11" 
            fill="none" 
            stroke="rgba(255,255,255,0.08)" 
            strokeWidth="1"
          />

          {/* 2. Top HEAT Indicator (No numbers!) */}
          <g transform="translate(30, 21)">
            {/* Heat symbol / Flame glyph */}
            <circle cx="0" cy="0" r="8" fill="rgba(239, 68, 68, 0.15)" stroke="rgba(239, 68, 68, 0.4)" strokeWidth="0.8" />
            <path 
              d="M0 -5 C-1.5 -2.5 -3.5 -1.5 -3.5 1 C-3.5 3  -1.8 4.5 0 4.5 C1.8 4.5 3.5 3 3.5 1 C3.5 -1.5 1.5 -2.5 0 -5 Z" 
              fill="#ef4444" 
            />
          </g>

          {/* 3. Graduated Tick Marks (Etched along both sides of stem, strictly NO numbers) */}
          <g stroke="rgba(255, 255, 255, 0.35)" strokeWidth="0.8">
            {/* Left ticks */}
            <line x1="17" y1="36" x2="22" y2="36" stroke="#ef4444" strokeWidth="1.2" />
            <line x1="19" y1="46" x2="22" y2="46" />
            <line x1="18" y1="56" x2="22" y2="56" />
            <line x1="19" y1="66" x2="22" y2="66" />
            <line x1="17" y1="76" x2="22" y2="76" stroke="#fbbf24" strokeWidth="1.2" />
            <line x1="19" y1="86" x2="22" y2="86" />
            <line x1="18" y1="96" x2="22" y2="96" />
            <line x1="19" y1="106" x2="22" y2="106" />
            <line x1="17" y1="116" x2="22" y2="116" />
            <line x1="19" y1="126" x2="22" y2="126" />
            <line x1="17" y1="136" x2="22" y2="136" stroke="#38bdf8" strokeWidth="1.2" />

            {/* Right ticks */}
            <line x1="38" y1="36" x2="43" y2="36" stroke="#ef4444" strokeWidth="1.2" />
            <line x1="38" y1="46" x2="41" y2="46" />
            <line x1="38" y1="56" x2="42" y2="56" />
            <line x1="38" y1="66" x2="41" y2="66" />
            <line x1="38" y1="76" x2="43" y2="76" stroke="#fbbf24" strokeWidth="1.2" />
            <line x1="38" y1="86" x2="41" y2="86" />
            <line x1="38" y1="96" x2="42" y2="96" />
            <line x1="38" y1="106" x2="41" y2="106" />
            <line x1="38" y1="116" x2="43" y2="116" />
            <line x1="38" y1="126" x2="41" y2="126" />
            <line x1="38" y1="136" x2="43" y2="136" stroke="#38bdf8" strokeWidth="1.2" />
          </g>

          {/* 4. Glass Capillary Tube Background (Empty Bore Channel) */}
          <rect 
            x="26" 
            y="32" 
            width="8" 
            height="114" 
            rx="4" 
            fill="#0f1117" 
            stroke="rgba(255, 255, 255, 0.15)" 
            strokeWidth="0.8"
          />

          {/* 5. Liquid Column (Rises according to engine temperature) */}
          <rect 
            x="27" 
            y={142 - currentStemHeight} 
            width="6" 
            height={currentStemHeight} 
            rx="3" 
            fill="url(#fluidGradient)" 
            className="transition-all duration-700 ease-out"
          />

          {/* 6. Spherical Liquid Reservoir Bulb at Bottom */}
          <circle 
            cx="30" 
            cy="153" 
            r="9" 
            fill="url(#bulbGradient)" 
            stroke="rgba(255,255,255,0.2)" 
            strokeWidth="0.8"
          />

          {/* 7. Glass Outer Tube Reflection & Sheen */}
          <rect 
            x="26" 
            y="32" 
            width="8" 
            height="114" 
            rx="4" 
            fill="url(#glassReflection)" 
            pointerEvents="none"
          />
          {/* Vertical white specular highlight streak */}
          <line 
            x1="27.5" 
            y1="34" 
            x2="27.5" 
            y2="140" 
            stroke="rgba(255, 255, 255, 0.6)" 
            strokeWidth="0.75" 
            strokeLinecap="round"
          />
          {/* Bulb highlight arc */}
          <path 
            d="M 25 148 A 6 6 0 0 1 31 146" 
            stroke="rgba(255, 255, 255, 0.75)" 
            strokeWidth="1" 
            strokeLinecap="round" 
            fill="none" 
          />

          {/* 8. Bottom COLD Indicator (No numbers!) */}
          <g transform="translate(30, 173)">
            {/* Snowflake glyph */}
            <circle cx="0" cy="0" r="5" fill="rgba(56, 189, 248, 0.15)" stroke="rgba(56, 189, 248, 0.4)" strokeWidth="0.6" />
            <path 
              d="M 0 -3.5 L 0 3.5 M -3 0 L 3 0 M -2 -2 L 2 2 M -2 2 L 2 -2" 
              stroke="#38bdf8" 
              strokeWidth="0.75" 
              strokeLinecap="round" 
            />
          </g>
        </svg>
      </div>

      {/* Subtle bottom label indicating state */}
      <div className="text-[10px] font-mono font-bold mt-0.5 tracking-wider flex items-center gap-1">
        <span className={fluidGradient.statusColor}>
          {temp > 0.65 ? 'CALOR' : temp < 0.28 ? 'FRIO' : 'AMENO'}
        </span>
      </div>
    </div>
  );
});
