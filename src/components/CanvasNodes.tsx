import React, { useState, useEffect } from 'react';
import { Handle, Position, NodeProps } from '@xyflow/react';
import {
  Server,
  Database,
  User,
  GitBranch,
  CreditCard,
  ShieldCheck,
  Bell,
  Truck,
  Zap,
  Layers,
  StickyNote,
  Box,
  ShoppingCart,
  Tag,
  RefreshCw,
} from 'lucide-react';
import { FlowNodeData, NodeColor } from '../types/canvas';

interface ColorPalette {
  bgDark: string;
  bgLight: string;
  borderDark: string;
  borderLight: string;
  accent: string;
  badgeDark: string;
  badgeLight: string;
  textDark: string;
  textLight: string;
  hex: string;
}

export const COLOR_PALETTES: Record<NodeColor, ColorPalette> = {
  violet: {
    bgDark: 'bg-[#1e1b2e]',
    bgLight: 'bg-violet-50',
    borderDark: 'border-violet-400/80',
    borderLight: 'border-violet-500',
    accent: 'text-violet-400',
    badgeDark: 'bg-violet-500/20 text-violet-200 border-violet-400/30',
    badgeLight: 'bg-violet-100 text-violet-800 border-violet-300',
    textDark: 'text-violet-50',
    textLight: 'text-violet-950',
    hex: '#8b5cf6',
  },
  blue: {
    bgDark: 'bg-[#152232]',
    bgLight: 'bg-sky-50',
    borderDark: 'border-sky-400/80',
    borderLight: 'border-sky-500',
    accent: 'text-sky-400',
    badgeDark: 'bg-sky-500/20 text-sky-200 border-sky-400/30',
    badgeLight: 'bg-sky-100 text-sky-800 border-sky-300',
    textDark: 'text-sky-50',
    textLight: 'text-sky-950',
    hex: '#0d99ff',
  },
  emerald: {
    bgDark: 'bg-[#132822]',
    bgLight: 'bg-emerald-50',
    borderDark: 'border-emerald-400/80',
    borderLight: 'border-emerald-500',
    accent: 'text-emerald-400',
    badgeDark: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/30',
    badgeLight: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    textDark: 'text-emerald-50',
    textLight: 'text-emerald-950',
    hex: '#10b981',
  },
  amber: {
    bgDark: 'bg-[#292014]',
    bgLight: 'bg-amber-50',
    borderDark: 'border-amber-400/80',
    borderLight: 'border-amber-500',
    accent: 'text-amber-400',
    badgeDark: 'bg-amber-500/20 text-amber-200 border-amber-400/30',
    badgeLight: 'bg-amber-100 text-amber-900 border-amber-300',
    textDark: 'text-amber-50',
    textLight: 'text-amber-950',
    hex: '#f59e0b',
  },
  rose: {
    bgDark: 'bg-[#2b161f]',
    bgLight: 'bg-rose-50',
    borderDark: 'border-rose-400/80',
    borderLight: 'border-rose-500',
    accent: 'text-rose-400',
    badgeDark: 'bg-rose-500/20 text-rose-200 border-rose-400/30',
    badgeLight: 'bg-rose-100 text-rose-900 border-rose-300',
    textDark: 'text-rose-50',
    textLight: 'text-rose-950',
    hex: '#f43f5e',
  },
  cyan: {
    bgDark: 'bg-[#13262e]',
    bgLight: 'bg-cyan-50',
    borderDark: 'border-cyan-400/80',
    borderLight: 'border-cyan-500',
    accent: 'text-cyan-400',
    badgeDark: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/30',
    badgeLight: 'bg-cyan-100 text-cyan-900 border-cyan-300',
    textDark: 'text-cyan-50',
    textLight: 'text-cyan-950',
    hex: '#06b6d4',
  },
  slate: {
    bgDark: 'bg-[#1c1f26]',
    bgLight: 'bg-white',
    borderDark: 'border-slate-500/80',
    borderLight: 'border-slate-400',
    accent: 'text-slate-400',
    badgeDark: 'bg-slate-700/50 text-slate-200 border-slate-500/30',
    badgeLight: 'bg-slate-100 text-slate-800 border-slate-300',
    textDark: 'text-slate-100',
    textLight: 'text-slate-900',
    hex: '#64748b',
  },
};

