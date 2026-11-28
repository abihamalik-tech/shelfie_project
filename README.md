# Shelfie

**Shelfie** is a retail video analytics web app that helps store teams and retail buyers figure out which product categories actually grab shoppers' attention—and which displays people walk right past.

Most stores already have ceiling cameras, but the footage just sits on a hard drive unless someone is checking for theft. Shelfie turns any store video clip, webcam feed, or built-in sample store feed into plain-English merchandising decisions: how many people walked past each product type, how many stopped to browse (`>= 3.5s`), where checkout queues build up, and which sections are worth investing more shelf space or signage into.

---

## What It Does

* **Live Store Vision Scanner:** Tracks anonymous shoppers in real time across a sample store CCTV feed, an uploaded MP4/WebM clip, or a live webcam. Includes a 4-camera sector wall, an optional privacy blur mask over heads, a live 2D store floor minimap, and a time-scrubbable thermal heatmap.
* **Product Type Zone Calibration:** Draw and drag custom polygon zones over any camera view and label each section by **Product Type** (e.g., *Fresh Produce*, *Energy Drinks*, *Cold Beverages*, *Impulse Snacks*), move the virtual entrance counting line, and set checkout queue alert thresholds.
* **Sales & Exposure Analytics (With Plain-English Keys):**
  * **Where to Invest Table:** Grades every product type with an Impact Score (0–100) and a direct recommendation (*Invest & Expand Space*, *Fix Signage & Visuals*, or *Move to Main Corridor*).
  * **Display Reach vs. Stopping Power Chart:** Compares passers-by against shoppers who actually stopped, with an explicit Chart Key and reading guide.
  * **Store Traffic & Checkout Flow Chart:** Tracks store crowding alongside active browsers and checkout queue spikes.
  * **Weekly Peak Staffing & Promo Matrix:** Highlights busy day/hour windows for staffing extra registers or timing promotions.
* **AI Shelf Scanner & Sales Advisor:** Uses multimodal vision to suggest product zones from a camera frame, and generates grounded merchandising briefs and manager Q&A strictly citing measured session numbers.
* **One-Click Google Sheets & Graph Export (No Login Required):** Exports a 4-tab `.xlsx` workbook for Google Sheets (`File → Import`), copies a chart-ready TSV table straight to your clipboard (`Ctrl/Cmd+V` → `Insert → Chart`), or saves a high-resolution PNG executive chart ready for slides.

---

## Core Application Logic (What We Built)

While we use open-source libraries for UI rendering and person detection, the retail analytics pipeline and scoring logic are custom-written in TypeScript:

* **Detection Post-Processing (`src/engine/visionDetector.ts`):** Filters raw person detections by human aspect ratios and area thresholds, applies custom Non-Maximum Suppression (NMS) to prevent duplicate boxes, maps letterboxed video frames accurately back to canvas coordinates, and includes a browser-side motion-contour fallback if WebGL/TFJS fails to load.
* **Multi-Object Tracker & Retail Metrics Engine (`src/engine/tracker.ts`):** Matches detections frame-to-frame with IoU + centroid proximity, smooths bounding boxes with an Exponential Moving Average (EMA), predicts positions across brief occlusions, requires 2-frame confirmation before counting a track, debounces entrance line crossings to avoid double-counting, accumulates a 2D thermal density grid, and classifies each product type into an actionable investment verdict.
* **Store Simulator & Canvas Renderer (`src/engine/storeSimulator.ts`):** A deterministic 2D top-down retail traffic simulator with realistic browsing, dwell pauses, checkout queuing, and rush surges so judges and buyers can test everything immediately without needing private CCTV footage.
* **Local Sheets & Chart Exporter (`src/utils/sheetsExporter.ts`):** Client-side multi-sheet Excel/Google Sheets workbook generator and offscreen HTML5 Canvas executive chart renderer.

---

## Disclosure of External APIs, Models, Libraries & Tools

In the spirit of full transparency for hackathon judging, here is every external API, AI model, open-source library, and development tool used in this project:

### External APIs & AI Models
* **Google Gemini API (`@google/genai`, model `gemini-4-hydrogen`):** Called strictly from the Express backend (`server.ts`) for three features:
  1. `POST /api/vision/scan-shelf` — inspects a single camera frame to suggest visible merchandise categories.
  2. `POST /api/insights` — summarizes measured session numbers into grounded facts and merchandising hypotheses.
  3. `POST /api/insights/ask` — answers manager questions using only the current session's metrics snapshot.
* **TensorFlow.js COCO-SSD (`@tensorflow/tfjs` & `@tensorflow-models/coco-ssd`, MobileNet v2):** Runs 100% client-side in the browser to detect anonymous people (`person` class only) on uploaded videos and live webcam feeds. No video frames are sent to an external server for person tracking.
* **Google Fonts (`Inter` & `JetBrains Mono`):** Loaded via stylesheet in `index.html` for UI typography and tabular numbers.

### Frameworks & Open-Source Libraries
* **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4 (`@tailwindcss/vite`)
* **Backend:** Node.js, Express 4, `tsx`, `dotenv`
* **Data Visualization & Icons:** Recharts (charts), Lucide React (icons), Motion (UI animations)
* **Export Utilities:** SheetJS (`xlsx`) for local `.xlsx` workbook generation

### AI Coding Assistance Disclosure
* Parts of the frontend scaffolding, TypeScript refactoring, CSS theming, and boilerplate setup were developed with the assistance of AI coding tools (Google AI Studio / Gemini). Product architecture, feature scope, retail metric definitions, UX iterations, and final verification were directed and reviewed by us.

---

## Privacy & Honest Measurement Limits

Shelfie is intentionally built **without** facial recognition, age/gender guessing, or personal tracking. Every shopper is assigned a short anonymous session number that disappears as soon as they leave the frame.

We also avoid making fake claims from video alone: camera analytics can measure footfall, stops (`>= 3.5s`), dwell time, and queue length—they **cannot** confirm actual POS purchases or shopper emotions. All insights in the app clearly separate measured facts from merchandising hypotheses.

---

## Running Locally

### Prerequisites
* **Node.js** v18 or higher
* A **Google Gemini API key** (only needed for the AI Shelf Scanner and AI Sales Advisor; the live vision scanner, heatmaps, analytics, and Google Sheets export work without it)

### Setup Steps
1. Clone the repository and move into the folder:
   ```bash
   git clone <YOUR_REPO_URL>
   cd <YOUR_REPO_NAME>
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Create your local environment file from the example template:
   ```bash
   cp .env.example .env
   ```
   Open `.env` and add your key:
   ```env
   GEMINI_API_KEY="your_gemini_api_key_here"
   ```
4. Start the development server:
   ```bash
   npm run dev
   ```
5. Open **`http://localhost:3000`** in your browser.

### Production Build
```bash
npm run build
npm start
```
