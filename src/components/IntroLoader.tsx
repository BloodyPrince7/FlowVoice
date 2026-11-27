import React, { useEffect, useState } from 'react';
import { Workflow, Mic } from 'lucide-react';

interface IntroLoaderProps {
  onComplete: () => void;
}

export const IntroLoader: React.FC<IntroLoaderProps> = ({ onComplete }) => {
  const [phase, setPhase] = useState<'voice' | 'morph' | 'exit'>('voice');

  useEffect(() => {
    const t1 = setTimeout(() => setPhase('morph'), 650);
    const t2 = setTimeout(() => setPhase('exit'), 2150);
    const t3 = setTimeout(() => onComplete(), 2650);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [onComplete]);

  return (
    <div
      onClick={onComplete}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0d0d12] text-white transition-all duration-500 cursor-pointer ${
        phase === 'exit'
          ? 'opacity-0 scale-105 pointer-events-none'
          : 'opacity-100 scale-100'
      }`}
    >
      {/* Subtle Dot Grid & Ambient Radial Glow */}
      <div
        className="pointer-events-none absolute inset-0 opacity-25"
        style={{
          backgroundImage: 'radial-gradient(rgba(255,255,255,0.22) 1px, transparent 1px)',
          backgroundSize: '24px 24px',
        }}
      />
      <div className="pointer-events-none absolute h-[420px] w-[420px] rounded-full bg-violet-600/20 blur-[120px]" />
      <div className="pointer-events-none absolute h-[280px] w-[280px] translate-x-24 -translate-y-12 rounded-full bg-sky-500/15 blur-[100px]" />

      {/* Center Stage: Voice Waveform -> Live Flowchart SVG Morph */}
      <div className="relative flex flex-col items-center">
        {/* Animated SVG Canvas Graphic */}
        <div className="relative flex h-44 w-[420px] max-w-[90vw] items-center justify-center">
          <svg
            viewBox="0 0 420 160"
            className="h-full w-full overflow-visible"
            fill="none"
          >
            <defs>
              <linearGradient id="edgeGrad1" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#10b981" />
                <stop offset="50%" stopColor="#8b5cf6" />
                <stop offset="100%" stopColor="#0d99ff" />
              </linearGradient>
              <linearGradient id="edgeGrad2" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#f59e0b" />
                <stop offset="100%" stopColor="#ec4899" />
              </linearGradient>
              <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="4" result="blur" />
                <feComposite in="SourceGraphic" in2="blur" operator="over" />
              </filter>
            </defs>

            {/* Animated Flowchart Edges */}
            <path
              d="M 88 80 L 166 80"
              stroke="url(#edgeGrad1)"
              strokeWidth="2.5"
              strokeLinecap="round"
              className="loader-edge-draw"
            />
            <path
              d="M 234 62 C 265 62, 275 38, 312 38"
              stroke="url(#edgeGrad1)"
              strokeWidth="2.5"
              strokeLinecap="round"
              className="loader-edge-draw-delayed"
            />
            <path
              d="M 234 98 C 265 98, 275 122, 312 122"
              stroke="url(#edgeGrad2)"
              strokeWidth="2.5"
              strokeDasharray="5 4"
              strokeLinecap="round"
              className="loader-edge-draw-delayed"
            />

            {/* Node 1: Voice / Start Pill */}
            <g className="loader-node-pop" style={{ animationDelay: '0.05s' }}>
              <rect
                x="16"
                y="56"
                width="72"
                height="48"
                rx="24"
                fill="#132822"
                stroke="#10b981"
                strokeWidth="2"
              />
              {/* Mini Audio Bars inside Node 1 */}
              <line
                x1="40"
                y1="72"
                x2="40"
                y2="88"
                stroke="#34d399"
                strokeWidth="2.5"
                strokeLinecap="round"
                className="loader-wave-bar"
                style={{ animationDelay: '0s' }}
              />
              <line
                x1="48"
                y1="66"
                x2="48"
                y2="94"
                stroke="#34d399"
                strokeWidth="2.5"
                strokeLinecap="round"
                className="loader-wave-bar"
                style={{ animationDelay: '0.15s' }}
              />
              <line
                x1="56"
                y1="70"
                x2="56"
                y2="90"
                stroke="#34d399"
                strokeWidth="2.5"
                strokeLinecap="round"
                className="loader-wave-bar"
                style={{ animationDelay: '0.3s' }}
              />
              <line
                x1="64"
                y1="74"
                x2="64"
                y2="86"
                stroke="#34d399"
                strokeWidth="2.5"
                strokeLinecap="round"
                className="loader-wave-bar"
                style={{ animationDelay: '0.45s' }}
              />
            </g>

            {/* Node 2: Center Decision Diamond */}
            <g
              className={`transition-all duration-500 ${
                phase === 'voice' ? 'opacity-0 scale-75' : 'opacity-100 scale-100'
              }`}
              style={{ transformOrigin: '200px 80px' }}
            >
              <polygon
                points="200,42 238,80 200,118 162,80"
                fill="#292014"
                stroke="#f59e0b"
                strokeWidth="2.2"
                filter="url(#glow)"
              />
              <circle cx="200" cy="80" r="6" fill="#fbbf24" />
            </g>

            {/* Node 3: Top-Right Process Card with Figma Selection Corners */}
            <g
              className={`transition-all duration-500 delay-150 ${
                phase === 'voice'
                  ? 'opacity-0 translate-x-3'
                  : 'opacity-100 translate-x-0'
              }`}
            >
              <rect
                x="312"
                y="16"
                width="92"
                height="44"
                rx="10"
                fill="#152232"
                stroke="#0d99ff"
                strokeWidth="2"
              />
              <rect x="324" y="31" width="46" height="5" rx="2.5" fill="#38bdf8" />
              <rect
                x="324"
                y="41"
                width="64"
                height="4"
                rx="2"
                fill="#0284c7"
                opacity="0.6"
              />
              {/* Figma Corner Handles */}
              <rect x="309" y="13" width="6" height="6" fill="#fff" stroke="#0d99ff" strokeWidth="1.5" />
              <rect x="401" y="13" width="6" height="6" fill="#fff" stroke="#0d99ff" strokeWidth="1.5" />
              <rect x="309" y="57" width="6" height="6" fill="#fff" stroke="#0d99ff" strokeWidth="1.5" />
              <rect x="401" y="57" width="6" height="6" fill="#fff" stroke="#0d99ff" strokeWidth="1.5" />
            </g>

            {/* Node 4: Bottom-Right Database Node */}
            <g
              className={`transition-all duration-500 delay-200 ${
                phase === 'voice'
                  ? 'opacity-0 translate-x-3'
                  : 'opacity-100 translate-x-0'
              }`}
            >
              <rect
                x="312"
                y="100"
                width="92"
                height="44"
                rx="10"
                fill="#1e1b2e"
                stroke="#8b5cf6"
                strokeWidth="2"
              />
              <rect x="324" y="115" width="52" height="5" rx="2.5" fill="#a78bfa" />
              <rect
                x="324"
                y="125"
                width="36"
                height="4"
                rx="2"
                fill="#7c3aed"
                opacity="0.6"
              />
            </g>
          </svg>
        </div>

        {/* Brand Title & Status */}
        <div className="mt-2 flex flex-col items-center">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-sky-500 shadow-lg shadow-violet-500/30">
              <Workflow className="h-5 w-5 text-white" />
            </div>
            <span className="text-2xl font-bold tracking-tight bg-gradient-to-r from-white via-slate-100 to-violet-300 bg-clip-text text-transparent">
              FlowVoice
            </span>
          </div>

          <div className="mt-2.5 flex items-center gap-2 text-xs font-medium text-slate-400">
            <Mic className="h-3.5 w-3.5 text-violet-400 animate-pulse" />
            <span>
              {phase === 'voice'
                ? 'Initializing Spatial Voice Engine...'
                : 'Synthesizing Interactive Flowchart Canvas...'}
            </span>
          </div>

          {/* Sleek Progress Bar */}
          <div className="mt-4 h-1 w-48 overflow-hidden rounded-full bg-white/10">
            <div className="loader-progress-bar h-full rounded-full bg-gradient-to-r from-emerald-400 via-violet-500 to-sky-400" />
          </div>
        </div>
      </div>
    </div>
  );
};
