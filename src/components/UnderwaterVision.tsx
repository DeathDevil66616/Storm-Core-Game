import React from 'react';
import { usePlayerStore } from '../store/playerStore';
import { getBedrockZeroInternalY } from '../world/procedural';

export const UnderwaterVision: React.FC = () => {
  const isUnderwater = usePlayerStore((state) => state.isUnderwater);
  if (!isUnderwater) return null;
  return <UnderwaterVisionOverlay />;
};

const UnderwaterVisionOverlay: React.FC = () => {
  const isSubmergedInBlood = usePlayerStore(
    (state) => state.playerPosition.y < getBedrockZeroInternalY()
  );

  if (isSubmergedInBlood) {
    return (
      <div
        id="underwater-vision-overlay"
        className="pointer-events-none fixed inset-0 z-40 overflow-hidden transition-opacity duration-300 select-none"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(138, 12, 18, 0.86) 0%, rgba(88, 6, 10, 0.93) 55%, rgba(36, 2, 4, 0.98) 100%)',
          backdropFilter: 'blur(1.5px)',
          WebkitBackdropFilter: 'blur(1.5px)',
        }}
      >
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            boxShadow: 'inset 0 0 130px 45px rgba(22, 1, 3, 0.94)',
          }}
        />
      </div>
    );
  }

  return (
    <div
      id="underwater-vision-overlay"
      className="pointer-events-none fixed inset-0 z-40 overflow-hidden transition-opacity duration-300 select-none"
      style={{
        background:
          'radial-gradient(ellipse at center, rgba(14, 165, 233, 0.38) 0%, rgba(2, 132, 199, 0.55) 55%, rgba(3, 105, 161, 0.82) 100%)',
        backdropFilter: 'blur(1px)',
        WebkitBackdropFilter: 'blur(1px)',
      }}
    >
      {/* Dynamic Water Caustics Shimmer */}
      <div
        className="absolute inset-0 opacity-40 mix-blend-overlay animate-pulse"
        style={{
          backgroundImage:
            'radial-gradient(circle at 50% 50%, rgba(255, 255, 255, 0.25) 10%, transparent 60%), radial-gradient(circle at 20% 30%, rgba(56, 189, 248, 0.3) 15%, transparent 50%), radial-gradient(circle at 80% 70%, rgba(14, 165, 233, 0.35) 15%, transparent 50%)',
          backgroundSize: '120% 120%',
        }}
      />

      {/* Underwater Vignette */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          boxShadow: 'inset 0 0 100px 30px rgba(2, 44, 80, 0.75)',
        }}
      />

      {/* Floating Micro-bubbles */}
      <div className="absolute inset-0 overflow-hidden opacity-60">
        <div
          className="absolute rounded-full border border-sky-200/50 bg-sky-100/20"
          style={{
            width: '10px',
            height: '10px',
            left: '25%',
            bottom: '-20px',
            animation: 'floatUp 4.2s infinite linear',
          }}
        />
        <div
          className="absolute rounded-full border border-sky-200/50 bg-sky-100/20"
          style={{
            width: '16px',
            height: '16px',
            left: '45%',
            bottom: '-20px',
            animation: 'floatUp 5.8s infinite linear 1.2s',
          }}
        />
        <div
          className="absolute rounded-full border border-sky-200/50 bg-sky-100/20"
          style={{
            width: '8px',
            height: '8px',
            left: '70%',
            bottom: '-20px',
            animation: 'floatUp 3.6s infinite linear 0.5s',
          }}
        />
        <div
          className="absolute rounded-full border border-sky-200/50 bg-sky-100/20"
          style={{
            width: '12px',
            height: '12px',
            left: '82%',
            bottom: '-20px',
            animation: 'floatUp 5.0s infinite linear 2.0s',
          }}
        />
      </div>

      <style>{`
        @keyframes floatUp {
          0% {
            transform: translateY(0) translateX(0);
            opacity: 0;
          }
          15% {
            opacity: 0.8;
          }
          85% {
            opacity: 0.8;
          }
          100% {
            transform: translateY(-105vh) translateX(18px);
            opacity: 0;
          }
        }
      `}</style>
    </div>
  );
};
