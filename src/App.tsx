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
  VolumeX,
  Play,
  Square as StopIcon,
  FileCode2,
  Share2,
  Download,
  AlertTriangle,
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
import {
  executeSpatialVoiceCommand,
  getResolvedApiKey,
  synthesizeArtifactFromDiagram,
} from './services/spatialVoiceEngine';
import {
  encodeGraphToUrl,
  decodeGraphFromUrlHash,
  computeSimulationOrder,
  computeDownstreamAffectedNodes,
  generateBomRows,
  generateBomCsv,
  downloadSvgFile,
  downloadPngFile,
} from './utils/exportAndSimulate';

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

  // Query-triggered AI Explanation Box & Auto-TTS Mute State
  const [activeExplanation, setActiveExplanation] = useState<AiResponseItem | null>(null);
  const [isSpeechMuted, setIsSpeechMuted] = useState(false);

  // Live Step-by-Step Flow Simulation & Fault Analysis State
  const [simOrder, setSimOrder] = useState<string[]>([]);
  const [simStepIdx, setSimStepIdx] = useState<number>(-1);
  const [faultAffectedIds, setFaultAffectedIds] = useState<Set<string>>(new Set());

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

  // Modals: Export (Multi-tab), Paste Code/Notes, API Key
  const [showCodeModal, setShowCodeModal] = useState(false);
  const [exportTab, setExportTab] = useState<'share' | 'bom' | 'synthesize' | 'mermaid'>('share');
  const [synthFormat, setSynthFormat] = useState<'python' | 'arduino' | 'notes'>('python');
  const [synthesizedOutput, setSynthesizedOutput] = useState<string>('');
  const [isSynthesizing, setIsSynthesizing] = useState(false);

  const [showPasteModal, setShowPasteModal] = useState(false);
  const [pastedCodeDraft, setPastedCodeDraft] = useState('');

  const [showApiModal, setShowApiModal] = useState(false);
  const [apiKey, setApiKey] = useState<string>(() => getResolvedApiKey());
  const [copiedFlag, setCopiedFlag] = useState<string | null>(null);

  const voiceInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<any>(null);

  // Load shared diagram from URL hash (#graph=...) on initial boot
  useEffect(() => {
    const shared = decodeGraphFromUrlHash();
    if (shared && shared.nodes.length > 0) {
      setNodes(shared.nodes);
      setEdges(shared.edges);
      setStatusMessage(`Loaded shared diagram (${shared.nodes.length} components)`);
      setTimeout(() => fitView({ padding: 0.28, duration: 360 }), 120);
    }
  }, [setNodes, setEdges, fitView]);

  // Step-by-Step Flow Simulation Timer
  const isSimulating = simStepIdx >= 0 && simOrder.length > 0;
  const activeSimNodeId = isSimulating ? simOrder[simStepIdx] : null;

  useEffect(() => {
    if (!isSimulating) return;
    const activeNode = nodes.find((n) => n.id === activeSimNodeId);
    if (activeNode) {
      const specText = activeNode.data.subtitle ? ` (${activeNode.data.subtitle})` : '';
      setStatusMessage(
        `Simulating Step ${simStepIdx + 1}/${simOrder.length}: ${activeNode.data.label}${specText}`
      );
    }

    const timer = setTimeout(() => {
      if (simStepIdx + 1 < simOrder.length) {
        setSimStepIdx((prev) => prev + 1);
      } else {
        setSimStepIdx(-1);
        setSimOrder([]);
        setStatusMessage('Simulation complete');
      }
    }, 1450);

    return () => clearTimeout(timer);
  }, [isSimulating, simStepIdx, simOrder, activeSimNodeId, nodes]);

  const toggleSimulation = useCallback(() => {
    if (isSimulating) {
      setSimStepIdx(-1);
      setSimOrder([]);
      setStatusMessage('Simulation stopped');
      return;
    }
    const order = computeSimulationOrder(nodes, edges);
    if (order.length === 0) return;
    setFaultAffectedIds(new Set());
    setSimOrder(order);
    setSimStepIdx(0);
  }, [isSimulating, nodes, edges]);

  const pushUndoSnapshot = useCallback((currNodes: FlowNode[], currEdges: FlowEdge[]) => {
    setHistory((prev) => [...prev.slice(-20), { nodes: currNodes, edges: currEdges }]);
  }, []);

  const handleUndo = useCallback(() => {
    setHistory((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setNodes(last.nodes);
      setEdges(last.edges);
      setFaultAffectedIds(new Set());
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

  const handleNodeSubtitleChange = useCallback(
    (nodeId: string, newSub: string) => {
      setNodes((nds) =>
        nds.map((n) =>
          n.id === nodeId ? { ...n, data: { ...n.data, subtitle: newSub || undefined } } : n
        )
      );
    },
    [setNodes]
  );

  const decoratedNodes = useMemo(() => {
    return nodes.map((n) => {
      const isNodeSimulating = n.id === activeSimNodeId;
      const isNodeFaulted = faultAffectedIds.has(n.id);
      return {
        ...n,
        data: {
          ...n.data,
          styleMode,
          themeMode,
          isHovered: n.id === hoveredNodeId,
          isSimulating: isNodeSimulating,
          simStepNumber: isNodeSimulating ? simStepIdx + 1 : undefined,
          isFaulted: isNodeFaulted,
          onLabelChange: handleNodeLabelChange,
        },
      };
    });
  }, [
    nodes,
    styleMode,
    themeMode,
    hoveredNodeId,
    activeSimNodeId,
    simStepIdx,
    faultAffectedIds,
    handleNodeLabelChange,
  ]);

  const decoratedEdges = useMemo(() => {
    return edges.map((e) => {
      const isHovered = e.id === hoveredEdgeId;
      const isSimEdge = isSimulating && (e.source === activeSimNodeId || e.target === activeSimNodeId);
      const isFaultEdge = faultAffectedIds.has(e.source) && faultAffectedIds.has(e.target);

      const baseStroke = isFaultEdge
        ? '#e11d48'
        : isSimEdge
        ? '#10b981'
        : (e.style?.stroke as string) || '#71717a';

      return {
        ...e,
        type: 'smoothstep',
        animated: isSimEdge || isFaultEdge,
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
          strokeWidth: isHovered || isSimEdge || isFaultEdge ? 2.2 : 1.5,
        },
      };
    });
  }, [edges, hoveredEdgeId, themeMode, isSimulating, activeSimNodeId, faultAffectedIds]);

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
        Boolean(
          mutation.groupSelection &&
            Array.isArray(mutation.groupSelection.nodeIds) &&
            mutation.groupSelection.nodeIds.length > 0
        );

      if (hasGraphChanges) {
        pushUndoSnapshot(nodes, edges);
        setFaultAffectedIds(new Set());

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
                ...(upd.subtitle !== undefined ? { subtitle: upd.subtitle } : {}),
                ...(upd.shape ? { shape: upd.shape } : {}),
                ...(upd.color ? { color: upd.color } : {}),
              },
            };
          });
        }

        if (mutation.addNodes?.length) {
          const basePos = spatialContext.cursorCanvasPos || { x: 240, y: 200 };
          mutation.addNodes.forEach((newNode, idx) => {
            if (!newNode) return;
            nextNodes.push({
              id: String(newNode.id || `node_${Date.now()}_${idx}`),
              type: 'custom',
              position: newNode.position || {
                x: basePos.x + idx * 220,
                y: basePos.y,
              },
              data: {
                label: String(newNode.label || 'Component'),
                subtitle: newNode.subtitle ? String(newNode.subtitle) : undefined,
                shape: newNode.shape || 'process',
                color: newNode.color || 'slate',
              },
            });
          });
        }

        if (mutation.addEdges?.length) {
          mutation.addEdges.forEach((edgeSpec, idx) => {
            if (!edgeSpec || !edgeSpec.source || !edgeSpec.target) return;
            const strokeHex =
              edgeSpec.color && EDGE_COLORS[edgeSpec.color]
                ? EDGE_COLORS[edgeSpec.color]
                : '#71717a';
            nextEdges.push({
              id: `e_${Date.now()}_${idx}`,
              source: String(edgeSpec.source),
              target: String(edgeSpec.target),
              label: edgeSpec.label ? String(edgeSpec.label) : undefined,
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

        if (
          mutation.groupSelection &&
          Array.isArray(mutation.groupSelection.nodeIds) &&
          mutation.groupSelection.nodeIds.length > 0
        ) {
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
                label: String(label || 'Group'),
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

      // Highlight downstream fault impact if fault analysis was triggered
      const lowerPrompt = (spokenPrompt || '').toLowerCase();
      const isFaultQuery =
        Boolean(mutation.faultRootNodeId) ||
        lowerPrompt.includes('fault') ||
        lowerPrompt.includes('fail') ||
        lowerPrompt.includes('kharab') ||
        lowerPrompt.includes('break');

      if (isFaultQuery) {
        const rootFaultId =
          mutation.faultRootNodeId ||
          spatialContext.selectedNodeIds[0] ||
          spatialContext.hoveredNodeId;
        if (rootFaultId) {
          setFaultAffectedIds(computeDownstreamAffectedNodes(rootFaultId, edges));
        }
      }

      const isExplanationQuery =
        Boolean(mutation.isExplanationQuery) ||
        isFaultQuery ||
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

      if (isExplanationQuery && (mutation.explanation || mutation.summary)) {
        const spokenText = (mutation.explanation || mutation.summary).replace(/[*#`]/g, '');
        const newItem: AiResponseItem = {
          id: `ai_${Date.now()}`,
          timestamp: new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          }),
          prompt: spokenPrompt,
          summary: mutation.summary || 'Explanation',
          explanation: spokenText,
        };
        setActiveExplanation(newItem);

        if (!isSpeechMuted && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
          const utterance = new SpeechSynthesisUtterance(spokenText);
          utterance.lang = 'en-US';
          utterance.rate = 1.03;
          window.speechSynthesis.speak(utterance);
        }
      } else if (hasGraphChanges) {
        setActiveExplanation(null);
        if ('speechSynthesis' in window) {
          window.speechSynthesis.cancel();
        }
      }
    },
    [
      nodes,
      edges,
      spatialContext,
      isSpeechMuted,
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

      // Local voice shortcut for simulation
      if (/^(simulate|run simulation|start simulation|simulate diagram)$/i.test(text)) {
        toggleSimulation();
        if (!overrideText) setVoiceInput('');
        return;
      }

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
    [
      voiceInput,
      isProcessingVoice,
      nodes,
      edges,
      spatialContext,
      apiKey,
      applyGraphMutation,
      toggleSimulation,
    ]
  );

  // Trigger What-If Fault Analysis on selected node
  const handleRunFaultCheck = useCallback(() => {
    if (selectedNodes.length === 0) return;
    const target = selectedNodes[0];
    setFaultAffectedIds(computeDownstreamAffectedNodes(target.id, edges));
    handleRunCommand(
      `What-If Fault Analysis: What happens to the rest of the system if "${target.data.label}" fails or malfunctions?`
    );
  }, [selectedNodes, edges, handleRunCommand]);

  // Synthesize Python / Arduino / Study Notes inside Export Modal
  const handleSynthesizeArtifact = useCallback(
    async (fmt: 'python' | 'arduino' | 'notes') => {
      setSynthFormat(fmt);
      if (nodes.length === 0) {
        setSynthesizedOutput('// Draw or generate a diagram on the canvas first.');
        return;
      }
      setIsSynthesizing(true);
      try {
        const result = await synthesizeArtifactFromDiagram(nodes, edges, fmt, apiKey);
        setSynthesizedOutput(result);
      } catch (err: any) {
        setSynthesizedOutput(`// Error: ${err?.message || 'Synthesis failed'}`);
      } finally {
        setIsSynthesizing(false);
      }
    },
    [nodes, edges, apiKey]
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
        // If multi-line code or notes pasted onto canvas, convert directly to diagram
        if (pastedText.includes('\n') && pastedText.trim().length > 25) {
          handleRunCommand(
            `Convert the following pasted source code or technical notes into a complete diagram:\n${pastedText.trim()}`
          );
          return;
        }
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

  const toggleMuteSpeech = () => {
    setIsSpeechMuted((prev) => {
      const nextMuted = !prev;
      if ('speechSynthesis' in window) {
        if (nextMuted) {
          window.speechSynthesis.cancel();
        } else if (activeExplanation) {
          window.speechSynthesis.cancel();
          const utterance = new SpeechSynthesisUtterance(activeExplanation.explanation);
          utterance.lang = 'en-US';
          utterance.rate = 1.03;
          window.speechSynthesis.speak(utterance);
        }
      }
      return nextMuted;
    });
  };

  const triggerCopyFeedback = (key: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedFlag(key);
    setTimeout(() => setCopiedFlag(null), 1800);
  };

  const mermaidCode = useMemo(() => generateMermaidCode(nodes, edges, 'LR'), [nodes, edges]);
  const bomRows = useMemo(() => generateBomRows(nodes, edges), [nodes, edges]);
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

        {/* Top-Center: Geometric Shape, Layout & Flow Simulator Dock (Mathematically Centered) */}
        <div
          className={`pointer-events-auto absolute left-1/2 -translate-x-1/2 flex items-center gap-0.5 rounded-lg border px-1.5 py-1 shadow-sm ${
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
            onClick={() => handleQuickAddNode('process', 'Block', 'slate')}
            className={`rounded-md p-1.5 transition cursor-pointer ${
              isDark ? 'hover:bg-zinc-800 text-zinc-300' : 'hover:bg-zinc-100 text-zinc-700'
            }`}
            title="Component Block"
          >
            <Square className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => handleQuickAddNode('decision', 'Condition?', 'amber')}
            className={`rounded-md p-1.5 transition cursor-pointer ${
              isDark ? 'hover:bg-zinc-800 text-zinc-300' : 'hover:bg-zinc-100 text-zinc-700'
            }`}
            title="Condition / Comparator Diamond"
          >
            <Diamond className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => handleQuickAddNode('database', 'Storage', 'cyan')}
            className={`rounded-md p-1.5 transition cursor-pointer ${
              isDark ? 'hover:bg-zinc-800 text-zinc-300' : 'hover:bg-zinc-100 text-zinc-700'
            }`}
            title="Storage / Capacitor / Reservoir"
          >
            <Database className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => handleQuickAddNode('actor', 'Source', 'emerald')}
            className={`rounded-md p-1.5 transition cursor-pointer ${
              isDark ? 'hover:bg-zinc-800 text-zinc-300' : 'hover:bg-zinc-100 text-zinc-700'
            }`}
            title="Source / Terminal"
          >
            <CircleDot className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => handleQuickAddNode('sticky', 'Spec Note', 'amber')}
            className={`rounded-md p-1.5 transition cursor-pointer ${
              isDark ? 'hover:bg-zinc-800 text-zinc-300' : 'hover:bg-zinc-100 text-zinc-700'
            }`}
            title="Formula / Note"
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

          {/* Step-by-Step Signal / Flow Simulator Button */}
          <button
            onClick={toggleSimulation}
            disabled={nodes.length === 0}
            className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition cursor-pointer disabled:opacity-30 ${
              isSimulating
                ? 'bg-emerald-900/60 text-emerald-300 border border-emerald-700/60'
                : isDark
                ? 'hover:bg-zinc-800 text-zinc-300'
                : 'hover:bg-zinc-100 text-zinc-700'
            }`}
            title="Step-by-Step Signal / Flow Simulation"
          >
            {isSimulating ? (
              <>
                <StopIcon className="h-3 w-3 fill-current" />
                <span>Stop</span>
              </>
            ) : (
              <>
                <Play className="h-3 w-3 fill-current" />
                <span>Simulate</span>
              </>
            )}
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
              setFaultAffectedIds(new Set());
              setActiveExplanation(null);
            }}
            className={`rounded-md p-1.5 transition cursor-pointer ${
              isDark ? 'hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200' : 'hover:bg-zinc-100 text-zinc-600'
            }`}
            title="Clear Canvas"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Top-Right: Paste Code, API Key, Export & Share, Theme */}
        <div
          className={`pointer-events-auto flex items-center gap-1 rounded-lg border px-1.5 py-1 shadow-sm ${
            isDark ? 'border-zinc-800 bg-[#18181b]' : 'border-zinc-200 bg-white'
          }`}
        >
          <button
            onClick={() => setShowPasteModal(true)}
            className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition cursor-pointer ${
              isDark ? 'hover:bg-zinc-800 text-zinc-300' : 'hover:bg-zinc-100 text-zinc-700'
            }`}
            title="Paste Code or Notes to Generate Diagram"
          >
            <FileCode2 className="h-3.5 w-3.5" />
            <span>Code → Diagram</span>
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

      {/* CONTEXTUAL FLOATING NODE INSPECTOR */}
      {selectedNodes.length > 0 && (
        <div
          className={`absolute top-14 right-4 z-30 w-56 rounded-xl border p-3 shadow-lg ${
            isDark ? 'border-zinc-800 bg-[#18181b]' : 'border-zinc-200 bg-white'
          }`}
        >
          {selectedNodes.length === 1 && (
            <>
              <div className="mb-2">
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

              <div className="mb-2.5">
                <label className="block text-[10px] font-medium uppercase tracking-wider text-zinc-500 mb-1">
                  Spec / Rating / Formula
                </label>
                <input
                  value={selectedNodes[0].data.subtitle || ''}
                  onChange={(e) => handleNodeSubtitleChange(selectedNodes[0].id, e.target.value)}
                  placeholder="e.g. 230V 50Hz, IC 7805"
                  className={`w-full rounded-md border px-2 py-1 font-mono text-[11px] outline-none focus:border-blue-500 ${
                    isDark
                      ? 'border-zinc-700 bg-zinc-900 text-zinc-200 placeholder:text-zinc-600'
                      : 'border-zinc-300 bg-zinc-50 text-zinc-900'
                  }`}
                />
              </div>
            </>
          )}

          <div className="mb-2.5">
            <label className="block text-[10px] font-medium uppercase tracking-wider text-zinc-500 mb-1">
              Type
            </label>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: 'process', label: 'Block' },
                  { id: 'subroutine', label: 'IC/Mod' },
                  { id: 'decision', label: 'Diamond' },
                  { id: 'circle', label: 'Circle' },
                  { id: 'database', label: 'Storage' },
                  { id: 'actor', label: 'Source' },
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

          <div className="mb-3">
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

          {/* 1-Click What-If Fault Analysis Button */}
          {selectedNodes.length === 1 && (
            <button
              onClick={handleRunFaultCheck}
              disabled={isProcessingVoice}
              className={`flex w-full items-center justify-center gap-1.5 rounded-lg border py-1.5 text-[11px] font-medium transition cursor-pointer ${
                isDark
                  ? 'border-rose-900/60 bg-rose-950/30 hover:bg-rose-950/60 text-rose-300'
                  : 'border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800'
              }`}
              title="Simulate what happens if this component fails"
            >
              <AlertTriangle className="h-3 w-3" />
              <span>What-If Fault Analysis</span>
            </button>
          )}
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
          onPaneClick={() => {
            if (faultAffectedIds.size > 0) setFaultAffectedIds(new Set());
          }}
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

      {/* CLEAN MONOCHROME BOTTOM COMMAND BAR + QUERY-TRIGGERED EXPLANATION BOX RIGHT ABOVE IT */}
      <div className="pointer-events-none absolute bottom-5 left-1/2 z-30 w-full max-w-xl -translate-x-1/2 px-4">
        <div className="pointer-events-auto flex flex-col items-center gap-2">
          {/* EXPLANATION CARD */}
          {activeExplanation && (
            <div
              className={`flex max-h-52 w-full flex-col rounded-xl border shadow-2xl ${
                isDark ? 'border-zinc-800 bg-[#141417]/98' : 'border-zinc-200 bg-white/98'
              }`}
            >
              <div
                className={`flex items-center justify-between border-b px-3.5 py-2 ${
                  isDark ? 'border-zinc-800' : 'border-zinc-200'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="truncate text-xs font-semibold tracking-tight">
                    {activeExplanation.summary}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={toggleMuteSpeech}
                    className={`flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-medium transition cursor-pointer ${
                      isSpeechMuted
                        ? isDark
                          ? 'border-zinc-700 bg-zinc-800/80 text-zinc-400'
                          : 'border-zinc-300 bg-zinc-100 text-zinc-500'
                        : isDark
                        ? 'border-zinc-600 bg-zinc-100 text-zinc-900'
                        : 'border-zinc-900 bg-zinc-900 text-white'
                    }`}
                    title={isSpeechMuted ? 'Unmute voice explanation' : 'Mute voice explanation'}
                  >
                    {isSpeechMuted ? (
                      <>
                        <VolumeX className="h-3 w-3" />
                        <span>Muted</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="h-3 w-3" />
                        <span>Mute</span>
                      </>
                    )}
                  </button>
                  <button
                    onClick={() => {
                      setActiveExplanation(null);
                      setFaultAffectedIds(new Set());
                      if ('speechSynthesis' in window) {
                        window.speechSynthesis.cancel();
                      }
                    }}
                    className="px-1 text-xs opacity-50 hover:opacity-100 cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto px-3.5 py-2.5">
                <div
                  className={`whitespace-pre-line text-xs leading-relaxed ${
                    isDark ? 'text-zinc-300' : 'text-zinc-700'
                  }`}
                >
                  {activeExplanation.explanation}
                </div>
              </div>
            </div>
          )}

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
            {/* Mic Button */}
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
              placeholder="Describe any diagram, circuit, process, or ask a question..."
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

      {/* PASTE CODE OR NOTES -> DIAGRAM MODAL */}
      {showPasteModal && (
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
                Code or Notes → Diagram
              </h3>
              <button
                onClick={() => setShowPasteModal(false)}
                className="text-xs opacity-60 hover:opacity-100 cursor-pointer"
              >
                ✕
              </button>
            </div>
            <p className="mt-1.5 text-xs text-zinc-400">
              Paste Python, C++, Arduino firmware, Verilog, or raw study notes below to generate a block diagram.
            </p>
            <textarea
              rows={7}
              value={pastedCodeDraft}
              onChange={(e) => setPastedCodeDraft(e.target.value)}
              placeholder="Paste source code or multi-step notes here..."
              className={`mt-3 w-full rounded-lg border p-3 font-mono text-xs outline-none focus:border-zinc-500 ${
                isDark
                  ? 'border-zinc-800 bg-[#0e0e10] text-zinc-200'
                  : 'border-zinc-300 bg-zinc-50 text-zinc-900'
              }`}
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => {
                  if (!pastedCodeDraft.trim()) return;
                  setShowPasteModal(false);
                  handleRunCommand(
                    `Convert the following source code or technical notes into a complete diagram:\n${pastedCodeDraft.trim()}`
                  );
                  setPastedCodeDraft('');
                }}
                disabled={!pastedCodeDraft.trim() || isProcessingVoice}
                className={`rounded-lg px-4 py-1.5 text-xs font-medium cursor-pointer disabled:opacity-30 ${
                  isDark
                    ? 'bg-zinc-100 text-zinc-900 hover:bg-white'
                    : 'bg-zinc-900 text-white hover:bg-zinc-800'
                }`}
              >
                Generate Diagram
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MULTI-TAB EXPORT, SHARE, BOM & CODE SYNTHESIS MODAL */}
      {showCodeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div
            className={`w-full max-w-2xl rounded-xl border p-5 shadow-xl ${
              isDark
                ? 'border-zinc-800 bg-[#18181b] text-zinc-100'
                : 'border-zinc-200 bg-white text-zinc-900'
            }`}
          >
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div className="flex items-center gap-1">
                {(
                  [
                    { id: 'share', label: 'Image & Share' },
                    { id: 'bom', label: 'BOM / Specs Table' },
                    { id: 'synthesize', label: 'AI Code & Notes' },
                    { id: 'mermaid', label: 'Mermaid' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    onClick={() => {
                      setExportTab(t.id);
                      if (t.id === 'synthesize' && !synthesizedOutput) {
                        handleSynthesizeArtifact(synthFormat);
                      }
                    }}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                      exportTab === t.id
                        ? isDark
                          ? 'bg-zinc-100 text-zinc-900'
                          : 'bg-zinc-900 text-white'
                        : isDark
                        ? 'text-zinc-400 hover:bg-zinc-800'
                        : 'text-zinc-600 hover:bg-zinc-100'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <button
                onClick={() => setShowCodeModal(false)}
                className="text-xs opacity-60 hover:opacity-100 cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* TAB 1: IMAGE & SHAREABLE URL */}
            {exportTab === 'share' && (
              <div className="mt-4 space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <button
                    onClick={() => downloadPngFile(nodes, edges, isDark)}
                    disabled={nodes.length === 0}
                    className={`flex items-center justify-center gap-2 rounded-lg border p-3.5 text-xs font-medium transition cursor-pointer disabled:opacity-30 ${
                      isDark
                        ? 'border-zinc-800 bg-[#0e0e10] hover:border-zinc-600'
                        : 'border-zinc-200 bg-zinc-50 hover:border-zinc-400'
                    }`}
                  >
                    <Download className="h-4 w-4" />
                    <span>Download PNG Image (2x)</span>
                  </button>

                  <button
                    onClick={() => downloadSvgFile(nodes, edges, isDark)}
                    disabled={nodes.length === 0}
                    className={`flex items-center justify-center gap-2 rounded-lg border p-3.5 text-xs font-medium transition cursor-pointer disabled:opacity-30 ${
                      isDark
                        ? 'border-zinc-800 bg-[#0e0e10] hover:border-zinc-600'
                        : 'border-zinc-200 bg-zinc-50 hover:border-zinc-400'
                    }`}
                  >
                    <Download className="h-4 w-4" />
                    <span>Download Vector SVG</span>
                  </button>

                  <button
                    onClick={() => {
                      const url = encodeGraphToUrl(nodes, edges);
                      window.history.replaceState(null, '', url);
                      triggerCopyFeedback('shareUrl', url);
                    }}
                    disabled={nodes.length === 0}
                    className={`flex items-center justify-center gap-2 rounded-lg border p-3.5 text-xs font-medium transition cursor-pointer disabled:opacity-30 ${
                      isDark
                        ? 'border-zinc-800 bg-[#0e0e10] hover:border-zinc-600'
                        : 'border-zinc-200 bg-zinc-50 hover:border-zinc-400'
                    }`}
                  >
                    {copiedFlag === 'shareUrl' ? (
                      <>
                        <Check className="h-4 w-4 text-emerald-400" />
                        <span>Copied Shareable URL</span>
                      </>
                    ) : (
                      <>
                        <Share2 className="h-4 w-4" />
                        <span>Copy Shareable Diagram Link</span>
                      </>
                    )}
                  </button>

                  <button
                    onClick={() => {
                      const blob = new Blob([JSON.stringify({ nodes, edges }, null, 2)], {
                        type: 'application/json',
                      });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = 'flowvoice-diagram.json';
                      a.click();
                    }}
                    disabled={nodes.length === 0}
                    className={`flex items-center justify-center gap-2 rounded-lg border p-3.5 text-xs font-medium transition cursor-pointer disabled:opacity-30 ${
                      isDark
                        ? 'border-zinc-800 bg-[#0e0e10] hover:border-zinc-600'
                        : 'border-zinc-200 bg-zinc-50 hover:border-zinc-400'
                    }`}
                  >
                    <Download className="h-4 w-4" />
                    <span>Download Canvas JSON</span>
                  </button>
                </div>
              </div>
            )}

            {/* TAB 2: BILL OF MATERIALS (BOM) / COMPONENT SPECS TABLE */}
            {exportTab === 'bom' && (
              <div className="mt-4">
                <div className="max-h-64 overflow-auto rounded-lg border border-zinc-800">
                  <table className="w-full text-left text-xs">
                    <thead
                      className={`border-b text-[10px] uppercase tracking-wider ${
                        isDark
                          ? 'border-zinc-800 bg-[#0e0e10] text-zinc-400'
                          : 'border-zinc-200 bg-zinc-100 text-zinc-600'
                      }`}
                    >
                      <tr>
                        <th className="px-3 py-2">#</th>
                        <th className="px-3 py-2">Component / Stage</th>
                        <th className="px-3 py-2">Category</th>
                        <th className="px-3 py-2">Spec / Rating</th>
                        <th className="px-3 py-2">Output Connections</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800/60">
                      {bomRows.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-6 text-center text-zinc-500">
                            No components on canvas.
                          </td>
                        </tr>
                      ) : (
                        bomRows.map((row) => (
                          <tr key={row.index}>
                            <td className="px-3 py-2 font-mono text-zinc-500">{row.index}</td>
                            <td className="px-3 py-2 font-medium">{row.component}</td>
                            <td className="px-3 py-2 text-zinc-400">{row.category}</td>
                            <td className="px-3 py-2 font-mono text-[11px] text-zinc-300">
                              {row.spec}
                            </td>
                            <td className="px-3 py-2 text-zinc-400">{row.connections}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                <div className="mt-3 flex justify-end">
                  <button
                    onClick={() => {
                      const csv = generateBomCsv(nodes, edges);
                      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = 'flowvoice-bom-specs.csv';
                      a.click();
                    }}
                    disabled={bomRows.length === 0}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-medium cursor-pointer disabled:opacity-30 ${
                      isDark
                        ? 'bg-zinc-100 text-zinc-900 hover:bg-white'
                        : 'bg-zinc-900 text-white hover:bg-zinc-800'
                    }`}
                  >
                    Download BOM CSV
                  </button>
                </div>
              </div>
            )}

            {/* TAB 3: AI CODE, HARDWARE NETLIST & STUDY NOTES SYNTHESIS */}
            {exportTab === 'synthesize' && (
              <div className="mt-3">
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <div className="flex items-center gap-1.5">
                    {(
                      [
                        { id: 'python', label: 'Python / Code' },
                        { id: 'arduino', label: 'Arduino / Hardware Netlist' },
                        { id: 'notes', label: 'Study & Revision Notes' },
                      ] as const
                    ).map((fmt) => (
                      <button
                        key={fmt.id}
                        onClick={() => handleSynthesizeArtifact(fmt.id)}
                        disabled={isSynthesizing}
                        className={`rounded border px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                          synthFormat === fmt.id
                            ? isDark
                              ? 'border-zinc-500 bg-zinc-800 text-white'
                              : 'border-zinc-800 bg-zinc-200 text-zinc-900'
                            : isDark
                            ? 'border-zinc-800 text-zinc-400 hover:bg-zinc-800'
                            : 'border-zinc-200 text-zinc-600 hover:bg-zinc-100'
                        }`}
                      >
                        {fmt.label}
                      </button>
                    ))}
                  </div>

                  <button
                    onClick={() => triggerCopyFeedback('synth', synthesizedOutput)}
                    disabled={!synthesizedOutput}
                    className="flex items-center gap-1 rounded border border-zinc-700 px-2.5 py-1 text-[11px] font-medium cursor-pointer"
                  >
                    {copiedFlag === 'synth' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    <span>{copiedFlag === 'synth' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>

                <pre
                  className={`max-h-64 overflow-auto rounded-lg border p-3.5 font-mono text-xs whitespace-pre-wrap ${
                    isDark
                      ? 'border-zinc-800 bg-[#0e0e10] text-zinc-300'
                      : 'border-zinc-200 bg-zinc-50 text-zinc-800'
                  }`}
                >
                  {isSynthesizing
                    ? 'Synthesizing from diagram...'
                    : synthesizedOutput || 'Select a target format above to generate.'}
                </pre>
              </div>
            )}

            {/* TAB 4: MERMAID */}
            {exportTab === 'mermaid' && (
              <div className="mt-3">
                <pre
                  className={`max-h-64 overflow-auto rounded-lg border p-3.5 font-mono text-xs ${
                    isDark
                      ? 'border-zinc-800 bg-[#0e0e10] text-zinc-300'
                      : 'border-zinc-200 bg-zinc-50 text-zinc-800'
                  }`}
                >
                  {mermaidCode}
                </pre>
                <div className="mt-3 flex justify-end">
                  <button
                    onClick={() => triggerCopyFeedback('mermaid', mermaidCode)}
                    className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
                      isDark
                        ? 'bg-zinc-100 text-zinc-900 hover:bg-white'
                        : 'bg-zinc-900 text-white hover:bg-zinc-800'
                    }`}
                  >
                    {copiedFlag === 'mermaid' ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{copiedFlag === 'mermaid' ? 'Copied' : 'Copy Mermaid'}</span>
                  </button>
                </div>
              </div>
            )}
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
