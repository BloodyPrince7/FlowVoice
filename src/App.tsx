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
  GitBranch,
  Database,
  User,
  StickyNote,
  LayoutGrid,
  ArrowRight,
  ArrowDown,
  Undo2,
  Trash2,
  Code2,
  Download,
  Sun,
  Moon,
  Check,
  Copy,
  KeyRound,
  Send,
  Globe,
  Workflow,
  MessageSquareText,
  Sparkles,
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
      const baseStroke = (e.style?.stroke as string) || '#8b5cf6';
      return {
        ...e,
        type: 'smoothstep',
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: isHovered ? '#0d99ff' : baseStroke,
          width: 18,
          height: 18,
        },
        labelStyle: {
          fill: themeMode === 'dark' ? '#f8fafc' : '#0f172a',
          fontWeight: 600,
          fontSize: 11,
        },
        labelBgStyle: {
          fill: themeMode === 'dark' ? '#1e1b2e' : '#f1f5f9',
          fillOpacity: 0.92,
        },
        labelBgPadding: [6, 3] as [number, number],
        labelBgBorderRadius: 6,
        style: {
          ...e.style,
          stroke: isHovered ? '#0d99ff' : baseStroke,
          strokeWidth: isHovered ? 3.2 : (e.style?.strokeWidth as number) || 2,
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
        return `Arrow: ${src} → ${tgt}`;
      }
    }
    if (selectedNodes.length === 1) {
      return `Selected: ${selectedNodes[0].data.label}`;
    }
    if (selectedNodes.length > 1) {
      return `${selectedNodes.length} Nodes Selected`;
    }
    if (hoveredNodeId) {
      const hovered = nodes.find((n) => n.id === hoveredNodeId);
      if (hovered) return `Target: ${hovered.data.label}`;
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
                x: basePos.x + idx * 230,
                y: basePos.y,
              },
              data: {
                label: newNode.label,
                shape: newNode.shape,
                color: newNode.color,
              },
            });
          });
        }

        if (mutation.addEdges?.length) {
          mutation.addEdges.forEach((edgeSpec, idx) => {
            const strokeHex = edgeSpec.color ? EDGE_COLORS[edgeSpec.color] : '#8b5cf6';
            nextEdges.push({
              id: `e_${Date.now()}_${idx}`,
              source: edgeSpec.source,
              target: edgeSpec.target,
              label: edgeSpec.label,
              animated: edgeSpec.animated ?? true,
              style: {
                stroke: strokeHex,
                strokeWidth: 2,
                ...(edgeSpec.dashed ? { strokeDasharray: '6 4' } : {}),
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
            const maxX = Math.max(...memberNodes.map((n) => n.position.x + 200));
            const maxY = Math.max(...memberNodes.map((n) => n.position.y + 85));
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
                color,
                groupWidth: Math.max(280, maxX - minX + pad * 2),
                groupHeight: Math.max(150, maxY - minY + pad * 2 + 10),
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

      // Save AI Explanation into the AI Side Panel
      if (mutation.explanation || mutation.summary) {
        const newItem: AiResponseItem = {
          id: `ai_${Date.now()}`,
          timestamp: new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          }),
          prompt: spokenPrompt,
          summary: mutation.summary || 'Diagram Explanation',
          explanation: mutation.explanation || mutation.summary,
        };
        setAiResponses((prev) => [newItem, ...prev]);

        // Auto-open the AI panel if user explicitly asked an explanation/question or if there were no graph changes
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
      setStatusMessage('AI is thinking...');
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
        setStatusMessage(`AI Error: ${err?.message || 'Failed to process command'}`);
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
            animated: true,
            style: { stroke: '#8b5cf6', strokeWidth: 2 },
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
        isDark ? 'bg-[#121216] text-slate-100' : 'theme-light bg-[#f8fafc] text-slate-900'
      }`}
    >
      {/* MINIMAL TOP BAR */}
      <header className="pointer-events-none absolute top-3.5 left-4 right-4 z-30 flex items-center justify-between">
        {/* Top-Left: Clean App Brand */}
        <div
          className={`pointer-events-auto flex items-center gap-2 rounded-xl border px-3 py-1.5 shadow-lg backdrop-blur-md ${
            isDark ? 'border-white/10 bg-[#1a1a22]/90' : 'border-slate-200 bg-white/95'
          }`}
        >
          <Workflow className="h-4 w-4 text-violet-400" />
          <span className="text-xs font-semibold tracking-tight">FlowVoice</span>
        </div>

        {/* Top-Center: Clean Canvas Tool Dock */}
        <div
          className={`pointer-events-auto flex items-center gap-0.5 rounded-xl border px-2 py-1 shadow-lg backdrop-blur-md ${
            isDark ? 'border-white/10 bg-[#1a1a22]/90' : 'border-slate-200 bg-white/95'
          }`}
        >
          <span
            className={`flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium ${
              isDark ? 'bg-white/10 text-white' : 'bg-slate-100 text-slate-900'
            }`}
            title="Select / Point & Speak"
          >
            <MousePointer className="h-3.5 w-3.5" />
          </span>

          <div className={`mx-1 h-4 w-px ${isDark ? 'bg-white/10' : 'bg-slate-200'}`} />

          <button
            onClick={() => handleQuickAddNode('process', 'Process', 'violet')}
            className={`rounded-lg p-1.5 transition cursor-pointer ${
              isDark ? 'hover:bg-white/10 text-slate-300' : 'hover:bg-slate-100 text-slate-700'
            }`}
            title="Rectangle / Process"
          >
            <Square className="h-4 w-4" />
          </button>
          <button
            onClick={() => handleQuickAddNode('decision', 'Condition?', 'amber')}
            className={`rounded-lg p-1.5 transition cursor-pointer ${
              isDark ? 'hover:bg-white/10 text-slate-300' : 'hover:bg-slate-100 text-slate-700'
            }`}
            title="Diamond / Decision"
          >
            <GitBranch className="h-4 w-4" />
          </button>
          <button
            onClick={() => handleQuickAddNode('database', 'Database', 'cyan')}
            className={`rounded-lg p-1.5 transition cursor-pointer ${
              isDark ? 'hover:bg-white/10 text-slate-300' : 'hover:bg-slate-100 text-slate-700'
            }`}
            title="Database"
          >
            <Database className="h-4 w-4" />
          </button>
          <button
            onClick={() => handleQuickAddNode('actor', 'User', 'emerald')}
            className={`rounded-lg p-1.5 transition cursor-pointer ${
              isDark ? 'hover:bg-white/10 text-slate-300' : 'hover:bg-slate-100 text-slate-700'
            }`}
            title="User / Actor"
          >
            <User className="h-4 w-4" />
          </button>
          <button
            onClick={() => handleQuickAddNode('sticky', 'Note', 'amber')}
            className={`rounded-lg p-1.5 transition cursor-pointer ${
              isDark ? 'hover:bg-white/10 text-slate-300' : 'hover:bg-slate-100 text-slate-700'
            }`}
            title="Sticky Note"
          >
            <StickyNote className="h-4 w-4" />
          </button>

          <div className={`mx-1 h-4 w-px ${isDark ? 'bg-white/10' : 'bg-slate-200'}`} />

          <button
            onClick={() => {
              pushUndoSnapshot(nodes, edges);
              setNodes((nds) => applyAutoLayout(nds, edges, 'LR'));
              setTimeout(() => fitView({ padding: 0.28, duration: 360 }), 50);
            }}
            className={`flex items-center gap-0.5 rounded-lg p-1.5 transition cursor-pointer ${
              isDark ? 'hover:bg-white/10 text-slate-300' : 'hover:bg-slate-100 text-slate-700'
            }`}
            title="Auto-Layout Horizontal"
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            <ArrowRight className="h-3 w-3" />
          </button>
          <button
            onClick={() => {
              pushUndoSnapshot(nodes, edges);
              setNodes((nds) => applyAutoLayout(nds, edges, 'TB'));
              setTimeout(() => fitView({ padding: 0.28, duration: 360 }), 50);
            }}
            className={`flex items-center gap-0.5 rounded-lg p-1.5 transition cursor-pointer ${
              isDark ? 'hover:bg-white/10 text-slate-300' : 'hover:bg-slate-100 text-slate-700'
            }`}
            title="Auto-Layout Vertical"
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            <ArrowDown className="h-3 w-3" />
          </button>

          <div className={`mx-1 h-4 w-px ${isDark ? 'bg-white/10' : 'bg-slate-200'}`} />

          <button
            onClick={handleUndo}
            disabled={history.length === 0}
            className={`rounded-lg p-1.5 transition cursor-pointer disabled:opacity-30 ${
              isDark ? 'hover:bg-white/10 text-slate-300' : 'hover:bg-slate-100 text-slate-700'
            }`}
            title="Undo (Ctrl+Z)"
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            onClick={() => {
              pushUndoSnapshot(nodes, edges);
              setNodes([]);
              setEdges([]);
            }}
            className={`rounded-lg p-1.5 transition cursor-pointer ${
              isDark ? 'hover:bg-rose-500/20 text-rose-400' : 'hover:bg-rose-50 text-rose-600'
            }`}
            title="Clear Canvas"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>

        {/* Top-Right: AI Explain Panel Toggle, AI Key, Export, Theme */}
        <div
          className={`pointer-events-auto flex items-center gap-1.5 rounded-xl border px-2 py-1 shadow-lg backdrop-blur-md ${
            isDark ? 'border-white/10 bg-[#1a1a22]/90' : 'border-slate-200 bg-white/95'
          }`}
        >
          <button
            onClick={() => {
              setShowAiPanel((prev) => !prev);
              setHasUnreadAi(false);
            }}
            className={`relative flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
              showAiPanel
                ? 'bg-violet-600 text-white'
                : isDark
                ? 'hover:bg-white/10 text-slate-300'
                : 'hover:bg-slate-100 text-slate-700'
            }`}
            title="Toggle AI Explanation & Q&A Side Panel"
          >
            <MessageSquareText className="h-3.5 w-3.5" />
            <span>AI Response</span>
            {hasUnreadAi && (
              <span className="h-2 w-2 rounded-full bg-violet-400 animate-ping" />
            )}
          </button>

          <button
            onClick={() => setShowApiModal(true)}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
              apiKey
                ? 'bg-emerald-500/15 text-emerald-400'
                : isDark
                ? 'hover:bg-white/10 text-slate-300'
                : 'hover:bg-slate-100 text-slate-700'
            }`}
            title="Connect Gemini / OpenAI / Groq API Key"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                apiKey ? 'bg-emerald-400' : 'bg-amber-400'
              }`}
            />
            <KeyRound className="h-3.5 w-3.5" />
            <span>{apiKey ? 'AI Connected' : 'AI Key'}</span>
          </button>

          <button
            onClick={() => setShowCodeModal(true)}
            className={`flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium transition cursor-pointer ${
              isDark ? 'hover:bg-white/10 text-slate-300' : 'hover:bg-slate-100 text-slate-700'
            }`}
            title="Export Mermaid / JSON"
          >
            <Code2 className="h-3.5 w-3.5" />
            <span>Export</span>
          </button>

          <button
            onClick={() => setThemeMode(isDark ? 'light' : 'dark')}
            className={`rounded-lg p-1.5 transition cursor-pointer ${
              isDark ? 'hover:bg-white/10 text-slate-300' : 'hover:bg-slate-100 text-slate-700'
            }`}
            title="Toggle Theme"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* COLLAPSIBLE AI EXPLANATION & Q&A SIDE PANEL */}
      {showAiPanel && (
        <aside
          className={`absolute top-16 right-4 z-30 flex max-h-[76vh] w-88 flex-col rounded-2xl border shadow-2xl backdrop-blur-xl transition-all ${
            isDark ? 'border-white/10 bg-[#181822]/95' : 'border-slate-200 bg-white/95'
          }`}
        >
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-violet-400" />
              <span className="text-xs font-semibold">AI Diagram Explanation</span>
            </div>
            <div className="flex items-center gap-2">
              {nodes.length > 0 && (
                <button
                  onClick={() =>
                    handleRunCommand(
                      selectedNodes.length === 1
                        ? `Explain what the "${selectedNodes[0].data.label}" step does in this diagram in simple Hinglish`
                        : 'Bhai is poore diagram ka step-by-step logic simple Hinglish mein explain kar de'
                    )
                  }
                  disabled={isProcessingVoice}
                  className="flex items-center gap-1 rounded-lg bg-violet-600/20 hover:bg-violet-600 px-2 py-1 text-[11px] font-semibold text-violet-300 hover:text-white transition cursor-pointer"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>{selectedNodes.length === 1 ? 'Explain Node' : 'Explain Diagram'}</span>
                </button>
              )}
              <button
                onClick={() => setShowAiPanel(false)}
                className="text-xs opacity-60 hover:opacity-100 cursor-pointer px-1"
              >
                ✕
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
            {aiResponses.length === 0 ? (
              <div className="py-8 text-center text-xs opacity-65 space-y-2">
                <MessageSquareText className="mx-auto h-6 w-6 opacity-40" />
                <p>
                  Ask anything about your diagram by voice or text (e.g.,{' '}
                  <span className="font-mono text-violet-400">
                    "bhai ye diagram explain krde"
                  </span>
                  ), or click <strong>Explain Diagram</strong> above.
                </p>
              </div>
            ) : (
              aiResponses.map((item) => (
                <div
                  key={item.id}
                  className={`rounded-xl border p-3 text-xs space-y-2 ${
                    isDark
                      ? 'border-white/10 bg-white/[0.03]'
                      : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-mono text-[11px] text-violet-400">
                      🎙️ "{item.prompt}"
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => speakTextAloud(item.explanation)}
                        className="rounded p-1 hover:bg-white/10 opacity-70 hover:opacity-100 cursor-pointer"
                        title="Listen to explanation"
                      >
                        <Volume2 className="h-3.5 w-3.5 text-sky-400" />
                      </button>
                      <span className="text-[10px] opacity-50">{item.timestamp}</span>
                    </div>
                  </div>

                  <div className="font-semibold text-emerald-400">{item.summary}</div>

                  <div
                    className={`whitespace-pre-line leading-relaxed text-[12px] ${
                      isDark ? 'text-slate-300' : 'text-slate-700'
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

      {/* CONTEXTUAL FLOATING NODE INSPECTOR (Visible when 1+ nodes selected and AI panel closed) */}
      {selectedNodes.length > 0 && !showAiPanel && (
        <div
          className={`absolute top-16 right-4 z-30 w-56 rounded-2xl border p-3 shadow-xl backdrop-blur-md ${
            isDark ? 'border-white/10 bg-[#1a1a22]/95' : 'border-slate-200 bg-white/95'
          }`}
        >
          {selectedNodes.length === 1 && (
            <div className="mb-2.5">
              <label className="block text-[10px] font-semibold uppercase tracking-wider opacity-50 mb-1">
                Label
              </label>
              <input
                value={selectedNodes[0].data.label}
                onChange={(e) => handleNodeLabelChange(selectedNodes[0].id, e.target.value)}
                className={`w-full rounded-lg border px-2.5 py-1 text-xs outline-none focus:border-[#0d99ff] ${
                  isDark
                    ? 'border-white/10 bg-black/40 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-900'
                }`}
              />
            </div>
          )}

          <div className="mb-2.5">
            <label className="block text-[10px] font-semibold uppercase tracking-wider opacity-50 mb-1">
              Shape
            </label>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: 'process', label: 'Box' },
                  { id: 'decision', label: 'Diamond' },
                  { id: 'database', label: 'DB' },
                  { id: 'actor', label: 'Actor' },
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
                  className={`rounded-md border px-1.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                    selectedNodes[0]?.data.shape === sh.id
                      ? 'border-[#0d99ff] bg-[#0d99ff]/20 text-[#0d99ff]'
                      : isDark
                      ? 'border-white/10 hover:bg-white/5'
                      : 'border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {sh.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider opacity-50 mb-1.5">
              Color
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
                  className={`h-5 w-5 rounded-full border transition-transform hover:scale-110 cursor-pointer ${
                    selectedNodes[0]?.data.color === cKey
                      ? 'border-white ring-2 ring-[#0d99ff] scale-110'
                      : 'border-transparent'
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
            size={1.5}
            color={isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.18)'}
          />
          <Controls
            position="bottom-left"
            className={`!rounded-xl !border !shadow-md ${
              isDark
                ? '!border-white/10 !bg-[#1a1a22] [&>button]:!bg-[#1a1a22] [&>button]:!text-slate-300 [&>button]:!border-white/10'
                : '!border-slate-200 !bg-white'
            }`}
          />
        </ReactFlow>
      </div>

      {/* CLEAN BOTTOM-CENTER VOICE & COMMAND BAR */}
      <div className="pointer-events-none absolute bottom-5 left-1/2 z-30 w-full max-w-2xl -translate-x-1/2 px-4">
        <div className="pointer-events-auto flex flex-col items-center gap-1.5">
          {(activeTargetChip || statusMessage) && (
            <div className="flex items-center gap-2 text-[11px]">
              {activeTargetChip && (
                <span className="rounded-full bg-[#0d99ff] px-2.5 py-0.5 font-medium text-white shadow-sm">
                  {activeTargetChip}
                </span>
              )}
              {statusMessage && (
                <span
                  className={`rounded-full border px-2.5 py-0.5 ${
                    isDark
                      ? 'border-white/10 bg-[#1a1a22]/90 text-slate-300'
                      : 'border-slate-200 bg-white/90 text-slate-600'
                  }`}
                >
                  {statusMessage}
                </span>
              )}
            </div>
          )}

          <div
            className={`flex w-full items-center gap-2 rounded-2xl border p-1.5 shadow-2xl backdrop-blur-xl transition-all ${
              isListeningMic
                ? 'border-rose-500 bg-[#1e1524]/95'
                : isDark
                ? 'border-white/15 bg-[#181820]/95 focus-within:border-violet-500/70'
                : 'border-slate-300 bg-white/95 focus-within:border-violet-500'
            }`}
          >
            {/* Mic Button */}
            <button
              onClick={toggleBrowserMic}
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition cursor-pointer ${
                isListeningMic
                  ? 'bg-rose-500 text-white animate-pulse'
                  : 'bg-violet-600 hover:bg-violet-500 text-white'
              }`}
              title="Voice Input (Browser Mic)"
            >
              {isListeningMic ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>

            {/* HI / EN Language Toggle for Speech */}
            <button
              onClick={() => setSpeechLang(speechLang === 'hi-IN' ? 'en-US' : 'hi-IN')}
              className={`flex h-9 items-center gap-1 rounded-xl border px-2 text-[11px] font-semibold transition cursor-pointer ${
                isDark
                  ? 'border-white/10 bg-white/5 hover:bg-white/10 text-slate-300'
                  : 'border-slate-200 bg-slate-100 hover:bg-slate-200 text-slate-700'
              }`}
              title="Toggle Voice Language (Hindi / English)"
            >
              <Globe className="h-3 w-3 opacity-70" />
              <span>{speechLang === 'hi-IN' ? 'HI' : 'EN'}</span>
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
              placeholder='Speak to draw or ask (e.g. "Palindrome flowchart" or "bhai ye diagram explain krde")'
              className={`flex-1 bg-transparent px-1 text-sm outline-none ${
                isDark
                  ? 'text-white placeholder:text-slate-500'
                  : 'text-slate-900 placeholder:text-slate-400'
              }`}
            />

            {/* Submit */}
            <button
              onClick={() => handleRunCommand()}
              disabled={!voiceInput.trim() || isProcessingVoice}
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition cursor-pointer disabled:opacity-30 ${
                isDark
                  ? 'bg-white/10 hover:bg-white/20 text-white'
                  : 'bg-slate-900 hover:bg-slate-800 text-white'
              }`}
              title="Execute Command"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* EXPORT MODAL */}
      {showCodeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
          <div
            className={`w-full max-w-lg rounded-2xl border p-5 shadow-2xl ${
              isDark
                ? 'border-white/15 bg-[#181822] text-slate-100'
                : 'border-slate-200 bg-white text-slate-900'
            }`}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Export Diagram (Mermaid & JSON)</h3>
              <button
                onClick={() => setShowCodeModal(false)}
                className="text-xs opacity-60 hover:opacity-100 cursor-pointer"
              >
                ✕
              </button>
            </div>
            <pre
              className={`mt-3 max-h-64 overflow-auto rounded-xl border p-3.5 font-mono text-xs ${
                isDark
                  ? 'border-white/10 bg-black/50 text-emerald-300'
                  : 'border-slate-200 bg-slate-900 text-emerald-300'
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
                className="flex items-center gap-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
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
                className={`flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                  isDark ? 'border-white/15 hover:bg-white/10' : 'border-slate-300 hover:bg-slate-100'
                }`}
              >
                <Download className="h-3.5 w-3.5" />
                <span>JSON</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* AI API KEY MODAL */}
      {showApiModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
          <div
            className={`w-full max-w-md rounded-2xl border p-5 shadow-2xl ${
              isDark
                ? 'border-white/15 bg-[#181822] text-slate-100'
                : 'border-slate-200 bg-white text-slate-900'
            }`}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Connect AI API Key</h3>
              <button
                onClick={() => setShowApiModal(false)}
                className="text-xs opacity-60 hover:opacity-100 cursor-pointer"
              >
                ✕
              </button>
            </div>
            <p className="mt-1.5 text-xs opacity-70 leading-relaxed">
              Paste a <strong>Groq</strong> (<code>gsk_...</code>), <strong>Gemini</strong> (<code>AIza...</code>), or <strong>OpenAI</strong> (<code>sk-...</code>) key for live AI diagram generation in Hindi, Hinglish, and English.
            </p>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => {
                setApiKey(e.target.value);
                localStorage.setItem('wispr_ai_api_key', e.target.value.trim());
              }}
              placeholder="gsk_... / AIzaSy... / sk-..."
              className={`mt-3 w-full rounded-xl border px-3 py-2 text-xs font-mono outline-none focus:border-violet-500 ${
                isDark
                  ? 'border-white/15 bg-black/40 text-white'
                  : 'border-slate-300 bg-slate-50 text-slate-900'
              }`}
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => {
                  localStorage.setItem('wispr_ai_api_key', apiKey.trim());
                  setShowApiModal(false);
                }}
                className="rounded-xl bg-violet-600 hover:bg-violet-500 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Save Key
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
