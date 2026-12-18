import React from 'react';
import { usePlayerStore } from '../store/playerStore';

interface CompassProps {
  compact?: boolean;
}

const DIAL_TICKS = Array.from({ length: 16 }, (_, i) => {
  const angle = (i * 360) / 16;
  const isMajor = i % 4 === 0;
  const isSemi = i % 2 === 0;
  const r1 = 40;
  const r2 = isMajor ? 34 : isSemi ? 36 : 37.5;
  const rad = (angle * Math.PI) / 180;
  return {
    i,
    x1: 50 + r1 * Math.sin(rad),
    y1: 50 - r1 * Math.cos(rad),
    x2: 50 + r2 * Math.sin(rad),
    y2: 50 - r2 * Math.cos(rad),
    stroke: isMajor ? '#fbbf24' : 'rgba(255,255,255,0.3)',
    strokeWidth: isMajor ? 1.2 : 0.8,
  };
});

export const Compass = React.memo(function Compass({ compact = false }: CompassProps) {
  const headingDeg = usePlayerStore((s) => {
    const yaw = s.playerYaw;
    const dirX = -Math.sin(yaw);
    const dirZ = -Math.cos(yaw);
    let deg = (Math.atan2(dirX, -dirZ) * 180) / Math.PI;
    if (deg < 0) deg += 360;
    return Math.round(deg) % 360;
  });

  // Cardinal direction breakdown
  let cardinal = 'N';
  let cardinalFullName = 'Norte';
  let axisLabel = '-Z';
  let cardinalColor = 'text-red-400';

  if (headingDeg >= 337.5 || headingDeg < 22.5) {
    cardinal = 'N';
    cardinalFullName = 'Norte';
    axisLabel = '-Z';
    cardinalColor = 'text-red-400';
  } else if (headingDeg >= 22.5 && headingDeg < 67.5) {
    cardinal = 'NE';
    cardinalFullName = 'Nordeste';
    axisLabel = '+X / -Z';
    cardinalColor = 'text-amber-300';
  } else if (headingDeg >= 67.5 && headingDeg < 112.5) {
    cardinal = 'L'; // Leste / East
    cardinalFullName = 'Leste';
    axisLabel = '+X';
    cardinalColor = 'text-emerald-400';
  } else if (headingDeg >= 112.5 && headingDeg < 157.5) {
    cardinal = 'SE';
    cardinalFullName = 'Sudeste';
    axisLabel = '+X / +Z';
    cardinalColor = 'text-teal-300';
  } else if (headingDeg >= 157.5 && headingDeg < 202.5) {
    cardinal = 'S';
    cardinalFullName = 'Sul';
    axisLabel = '+Z';
    cardinalColor = 'text-sky-400';
  } else if (headingDeg >= 202.5 && headingDeg < 247.5) {
    cardinal = 'SO'; // Sudoeste / Southwest
    cardinalFullName = 'Sudoeste';
    axisLabel = '-X / +Z';
    cardinalColor = 'text-indigo-300';
  } else if (headingDeg >= 247.5 && headingDeg < 292.5) {
    cardinal = 'O'; // Oeste / West
    cardinalFullName = 'Oeste';
    axisLabel = '-X';
    cardinalColor = 'text-purple-400';
  } else {
    cardinal = 'NO'; // Noroeste / Northwest
    cardinalFullName = 'Noroeste';
    axisLabel = '-X / -Z';
    cardinalColor = 'text-rose-300';
  }

  // Magnetic needle points towards True North:
  // When facing North (0°), needle points UP (0°).
  // When facing East (90°), North is to the left (-90°), so needle rotates -90°.
  const needleAngle = -headingDeg;

  if (compact) {
    return (
      <div 
        className="flex items-center gap-1.5 px-2 py-1 bg-black/40 rounded-lg border border-white/10 select-none text-xs font-mono"
        title={`Rumo: ${cardinalFullName} (${headingDeg}°)`}
      >
        <div className="w-5 h-5 relative flex items-center justify-center">
          <svg viewBox="0 0 24 24" className="w-full h-full">
            <circle cx="12" cy="12" r="10" fill="#141419" stroke="rgba(255,255,255,0.2)" strokeWidth="1" />
            <g style={{ transform: `rotate(${needleAngle}deg)`, transformOrigin: '12px 12px', transition: 'transform 0.15s ease-out' }}>
              <polygon points="12,3 14,12 12,10" fill="#ef4444" />
              <polygon points="12,3 10,12 12,10" fill="#b91c1c" />
              <polygon points="12,21 14,12 12,14" fill="#94a3b8" />
              <polygon points="12,21 10,12 12,14" fill="#64748b" />
            </g>
            <circle cx="12" cy="12" r="1.5" fill="#fbbf24" />
          </svg>
        </div>
        <span className={`font-bold ${cardinalColor}`}>{cardinal}</span>
        <span className="text-neutral-400 text-[10px]">{headingDeg}°</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center select-none font-mono">
      {/* Pocket Compass Circular Dial */}
      <div className="relative w-24 h-24 sm:w-28 sm:h-28 flex items-center justify-center">
        <svg 
          viewBox="0 0 100 100" 
          className="w-full h-full"
        >
          <defs>
            {/* Outer Brass/Gold Compass Housing */}
            <linearGradient id="compassBezel" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#d97706" />
              <stop offset="25%" stopColor="#fde68a" />
              <stop offset="50%" stopColor="#b45309" />
              <stop offset="75%" stopColor="#fbbf24" />
              <stop offset="100%" stopColor="#78350f" />
            </linearGradient>

            {/* Dark Dial Plate */}
            <radialGradient id="compassFace" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#1e2029" />
              <stop offset="85%" stopColor="#111217" />
              <stop offset="100%" stopColor="#0a0a0d" />
            </radialGradient>
          </defs>

          {/* Outer Brass Casing */}
          <circle cx="50" cy="50" r="48" fill="url(#compassBezel)" />
          {/* Beveled Inset */}
          <circle cx="50" cy="50" r="44" fill="#141419" stroke="rgba(255,255,255,0.15)" strokeWidth="0.8" />
          {/* Dial Face */}
          <circle cx="50" cy="50" r="41" fill="url(#compassFace)" stroke="rgba(251, 191, 36, 0.3)" strokeWidth="0.8" />

          {/* Compass Rose Star Background Lines */}
          <g stroke="rgba(255,255,255,0.08)" strokeWidth="0.8">
            <line x1="50" y1="12" x2="50" y2="88" />
            <line x1="12" y1="50" x2="88" y2="50" />
            <line x1="23" y1="23" x2="77" y2="77" strokeDasharray="1 3" />
            <line x1="23" y1="77" x2="77" y2="23" strokeDasharray="1 3" />
          </g>

          {/* Dial Degree Ticks */}
          {DIAL_TICKS.map((t) => (
            <line 
              key={t.i} 
              x1={t.x1} 
              y1={t.y1} 
              x2={t.x2} 
              y2={t.y2} 
              stroke={t.stroke} 
              strokeWidth={t.strokeWidth} 
            />
          ))}

          {/* Cardinal Direction Letters on Dial */}
          <text x="50" y="21" textAnchor="middle" dominantBaseline="central" fontSize="8" fontWeight="bold" fill="#ef4444" fontFamily="monospace">N</text>
          <text x="81" y="50.5" textAnchor="middle" dominantBaseline="central" fontSize="7" fontWeight="bold" fill="#f59e0b" fontFamily="monospace">L</text>
          <text x="50" y="80" textAnchor="middle" dominantBaseline="central" fontSize="7" fontWeight="bold" fill="#38bdf8" fontFamily="monospace">S</text>
          <text x="19" y="50.5" textAnchor="middle" dominantBaseline="central" fontSize="7" fontWeight="bold" fill="#f59e0b" fontFamily="monospace">O</text>

          {/* Magnetic Needle: Rotates to point to True North */}
          <g 
            style={{ 
              transform: `rotate(${needleAngle}deg)`, 
              transformOrigin: '50px 50px',
            }}
          >
            {/* North Half: Red / Crimson with light/dark beveled faces */}
            <polygon points="50,15 54,48 50,44" fill="#ef4444" />
            <polygon points="50,15 46,48 50,44" fill="#b91c1c" />
            {/* North tip accent */}
            <circle cx="50" cy="20" r="1.2" fill="#ffffff" />

            {/* South Half: Slate / Silver with light/dark beveled faces */}
            <polygon points="50,85 54,52 50,56" fill="#cbd5e1" />
            <polygon points="50,85 46,52 50,56" fill="#64748b" />

            {/* Center Brass Pivot Cap */}
            <circle cx="50" cy="50" r="4.5" fill="url(#compassBezel)" stroke="#78350f" strokeWidth="0.8" />
            <circle cx="50" cy="50" r="2" fill="#fbbf24" />
            <circle cx="49" cy="49" r="0.8" fill="#ffffff" />
          </g>

          {/* Glass Bezel Reflection */}
          <path 
            d="M 14 36 A 40 40 0 0 1 86 36 A 40 30 0 0 0 14 36" 
            fill="rgba(255, 255, 255, 0.08)" 
            pointerEvents="none" 
          />
        </svg>
      </div>

      {/* Heading Info Readout */}
      <div className="mt-1 flex flex-col items-center text-center leading-tight">
        <div className="flex items-center gap-1.5">
          <span className={`font-bold text-xs ${cardinalColor}`}>
            {cardinalFullName} ({cardinal})
          </span>
          <span className="text-white/80 font-bold text-xs bg-white/10 px-1 py-0.2 rounded">
            {headingDeg}°
          </span>
        </div>
        <span className="text-[10px] text-neutral-400 mt-0.5">
          Eixo: <span className="text-neutral-200 font-semibold">{axisLabel}</span>
        </span>
      </div>
    </div>
  );
});
