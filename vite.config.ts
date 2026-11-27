import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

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
   - Write a clear, concise, conversational explanation in ENGLISH ONLY inside "explanation" without markdown asterisks so Text-to-Speech reads it naturally.
5. WHAT-IF / FAULT ANALYSIS: When the user asks what happens if a component/step fails or breaks (e.g. "agar ye kharab ho jaye toh kya hoga?", "what happens if this fails?", "fault check"):
   - Set "isExplanationQuery": true.
   - Set "faultRootNodeId" to the ID of the target node (from spatialContext.selectedNodeIds[0] or spatialContext.hoveredNodeId or the node mentioned by name).
   - Do NOT delete the diagram! Explain the exact downstream failure impact in clean ENGLISH inside "explanation".
6. PASTE CODE OR NOTES TO DIAGRAM: When the user pastes raw source code (Python, C++, Arduino, Verilog, SQL, JS) or raw multi-line notes, extract the logical steps/components/branches and convert them into a complete diagram ("replaceAll": true).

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

function extractJsonObject(rawText: string): any {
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

let cachedGroqModels: string[] = [];

async function discoverGroqChatModels(apiKey: string): Promise<string[]> {
  if (cachedGroqModels.length > 0) return cachedGroqModels;
  try {
    const res = await fetch('https://api.groq.com/openai/v1/models', {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (res.ok) {
      const data = (await res.json()) as any;
      const allIds: string[] = (data.data || []).map((m: any) => String(m.id));
      console.log('[Groq Available Models]:', allIds);

      // Filter out audio/whisper/tts/guard/embedding models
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

      // Prioritize high-intelligence instruction/versatile models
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
        cachedGroqModels = chatModels;
        return chatModels;
      }
    }
  } catch (e) {
    console.warn('[Groq Model Discovery Error]:', e);
  }
  return [
    'openai/gpt-oss-120b',
    'openai/gpt-oss-20b',
    'meta-llama/llama-4-scout-17b-16e-instruct',
    'meta-llama/llama-4-maverick-17b-128e-instruct',
    'qwen/qwen3-32b',
    'llama-3.3-70b-versatile',
  ];
}

async function handleBackendAiRequest(apiKey: string, userPrompt: string) {
  const key = (apiKey || '').trim();
  if (!key) {
    throw new Error('No API key provided');
  }

  // 1. Groq (gsk_...) or OpenAI (sk-...)
  if (key.startsWith('gsk_') || key.startsWith('sk-')) {
    const isGroq = key.startsWith('gsk_');
    const endpoint = isGroq
      ? 'https://api.groq.com/openai/v1/chat/completions'
      : 'https://api.openai.com/v1/chat/completions';

    const modelsToTry = isGroq
      ? await discoverGroqChatModels(key)
      : ['gpt-4o-mini', 'gpt-4o'];

    let lastError = '';
    for (const model of modelsToTry.slice(0, 5)) {
      // First try with json_object response_format, then fallback without response_format if the model doesn't support json_object mode
      for (const useJsonMode of [true, false]) {
        const payload: any = {
          model,
          messages: [
            { role: 'system', content: SYSTEM_INSTRUCTION },
            { role: 'user', content: userPrompt },
          ],
          temperature: 0.2,
        };
        if (useJsonMode) {
          payload.response_format = { type: 'json_object' };
        }

        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${key}`,
          },
          body: JSON.stringify(payload),
        });

        if (res.ok) {
          const data = (await res.json()) as any;
          const content = data.choices?.[0]?.message?.content;
          if (content) {
            try {
              const parsed = extractJsonObject(content);
              console.log(`[AI Success] Model: ${model}, Summary: ${parsed.summary}`);
              return parsed;
            } catch (parseErr: any) {
              lastError = `JSON parse error from ${model}: ${parseErr.message}`;
            }
          }
        } else {
          lastError = await res.text();
          // If model_not_found or decommissioned, break inner loop and try next model immediately
          if (lastError.includes('model_not_found') || lastError.includes('decommissioned')) {
            break;
          }
        }
      }
    }
    throw new Error(`Groq/OpenAI Error: ${lastError}`);
  }

  // 2. Gemini API Key (AIza...)
  const geminiModels = [
    'gemini-3.8-flash',
    'gemini-3.5-flash-lite',
    'gemini-2.5-flash',
    'gemini-2.0-flash',
  ];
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
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.2,
        },
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as any;
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (text) return extractJsonObject(text);
    } else {
      lastGeminiErr = await res.text();
    }
  }
  throw new Error(`Gemini Error: ${lastGeminiErr}`);
}

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'ai-diagram-backend-proxy',
      configureServer(server) {
        server.middlewares.use('/api/ai-diagram', (req, res) => {
          if (req.method !== 'POST') {
            res.statusCode = 405;
            res.end(JSON.stringify({ error: 'Method not allowed' }));
            return;
          }
          let body = '';
          req.on('data', (chunk) => {
            body += chunk;
          });
          req.on('end', async () => {
            try {
              const { apiKey, userPrompt } = JSON.parse(body);
              const result = await handleBackendAiRequest(apiKey, userPrompt);
              res.setHeader('Content-Type', 'application/json');
              res.statusCode = 200;
              res.end(JSON.stringify({ ok: true, mutation: result }));
            } catch (err: any) {
              console.error('[AI Proxy Error]:', err?.message || err);
              res.setHeader('Content-Type', 'application/json');
              res.statusCode = 500;
              res.end(
                JSON.stringify({
                  ok: false,
                  error: err?.message || 'AI request failed',
                })
              );
            }
          });
        });
      },
    },
  ],
});
