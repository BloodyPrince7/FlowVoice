import React, { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  useNodesState,
  useEdgesState,
  addEdge,
  Connection,
  BackgroundVariant,
  ReactFlowProvider,
  useReactFlow,
  MarkerType,
} from '@xyflow/react';
import {
  Mic,
  MicOff,
  MousePointer,
  Square,
  Diamond,
  Database,
  CircleDot,
  StickyNote,
  ArrowRight,
  ArrowDown,
  Undo2,
  Trash2,
  Sun,
  Moon,
  Check,
  Copy,
  Send,
  Volume2,
} from 'lucide-react';
import {
  FlowNode,
  FlowEdge,
  CanvasStyleMode,
  ThemeMode,
  NodeShape,
  NodeColor,
  SpatialContext,
  GraphMutationResponse,
} from './types/canvas';
import { CustomFlowNode, COLOR_PALETTES } from './components/CanvasNodes';
import { IntroLoader } from './components/IntroLoader';
import { applyAutoLayout, generateMermaidCode, EDGE_COLORS } from './utils/layout';
import { executeSpatialVoiceCommand, getResolvedApiKey } from './services/spatialVoiceEngine';

const nodeTypes = {
  custom: CustomFlowNode,
};

interface HistorySnapshot {
  nodes: FlowNode[];
  edges: FlowEdge[];
}

interface AiResponseItem {
  id: string;
  timestamp: string;
  prompt: string;
  summary: string;
  explanation: string;
}

