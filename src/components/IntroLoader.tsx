import React, { useEffect, useState } from 'react';

interface IntroLoaderProps {
  onComplete: () => void;
}

export const IntroLoader: React.FC<IntroLoaderProps> = ({ onComplete }) => {
  const [phase, setPhase] = useState<'init' | 'draw' | 'exit'>('init');

  useEffect(() => {
    const t1 = setTimeout(() => setPhase('draw'), 450);
    const t2 = setTimeout(() => setPhase('exit'), 1900);
    const t3 = setTimeout(() => onComplete(), 2350);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [onComplete]);

  return (
    <div
      onClick={onComplete}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0e0e10] text-zinc-100 transition-opacity duration-400 cursor-pointer ${
        phase === 'exit' ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Subtle Architectural Dot Grid */}
      <div
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage: 'radial-gradient(rgba(255,255,255,0.2) 1px, transparent 1px)',
          backgroundSize: '24px 24px',
        }}
      />

      <div className="relative flex flex-col items-center">
        {/* Clean Monochrome CAD / Flowchart Blueprint SVG */}
        <div className="relative flex h-40 w-[390px] max-w-[90vw] items-center justify-center">
          <svg viewBox="0 0 400 150" className="h-full w-full overflow-visible" fill="none">
            {/* Connector Lines */}
            <path
              d="M 88 75 L 158 75"
              stroke="#71717a"
              strokeWidth="1.5"
              className="loader-edge-draw"
            />
            <path
              d="M 226 57 L 265 57 L 265 36 L 298 36"
              stroke="#71717a"
              strokeWidth="1.5"
              className="loader-edge-draw-delayed"
            />
            <path
              d="M 226 93 L 265 93 L 265 114 L 298 114"
              stroke="#52525b"
              strokeWidth="1.5"
              strokeDasharray="4 3"
              className="loader-edge-draw-delayed"
            />

            {/* Terminal Start Node */}
            <rect
              x="16"
              y="55"
              width="72"
              height="40"
              rx="20"
              fill="#18181b"
              stroke="#52525b"
              strokeWidth="1.5"
            />
            <rect x="34" y="73" width="36" height="4" rx="2" fill="#a1a1aa" />

            {/* Center Decision Diamond */}
            <g
              className={`transition-all duration-500 ${
                phase === 'init' ? 'opacity-0 scale-90' : 'opacity-100 scale-100'
              }`}
              style={{ transformOrigin: '192px 75px' }}
            >
              <polygon
                points="192,42 226,75 192,108 158,75"
                fill="#18181b"
                stroke="#a1a1aa"
                strokeWidth="1.5"
              />
              <rect x="176" y="73" width="32" height="4" rx="2" fill="#d4d4d8" />
            </g>

            {/* Top-Right Selected Node with Precision CAD Handles */}
            <g
              className={`transition-all duration-500 delay-100 ${
                phase === 'init' ? 'opacity-0 translate-x-2' : 'opacity-100 translate-x-0'
              }`}
            >
              <rect
                x="298"
                y="16"
                width="86"
                height="40"
                rx="6"
                fill="#18181b"
                stroke="#3b82f6"
                strokeWidth="1.5"
              />
              <rect x="314" y="34" width="54" height="4" rx="2" fill="#e4e4e7" />
              {/* CAD Corner Handles */}
              <rect x="295.5" y="13.5" width="5" height="5" fill="#fff" stroke="#3b82f6" strokeWidth="1.2" />
              <rect x="381.5" y="13.5" width="5" height="5" fill="#fff" stroke="#3b82f6" strokeWidth="1.2" />
              <rect x="295.5" y="53.5" width="5" height="5" fill="#fff" stroke="#3b82f6" strokeWidth="1.2" />
              <rect x="381.5" y="53.5" width="5" height="5" fill="#fff" stroke="#3b82f6" strokeWidth="1.2" />
            </g>

            {/* Bottom-Right Secondary Node */}
            <g
              className={`transition-all duration-500 delay-150 ${
                phase === 'init' ? 'opacity-0 translate-x-2' : 'opacity-100 translate-x-0'
              }`}
            >
              <rect
                x="298"
                y="94"
                width="86"
                height="40"
                rx="6"
                fill="#18181b"
                stroke="#52525b"
                strokeWidth="1.5"
              />
              <rect x="318" y="112" width="46" height="4" rx="2" fill="#71717a" />
            </g>
          </svg>
        </div>

        {/* Clean Minimal Wordmark */}
        <div className="mt-2 flex flex-col items-center">
          <span className="text-lg font-semibold tracking-tight text-zinc-100">
            FlowVoice
          </span>
          <span className="mt-1 font-mono text-[11px] text-zinc-500">
            Workspace initializing
          </span>

          {/* Crisp 1px Progress Line */}
          <div className="mt-4 h-[2px] w-40 overflow-hidden bg-zinc-800">
            <div className="loader-progress-bar h-full bg-zinc-200" />
          </div>
        </div>
      </div>
    </div>
  );
};