function getSemanticIcon(label: string, shape: string) {
  const lower = label.toLowerCase();
  if (
    shape === 'database' ||
    lower.includes('redis') ||
    lower.includes('db') ||
    lower.includes('postgres') ||
    lower.includes('cache') ||
    lower.includes('mongo') ||
    lower.includes('storage') ||
    lower.includes('sql')
  ) {
    return Database;
  }
  if (
    shape === 'decision' ||
    lower.includes('check') ||
    lower.includes('valid') ||
    lower.includes('?') ||
    lower.includes('otp')
  ) {
    return GitBranch;
  }
  if (
    shape === 'actor' ||
    lower.includes('user') ||
    lower.includes('client') ||
    lower.includes('customer')
  ) {
    return User;
  }
  if (shape === 'sticky') return StickyNote;
  if (shape === 'group') return Layers;
  if (
    lower.includes('pay') ||
    lower.includes('stripe') ||
    lower.includes('razorpay') ||
    lower.includes('refund') ||
    lower.includes('billing')
  ) {
    return CreditCard;
  }
  if (
    lower.includes('auth') ||
    lower.includes('jwt') ||
    lower.includes('token') ||
    lower.includes('login') ||
    lower.includes('signup')
  ) {
    return ShieldCheck;
  }
  if (lower.includes('notif') || lower.includes('email') || lower.includes('sms')) {
    return Bell;
  }
  if (lower.includes('deliver') || lower.includes('ship')) {
    return Truck;
  }
  if (lower.includes('order') || lower.includes('cart') || lower.includes('checkout')) {
    return ShoppingCart;
  }
  if (lower.includes('coupon') || lower.includes('discount')) {
    return Tag;
  }
  if (lower.includes('retry') || lower.includes('queue') || lower.includes('kafka')) {
    return RefreshCw;
  }
  if (lower.includes('api') || lower.includes('gateway')) {
    return Zap;
  }
  return Server;
}

