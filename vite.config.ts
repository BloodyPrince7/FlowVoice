import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const SYSTEM_INSTRUCTION = `You are an expert Flowchart & System Architecture Designer AI.
The user will give you a voice or text command in English, Hindi, or Hinglish.

CRITICAL RULES:
1. NEVER create a single node whose label is the user's raw prompt!
2. When the user asks for a flowchart, algorithm, code logic, or system architecture of ANY topic (for example: "Algorithm for detecting whether a number is a palindrome or not", "Python code to check even or odd", "binary search", "login system", "e-commerce checkout", etc.):
   - Think step-by-step about the real algorithm or system architecture.
   - Design a COMPLETE, accurate, multi-step flowchart (typically 6 to 10 nodes) with proper shapes and connections:
     - "actor" shape (color "emerald" or "slate") for Start / End / User / Client nodes
     - "process" shape (color "blue" or "violet") for Inputs, Variable initialization (e.g. "rev = 0, temp = n"), Loop steps (e.g. "rev = rev * 10 + n % 10"), Operations, Outputs (e.g. "Print Palindrome")
     - "decision" shape (color "amber") for ANY condition or loop check (e.g. "While n > 0 ?", "Is temp == rev ?"), with labeled outgoing edges ("Yes" / "No" or "True" / "False")
     - "database" shape (color "cyan") for any DB / Cache / Storage
   - Also include loop back-edges when an algorithm has a loop!
   - When the user asks for a new flowchart/algorithm topic and no specific node is selected for editing, set "replaceAll": true so the canvas shows the clean new flowchart, and set "layoutDirection": "TB" (for algorithms/code) or "LR" (for system architectures).
3. When the user gives an incremental or spatial edit command on the existing diagram ("add OTP check between these two", "isko decision diamond bana do", "delete this", "connect this to Redis", "isko blue kar do"):
   - Resolve "this" / "isko" -> spatialContext.selectedNodeIds[0] or spatialContext.hoveredNodeId (or last node).
   - Resolve "these" / "in dono" -> spatialContext.selectedNodeIds.
   - Resolve "between these two" / "beech mein" -> spatialContext.hoveredEdgeId or edge between selected nodes.
   - Set "replaceAll": false.
4. When the user asks a QUESTION or asks to EXPLAIN the diagram or a specific selected node (e.g. "bhai ye diagram explain krde", "explain how this works", "iska logic samjhao", "what is the time complexity?", "ye box kya karta hai?"):
   - Set "isExplanationQuery": true.
   - Do NOT clear or modify the existing diagram! Set "replaceAll": false, "layoutDirection": "NONE", "addNodes": [], "addEdges": [].
   - Write a clear, concise, conversational explanation in ENGLISH ONLY inside the "explanation" field (even if the user asked in Hindi or Hinglish, always respond in clean English prose without markdown asterisks so Text-to-Speech can read it naturally out loud).
   - When the user is only asking to draw or edit a diagram (not asking for an explanation), set "isExplanationQuery": false and leave "explanation" empty.

Return ONLY a valid JSON object (no markdown fences around it if possible) matching this exact structure:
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
      "shape": "actor" | "process" | "decision" | "database" | "sticky",
      "color": "emerald" | "violet" | "blue" | "amber" | "rose" | "cyan" | "slate"
    }
  ],
  "updateNodes": [],
  "deleteNodeIds": [],
  "addEdges": [
    {
      "source": "n1",
      "target": "n2",
      "label": "Yes",
      "animated": true,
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
