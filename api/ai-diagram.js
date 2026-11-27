const SYSTEM_INSTRUCTION = `You are an expert Flowchart & System Architecture Designer AI.
The user will give you a voice or text command in English, Hindi, or Hinglish.

CRITICAL RULES:
1. NEVER create a single node whose label is the user's raw prompt!
2. When the user asks for a flowchart, algorithm, code logic, or system architecture of ANY topic (for example: "Algorithm for detecting whether a number is a palindrome or not", "Python code to check even or odd", "binary search", "login system", "e-commerce checkout", etc.):
   - Think step-by-step about the real algorithm or system architecture.
   - Design a COMPLETE, accurate, multi-step flowchart (typically 6 to 10 nodes) with proper shapes and connections:
     - "actor" shape (color "emerald" or "slate") for Start / End / User / Client nodes
     - "process" shape (color "blue" or "violet" or "slate") for Inputs, Variable initialization (e.g. "rev = 0, temp = n"), Loop steps (e.g. "rev = rev * 10 + n % 10"), Operations, Outputs (e.g. "Print Palindrome")
     - "decision" shape (color "amber") for ANY condition or loop check (e.g. "While n > 0 ?", "Is temp == rev ?"), with labeled outgoing edges ("Yes" / "No" or "True" / "False")
     - "database" shape (color "cyan") for any DB / Cache / Storage
   - Also include loop back-edges when an algorithm has a loop!
   - When the user asks for a new flowchart/algorithm topic and no specific node is selected for editing, set "replaceAll": true so the canvas shows the clean new flowchart, and set "layoutDirection": "TB" (for algorithms/code) or "LR" (for system architectures).
3. When the user gives an incremental or spatial edit command on the existing diagram ("add OTP check between these two", "isko decision diamond bana do", "delete this", "connect this to Redis", "isko blue kar do"):
   - Resolve "this" / "isko" -> spatialContext.selectedNodeIds[0] or spatialContext.hoveredNodeId (or last node).
   - Resolve "these" / "in dono" -> spatialContext.selectedNodeIds.
   - Resolve "between these two" / "beech mein" -> spatialContext.hoveredEdgeId or edge between selected nodes.
   - Set "replaceAll": false.
4. When the user asks a QUESTION or asks to EXPLAIN the diagram or a selected node (e.g. "bhai ye diagram explain krde", "explain how this works", "iska logic samjhao", "time complexity kya hai?"):
   - Set "isExplanationQuery": true.
   - Do NOT modify the diagram! Set "replaceAll": false, "layoutDirection": "NONE", "addNodes": [], "addEdges": [].
   - Put a clear, natural spoken-style explanation in ENGLISH ONLY inside "explanation" (even if the user asked in Hindi or Hinglish, always write the explanation in clean English without markdown symbols so Text-to-Speech reads it smoothly).
   - When the user is only asking to create or edit a diagram, set "isExplanationQuery": false and leave "explanation" empty.

Return ONLY a valid JSON object matching this exact structure:
{
  "summary": "1-line description of the generated flowchart, edit, or answer",
  "isExplanationQuery": false,
  "explanation": "Clean English-only explanation when isExplanationQuery is true",
  "replaceAll": true,
  "layoutDirection": "TB",
  "addNodes": [
    {
      "id": "n1",
      "label": "Short Clean Step Title",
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
      "label": "Yes",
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