const CanvasWorkspace: React.FC = () => {
  const { screenToFlowPosition, fitView } = useReactFlow();

  const styleMode: CanvasStyleMode = 'figma';
  const [themeMode, setThemeMode] = useState<ThemeMode>('dark');

  const [nodes, setNodes, onNodesChange] = useNodesState<FlowNode>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<FlowEdge>([]);
  const [history, setHistory] = useState<HistorySnapshot[]>([]);

  // AI Explanation Side Panel State
  const [showAiPanel, setShowAiPanel] = useState(false);
  const [aiResponses, setAiResponses] = useState<AiResponseItem[]>([]);
  const [hasUnreadAi, setHasUnreadAi] = useState(false);

  // Spatial Context Tracking
  const [cursorCanvasPos, setCursorCanvasPos] = useState<{ x: number; y: number }>({
    x: 240,
    y: 200,
  });
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null);

  // Voice & AI Engine State
  const [voiceInput, setVoiceInput] = useState('');
  const [speechLang, setSpeechLang] = useState<'hi-IN' | 'en-US'>('hi-IN');
  const [isListeningMic, setIsListeningMic] = useState(false);
  const [isProcessingVoice, setIsProcessingVoice] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Modals & API Key
  const [showCodeModal, setShowCodeModal] = useState(false);
  const [showApiModal, setShowApiModal] = useState(false);
  const [apiKey, setApiKey] = useState<string>(() => getResolvedApiKey());
  const [copiedMermaid, setCopiedMermaid] = useState(false);

  const voiceInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<any>(null);

  const pushUndoSnapshot = useCallback((currNodes: FlowNode[], currEdges: FlowEdge[]) => {
    setHistory((prev) => [...prev.slice(-20), { nodes: currNodes, edges: currEdges }]);
  }, []);

  const handleUndo = useCallback(() => {
    setHistory((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setNodes(last.nodes);
      setEdges(last.edges);
      return prev.slice(0, -1);
    });
  }, [setNodes, setEdges]);

  const handleNodeLabelChange = useCallback(
    (nodeId: string, newLabel: string) => {
      setNodes((nds) =>
        nds.map((n) => (n.id === nodeId ? { ...n, data: { ...n.data, label: newLabel } } : n))
      );
    },
    [setNodes]
  );

  const decoratedNodes = useMemo(() => {
    return nodes.map((n) => ({
      ...n,
      data: {
        ...n.data,
        styleMode,
        themeMode,
        isHovered: n.id === hoveredNodeId,
        onLabelChange: handleNodeLabelChange,
      },
    }));
  }, [nodes, styleMode, themeMode, hoveredNodeId, handleNodeLabelChange]);

  const decoratedEdges = useMemo(() => {
    return edges.map((e) => {
      const isHovered = e.id === hoveredEdgeId;
      const baseStroke = (e.style?.stroke as string) || '#71717a';
      return {
        ...e,
        type: 'smoothstep',
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: isHovered ? '#3b82f6' : baseStroke,
          width: 16,
          height: 16,
        },
        labelStyle: {
          fill: themeMode === 'dark' ? '#e4e4e7' : '#18181b',
          fontWeight: 500,
          fontSize: 11,
        },
        labelBgStyle: {
          fill: themeMode === 'dark' ? '#18181b' : '#f4f4f5',
          fillOpacity: 0.95,
        },
        labelBgPadding: [6, 3] as [number, number],
        labelBgBorderRadius: 4,
        style: {
          ...e.style,
          stroke: isHovered ? '#3b82f6' : baseStroke,
          strokeWidth: isHovered ? 2.2 : 1.5,
        },
      };
    });
  }, [edges, hoveredEdgeId, themeMode]);

  const selectedNodes = useMemo(() => nodes.filter((n) => n.selected), [nodes]);
  const selectedEdges = useMemo(() => edges.filter((e) => e.selected), [edges]);

  const spatialContext: SpatialContext = useMemo(
    () => ({
      cursorCanvasPos,
      selectedNodeIds: selectedNodes.map((n) => n.id),
      selectedEdgeIds: selectedEdges.map((e) => e.id),
      hoveredNodeId,
      hoveredEdgeId,
    }),
    [cursorCanvasPos, selectedNodes, selectedEdges, hoveredNodeId, hoveredEdgeId]
  );

  const activeTargetChip = useMemo(() => {
    if (hoveredEdgeId) {
      const edge = edges.find((e) => e.id === hoveredEdgeId);
      if (edge) {
        const src = nodes.find((n) => n.id === edge.source)?.data.label || '';
        const tgt = nodes.find((n) => n.id === edge.target)?.data.label || '';
        return `Edge: ${src} → ${tgt}`;
      }
    }
    if (selectedNodes.length === 1) {
      return `Selected: ${selectedNodes[0].data.label}`;
    }
    if (selectedNodes.length > 1) {
      return `${selectedNodes.length} Selected`;
    }
    if (hoveredNodeId) {
      const hovered = nodes.find((n) => n.id === hoveredNodeId);
      if (hovered) return `Hover: ${hovered.data.label}`;
    }
    return null;
  }, [hoveredEdgeId, selectedNodes, hoveredNodeId, nodes, edges]);

  const applyGraphMutation = useCallback(
    (mutation: GraphMutationResponse, spokenPrompt: string) => {
      const hasGraphChanges =
        mutation.replaceAll ||
        (mutation.addNodes && mutation.addNodes.length > 0) ||
        (mutation.updateNodes && mutation.updateNodes.length > 0) ||
        (mutation.deleteNodeIds && mutation.deleteNodeIds.length > 0) ||
        (mutation.addEdges && mutation.addEdges.length > 0) ||
        (mutation.deleteEdgeIds && mutation.deleteEdgeIds.length > 0) ||
        Boolean(mutation.groupSelection);

      if (hasGraphChanges) {
        pushUndoSnapshot(nodes, edges);

        let nextNodes = mutation.replaceAll ? [] : [...nodes];
        let nextEdges = mutation.replaceAll ? [] : [...edges];

        if (mutation.deleteEdgeIds?.length) {
          const delSet = new Set(mutation.deleteEdgeIds);
          nextEdges = nextEdges.filter((e) => !delSet.has(e.id));
        }

        if (mutation.deleteNodeIds?.length) {
          const delNodeSet = new Set(mutation.deleteNodeIds);
          nextNodes = nextNodes.filter((n) => !delNodeSet.has(n.id));
          nextEdges = nextEdges.filter(
            (e) => !delNodeSet.has(e.source) && !delNodeSet.has(e.target)
          );
        }

        if (mutation.updateNodes?.length) {
          const updateMap = new Map(mutation.updateNodes.map((u) => [u.id, u]));
          nextNodes = nextNodes.map((n) => {
            const upd = updateMap.get(n.id);
            if (!upd) return n;
            return {
              ...n,
              data: {
                ...n.data,
                ...(upd.label ? { label: upd.label } : {}),
                ...(upd.shape ? { shape: upd.shape } : {}),
                ...(upd.color ? { color: upd.color } : {}),
              },
            };
          });
        }

        if (mutation.addNodes?.length) {
          const basePos = spatialContext.cursorCanvasPos || { x: 240, y: 200 };
          mutation.addNodes.forEach((newNode, idx) => {
            nextNodes.push({
              id: newNode.id,
              type: 'custom',
              position: newNode.position || {
                x: basePos.x + idx * 220,
                y: basePos.y,
              },
              data: {
                label: newNode.label,
                shape: newNode.shape,
                color: newNode.color || 'slate',
              },
            });
          });
        }

        if (mutation.addEdges?.length) {
          mutation.addEdges.forEach((edgeSpec, idx) => {
            const strokeHex = edgeSpec.color ? EDGE_COLORS[edgeSpec.color] : '#71717a';
            nextEdges.push({
              id: `e_${Date.now()}_${idx}`,
              source: edgeSpec.source,
              target: edgeSpec.target,
              label: edgeSpec.label,
              animated: false,
              style: {
                stroke: strokeHex,
                strokeWidth: 1.5,
                ...(edgeSpec.dashed ? { strokeDasharray: '5 4' } : {}),
              },
            });
          });
        }

        if (mutation.layoutDirection && mutation.layoutDirection !== 'NONE') {
          nextNodes = applyAutoLayout(nextNodes, nextEdges, mutation.layoutDirection);
        }

        if (mutation.groupSelection) {
          const { label, color, nodeIds } = mutation.groupSelection;
          const memberNodes = nextNodes.filter(
            (n) => nodeIds.includes(n.id) && n.data.shape !== 'group'
          );
          if (memberNodes.length > 0) {
            const minX = Math.min(...memberNodes.map((n) => n.position.x));
            const minY = Math.min(...memberNodes.map((n) => n.position.y));
            const maxX = Math.max(...memberNodes.map((n) => n.position.x + 195));
            const maxY = Math.max(...memberNodes.map((n) => n.position.y + 80));
            const pad = 32;

            const groupNode: FlowNode = {
              id: `group_${Date.now()}`,
              type: 'custom',
              position: { x: minX - pad, y: minY - pad - 8 },
              zIndex: -1,
              style: { zIndex: -1 },
              data: {
                label,
                shape: 'group',
                color: color || 'slate',
                groupWidth: Math.max(260, maxX - minX + pad * 2),
                groupHeight: Math.max(140, maxY - minY + pad * 2 + 10),
              },
            };
            nextNodes = [groupNode, ...nextNodes];
          }
        }

        setNodes(nextNodes);
        setEdges(nextEdges);

        setTimeout(() => {
          fitView({ padding: 0.28, duration: 360 });
        }, 60);
      }

      setStatusMessage(mutation.summary);

      if (mutation.explanation || mutation.summary) {
        const newItem: AiResponseItem = {
          id: `ai_${Date.now()}`,
          timestamp: new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          }),
          prompt: spokenPrompt,
          summary: mutation.summary || 'Explanation',
          explanation: mutation.explanation || mutation.summary,
        };
        setAiResponses((prev) => [newItem, ...prev]);

        const lowerPrompt = spokenPrompt.toLowerCase();
        const isExplanationQuery =
          !hasGraphChanges ||
          lowerPrompt.includes('explain') ||
          lowerPrompt.includes('samjha') ||
          lowerPrompt.includes('smjha') ||
          lowerPrompt.includes('kya ') ||
          lowerPrompt.includes('kaise') ||
          lowerPrompt.includes('why') ||
          lowerPrompt.includes('how ') ||
          lowerPrompt.includes('complexity') ||
          lowerPrompt.includes('?');

        if (isExplanationQuery) {
          setShowAiPanel(true);
          setHasUnreadAi(false);
        } else if (!showAiPanel) {
          setHasUnreadAi(true);
        }
      }
    },
    [
      nodes,
      edges,
      spatialContext.cursorCanvasPos,
      showAiPanel,
      pushUndoSnapshot,
      setNodes,
      setEdges,
      fitView,
    ]
  );

  const handleRunCommand = useCallback(
    async (overrideText?: string) => {
      const text = (overrideText ?? voiceInput).trim();
      if (!text || isProcessingVoice) return;

      setIsProcessingVoice(true);
      setStatusMessage('Processing...');
      try {
        const { mutation } = await executeSpatialVoiceCommand(
          text,
          nodes,
          edges,
          spatialContext,
          apiKey
        );
        applyGraphMutation(mutation, text);
        if (!overrideText) setVoiceInput('');
      } catch (err: any) {
        setStatusMessage(`Error: ${err?.message || 'Request failed'}`);
      } finally {
        setIsProcessingVoice(false);
      }
    },
    [voiceInput, isProcessingVoice, nodes, edges, spatialContext, apiKey, applyGraphMutation]
  );

  useEffect(() => {
    const handleGlobalPaste = (e: ClipboardEvent) => {
      const activeEl = document.activeElement;
      const isOtherInput =
        activeEl &&
        (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA') &&
        activeEl !== voiceInputRef.current;

      if (isOtherInput) return;

      const pastedText = e.clipboardData?.getData('text');
      if (pastedText && pastedText.trim().length > 0) {
        e.preventDefault();
        const combined = (voiceInput ? `${voiceInput} ${pastedText}` : pastedText).trim();
        setVoiceInput(combined);
        voiceInputRef.current?.focus();
        setTimeout(() => {
          handleRunCommand(combined);
          setVoiceInput('');
        }, 300);
      }
    };

    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        const activeEl = document.activeElement;
        if (activeEl?.tagName !== 'INPUT' && activeEl?.tagName !== 'TEXTAREA') {
          e.preventDefault();
          handleUndo();
          return;
        }
      }

      const activeEl = document.activeElement;
      if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA')) {
        return;
      }

      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        voiceInputRef.current?.focus();
      }
    };

    window.addEventListener('paste', handleGlobalPaste);
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => {
      window.removeEventListener('paste', handleGlobalPaste);
      window.removeEventListener('keydown', handleGlobalKeyDown);
    };
  }, [voiceInput, handleRunCommand, handleUndo]);

  const toggleBrowserMic = useCallback(() => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      voiceInputRef.current?.focus();
      return;
    }

    if (isListeningMic && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListeningMic(false);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = speechLang;
    recognition.interimResults = true;
    recognition.continuous = false;

    recognition.onstart = () => setIsListeningMic(true);
    recognition.onresult = (event: any) => {
      let transcript = '';
      for (let i = 0; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript;
      }
      setVoiceInput(transcript);
      if (event.results[0].isFinal && transcript.trim().length > 1) {
        handleRunCommand(transcript.trim());
        setVoiceInput('');
      }
    };
    recognition.onerror = () => setIsListeningMic(false);
    recognition.onend = () => setIsListeningMic(false);

    recognitionRef.current = recognition;
    recognition.start();
  }, [isListeningMic, speechLang, handleRunCommand]);

  const handleQuickAddNode = (shape: NodeShape, defaultLabel: string, color: NodeColor) => {
    pushUndoSnapshot(nodes, edges);
    const offset = (nodes.length % 5) * 30;
    const newNode: FlowNode = {
      id: `node_${Date.now()}`,
      type: 'custom',
      position: {
        x: (cursorCanvasPos.x || 240) + offset,
        y: (cursorCanvasPos.y || 180) + offset,
      },
      selected: true,
      data: {
        label: defaultLabel,
        shape,
        color,
      },
    };
    setNodes((nds) => [...nds.map((n) => ({ ...n, selected: false })), newNode]);
  };

  const onConnect = useCallback(
    (connection: Connection) => {
      pushUndoSnapshot(nodes, edges);
      setEdges((eds) =>
        addEdge(
          {
            ...connection,
            animated: false,
            style: { stroke: '#71717a', strokeWidth: 1.5 },
          },
          eds
        )
      );
    },
    [nodes, edges, pushUndoSnapshot, setEdges]
  );

  const speakTextAloud = (text: string) => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.05;
    window.speechSynthesis.speak(utterance);
  };

  const mermaidCode = useMemo(() => generateMermaidCode(nodes, edges, 'LR'), [nodes, edges]);
  const isDark = themeMode === 'dark';

  return (
    <div
      className={`relative h-screen w-screen overflow-hidden ${
        isDark ? 'bg-[#0e0e10] text-zinc-100' : 'theme-light bg-[#f7f7f5] text-zinc-900'
      }`}
    >
      {/* MINIMAL ARCHITECTURAL TOP BAR */}
      <header className="pointer-events-none absolute top-3.5 left-4 right-4 z-30 flex items-center justify-between">
        {/* Top-Left: Clean Wordmark */}
        <div
          className={`pointer-events-auto flex items-center gap-2 rounded-lg border px-3 py-1.5 shadow-sm ${
            isDark ? 'border-zinc-800 bg-[#18181b]' : 'border-zinc-200 bg-white'
          }`}
        >
          <span className="h-2 w-2 rounded-full bg-zinc-300" />
          <span className="text-xs font-semibold tracking-tight">FlowVoice</span>
        </div>

        {/* Top-Center: Geometric Shape & Layout Dock */}
        <div
          className={`pointer-events-auto flex items-center gap-0.5 rounded-lg border px-1.5 py-1 shadow-sm ${
            isDark ? 'border-zinc-800 bg-[#18181b]' : 'border-zinc-200 bg-white'
          }`}
        >
          <span
            className={`flex items-center rounded-md px-2 py-1 text-xs ${
              isDark ? 'bg-zinc-800 text-zinc-100' : 'bg-zinc-100 text-zinc-900'
            }`}
            title="Select"
          >
            <MousePointer className="h-3.5 w-3.5" />
          </span>

          <div className={`mx-1 h-4 w-px ${isDark ? 'bg-zinc-800' : 'bg-zinc-200'}`} />

          <button
            onClick={() => handleQuickAddNode('process', 'Process', 'slate')}
            className={`rounded-md p-1.5 transition cursor-pointer ${
              isDark ? 'hover:bg-zinc-800 text-zinc-300' : 'hover:bg-zinc-100 text-zinc-700'
            }`}
            title="Rectangle"
          >
            <Square className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => handleQuickAddNode('decision', 'Condition?', 'amber')}
            className={`rounded-md p-1.5 transition cursor-pointer ${
              isDark ? 'hover:bg-zinc-800 text-zinc-300' : 'hover:bg-zinc-100 text-zinc-700'
            }`}
            title="Diamond"
          >
            <Diamond className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => handleQuickAddNode('database', 'Database', 'cyan')}
            className={`rounded-md p-1.5 transition cursor-pointer ${
              isDark ? 'hover:bg-zinc-800 text-zinc-300' : 'hover:bg-zinc-100 text-zinc-700'
            }`}
            title="Database"
          >
            <Database className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => handleQuickAddNode('actor', 'Terminal', 'emerald')}
            className={`rounded-md p-1.5 transition cursor-pointer ${
              isDark ? 'hover:bg-zinc-800 text-zinc-300' : 'hover:bg-zinc-100 text-zinc-700'
            }`}
            title="Terminal / Start-End"
          >
            <CircleDot className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => handleQuickAddNode('sticky', 'Note', 'amber')}
            className={`rounded-md p-1.5 transition cursor-pointer ${
              isDark ? 'hover:bg-zinc-800 text-zinc-300' : 'hover:bg-zinc-100 text-zinc-700'
            }`}
            title="Note"
          >
            <StickyNote className="h-3.5 w-3.5" />
          </button>

          <div className={`mx-1 h-4 w-px ${isDark ? 'bg-zinc-800' : 'bg-zinc-200'}`} />

          <button
            onClick={() => {
              pushUndoSnapshot(nodes, edges);
              setNodes((nds) => applyAutoLayout(nds, edges, 'LR'));
              setTimeout(() => fitView({ padding: 0.28, duration: 360 }), 50);
            }}
            className={`flex items-center gap-0.5 rounded-md px-1.5 py-1 text-[11px] font-medium transition cursor-pointer ${
              isDark ? 'hover:bg-zinc-800 text-zinc-300' : 'hover:bg-zinc-100 text-zinc-700'
            }`}
            title="Horizontal Layout"
          >
            <span>LR</span>
            <ArrowRight className="h-3 w-3" />
          </button>
          <button
            onClick={() => {
              pushUndoSnapshot(nodes, edges);
              setNodes((nds) => applyAutoLayout(nds, edges, 'TB'));
              setTimeout(() => fitView({ padding: 0.28, duration: 360 }), 50);
            }}
            className={`flex items-center gap-0.5 rounded-md px-1.5 py-1 text-[11px] font-medium transition cursor-pointer ${
              isDark ? 'hover:bg-zinc-800 text-zinc-300' : 'hover:bg-zinc-100 text-zinc-700'
            }`}
            title="Vertical Layout"
          >
            <span>TB</span>
            <ArrowDown className="h-3 w-3" />
          </button>

          <div className={`mx-1 h-4 w-px ${isDark ? 'bg-zinc-800' : 'bg-zinc-200'}`} />

          <button
            onClick={handleUndo}
            disabled={history.length === 0}
            className={`rounded-md p-1.5 transition cursor-pointer disabled:opacity-30 ${
              isDark ? 'hover:bg-zinc-800 text-zinc-300' : 'hover:bg-zinc-100 text-zinc-700'
            }`}
            title="Undo (Ctrl+Z)"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => {
              pushUndoSnapshot(nodes, edges);
              setNodes([]);
              setEdges([]);
            }}
            className={`rounded-md p-1.5 transition cursor-pointer ${
              isDark ? 'hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200' : 'hover:bg-zinc-100 text-zinc-600'
            }`}
            title="Clear Canvas"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Top-Right: Explanation Panel, API Key, Export, Theme */}
        <div
          className={`pointer-events-auto flex items-center gap-1 rounded-lg border px-1.5 py-1 shadow-sm ${
            isDark ? 'border-zinc-800 bg-[#18181b]' : 'border-zinc-200 bg-white'
          }`}
        >
          <button
            onClick={() => {
              setShowAiPanel((prev) => !prev);
              setHasUnreadAi(false);
            }}
            className={`relative flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
              showAiPanel
                ? isDark
                  ? 'bg-zinc-100 text-zinc-900'
                  : 'bg-zinc-900 text-white'
                : isDark
                ? 'hover:bg-zinc-800 text-zinc-300'
                : 'hover:bg-zinc-100 text-zinc-700'
            }`}
          >
            <span>Notes</span>
            {hasUnreadAi && <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />}
          </button>

          <button
            onClick={() => setShowApiModal(true)}
            className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
              isDark ? 'hover:bg-zinc-800 text-zinc-300' : 'hover:bg-zinc-100 text-zinc-700'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                apiKey ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
            />
            <span>{apiKey ? 'API Key' : 'Set Key'}</span>
          </button>

          <button
            onClick={() => setShowCodeModal(true)}
            className={`rounded-md px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
              isDark ? 'hover:bg-zinc-800 text-zinc-300' : 'hover:bg-zinc-100 text-zinc-700'
            }`}
          >
            Export
          </button>

          <button
            onClick={() => setThemeMode(isDark ? 'light' : 'dark')}
            className={`rounded-md p-1.5 transition cursor-pointer ${
              isDark ? 'hover:bg-zinc-800 text-zinc-400' : 'hover:bg-zinc-100 text-zinc-600'
            }`}
            title="Toggle Theme"
          >
            {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
        </div>
      </header>

      {/* COLLAPSIBLE EXPLANATION & Q&A SIDE PANEL (Clean Editorial Typography) */}
      {showAiPanel && (
        <aside
          className={`absolute top-14 right-4 z-30 flex max-h-[78vh] w-84 flex-col rounded-xl border shadow-xl ${
            isDark ? 'border-zinc-800 bg-[#141417]' : 'border-zinc-200 bg-white'
          }`}
        >
          <div
            className={`flex items-center justify-between border-b px-4 py-2.5 ${
              isDark ? 'border-zinc-800' : 'border-zinc-200'
            }`}
          >
            <span className="text-xs font-semibold tracking-tight">Diagram Explanation</span>
            <div className="flex items-center gap-2">
              {nodes.length > 0 && (
                <button
                  onClick={() =>
                    handleRunCommand(
                      selectedNodes.length === 1
                        ? `Explain what the "${selectedNodes[0].data.label}" step does in this diagram`
                        : 'Explain the step-by-step logic of this diagram'
                    )
                  }
                  disabled={isProcessingVoice}
                  className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition cursor-pointer ${
                    isDark
                      ? 'border-zinc-700 bg-zinc-800 hover:bg-zinc-700 text-zinc-200'
                      : 'border-zinc-300 bg-zinc-100 hover:bg-zinc-200 text-zinc-800'
                  }`}
                >
                  {selectedNodes.length === 1 ? 'Explain Node' : 'Explain All'}
                </button>
              )}
              <button
                onClick={() => setShowAiPanel(false)}
                className="text-xs opacity-50 hover:opacity-100 cursor-pointer px-1"
              >
                ✕
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
            {aiResponses.length === 0 ? (
              <div className="py-8 text-center text-xs text-zinc-500">
                Ask a question in the command bar below (e.g. "explain this diagram") or click Explain All.
              </div>
            ) : (
              aiResponses.map((item) => (
                <div
                  key={item.id}
                  className={`rounded-lg border p-3 text-xs space-y-2 ${
                    isDark ? 'border-zinc-800 bg-[#18181b]' : 'border-zinc-200 bg-zinc-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 border-b border-zinc-800/60 pb-1.5">
                    <span className="truncate font-mono text-[11px] text-zinc-400">
                      {item.prompt}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => speakTextAloud(item.explanation)}
                        className="rounded p-1 hover:bg-zinc-800 opacity-60 hover:opacity-100 cursor-pointer"
                        title="Read aloud"
                      >
                        <Volume2 className="h-3 w-3" />
                      </button>
                      <span className="font-mono text-[10px] text-zinc-500">{item.timestamp}</span>
                    </div>
                  </div>

                  <div className="font-medium text-zinc-200">{item.summary}</div>

                  <div
                    className={`whitespace-pre-line leading-relaxed text-[12px] ${
                      isDark ? 'text-zinc-400' : 'text-zinc-600'
                    }`}
                  >
                    {item.explanation}
                  </div>
                </div>
              ))
            )}
          </div>
        </aside>
      )}

      {/* CONTEXTUAL FLOATING NODE INSPECTOR */}
      {selectedNodes.length > 0 && !showAiPanel && (
        <div
          className={`absolute top-14 right-4 z-30 w-52 rounded-xl border p-3 shadow-lg ${
            isDark ? 'border-zinc-800 bg-[#18181b]' : 'border-zinc-200 bg-white'
          }`}
        >
          {selectedNodes.length === 1 && (
            <div className="mb-2.5">
              <label className="block text-[10px] font-medium uppercase tracking-wider text-zinc-500 mb-1">
                Label
              </label>
              <input
                value={selectedNodes[0].data.label}
                onChange={(e) => handleNodeLabelChange(selectedNodes[0].id, e.target.value)}
                className={`w-full rounded-md border px-2 py-1 text-xs outline-none focus:border-blue-500 ${
                  isDark
                    ? 'border-zinc-700 bg-zinc-900 text-zinc-100'
                    : 'border-zinc-300 bg-zinc-50 text-zinc-900'
                }`}
              />
            </div>
          )}

          <div className="mb-2.5">
            <label className="block text-[10px] font-medium uppercase tracking-wider text-zinc-500 mb-1">
              Type
            </label>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: 'process', label: 'Box' },
                  { id: 'decision', label: 'Diamond' },
                  { id: 'database', label: 'DB' },
                  { id: 'actor', label: 'Pill' },
                  { id: 'sticky', label: 'Note' },
                ] as Array<{ id: NodeShape; label: string }>
              ).map((sh) => (
                <button
                  key={sh.id}
                  onClick={() => {
                    const selIds = new Set(selectedNodes.map((n) => n.id));
                    setNodes((nds) =>
                      nds.map((n) =>
                        selIds.has(n.id) ? { ...n, data: { ...n.data, shape: sh.id } } : n
                      )
                    );
                  }}
                  className={`rounded border px-1.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                    selectedNodes[0]?.data.shape === sh.id
                      ? isDark
                        ? 'border-zinc-400 bg-zinc-800 text-white'
                        : 'border-zinc-900 bg-zinc-900 text-white'
                      : isDark
                      ? 'border-zinc-800 text-zinc-400 hover:bg-zinc-800'
                      : 'border-zinc-200 text-zinc-600 hover:bg-zinc-100'
                  }`}
                >
                  {sh.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-medium uppercase tracking-wider text-zinc-500 mb-1.5">
              Tone
            </label>
            <div className="flex items-center gap-1.5">
              {(Object.keys(COLOR_PALETTES) as NodeColor[]).map((cKey) => (
                <button
                  key={cKey}
                  onClick={() => {
                    const selIds = new Set(selectedNodes.map((n) => n.id));
                    setNodes((nds) =>
                      nds.map((n) =>
                        selIds.has(n.id) ? { ...n, data: { ...n.data, color: cKey } } : n
                      )
                    );
                  }}
                  style={{ backgroundColor: COLOR_PALETTES[cKey].hex }}
                  className={`h-4 w-4 rounded-full border transition-transform cursor-pointer ${
                    selectedNodes[0]?.data.color === cKey
                      ? 'border-white ring-1 ring-blue-500 scale-110'
                      : 'border-transparent opacity-80 hover:opacity-100'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* FULL-SCREEN INFINITE CANVAS */}
      <div
        className="h-full w-full"
        onMouseMove={(e) => {
          const flowPos = screenToFlowPosition({ x: e.clientX, y: e.clientY });
          setCursorCanvasPos(flowPos);
        }}
      >
        <ReactFlow
          nodes={decoratedNodes}
          edges={decoratedEdges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          nodeTypes={nodeTypes}
          onNodeMouseEnter={(_, node) => setHoveredNodeId(node.id)}
          onNodeMouseLeave={() => setHoveredNodeId(null)}
          onEdgeMouseEnter={(_, edge) => setHoveredEdgeId(edge.id)}
          onEdgeMouseLeave={() => setHoveredEdgeId(null)}
          fitView
          fitViewOptions={{ padding: 0.28 }}
          deleteKeyCode={['Backspace', 'Delete']}
          multiSelectionKeyCode={['Shift', 'Meta', 'Control']}
          proOptions={{ hideAttribution: true }}
        >
          <Background
            variant={BackgroundVariant.Dots}
            gap={24}
            size={1.2}
            color={isDark ? 'rgba(255,255,255,0.1)' : 'rgba(24,24,27,0.16)'}
          />
          <Controls
            position="bottom-left"
            className={`!rounded-lg !border !shadow-sm ${
              isDark
                ? '!border-zinc-800 !bg-[#18181b] [&>button]:!bg-[#18181b] [&>button]:!text-zinc-300 [&>button]:!border-zinc-800'
                : '!border-zinc-200 !bg-white'
            }`}
          />
        </ReactFlow>
      </div>

      {/* CLEAN MONOCHROME BOTTOM COMMAND BAR */}
      <div className="pointer-events-none absolute bottom-5 left-1/2 z-30 w-full max-w-xl -translate-x-1/2 px-4">
        <div className="pointer-events-auto flex flex-col items-center gap-1.5">
          {(activeTargetChip || statusMessage) && (
            <div className="flex items-center gap-2 text-[11px]">
              {activeTargetChip && (
                <span
                  className={`rounded border px-2 py-0.5 font-mono text-[10px] ${
                    isDark
                      ? 'border-zinc-700 bg-zinc-800 text-zinc-200'
                      : 'border-zinc-300 bg-zinc-200 text-zinc-800'
                  }`}
                >
                  {activeTargetChip}
                </span>
              )}
              {statusMessage && (
                <span
                  className={`rounded border px-2.5 py-0.5 ${
                    isDark
                      ? 'border-zinc-800 bg-[#18181b] text-zinc-400'
                      : 'border-zinc-200 bg-white text-zinc-600'
                  }`}
                >
                  {statusMessage}
                </span>
              )}
            </div>
          )}

          <div
            className={`flex w-full items-center gap-1.5 rounded-xl border p-1.5 shadow-lg transition-colors ${
              isListeningMic
                ? 'border-red-500/80 bg-[#18181b]'
                : isDark
                ? 'border-zinc-800 bg-[#18181b] focus-within:border-zinc-600'
                : 'border-zinc-300 bg-white focus-within:border-zinc-500'
            }`}
          >
            {/* Mic Button (Clean Monochrome) */}
            <button
              onClick={toggleBrowserMic}
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition cursor-pointer ${
                isListeningMic
                  ? 'bg-red-600 text-white'
                  : isDark
                  ? 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200'
                  : 'bg-zinc-100 hover:bg-zinc-200 text-zinc-800'
              }`}
              title="Voice Input"
            >
              {isListeningMic ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
            </button>

            {/* HI / EN Language Switch */}
            <button
              onClick={() => setSpeechLang(speechLang === 'hi-IN' ? 'en-US' : 'hi-IN')}
              className={`h-8 rounded-lg border px-2 font-mono text-[10px] font-medium transition cursor-pointer ${
                isDark
                  ? 'border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-zinc-400'
                  : 'border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-zinc-600'
              }`}
              title="Voice Language"
            >
              {speechLang === 'hi-IN' ? 'HI' : 'EN'}
            </button>

            {/* Input */}
            <input
              ref={voiceInputRef}
              type="text"
              value={voiceInput}
              onChange={(e) => setVoiceInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleRunCommand();
              }}
              placeholder="Describe a flowchart or ask a question..."
              className={`flex-1 bg-transparent px-1.5 text-[13px] outline-none ${
                isDark
                  ? 'text-zinc-100 placeholder:text-zinc-500'
                  : 'text-zinc-900 placeholder:text-zinc-400'
              }`}
            />

            {/* Submit */}
            <button
              onClick={() => handleRunCommand()}
              disabled={!voiceInput.trim() || isProcessingVoice}
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition cursor-pointer disabled:opacity-25 ${
                isDark
                  ? 'bg-zinc-100 hover:bg-white text-zinc-900'
                  : 'bg-zinc-900 hover:bg-zinc-800 text-white'
              }`}
              title="Run"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* EXPORT MODAL */}
      {showCodeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div
            className={`w-full max-w-lg rounded-xl border p-5 shadow-xl ${
              isDark
                ? 'border-zinc-800 bg-[#18181b] text-zinc-100'
                : 'border-zinc-200 bg-white text-zinc-900'
            }`}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Export Diagram
              </h3>
              <button
                onClick={() => setShowCodeModal(false)}
                className="text-xs opacity-60 hover:opacity-100 cursor-pointer"
              >
                ✕
              </button>
            </div>
            <pre
              className={`mt-3 max-h-64 overflow-auto rounded-lg border p-3.5 font-mono text-xs ${
                isDark
                  ? 'border-zinc-800 bg-[#0e0e10] text-zinc-300'
                  : 'border-zinc-200 bg-zinc-50 text-zinc-800'
              }`}
            >
              {mermaidCode}
            </pre>
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => {
                  navigator.clipboard.writeText(mermaidCode);
                  setCopiedMermaid(true);
                  setTimeout(() => setCopiedMermaid(false), 1800);
                }}
                className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
                  isDark
                    ? 'bg-zinc-100 text-zinc-900 hover:bg-white'
                    : 'bg-zinc-900 text-white hover:bg-zinc-800'
                }`}
              >
                {copiedMermaid ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedMermaid ? 'Copied' : 'Copy Mermaid'}</span>
              </button>
              <button
                onClick={() => {
                  const blob = new Blob([JSON.stringify({ nodes, edges }, null, 2)], {
                    type: 'application/json',
                  });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = 'diagram.json';
                  a.click();
                }}
                className={`rounded-lg border px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
                  isDark ? 'border-zinc-700 hover:bg-zinc-800' : 'border-zinc-300 hover:bg-zinc-100'
                }`}
              >
                Download JSON
              </button>
            </div>
          </div>
        </div>
      )}

      {/* AI API KEY MODAL */}
      {showApiModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div
            className={`w-full max-w-md rounded-xl border p-5 shadow-xl ${
              isDark
                ? 'border-zinc-800 bg-[#18181b] text-zinc-100'
                : 'border-zinc-200 bg-white text-zinc-900'
            }`}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                API Key Configuration
              </h3>
              <button
                onClick={() => setShowApiModal(false)}
                className="text-xs opacity-60 hover:opacity-100 cursor-pointer"
              >
                ✕
              </button>
            </div>
            <p className="mt-2 text-xs text-zinc-400 leading-relaxed">
              Enter a Groq (<code>gsk_...</code>), Gemini (<code>AIza...</code>), or OpenAI (<code>sk-...</code>) API key.
            </p>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => {
                setApiKey(e.target.value);
                localStorage.setItem('wispr_ai_api_key', e.target.value.trim());
              }}
              placeholder="gsk_... / AIzaSy... / sk-..."
              className={`mt-3 w-full rounded-lg border px-3 py-2 text-xs font-mono outline-none focus:border-zinc-500 ${
                isDark
                  ? 'border-zinc-700 bg-[#0e0e10] text-zinc-100'
                  : 'border-zinc-300 bg-zinc-50 text-zinc-900'
              }`}
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => {
                  localStorage.setItem('wispr_ai_api_key', apiKey.trim());
                  setShowApiModal(false);
                }}
                className={`rounded-lg px-4 py-1.5 text-xs font-medium cursor-pointer ${
                  isDark
                    ? 'bg-zinc-100 text-zinc-900 hover:bg-white'
                    : 'bg-zinc-900 text-white hover:bg-zinc-800'
                }`}
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default function App() {
  const [showIntro, setShowIntro] = useState(true);

  return (
    <ReactFlowProvider>
      {showIntro && <IntroLoader onComplete={() => setShowIntro(false)} />}
      <CanvasWorkspace />
    </ReactFlowProvider>
  );
}
