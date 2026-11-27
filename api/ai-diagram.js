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
      "subtitle": "Optional rating, formula, IC number, or spec",
      "shape": "actor",
      "color": "emerald"
    }
  ],
  "updateNodes": [],
  "deleteNodeIds": [],
  "addEdges": [
    {
      "source": "n1",
      "target": "n2",
      "label": "12V AC",
      "animated": false,
      "dashed": false,
      "color": "slate"
    }
  ],
  "deleteEdgeIds": [],
  "groupSelection": null
}`;

function extractJsonObject(rawText) {
  const cleaned = String(rawText || '')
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

async function discoverGroqChatModels(apiKey) {
  try {
    const res = await fetch('https://api.groq.com/openai/v1/models', {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (res.ok) {
      const data = await res.json();
      const allIds = (data.data || [])
        .map((m) => String(m?.id || ''))
        .filter(Boolean);
      const chatModels = allIds.filter((id) => {
        const l = id.toLowerCase();
        return (
          !l.includes('whisper') &&
          !l.includes('tts') &&
          !l.includes('playai') &&
          !l.includes('guard') &&
          !l.includes('embed') &&
          !l.includes('orpheus') &&
          !l.includes('safeguard')
        );
      });
      chatModels.sort((a, b) => {
        const score = (id) => {
          const l = id.toLowerCase();
          if (l.includes('70b') || l.includes('120b') || l.includes('versatile')) return 10;
          if (l.includes('qwen') || l.includes('llama') || l.includes('gpt-oss') || l.includes('deepseek')) return 8;
          if (l.includes('instant') || l.includes('8b')) return 6;
          return 4;
        };
        return score(b) - score(a);
      });
      if (chatModels.length > 0) return chatModels;
    }
  } catch {}
  return ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3-32b', 'llama-3.3-70b-versatile'];
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }
  try {
    const bodyObj = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const { apiKey, userPrompt } = bodyObj;
    const key = String(
      apiKey ||
        process.env.VITE_AI_API_KEY ||
        process.env.GROQ_API_KEY ||
        process.env.GEMINI_API_KEY ||
        ''
    ).trim();
    if (!key) {
      return res.status(400).json({ ok: false, error: 'Missing API key' });
    }

    if (key.startsWith('gsk_') || key.startsWith('sk-')) {
      const isGroq = key.startsWith('gsk_');
      const endpoint = isGroq
        ? 'https://api.groq.com/openai/v1/chat/completions'
        : 'https://api.openai.com/v1/chat/completions';
      const models = isGroq ? await discoverGroqChatModels(key) : ['gpt-4o-mini', 'gpt-4o'];
      let lastError = '';

      for (const model of models.slice(0, 5)) {
        for (const useJsonMode of [true, false]) {
          const payload = {
            model,
            messages: [
              { role: 'system', content: SYSTEM_INSTRUCTION },
              { role: 'user', content: String(userPrompt || '') },
            ],
            temperature: 0.2,
          };
          if (useJsonMode) payload.response_format = { type: 'json_object' };

          const r = await fetch(endpoint, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${key}`,
            },
            body: JSON.stringify(payload),
          });
          if (r.ok) {
            const data = await r.json();
            const content = data.choices?.[0]?.message?.content;
            if (content) {
              return res.status(200).json({ ok: true, mutation: extractJsonObject(content) });
            }
          } else {
            lastError = String((await r.text()) || '');
            if (lastError.includes('model_not_found') || lastError.includes('decommissioned')) break;
          }
        }
      }
      return res.status(500).json({ ok: false, error: lastError });
    }

    // Gemini fallback
    const geminiModels = ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash', 'gemini-2.0-flash'];
    let lastGeminiErr = '';
    for (const model of geminiModels) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`;
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
          contents: [{ role: 'user', parts: [{ text: String(userPrompt || '') }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
        }),
      });
      if (r.ok) {
        const data = await r.json();
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) {
          return res.status(200).json({ ok: true, mutation: extractJsonObject(text) });
        }
      } else {
        lastGeminiErr = String((await r.text()) || '');
      }
    }
    return res.status(500).json({ ok: false, error: lastGeminiErr });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || 'Server error' });
  }
}
