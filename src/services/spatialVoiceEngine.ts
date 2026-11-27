import {
  FlowNode,
  FlowEdge,
  SpatialContext,
  GraphMutationResponse,
} from '../types/canvas';

const SYSTEM_INSTRUCTION = `You are a Universal Multi-Domain Diagram, Block-Diagram & Flowchart Architect AI across Electronics, Electrical Engineering, Physics, Chemistry, Biology, Mechanical/Civil Engineering, Business, and Computer Science.
The user will give you a voice or text command in English, Hindi, or Hinglish.

CRITICAL RULES:
1. NEVER create a single node whose label is the user's raw prompt!
2. Adapt to ANY domain the user asks for and always populate "subtitle" with domain-specific technical specs, ratings, formulas, units, or conditions:
   - ELECTRONICS & ELECTRICAL (e.g. "5V DC power supply", "Full-wave rectifier", "Arduino temperature controller", "AM/FM transmitter", "Op-amp feedback circuit", "555 timer"):
     • Use "actor" for Power/Signal Sources, Sensors, Actuators & Loads (e.g. label: "AC Mains Input", subtitle: "230V, 50Hz").
     • Use "subroutine" (double-walled IC/Module block) for ICs, Microcontrollers, Transformers, Amplifiers, Modulators (e.g. label: "Voltage Regulator", subtitle: "IC 7805 (+5V)").
     • Use "database" (cylinder) for Capacitors, Batteries, Energy Storage, Inductors/Coils (e.g. label: "Filter Capacitor", subtitle: "1000µF, 25V").
     • Use "circle" for Summing Junctions, Oscillators, Mixing Points, Nodes, or Signal Generators.
     • Use "decision" for Comparators, Threshold switches, Logic checks.
     • Use "process" for Stages like Bridge Rectifier (subtitle: "4x 1N4007 Diodes"), Low-Pass Filter, ADC, Relay Driver.
   - PHYSICS, CHEMISTRY & BIOLOGY (e.g. "Photosynthesis", "Human heart blood circulation", "Haber process", "Carnot engine", "Reflex arc"):
     • Include chemical formulas, temperatures, pressures, catalysts, or biological roles in "subtitle" (e.g. label: "Catalytic Chamber", subtitle: "Fe Catalyst, 450°C, 200 atm").
     • Use "circle" for cycle nodes/states, "database" for reservoirs/chambers/organs, "process" for reactions/stages, "actor" for inputs/outputs.
   - MECHANICAL, CIVIL, BUSINESS & COMPUTER SCIENCE:
     • Design complete, accurate block diagrams, process flows, or algorithms (6 to 10 nodes) with appropriate shapes and technical "subtitle" annotations.
   - Set "replaceAll": true when generating a new diagram topic, and choose "layoutDirection": "LR" (best for Electronics block diagrams, signal flows, and system pipelines) or "TB" (best for hierarchies, algorithms, and vertical cycles).
3. When the user gives an incremental or spatial edit command on the existing diagram ("add a low-pass filter between these two", "isko comparator diamond bana do", "delete this", "connect feedback loop"):
   - Resolve "this" / "isko" -> spatialContext.selectedNodeIds[0] or spatialContext.hoveredNodeId (or last node).
   - Resolve "these" / "in dono" -> spatialContext.selectedNodeIds.
   - Resolve "between these two" / "beech mein" -> spatialContext.hoveredEdgeId or edge between selected nodes.
   - Set "replaceAll": false.
4. When the user asks a QUESTION or asks to EXPLAIN the diagram or a selected component (e.g. "bhai ye diagram explain krde", "explain how this circuit works", "iska working principle samjhao"):
   - Set "isExplanationQuery": true.
   - Do NOT modify the diagram! Set "replaceAll": false, "layoutDirection": "NONE", "addNodes": [], "addEdges": [].
   - Put a clear, natural spoken-style explanation in ENGLISH ONLY inside "explanation" without markdown symbols so Text-to-Speech reads it smoothly.
5. WHAT-IF / FAULT ANALYSIS: When the user asks what happens if a component/step fails or breaks (e.g. "agar ye kharab ho jaye toh kya hoga?", "what happens if this fails?", "fault check"):
   - Set "isExplanationQuery": true and "faultRootNodeId" to the target node ID (from spatialContext.selectedNodeIds[0], spatialContext.hoveredNodeId, or the named node).
   - Explain the downstream failure impact in clean ENGLISH inside "explanation".
6. PASTE CODE OR NOTES TO DIAGRAM: When the user pastes raw source code (Python, C++, Arduino, JS) or raw notes, convert the control flow or stages into a complete diagram ("replaceAll": true).

Return ONLY a valid JSON object matching this exact structure:
{
  "summary": "1-line description of the generated diagram, edit, or answer",
  "isExplanationQuery": false,
  "faultRootNodeId": null,
  "synthesizedCode": null,
  "explanation": "Clean English-only explanation when isExplanationQuery is true",
  "replaceAll": true,
  "layoutDirection": "LR",
  "addNodes": [
    {
      "id": "n1",
      "label": "Component or Step Name",
      "subtitle": "Optional rating, formula, IC number, or spec (e.g. 230V 50Hz, IC 7805, 450°C)",
      "shape": "actor" | "process" | "subroutine" | "decision" | "circle" | "database" | "sticky",
      "color": "emerald" | "violet" | "blue" | "amber" | "rose" | "cyan" | "slate"
    }
  ],
  "updateNodes": [],
  "deleteNodeIds": [],
  "addEdges": [
    {
      "source": "n1",
      "target": "n2",
      "label": "optional signal/flow label like 12V AC or Feedback",
      "animated": false,
      "dashed": false,
      "color": "emerald" | "violet" | "blue" | "amber" | "rose" | "cyan" | "slate"
    }
  ],
  "deleteEdgeIds": [],
  "groupSelection": null
}`;

