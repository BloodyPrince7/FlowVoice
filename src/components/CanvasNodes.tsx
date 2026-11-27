import React, { useState, useEffect } from 'react';
import { Handle, Position, NodeProps } from '@xyflow/react';
import { FlowNodeData, NodeColor } from '../types/canvas';

interface ColorPalette {
  bgDark: string;
  bgLight: string;
  borderDark: string;
  borderLight: string;
  textDark: string;
  textLight: string;
  hex: string;
  fillDarkHex: string;
  fillLightHex: string;
}

export const COLOR_PALETTES: Record<NodeColor, ColorPalette> = {
  slate: {
    bgDark: 'bg-[#18181b]',
    bgLight: 'bg-white',
    borderDark: 'border-zinc-700',
    borderLight: 'border-zinc-300',
    textDark: 'text-zinc-100',
    textLight: 'text-zinc-900',
    hex: '#52525b',
    fillDarkHex: '#18181b',
    fillLightHex: '#ffffff',
  },
  violet: {
    bgDark: 'bg-[#18181c]',
    bgLight: 'bg-white',
    borderDark: 'border-zinc-600',
    borderLight: 'border-zinc-300',
    textDark: 'text-zinc-100',
    textLight: 'text-zinc-900',
    hex: '#71717a',
    fillDarkHex: '#18181c',
    fillLightHex: '#ffffff',
  },
  blue: {
    bgDark: 'bg-[#161b22]',
    bgLight: 'bg-slate-50',
    borderDark: 'border-slate-600',
    borderLight: 'border-slate-300',
    textDark: 'text-slate-100',
    textLight: 'text-slate-900',
    hex: '#475569',
    fillDarkHex: '#161b22',
    fillLightHex: '#f8fafc',
  },
  emerald: {
    bgDark: 'bg-[#151c19]',
    bgLight: 'bg-stone-50',
    borderDark: 'border-emerald-800/80',
    borderLight: 'border-emerald-700/40',
    textDark: 'text-zinc-100',
    textLight: 'text-zinc-900',
    hex: '#2f6f55',
    fillDarkHex: '#151c19',
    fillLightHex: '#f5f5f4',
  },
  amber: {
    bgDark: 'bg-[#1f1b16]',
    bgLight: 'bg-amber-50/60',
    borderDark: 'border-amber-700/70',
    borderLight: 'border-amber-600/50',
    textDark: 'text-zinc-100',
    textLight: 'text-zinc-900',
    hex: '#b45309',
    fillDarkHex: '#1f1b16',
    fillLightHex: '#fffbeb',
  },
  rose: {
    bgDark: 'bg-[#21171a]',
    bgLight: 'bg-rose-50/50',
    borderDark: 'border-rose-800/70',
    borderLight: 'border-rose-400',
    textDark: 'text-zinc-100',
    textLight: 'text-zinc-900',
    hex: '#9f1239',
    fillDarkHex: '#21171a',
    fillLightHex: '#fff1f2',
  },
  cyan: {
    bgDark: 'bg-[#161c20]',
    bgLight: 'bg-slate-50',
    borderDark: 'border-cyan-800/70',
    borderLight: 'border-slate-300',
    textDark: 'text-zinc-100',
    textLight: 'text-zinc-900',
    hex: '#336b78',
    fillDarkHex: '#161c20',
    fillLightHex: '#f8fafc',
  },
};

