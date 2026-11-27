# FlowVoice — Voice-Driven Diagram & Flowchart Canvas

An interactive, voice-first diagramming and flowchart canvas built for **Wispr Flow**. Point, hover, or select elements on the canvas with your cursor and speak naturally in **English, Hindi, or Hinglish** to generate, branch, edit, and version-control complex flowcharts and system architectures in real time.

## Key Features

- **Point-and-Talk Spatial Voice Engine**: Combines mouse spatial context (`selectedNodeIds`, `hoveredNodeId`, `hoveredEdgeId`, and `cursorCanvasPos`) with natural voice dictation from **Wispr Flow** or the built-in browser microphone (`HI` / `EN`).
- **Real-Time AI Flowchart & Algorithm Synthesis**: Dynamically discovers and queries live models across **Groq**, **Gemini**, and **OpenAI** to turn high-level algorithm descriptions or incremental edits into multi-node flowcharts with decision diamonds, database cylinders, actors, and process nodes.
- **Version Commits & Timeline**: Every voice mutation (or manual checkpoint) is recorded as a timestamped commit on a visual timeline with one-click **Restore / Checkout** to any previous state.
- **Auto-Layout & Mermaid Export**: Instant horizontal (`LR`) and vertical (`TB`) Dagre auto-layout, plus live export to Mermaid flowchart syntax and JSON.

## Getting Started

```bash
npm install
npm run dev
```

Open `http://localhost:5173` and connect your Groq (`gsk_...`), Gemini (`AIza...`), or OpenAI (`sk-...`) API key via the top-right **AI Key** button (or set `VITE_AI_API_KEY` in your deployment environment variables).