export const CustomFlowNode: React.FC<NodeProps> = ({ id, data, selected }) => {
  const nodeData = data as unknown as FlowNodeData;
  const {
    label,
    shape = 'process',
    color = 'violet',
    styleMode = 'figma',
    themeMode = 'dark',
    isHovered = false,
    groupWidth = 440,
    groupHeight = 250,
    onLabelChange,
  } = nodeData;

  const [isEditing, setIsEditing] = useState(false);
  const [draftLabel, setDraftLabel] = useState(label);

  useEffect(() => {
    setDraftLabel(label);
  }, [label]);

  const palette = COLOR_PALETTES[color] || COLOR_PALETTES.violet;
  const isDark = themeMode === 'dark';
  const isSketch = styleMode === 'excalidraw';
  const IconComp = getSemanticIcon(label, shape);

  const commitEdit = () => {
    setIsEditing(false);
    if (draftLabel.trim() && onLabelChange) {
      onLabelChange(id, draftLabel.trim());
    } else {
      setDraftLabel(label);
    }
  };

  // Minimal Figma selection corners
  const renderSelectionCorners = () => {
    if (!selected) return null;
    return (
      <>
        <span className="pointer-events-none absolute -top-1.5 -left-1.5 h-2.5 w-2.5 border-2 border-[#0d99ff] bg-white z-30" />
        <span className="pointer-events-none absolute -top-1.5 -right-1.5 h-2.5 w-2.5 border-2 border-[#0d99ff] bg-white z-30" />
        <span className="pointer-events-none absolute -bottom-1.5 -left-1.5 h-2.5 w-2.5 border-2 border-[#0d99ff] bg-white z-30" />
        <span className="pointer-events-none absolute -bottom-1.5 -right-1.5 h-2.5 w-2.5 border-2 border-[#0d99ff] bg-white z-30" />
      </>
    );
  };

  const renderHandles = () => (
    <>
      <Handle type="target" position={Position.Left} className="!opacity-60 hover:!opacity-100" />
      <Handle type="source" position={Position.Right} className="!opacity-60 hover:!opacity-100" />
      <Handle type="target" id="top-target" position={Position.Top} className="!opacity-30 hover:!opacity-100" />
      <Handle type="source" id="bottom-source" position={Position.Bottom} className="!opacity-30 hover:!opacity-100" />
    </>
  );

  const renderLabelContent = () => {
    if (isEditing) {
      return (
        <input
          autoFocus
          value={draftLabel}
          onChange={(e) => setDraftLabel(e.target.value)}
          onBlur={commitEdit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitEdit();
            if (e.key === 'Escape') {
              setDraftLabel(label);
              setIsEditing(false);
            }
          }}
          className="w-full rounded bg-black/30 px-1.5 py-0.5 text-center text-sm font-medium text-white outline-none ring-2 ring-[#0d99ff]"
        />
      );
    }
    return (
      <div
        className={`font-medium leading-snug tracking-tight ${
          isSketch ? 'text-[15px]' : 'text-[13.5px]'
        } ${isDark ? palette.textDark : palette.textLight}`}
      >
        {label}
      </div>
    );
  };

  // 1. GROUP FRAME
  if (shape === 'group') {
    return (
      <div
        onDoubleClick={() => setIsEditing(true)}
        style={{ width: groupWidth, height: groupHeight }}
        className={`relative transition-all ${
          isSketch ? 'excalidraw-sketch-box excalidraw-hachure' : 'rounded-2xl'
        } border-2 border-dashed ${
          isDark ? palette.borderDark : palette.borderLight
        } ${
          isDark ? 'bg-violet-950/10' : 'bg-violet-100/20'
        } ${selected ? 'ring-2 ring-[#0d99ff]' : ''}`}
      >
        <div
          className={`absolute -top-6 left-2 flex items-center gap-1.5 rounded-t-md border border-b-0 px-2 py-0.5 text-[11px] font-medium ${
            isDark
              ? `${palette.bgDark} ${palette.borderDark} ${palette.textDark}`
              : `${palette.bgLight} ${palette.borderLight} ${palette.textLight}`
          }`}
        >
          <Box className="h-3 w-3 opacity-75" />
          <span>{label}</span>
        </div>
        {renderSelectionCorners()}
      </div>
    );
  }

  // 2. STICKY NOTE
  if (shape === 'sticky') {
    return (
      <div
        onDoubleClick={() => setIsEditing(true)}
        className={`relative w-[185px] min-h-[115px] p-3.5 flex flex-col justify-center ${
          isSketch ? 'excalidraw-sketch-box' : 'rounded-lg shadow-md'
        } border ${
          isDark
            ? 'bg-amber-300 text-amber-950 border-amber-400'
            : 'bg-amber-200 text-amber-950 border-amber-400'
        } ${selected ? 'ring-2 ring-[#0d99ff]' : ''}`}
        style={{ fontFamily: 'var(--font-sketch)' }}
      >
        {renderSelectionCorners()}
        <div className="text-[15px] font-bold leading-snug text-center">
          {isEditing ? (
            <input
              autoFocus
              value={draftLabel}
              onChange={(e) => setDraftLabel(e.target.value)}
              onBlur={commitEdit}
              onKeyDown={(e) => e.key === 'Enter' && commitEdit()}
              className="w-full bg-white/50 px-1 rounded text-amber-950 outline-none"
            />
          ) : (
            label
          )}
        </div>
        {renderHandles()}
      </div>
    );
  }

  // 3. DECISION DIAMOND
  if (shape === 'decision') {
    return (
      <div
        onDoubleClick={() => setIsEditing(true)}
        className="relative flex h-[108px] w-[158px] items-center justify-center"
      >
        {renderSelectionCorners()}
        <svg
          viewBox="0 0 158 108"
          className="absolute inset-0 h-full w-full drop-shadow-sm overflow-visible"
        >
          <polygon
            points="79,4 154,54 79,104 4,54"
            fill={isDark ? '#1e1b2e' : '#fffbeb'}
            stroke={selected ? '#0d99ff' : palette.hex}
            strokeWidth={selected ? '2.8' : '2'}
            strokeDasharray={isSketch ? '6 2' : undefined}
            strokeLinejoin="round"
          />
        </svg>
        <div className="relative z-10 flex max-w-[110px] flex-col items-center text-center px-2">
          {renderLabelContent()}
        </div>
        {renderHandles()}
      </div>
    );
  }

  // 4. DATABASE CYLINDER
  if (shape === 'database') {
    return (
      <div
        onDoubleClick={() => setIsEditing(true)}
        className={`relative w-[180px] min-h-[76px] pt-5 pb-3 px-3.5 transition-all ${
          isSketch ? 'excalidraw-sketch-box excalidraw-hachure' : 'rounded-b-xl rounded-t-lg shadow-md'
        } border-2 ${
          isDark ? `${palette.bgDark} ${palette.borderDark}` : `${palette.bgLight} ${palette.borderLight}`
        } ${selected ? 'ring-2 ring-[#0d99ff]' : isHovered ? 'border-[#0d99ff]' : ''}`}
      >
        {renderSelectionCorners()}
        <div
          className={`-mt-5 -mx-3.5 mb-2 h-4 rounded-[100%] border-b-2 flex items-center justify-center ${
            isDark ? `${palette.borderDark} bg-white/5` : `${palette.borderLight} bg-black/5`
          }`}
        />
        <div className="flex items-center gap-2.5">
          <Database className={`h-4 w-4 shrink-0 ${palette.accent}`} />
          <div className="min-w-0 flex-1">{renderLabelContent()}</div>
        </div>
        {renderHandles()}
      </div>
    );
  }

  // 5. ACTOR PILL
  if (shape === 'actor') {
    return (
      <div
        onDoubleClick={() => setIsEditing(true)}
        className={`relative w-[180px] min-h-[62px] px-4 py-2.5 flex items-center gap-2.5 transition-all ${
          isSketch ? 'excalidraw-sketch-box excalidraw-hachure' : 'rounded-full shadow-md'
        } border-2 ${
          isDark ? `${palette.bgDark} ${palette.borderDark}` : `${palette.bgLight} ${palette.borderLight}`
        } ${selected ? 'ring-2 ring-[#0d99ff]' : isHovered ? 'border-[#0d99ff]' : ''}`}
      >
        {renderSelectionCorners()}
        <IconComp className={`h-4 w-4 shrink-0 ${palette.accent}`} />
        <div className="min-w-0 flex-1">{renderLabelContent()}</div>
        {renderHandles()}
      </div>
    );
  }

  // 6. DEFAULT PROCESS BOX
  return (
    <div
      onDoubleClick={() => setIsEditing(true)}
      className={`relative w-[190px] min-h-[64px] px-3.5 py-2.5 flex items-center gap-2.5 transition-all ${
        isSketch
          ? 'excalidraw-sketch-box excalidraw-hachure'
          : 'figma-vector-box rounded-xl shadow-md'
      } border-2 ${
        isDark ? `${palette.bgDark} ${palette.borderDark}` : `${palette.bgLight} ${palette.borderLight}`
      } ${selected ? 'ring-2 ring-[#0d99ff]' : isHovered ? 'border-[#0d99ff]' : ''}`}
    >
      {renderSelectionCorners()}
      <IconComp className={`h-4 w-4 shrink-0 ${palette.accent}`} />
      <div className="min-w-0 flex-1">{renderLabelContent()}</div>
      {renderHandles()}
    </div>
  );
};
