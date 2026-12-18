import React, { useRef, useCallback } from 'react';

/**
 * Ultra-lightweight hardware-accelerated CSS 3D Steve Paperdoll.
 * Eliminates the secondary WebGLRenderer / Canvas creation stall when opening the inventory
 * while preserving interactive 3D rotation and authentic Steve proportions.
 */
export const PlayerPaperdoll = React.memo(function PlayerPaperdoll({ className }: { className?: string } = {}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const rigRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLDivElement>(null);

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const container = containerRef.current;
    const rig = rigRef.current;
    const head = headRef.current;
    if (!container || !rig || !head) return;

    const rect = container.getBoundingClientRect();
    const nx = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width) * 2 - 1));
    const ny = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height) * 2 - 1));

    const bodyYaw = nx * 28;
    const bodyPitch = -ny * 10;
    const headYaw = nx * 18;
    const headPitch = -ny * 16;

    rig.style.transform = `rotateX(${bodyPitch.toFixed(1)}deg) rotateY(${bodyYaw.toFixed(1)}deg)`;
    head.style.transform = `rotateX(${headPitch.toFixed(1)}deg) rotateY(${headYaw.toFixed(1)}deg)`;
  }, []);

  const handlePointerLeave = useCallback(() => {
    if (rigRef.current) {
      rigRef.current.style.transform = 'rotateX(-6deg) rotateY(-18deg)';
    }
    if (headRef.current) {
      headRef.current.style.transform = 'rotateX(-2deg) rotateY(-6deg)';
    }
  }, []);

  return (
    <div
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={
        className ||
        'relative w-20 sm:w-24 h-28 sm:h-32 bg-stone-950 rounded-lg border-2 border-stone-800 shadow-inner overflow-hidden flex items-center justify-center cursor-grab active:cursor-grabbing select-none flex-shrink-0'
      }
      style={{ perspective: '260px' }}
      title="Boneco 3D do Jogador (interativo)"
    >
      {/* Subtle paperdoll corner accent lines */}
      <div className="absolute top-1 left-1 w-2 h-2 border-t border-l border-stone-700 pointer-events-none" />
      <div className="absolute top-1 right-1 w-2 h-2 border-t border-r border-stone-700 pointer-events-none" />
      <div className="absolute bottom-1 left-1 w-2 h-2 border-b border-l border-stone-700 pointer-events-none" />
      <div className="absolute bottom-1 right-1 w-2 h-2 border-b border-r border-stone-700 pointer-events-none" />

      {/* Hardware-accelerated 3D Voxel Rig */}
      <div
        ref={rigRef}
        className="relative flex flex-col items-center pointer-events-none transition-transform duration-75 ease-out"
        style={{
          transformStyle: 'preserve-3d',
          transform: 'rotateX(-6deg) rotateY(-18deg)',
          marginTop: '-6px',
        }}
      >
        {/* Head (18x18) */}
        <div
          ref={headRef}
          className="relative w-[18px] h-[18px] transition-transform duration-75 ease-out"
          style={{ transformStyle: 'preserve-3d', transform: 'rotateX(-2deg) rotateY(-6deg)' }}
        >
          {/* Front Face */}
          <div
            className="absolute inset-0 bg-[#fcd5b4] border border-[#cfa582]/60 overflow-hidden"
            style={{ transform: 'translateZ(9px)' }}
          >
            {/* Hairline */}
            <div className="w-full h-[5px] bg-[#4a3020]" />
            {/* Eyes */}
            <div className="flex justify-between px-[2px] mt-[3px]">
              <div className="flex">
                <div className="w-[2px] h-[2px] bg-white" />
                <div className="w-[2px] h-[2px] bg-[#3b3285]" />
              </div>
              <div className="flex">
                <div className="w-[2px] h-[2px] bg-[#3b3285]" />
                <div className="w-[2px] h-[2px] bg-white" />
              </div>
            </div>
            {/* Nose / Mouth */}
            <div className="w-[6px] h-[2px] bg-[#b57c5e] mx-auto mt-[2px]" />
          </div>
          {/* Right Side Depth */}
          <div
            className="absolute inset-y-0 right-0 w-[18px] bg-[#dfb492]"
            style={{ transform: 'rotateY(90deg) translateZ(9px)' }}
          >
            <div className="w-full h-[5px] bg-[#3c2618]" />
          </div>
          {/* Left Side Depth */}
          <div
            className="absolute inset-y-0 left-0 w-[18px] bg-[#e6bc9a]"
            style={{ transform: 'rotateY(-90deg) translateZ(9px)' }}
          >
            <div className="w-full h-[5px] bg-[#3c2618]" />
          </div>
          {/* Top Hair */}
          <div
            className="absolute inset-x-0 top-0 h-[18px] bg-[#543825]"
            style={{ transform: 'rotateX(90deg) translateZ(9px)' }}
          />
        </div>

        {/* Torso + Arms Row */}
        <div className="relative flex items-start" style={{ transformStyle: 'preserve-3d' }}>
          {/* Left Arm */}
          <div
            className="relative w-[8px] h-[24px]"
            style={{ transformStyle: 'preserve-3d', transform: 'rotateZ(3deg)' }}
          >
            <div
              className="absolute inset-0 bg-[#fcd5b4] border border-[#cfa582]/50 overflow-hidden"
              style={{ transform: 'translateZ(4px)' }}
            >
              <div className="w-full h-[8px] bg-[#0097e6]" />
            </div>
            <div
              className="absolute inset-y-0 left-0 w-[8px] bg-[#dfb492]"
              style={{ transform: 'rotateY(-90deg) translateZ(4px)' }}
            >
              <div className="w-full h-[8px] bg-[#007bbd]" />
            </div>
          </div>

          {/* Torso (Cyan Steve Tunic) */}
          <div className="relative w-[18px] h-[24px]" style={{ transformStyle: 'preserve-3d' }}>
            <div
              className="absolute inset-0 bg-[#00a8ff] border border-[#0086cc]/60"
              style={{ transform: 'translateZ(5px)' }}
            >
              <div className="w-[6px] h-[4px] bg-[#fcd5b4] mx-auto" />
            </div>
            <div
              className="absolute inset-y-0 right-0 w-[10px] bg-[#0086cc]"
              style={{ transform: 'rotateY(90deg) translateZ(5px)' }}
            />
            <div
              className="absolute inset-y-0 left-0 w-[10px] bg-[#0097e6]"
              style={{ transform: 'rotateY(-90deg) translateZ(5px)' }}
            />
          </div>

          {/* Right Arm */}
          <div
            className="relative w-[8px] h-[24px]"
            style={{ transformStyle: 'preserve-3d', transform: 'rotateZ(-3deg)' }}
          >
            <div
              className="absolute inset-0 bg-[#f3c8a6] border border-[#cfa582]/50 overflow-hidden"
              style={{ transform: 'translateZ(4px)' }}
            >
              <div className="w-full h-[8px] bg-[#0097e6]" />
            </div>
            <div
              className="absolute inset-y-0 right-0 w-[8px] bg-[#d4a684]"
              style={{ transform: 'rotateY(90deg) translateZ(4px)' }}
            >
              <div className="w-full h-[8px] bg-[#007bbd]" />
            </div>
          </div>
        </div>

        {/* Legs Row (Dark Blue Jeans) */}
        <div className="relative flex" style={{ transformStyle: 'preserve-3d' }}>
          {/* Left Leg */}
          <div className="relative w-[9px] h-[24px]" style={{ transformStyle: 'preserve-3d' }}>
            <div
              className="absolute inset-0 bg-[#2c2c77] border border-[#1f1f5c] flex flex-col justify-end"
              style={{ transform: 'translateZ(4px)' }}
            >
              <div className="w-full h-[4px] bg-[#52525b]" />
            </div>
            <div
              className="absolute inset-y-0 left-0 w-[8px] bg-[#222260]"
              style={{ transform: 'rotateY(-90deg) translateZ(4px)' }}
            />
          </div>

          {/* Right Leg */}
          <div className="relative w-[9px] h-[24px]" style={{ transformStyle: 'preserve-3d' }}>
            <div
              className="absolute inset-0 bg-[#252568] border border-[#1a1a50] flex flex-col justify-end"
              style={{ transform: 'translateZ(4px)' }}
            >
              <div className="w-full h-[4px] bg-[#46464f]" />
            </div>
            <div
              className="absolute inset-y-0 right-0 w-[8px] bg-[#1d1d54]"
              style={{ transform: 'rotateY(90deg) translateZ(4px)' }}
            />
          </div>
        </div>
      </div>

      {/* Label indicator */}
      <div className="absolute bottom-1 left-1/2 -translate-x-1/2 text-[9px] font-mono uppercase tracking-wider text-stone-400/80 bg-stone-900/95 px-1.5 py-0.5 rounded border border-stone-700/50 pointer-events-none whitespace-nowrap">
        Player 3D
      </div>
    </div>
  );
});
