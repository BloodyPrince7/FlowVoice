# FlowVoice — Multi-Domain Voice-Driven Diagram & Flowchart Canvas

**FlowVoice** is an interactive, multi-domain diagramming and flowchart canvas built for **Wispr Flow**. Point, hover, or select elements on the canvas with your cursor and speak naturally in **English, Hindi, or Hinglish** to generate, branch, edit, and explain flowcharts, electronics block diagrams, scientific processes, and system architectures in real time.

## Quick Start (One-Command Docker Setup)

```bash
docker compose up --build
```

Then open **http://localhost:5173** in your browser.

> **No secret keys required to start:** The application boots directly into the full interactive canvas (manual shape drawing, node inspector, Dagre auto-layout `LR`/`TB`, undo history, and live Mermaid/JSON export work without any API key). To use AI voice diagram synthesis, click **Set Key** in the top-right bar (or pass `VITE_AI_API_KEY` / `GROQ_API_KEY` / `GEMINI_API_KEY`) — if no key is configured, the command bar displays an `"API key not set"` message.

## Local Development (Node.js)

```bash
npm install
npm run dev
```

Open **http://localhost:5173**.

## Key Features

- **Multi-Domain Engineering & Academic Shapes**: Supports standard process blocks, double-walled IEEE IC/Hardware modules (`subroutine`), summing/cycle circles (`circle`), comparator/decision diamonds (`decision`), storage/capacitor cylinders (`database`), terminal/signal sources (`actor`), group boundaries, and formula notes (`sticky`) with technical spec subtitles (`230V 50Hz`, `IC 7805`, `1000µF`, `450°C, 200 atm`).
- **Point-and-Talk Spatial Voice Engine**: Combines mouse spatial context (`selectedNodeIds`, `hoveredNodeId`, `hoveredEdgeId`, and `cursorCanvasPos`) with natural voice dictation from **Wispr Flow** or the built-in browser microphone (`HI` / `EN`).
- **Query-Triggered English Voice Explanations**: Ask questions about any diagram or selected node (e.g., *"bhai ye diagram explain krde"* or *"explain how this circuit works"*) to open an explanation drawer above the command bar with automatic Text-to-Speech and a one-click **Mute** toggle.
- **Auto-Layout & Mermaid Export**: Instant horizontal (`LR`) and vertical (`TB`) Dagre auto-layout, plus live export to Mermaid flowchart syntax and JSON.