function extractJsonObject(rawText: string): GraphMutationResponse {
  const cleaned = rawText
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/```json/gi, '')
    .replace(/```/g, '')
    .trim();

  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
  }
  return JSON.parse(cleaned);
}

let cachedClientGroqModels: string[] = [];

async function discoverClientGroqModels(apiKey: string): Promise<string[]> {
  if (cachedClientGroqModels.length > 0) return cachedClientGroqModels;
  try {
    const res = await fetch('https://api.groq.com/openai/v1/models', {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (res.ok) {
      const data = await res.json();
      const allIds: string[] = (data.data || []).map((m: any) => String(m.id));
      const chatModels = allIds.filter((id) => {
        const lower = id.toLowerCase();
        return (
          !lower.includes('whisper') &&
          !lower.includes('tts') &&
          !lower.includes('playai') &&
          !lower.includes('guard') &&
          !lower.includes('embed') &&
          !lower.includes('orpheus') &&
          !lower.includes('safeguard')
        );
      });
      chatModels.sort((a, b) => {
        const score = (id: string) => {
          const l = id.toLowerCase();
          if (l.includes('70b') || l.includes('120b') || l.includes('versatile')) return 10;
          if (l.includes('qwen') || l.includes('llama') || l.includes('gpt-oss') || l.includes('deepseek')) return 8;
          if (l.includes('instant') || l.includes('8b')) return 6;
          return 4;
        };
        return score(b) - score(a);
      });
      if (chatModels.length > 0) {
        cachedClientGroqModels = chatModels;
        return chatModels;
      }
    }
  } catch {
    // Fallback list
  }
  return [
    'openai/gpt-oss-120b',
    'openai/gpt-oss-20b',
    'meta-llama/llama-4-scout-17b-16e-instruct',
    'qwen/qwen3-32b',
    'llama-3.3-70b-versatile',
  ];
}

/**
 * Direct client-side AI request fallback for static production deployments (Netlify, GitHub Pages, Vercel static, etc.)
 */
async function executeDirectClientAi(
  apiKey: string,
  userPrompt: string
): Promise<GraphMutationResponse> {
  const key = apiKey.trim();

  if (key.startsWith('gsk_') || key.startsWith('sk-')) {
    const isGroq = key.startsWith('gsk_');
    const endpoint = isGroq
      ? 'https://api.groq.com/openai/v1/chat/completions'
      : 'https://api.openai.com/v1/chat/completions';

    const models = isGroq ? await discoverClientGroqModels(key) : ['gpt-4o-mini', 'gpt-4o'];
    let lastErr = '';

    for (const model of models.slice(0, 5)) {
      for (const useJsonMode of [true, false]) {
        const payload: any = {
          model,
          messages: [
            { role: 'system', content: SYSTEM_INSTRUCTION },
            { role: 'user', content: userPrompt },
          ],
          temperature: 0.2,
        };
        if (useJsonMode) payload.response_format = { type: 'json_object' };

        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${key}`,
          },
          body: JSON.stringify(payload),
        });

        if (res.ok) {
          const data = await res.json();
          const content = data.choices?.[0]?.message?.content;
          if (content) return extractJsonObject(content);
        } else {
          lastErr = await res.text();
          if (lastErr.includes('model_not_found') || lastErr.includes('decommissioned')) break;
        }
      }
    }
    throw new Error(lastErr || 'Groq/OpenAI request failed');
  }

  // Gemini direct REST
  const geminiModels = ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash', 'gemini-2.0-flash'];
  let lastGeminiErr = '';
  for (const model of geminiModels) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
      key
    )}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
      }),
    });
    if (res.ok) {
      const data = await res.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (text) return extractJsonObject(text);
    } else {
      lastGeminiErr = await res.text();
    }
  }
  throw new Error(lastGeminiErr || 'Gemini request failed');
}

export function getResolvedApiKey(apiKeyFromState?: string): string {
  const envKey =
    (import.meta as any).env?.VITE_AI_API_KEY ||
    (import.meta as any).env?.VITE_GROQ_API_KEY ||
    (import.meta as any).env?.VITE_GEMINI_API_KEY ||
    '';

  return (
    apiKeyFromState ||
    localStorage.getItem('wispr_ai_api_key') ||
    localStorage.getItem('wispr_gemini_api_key') ||
    envKey ||
    ''
  ).trim();
}

export async function executeSpatialVoiceCommand(
  transcript: string,
  nodes: FlowNode[],
  edges: FlowEdge[],
  spatial: SpatialContext,
  apiKeyFromState?: string
): Promise<{ mutation: GraphMutationResponse; engine: 'gemini-3.8-flash' }> {
  const cleanKey = getResolvedApiKey(apiKeyFromState);

  if (!cleanKey) {
    throw new Error('API key not set — click "Set Key" in the top-right bar to add a Groq, Gemini, or OpenAI key.');
  }

  const graphSnapshot = {
    nodes: nodes.map((n) => ({
      id: n.id,
      label: n.data.label,
      shape: n.data.shape,
      color: n.data.color,
    })),
    edges: edges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      label: e.label,
    })),
    spatialContext: spatial,
  };

  const userPrompt = `Current Graph & Spatial State:\n${JSON.stringify(
    graphSnapshot
  )}\n\nUser Spoken Command (Hindi/Hinglish/English):\n"${transcript}"`;

  // 1. Try Backend Proxy (/api/ai-diagram — works in Vite dev & Vercel Serverless)
  try {
    const res = await fetch('/api/ai-diagram', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        apiKey: cleanKey,
        userPrompt,
      }),
    });

    if (res.ok) {
      const data = await res.json();
      if (data.ok && data.mutation) {
        return {
          mutation: data.mutation as GraphMutationResponse,
          engine: 'gemini-3.8-flash',
        };
      }
    }
  } catch {
    // Fall through to direct client call if static hosting doesn't have /api/ai-diagram
  }

  // 2. Automatic Client-Side Fallback for static hosting deployments (Netlify, Cloudflare, GitHub Pages, etc.)
  const directMutation = await executeDirectClientAi(cleanKey, userPrompt);
  return {
    mutation: directMutation,
    engine: 'gemini-3.8-flash',
  };
}

/**
 * Synthesizes domain-specific Code (Python / Arduino C++ / SPICE Netlist) or Study Notes from the current diagram
 */
export async function synthesizeArtifactFromDiagram(
  nodes: FlowNode[],
  edges: FlowEdge[],
  format: 'python' | 'arduino' | 'notes',
  apiKeyFromState?: string
): Promise<string> {
  const cleanKey = getResolvedApiKey(apiKeyFromState);
  if (!cleanKey) {
    throw new Error('API key not set — click "Set Key" in the top-right bar first.');
  }

  const formatInstruction =
    format === 'python'
      ? 'Generate clean, well-commented, executable Python code implementing this exact diagram/flowchart logic.'
      : format === 'arduino'
      ? 'Generate clean Arduino C++ firmware / hardware wiring & SPICE netlist summary implementing this hardware/electronics block diagram.'
      : 'Generate concise exam revision study notes (Key Concept, Stage-by-Stage Working Principle, Formulas/Ratings, and Common Applications) for this diagram.';

  const prompt = `Convert the following diagram into ${format.toUpperCase()}.
${formatInstruction}
Put the generated code or notes inside the "synthesizedCode" string field of your JSON response, and set "replaceAll": false, "addNodes": [], "addEdges": [].

Diagram Nodes: ${JSON.stringify(nodes.map((n) => ({ id: n.id, label: n.data.label, spec: n.data.subtitle, shape: n.data.shape })))}
Diagram Edges: ${JSON.stringify(edges.map((e) => ({ source: e.source, target: e.target, label: e.label })))}`;

  try {
    const res = await fetch('/api/ai-diagram', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ apiKey: cleanKey, userPrompt: prompt }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.ok && data.mutation) {
        return (
          data.mutation.synthesizedCode ||
          data.mutation.explanation ||
          data.mutation.summary ||
          'No output generated.'
        );
      }
    }
  } catch {
    // Fallback to direct client call
  }

  const direct = await executeDirectClientAi(cleanKey, prompt);
  return direct.synthesizedCode || direct.explanation || direct.summary || 'No output generated.';
}