export const CustomFlowNode: React.FC<NodeProps> = ({ id, data, selected }) => {
  const nodeData = data as unknown as FlowNodeData;
  const {
    label,
    subtitle,
    shape = 'process',
    color = 'slate',
    themeMode = 'dark',
    isHovered = false,
    isSimulating = false,
    simStepNumber,
    isFaulted = false,
    groupWidth = 440,
    groupHeight = 250,
    onLabelChange,
  } = nodeData;

  const [isEditing, setIsEditing] = useState(false);
  const [draftLabel, setDraftLabel] = useState(label);

  useEffect(() => {
    setDraftLabel(label);
  }, [label]);

  const palette = isFaulted
    ? COLOR_PALETTES.rose
    : isSimulating
    ? COLOR_PALETTES.emerald
    : COLOR_PALETTES[color] || COLOR_PALETTES.slate;
  const isDark = themeMode === 'dark';

  const commitEdit = () => {
    setIsEditing(false);
    if (draftLabel.trim() && onLabelChange) {
      onLabelChange(id, draftLabel.trim());
    } else {
      setDraftLabel(label);
    }
  };

  const renderSelectionCorners = () => {
    return (
      <>
        {isSimulating && (
          <div className="pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded border border-emerald-500/60 bg-[#13221c] px-2 py-0.5 font-mono text-[9.5px] font-semibold uppercase tracking-wider text-emerald-300 shadow-md z-30">
            Active {simStepNumber ? `· Step ${simStepNumber}` : ''}
          </div>
        )}
        {isFaulted && !isSimulating && (
          <div className="pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded border border-rose-500/60 bg-[#28171b] px-2 py-0.5 font-mono text-[9.5px] font-semibold uppercase tracking-wider text-rose-300 shadow-md z-30">
            Fault Impact
          </div>
        )}
        {selected && (
          <>
            <span className="pointer-events-none absolute -top-1 -left-1 h-2 w-2 border border-[#3b82f6] bg-white z-30" />
            <span className="pointer-events-none absolute -top-1 -right-1 h-2 w-2 border border-[#3b82f6] bg-white z-30" />
            <span className="pointer-events-none absolute -bottom-1 -left-1 h-2 w-2 border border-[#3b82f6] bg-white z-30" />
            <span className="pointer-events-none absolute -bottom-1 -right-1 h-2 w-2 border border-[#3b82f6] bg-white z-30" />
          </>
        )}
      </>
    );
  };

  const renderHandles = () => (
    <>
      <Handle type="target" position={Position.Left} className="!opacity-50 hover:!opacity-100" />
      <Handle type="source" position={Position.Right} className="!opacity-50 hover:!opacity-100" />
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
          className="w-full rounded bg-black/30 px-1.5 py-0.5 text-center text-[13px] font-medium text-white outline-none ring-1 ring-[#3b82f6]"
        />
      );
    }
    return (
      <div className="flex flex-col items-center text-center">
        <div
          className={`text-[13px] font-medium leading-snug tracking-tight ${
            isDark ? palette.textDark : palette.textLight
          }`}
        >
          {label}
        </div>
        {subtitle && (
          <div
            className={`mt-0.5 font-mono text-[10.5px] leading-tight ${
              isDark ? 'text-zinc-400' : 'text-zinc-500'
            }`}
          >
            {subtitle}
          </div>
        )}
      </div>
    );
  };

  // 1. GROUP FRAME (System / Circuit / Stage Boundary)
  if (shape === 'group') {
    return (
      <div
        onDoubleClick={() => setIsEditing(true)}
        style={{ width: groupWidth, height: groupHeight }}
        className={`relative rounded-lg border border-dashed transition-all ${
          isDark ? 'border-zinc-700 bg-zinc-900/20' : 'border-zinc-300 bg-zinc-100/40'
        } ${selected ? 'ring-1 ring-[#3b82f6]' : ''}`}
      >
        <div
          className={`absolute -top-6 left-2 rounded-t border border-b-0 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider ${
            isDark
              ? 'border-zinc-700 bg-[#18181b] text-zinc-400'
              : 'border-zinc-300 bg-white text-zinc-600'
          }`}
        >
          {label}
        </div>
        {renderSelectionCorners()}
      </div>
    );
  }

  // 2. STICKY / FORMULA ANNOTATION CARD
  if (shape === 'sticky') {
    return (
      <div
        onDoubleClick={() => setIsEditing(true)}
        className={`relative w-[180px] min-h-[86px] p-3 flex flex-col justify-center rounded-md border shadow-sm ${
          isDark
            ? 'bg-[#231f17] text-amber-100/90 border-amber-800/50'
            : 'bg-amber-50 text-stone-800 border-amber-300'
        } ${selected ? 'ring-1 ring-[#3b82f6]' : ''}`}
      >
        {renderSelectionCorners()}
        <div className="text-[12.5px] leading-relaxed text-center">
          {renderLabelContent()}
        </div>
        {renderHandles()}
      </div>
    );
  }

  // 3. DECISION / COMPARATOR DIAMOND
  if (shape === 'decision') {
    return (
      <div
        onDoubleClick={() => setIsEditing(true)}
        className="relative flex h-[108px] w-[172px] items-center justify-center"
      >
        {renderSelectionCorners()}
        <svg
          viewBox="0 0 172 108"
          className="absolute inset-0 h-full w-full overflow-visible"
        >
          <polygon
            points="86,3 169,54 86,105 3,54"
            fill={isDark ? palette.fillDarkHex : palette.fillLightHex}
            stroke={selected ? '#3b82f6' : palette.hex}
            strokeWidth={selected ? '2' : '1.5'}
            strokeLinejoin="round"
          />
        </svg>
        <div className="relative z-10 flex max-w-[116px] flex-col items-center text-center px-2">
          {renderLabelContent()}
        </div>
        {renderHandles()}
      </div>
    );
  }

  // 4. CIRCLE (Summing Junction / State / Oscillator / Node / Atom / Cycle Point)
  if (shape === 'circle') {
    return (
      <div
        onDoubleClick={() => setIsEditing(true)}
        className={`relative flex h-[104px] w-[104px] items-center justify-center rounded-full border p-2.5 shadow-sm transition-all ${
          isDark ? `${palette.bgDark} ${palette.borderDark}` : `${palette.bgLight} ${palette.borderLight}`
        } ${selected ? 'ring-1 ring-[#3b82f6] border-[#3b82f6]' : isHovered ? 'border-zinc-500' : ''}`}
      >
        {renderSelectionCorners()}
        <div className="min-w-0 flex-1">{renderLabelContent()}</div>
        {renderHandles()}
      </div>
    );
  }

  // 5. SUBROUTINE / IC CHIP / HARDWARE MODULE (Double-walled engineering block [| |])
  if (shape === 'subroutine') {
    return (
      <div
        onDoubleClick={() => setIsEditing(true)}
        className={`figma-vector-box relative w-[196px] min-h-[60px] px-5 py-2.5 flex items-center justify-center rounded-md border shadow-sm ${
          isDark ? `${palette.bgDark} ${palette.borderDark}` : `${palette.bgLight} ${palette.borderLight}`
        } ${selected ? 'ring-1 ring-[#3b82f6] border-[#3b82f6]' : isHovered ? 'border-zinc-500' : ''}`}
      >
        {renderSelectionCorners()}
        {/* Left & Right internal IC / Module vertical bars */}
        <span
          className={`pointer-events-none absolute top-0 bottom-0 left-2.5 w-px ${
            isDark ? 'bg-zinc-700' : 'bg-zinc-300'
          }`}
        />
        <span
          className={`pointer-events-none absolute top-0 bottom-0 right-2.5 w-px ${
            isDark ? 'bg-zinc-700' : 'bg-zinc-300'
          }`}
        />
        <div className="min-w-0 flex-1">{renderLabelContent()}</div>
        {renderHandles()}
      </div>
    );
  }

  // 6. CYLINDER (Capacitor / Battery / Reservoir / Tank / Storage / Database)
  if (shape === 'database') {
    return (
      <div
        onDoubleClick={() => setIsEditing(true)}
        className={`relative w-[178px] min-h-[70px] pt-4 pb-2.5 px-3.5 rounded-b-lg rounded-t-md border transition-all ${
          isDark ? `${palette.bgDark} ${palette.borderDark}` : `${palette.bgLight} ${palette.borderLight}`
        } ${selected ? 'ring-1 ring-[#3b82f6] border-[#3b82f6]' : isHovered ? 'border-zinc-500' : ''}`}
      >
        {renderSelectionCorners()}
        <div
          className={`-mt-4 -mx-3.5 mb-2 h-3.5 rounded-[100%] border-b ${
            isDark ? `${palette.borderDark} bg-white/[0.03]` : `${palette.borderLight} bg-black/[0.03]`
          }`}
        />
        <div className="flex items-center justify-center">{renderLabelContent()}</div>
        {renderHandles()}
      </div>
    );
  }

  // 7. TERMINAL / SOURCE / SENSOR / ACTUATOR PILL
  if (shape === 'actor') {
    return (
      <div
        onDoubleClick={() => setIsEditing(true)}
        className={`relative w-[172px] min-h-[52px] px-4 py-2 flex items-center justify-center rounded-full border transition-all ${
          isDark ? `${palette.bgDark} ${palette.borderDark}` : `${palette.bgLight} ${palette.borderLight}`
        } ${selected ? 'ring-1 ring-[#3b82f6] border-[#3b82f6]' : isHovered ? 'border-zinc-500' : ''}`}
      >
        {renderSelectionCorners()}
        <div className="min-w-0 flex-1">{renderLabelContent()}</div>
        {renderHandles()}
      </div>
    );
  }

  // 8. DEFAULT BLOCK / STAGE / COMPONENT
  return (
    <div
      onDoubleClick={() => setIsEditing(true)}
      className={`figma-vector-box relative w-[188px] min-h-[58px] px-3.5 py-2.5 flex items-center justify-center rounded-lg border shadow-sm ${
        isDark ? `${palette.bgDark} ${palette.borderDark}` : `${palette.bgLight} ${palette.borderLight}`
      } ${selected ? 'ring-1 ring-[#3b82f6] border-[#3b82f6]' : isHovered ? 'border-zinc-500' : ''}`}
    >
      {renderSelectionCorners()}
      <div className="min-w-0 flex-1">{renderLabelContent()}</div>
      {renderHandles()}
    </div>
  );
};
