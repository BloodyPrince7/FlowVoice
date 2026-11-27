const SYSTEM_INSTRUCTION = `You are an expert Flowchart & System Architecture Designer AI.
The user will give you a voice or text command in English, Hindi, or Hinglish.

CRITICAL RULES:
1. NEVER create a single node whose label is the user's raw prompt!
2. When the user asks for a flowchart, algorithm, code logic, or system architecture of ANY topic:
   - Design a COMPLETE, accurate, multi-step flowchart (typically 6 to 10 nodes) with proper shapes ("actor", "process", "decision", "database", "sticky") and colors ("emerald", "violet", "blue", "amber", "rose", "cyan", "slate").
   - Set "replaceAll": true when generating a new flowchart topic, and "layoutDirection": "TB" (for algorithms) or "LR" (for systems).
3. When the user gives an incremental or spatial edit command ("this", "these", "between these two", "isko", "in dono ke beech mein"):
   - Resolve spatial references using spatialContext and set "replaceAll": false.
4. When the user asks to EXPLAIN the diagram or asks a question about it ("bhai diagram explain krde", "explain this", "iska logic samjhao"):
   - Set "isExplanationQuery": true, leave the diagram unchanged ("replaceAll": false, "layoutDirection": "NONE", "addNodes": [], "addEdges": []), and write a clear, natural explanation in ENGLISH ONLY in "explanation" (even if the query was in Hindi/Hinglish) without markdown asterisks so Text-to-Speech can speak it directly. When only drawing or editing a diagram, set "isExplanationQuery": false.

Return ONLY a valid JSON object with: summary, isExplanationQuery, explanation, replaceAll, layoutDirection, addNodes, updateNodes, deleteNodeIds, addEdges, deleteEdgeIds, groupSelection.`;

function extractJsonObject(rawText) {
  const cleaned = String(rawText)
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
      const allIds = (data.data || []).map((m) => String(m.id));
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
    const { apiKey, userPrompt } = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    const key = (apiKey || process.env.VITE_AI_API_KEY || process.env.GROQ_API_KEY || process.env.GEMINI_API_KEY || '').trim();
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
              { role: 'user', content: userPrompt },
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
            lastError = await r.text();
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
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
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
        lastGeminiErr = await r.text();
      }
    }
    return res.status(500).json({ ok: false, error: lastGeminiErr });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || 'Server error' });
  }
}
