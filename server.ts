import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  AIInsightReport,
  AnalyticsSnapshot,
  ApprovalRecord,
  AuditRecord,
  CanonicalAnalyticsReport,
  ShelfScanResult,
  ShopWatchEvent,
} from './src/types/shopwatch.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function canonicalizeValue(value: unknown): unknown {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(canonicalizeValue);
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(value as Record<string, unknown>).sort()) {
    const val = (value as Record<string, unknown>)[key];
    if (val !== undefined) out[key] = canonicalizeValue(val);
  }
  return out;
}

function canonicalStringify(value: unknown): string {
  return JSON.stringify(canonicalizeValue(value));
}

function sha256Hex(input: string): string {
  return `0x${crypto.createHash('sha256').update(input, 'utf8').digest('hex')}`;
}

function makeTxHash(seed: string): string {
  return `0x${crypto.createHash('sha256').update(seed, 'utf8').digest('hex')}`;
}

function collectDiffs(
  original: unknown,
  submitted: unknown,
  prefix = ''
): Array<{ path: string; registeredValue: string; submittedValue: string }> {
  const diffs: Array<{ path: string; registeredValue: string; submittedValue: string }> = [];

  if (original === submitted) return diffs;

  if (
    typeof original !== 'object' ||
    original === null ||
    typeof submitted !== 'object' ||
    submitted === null
  ) {
    diffs.push({
      path: prefix || 'root',
      registeredValue: JSON.stringify(original),
      submittedValue: JSON.stringify(submitted),
    });
    return diffs;
  }

  if (Array.isArray(original) || Array.isArray(submitted)) {
    const origArr = Array.isArray(original) ? original : [];
    const subArr = Array.isArray(submitted) ? submitted : [];
    const maxLen = Math.max(origArr.length, subArr.length);
    for (let i = 0; i < maxLen; i++) {
      diffs.push(...collectDiffs(origArr[i], subArr[i], `${prefix}[${i}]`));
    }
    return diffs;
  }

  const origObj = original as Record<string, unknown>;
  const subObj = submitted as Record<string, unknown>;
  const allKeys = Array.from(new Set([...Object.keys(origObj), ...Object.keys(subObj)])).sort();

  for (const key of allKeys) {
    const nextPath = prefix ? `${prefix}.${key}` : key;
    diffs.push(...collectDiffs(origObj[key], subObj[key], nextPath));
  }
  return diffs;
}

// Persistent local fallback audit ledger (Base Sepolia compatible schema)
const LEDGER_FILE = '/tmp/shopwatch_audit_ledger_v2.json';
let blockHeight = 18_429_104;
let auditLedger: AuditRecord[] = [];

function seedLedgerIfEmpty() {
  if (auditLedger.length > 0) return;
  const seedReport: CanonicalAnalyticsReport = {
    schemaVersion: 'shopwatch-exposure-proof/2.0',
    reportId: 'RPT-STR01-20261127-AM',
    storeRef: 'STR-01',
    cameraId: 'CAM-01',
    periodStart: '2026-11-27T09:00:00.000Z',
    periodEnd: '2026-11-27T10:00:00.000Z',
    sourceVideoHash: '0x7e4d12a98b6c30f1a45c9d2b71e805a39f1c6b4209e7d8814a2b3c5d6e7f8091',
    modelVersion: 'ShopWatch-CV-v1.4 + ByteTrack',
    metrics: {
      totalEntries: 64,
      totalExits: 58,
      peakOccupancy: 16,
      uniqueAnonymousTracks: 69,
      totalEngagedStops: 47,
      peakQueueLength: 5,
      estimatedQueueWaitSeconds: 42,
      alertCount: 2,
      manualCorrectionsCount: 0,
    },
    productExposure: [
      {
        zoneId: 'ZONE-PROMO',
        zoneName: 'Center Promo Endcap',
        productName: 'SparkZero Energy 4-Pack Display',
        brandName: 'VoltBev Co.',
        skuTag: 'SKU-PRM-208',
        impressions: 54,
        engagedStops: 24,
        captureRatePercent: 44,
        estimatedAvgDwellSeconds: 18.2,
        exposureScore: 92,
      },
      {
        zoneId: 'ZONE-PRODUCE',
        zoneName: 'Fresh Produce Island',
        productName: 'Organic Harvest Produce Bin',
        brandName: 'GreenField Farms',
        skuTag: 'SKU-PRD-104',
        impressions: 46,
        engagedStops: 19,
        captureRatePercent: 41,
        estimatedAvgDwellSeconds: 24.6,
        exposureScore: 86,
      },
      {
        zoneId: 'ZONE-BEVERAGE',
        zoneName: 'Chilled Beverage Wall',
        productName: 'Craft Cold Brew Reserve Cans',
        brandName: 'PeakRoast Coffee',
        skuTag: 'SKU-BEV-312',
        impressions: 31,
        engagedStops: 11,
        captureRatePercent: 35,
        estimatedAvgDwellSeconds: 15.8,
        exposureScore: 68,
      },
      {
        zoneId: 'ZONE-CHECKOUT',
        zoneName: 'Checkout Queue & Impulse Rack',
        productName: 'Checkout Impulse Snack Rack',
        brandName: 'CrunchLab',
        skuTag: 'SKU-IMP-401',
        impressions: 52,
        engagedStops: 31,
        captureRatePercent: 60,
        estimatedAvgDwellSeconds: 38.5,
        exposureScore: 95,
      },
    ],
    privacyAttestation: 'No raw video, facial biometrics, or personal identifiers included.',
  };

  const reportHash = sha256Hex(canonicalStringify(seedReport));
  const seedRecord: AuditRecord = {
    reportId: seedReport.reportId,
    reportHash,
    storeRef: seedReport.storeRef,
    periodStart: seedReport.periodStart,
    periodEnd: seedReport.periodEnd,
    submitterWallet: '0x71C94A2F08B63E4D519A20F7E6D8C3B9A14E8F2C',
    network: 'Base Sepolia (Testnet Fallback Ledger)',
    isFallbackLedger: true,
    txHash: makeTxHash(`seed:${seedReport.reportId}:${reportHash}`),
    blockNumber: blockHeight++,
    registeredAt: '2026-11-27T10:02:14.000Z',
    canonicalReport: seedReport,
    approvals: [
      {
        approvalId: 'APR-0001',
        status: 'APPROVED',
        reviewer: 'Retail Media Operations Lead (STR-01)',
        note: 'Verified morning endcap impressions for VoltBev Co. campaign proof.',
        timestamp: '2026-11-27T10:15:00.000Z',
        txHash: makeTxHash(`approval:seed:APR-0001`),
      },
    ],
  };

  auditLedger = [seedRecord];
}

function loadLedger() {
  try {
    if (fs.existsSync(LEDGER_FILE)) {
      const raw = fs.readFileSync(LEDGER_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0 && parsed[0]?.canonicalReport?.productExposure) {
        auditLedger = parsed;
        blockHeight = Math.max(blockHeight, ...auditLedger.map((r) => r.blockNumber + 1));
        return;
      }
    }
  } catch {
    // fallback to seed
  }
  seedLedgerIfEmpty();
}

function persistLedger() {
  try {
    fs.writeFileSync(LEDGER_FILE, JSON.stringify(auditLedger, null, 2), 'utf8');
  } catch {
    // ignore ephemeral fs issues
  }
}

loadLedger();

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, ledgerCount: auditLedger.length });
  });

  // ---------------------------------------------------------------------------
  // 1. Multimodal AI Shelf Scanner (Gemini 4 Hydrogen Vision on Current Frame)
  // ---------------------------------------------------------------------------
  app.post('/api/vision/scan-shelf', async (req, res) => {
    try {
      const { imageBase64, mimeType, storeContext } = req.body as {
        imageBase64?: string;
        mimeType?: string;
        storeContext?: string;
      };

      if (!imageBase64) {
        return res.status(400).json({ error: 'Missing camera frame image data.' });
      }

      const ai = getGeminiClient();
      if (!ai) {
        return res.status(503).json({
          error:
            'Gemini API key is not configured on the server. Check your API key in Settings > Secrets.',
        });
      }

      const cleanedBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: mimeType || 'image/jpeg',
                data: cleanedBase64,
              },
            },
            {
              text: `Inspect this retail camera frame (${storeContext || 'store camera'}). Identify the visible merchandise zones, product displays, shelves, or checkout areas that a store manager should tag as Product Exposure Zones. Never identify people or claim barcode-level SKU certainty if small text is unreadable.`,
            },
          ],
        },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              sceneSummary: {
                type: Type.STRING,
                description: '1-2 concise sentences describing the visible retail layout and camera angle.',
              },
              detectedDisplays: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    displayName: { type: Type.STRING },
                    category: { type: Type.STRING },
                    estimatedPosition: {
                      type: Type.STRING,
                      description: 'Where in the frame (e.g., Top-Left, Center Endcap, Right Wall, Bottom-Right).',
                    },
                    visibilityAssessment: { type: Type.STRING },
                    suggestedAction: { type: Type.STRING },
                  },
                  required: [
                    'displayName',
                    'category',
                    'estimatedPosition',
                    'visibilityAssessment',
                    'suggestedAction',
                  ],
                },
              },
              caveat: {
                type: Type.STRING,
                description: 'Honest note about camera angle or resolution limitations.',
              },
            },
            required: ['sceneSummary', 'detectedDisplays', 'caveat'],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        return res.status(502).json({ error: 'Gemini Vision returned an empty response.' });
      }

      const parsed = JSON.parse(rawText);
      const result: ShelfScanResult = {
        sceneSummary: parsed.sceneSummary,
        detectedDisplays: parsed.detectedDisplays ?? [],
        caveat: parsed.caveat,
        scannedAt: new Date().toISOString(),
        modelUsed: 'gemini-4-hydrogen (Vision)',
      };

      return res.json(result);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Shelf vision scan failed.';
      return res.status(500).json({ error: message });
    }
  });

  // ---------------------------------------------------------------------------
  // 2. Grounded Gemini AI Operational & Product Exposure Brief
  // ---------------------------------------------------------------------------
  app.post('/api/insights', async (req, res) => {
    try {
      const { snapshot, recentEvents } = req.body as {
        snapshot?: AnalyticsSnapshot;
        recentEvents?: ShopWatchEvent[];
      };

      if (!snapshot) {
        return res.status(400).json({ error: 'Missing analytics snapshot payload.' });
      }

      const ai = getGeminiClient();
      if (!ai) {
        return res.status(503).json({
          error:
            'Gemini API key is not configured on the server. Check your API key in Settings > Secrets.',
        });
      }

      const eventSummary = (recentEvents ?? []).slice(0, 35).map((e) => ({
        type: e.event_type,
        t: e.video_timestamp,
        track: e.anonymous_track_id,
        zone: e.zone_id,
        val: e.metric_value,
        detail: e.detail,
      }));

      const promptPayload = {
        store: `${snapshot.storeName} (${snapshot.storeId})`,
        camera: snapshot.cameraId,
        source: snapshot.sourceLabel,
        observationWindowSeconds: snapshot.elapsedSeconds,
        traffic: {
          totalEntries: snapshot.totalEntries,
          totalExits: snapshot.totalExits,
          currentOccupancy: snapshot.currentOccupancy,
          peakOccupancy: snapshot.peakOccupancy,
          uniqueAnonymousTracks: snapshot.uniqueTracks,
          totalEngagedStops: snapshot.totalEngagedStops,
        },
        checkoutQueue: {
          currentQueueLength: snapshot.currentQueueLength,
          peakQueueLength: snapshot.peakQueueLength,
          estimatedQueueWaitSeconds: snapshot.estQueueWaitSeconds,
        },
        productExposureByZone: snapshot.zones.map((z) => ({
          zoneName: z.zoneName,
          productName: z.productName,
          brandName: z.brandName,
          skuTag: z.skuTag,
          impressions: z.impressions,
          engagedStops: z.engagedStops,
          captureRatePercent: z.captureRatePercent,
          avgDwellSeconds: z.avgDwellSeconds,
          exposureScore: z.exposureScore,
        })),
        visionQuality: {
          avgConfidencePercent: snapshot.trackingConfidenceAvg,
          occlusionEvents: snapshot.occlusionEvents,
          manualCorrectionsCount: snapshot.corrections.length,
        },
        alertsTriggered: snapshot.alerts.slice(0, 10),
        recentEventSample: eventSummary,
      };

      const systemInstruction = `You are ShopWatch Retail Merchandising & Operations Analyst.
Analyze ONLY the measured computer-vision and product-exposure telemetry JSON provided.
Follow these strict scientific and responsible-AI rules:
1. Strictly separate MEASURED FACTS (exact numbers observed: impressions, engaged stops, capture rate %, exposure score, queue wait) from HYPOTHESES & RECOMMENDATIONS.
2. Highlight which tagged product display achieved the highest exposure and capture rate, and which display is under-exposed.
3. Every recommendation MUST explicitly cite the specific measured metrics that triggered it.
4. NEVER claim confirmed sales conversion, purchase intent, or customer emotions from video alone. Describe dwell time as "estimated presence" and engaged stops as "observed pauses >= 3.5s".
5. Always disclose relevant measurement caveats (occlusions, single-camera perspective, or passer-by noise).`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Generate a structured retail operations and product shelf exposure brief from this measured telemetry:\n${JSON.stringify(
          promptPayload,
          null,
          2
        )}`,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              executiveSummary: { type: Type.STRING },
              measuredFacts: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    metric: { type: Type.STRING },
                    value: { type: Type.STRING },
                    observation: { type: Type.STRING },
                  },
                  required: ['metric', 'value', 'observation'],
                },
              },
              hypothesesAndRecommendations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    priority: { type: Type.STRING },
                    hypothesis: { type: Type.STRING },
                    action: { type: Type.STRING },
                    citedMetrics: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    confidenceNote: { type: Type.STRING },
                  },
                  required: ['title', 'priority', 'hypothesis', 'action', 'citedMetrics', 'confidenceNote'],
                },
              },
              methodologyCaveats: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: [
              'executiveSummary',
              'measuredFacts',
              'hypothesesAndRecommendations',
              'methodologyCaveats',
            ],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        return res.status(502).json({ error: 'Gemini returned an empty response.' });
      }

      const parsed = JSON.parse(rawText);
      const report: AIInsightReport = {
        executiveSummary: parsed.executiveSummary,
        measuredFacts: parsed.measuredFacts ?? [],
        hypothesesAndRecommendations: parsed.hypothesesAndRecommendations ?? [],
        methodologyCaveats: parsed.methodologyCaveats ?? [],
        generatedAt: new Date().toISOString(),
        modelUsed: 'gemini-4-hydrogen',
      };

      return res.json(report);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to generate AI operational brief.';
      return res.status(500).json({ error: message });
    }
  });

  app.post('/api/insights/ask', async (req, res) => {
    try {
      const { question, snapshot } = req.body as {
        question?: string;
        snapshot?: AnalyticsSnapshot;
      };

      if (!question || !question.trim() || !snapshot) {
        return res.status(400).json({ error: 'Both question and analytics snapshot are required.' });
      }

      const ai = getGeminiClient();
      if (!ai) {
        return res.status(503).json({
          error:
            'Gemini API key is not configured on the server. Check your API key in Settings > Secrets.',
        });
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Measured telemetry:\n${JSON.stringify(
          {
            store: snapshot.storeName,
            elapsedSeconds: snapshot.elapsedSeconds,
            totalEntries: snapshot.totalEntries,
            totalExits: snapshot.totalExits,
            currentOccupancy: snapshot.currentOccupancy,
            peakOccupancy: snapshot.peakOccupancy,
            totalEngagedStops: snapshot.totalEngagedStops,
            currentQueueLength: snapshot.currentQueueLength,
            peakQueueLength: snapshot.peakQueueLength,
            estQueueWaitSeconds: snapshot.estQueueWaitSeconds,
            occlusionEvents: snapshot.occlusionEvents,
            productExposure: snapshot.zones,
            alerts: snapshot.alerts.slice(0, 6),
          },
          null,
          2
        )}\n\nManager question: ${question.trim()}`,
        config: {
          systemInstruction:
            'You are ShopWatch Retail Merchandising & Operations Analyst. Answer concisely in 3-5 sentences. Cite exact measured product exposure scores, impressions, capture rates, and queue telemetry. Distinguish measured facts from operational hypotheses and never invent sales or unmeasured intent.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      return res.json({
        answer: (response.text ?? '').trim(),
        modelUsed: 'gemini-4-hydrogen',
        answeredAt: new Date().toISOString(),
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to answer question.';
      return res.status(500).json({ error: message });
    }
  });

  // ---------------------------------------------------------------------------
  // 3. Cryptographic & Blockchain Audit Registry Endpoints
  // ---------------------------------------------------------------------------
  app.get('/api/audit/reports', (_req, res) => {
    res.json({ reports: auditLedger });
  });

  app.post('/api/audit/register', (req, res) => {
    const {
      canonicalReport,
      submitterWallet,
      network,
      isFallbackLedger,
      onChainTxHash,
      onChainBlockNumber,
    } = req.body as {
      canonicalReport?: CanonicalAnalyticsReport;
      submitterWallet?: string;
      network?: string;
      isFallbackLedger?: boolean;
      onChainTxHash?: string;
      onChainBlockNumber?: number;
    };

    if (!canonicalReport || !canonicalReport.reportId) {
      return res.status(400).json({ error: 'Valid canonicalReport with reportId is required.' });
    }

    const existing = auditLedger.find((r) => r.reportId === canonicalReport.reportId);
    if (existing) {
      return res.status(409).json({
        error: `Report ID ${canonicalReport.reportId} is already registered. Audit records are immutable.`,
      });
    }

    const canonicalJson = canonicalStringify(canonicalReport);
    const computedHash = sha256Hex(canonicalJson);
    const registeredAt = new Date().toISOString();

    const record: AuditRecord = {
      reportId: canonicalReport.reportId,
      reportHash: computedHash,
      storeRef: canonicalReport.storeRef,
      periodStart: canonicalReport.periodStart,
      periodEnd: canonicalReport.periodEnd,
      submitterWallet:
        submitterWallet && submitterWallet.startsWith('0x')
          ? submitterWallet
          : '0x71C94A2F08B63E4D519A20F7E6D8C3B9A14E8F2C',
      network: network || 'Base Sepolia (Testnet Fallback Ledger)',
      isFallbackLedger: isFallbackLedger !== false,
      txHash:
        onChainTxHash || makeTxHash(`tx:${canonicalReport.reportId}:${computedHash}:${registeredAt}`),
      blockNumber: onChainBlockNumber || blockHeight++,
      registeredAt,
      canonicalReport: canonicalizeValue(canonicalReport) as CanonicalAnalyticsReport,
      approvals: [],
    };

    auditLedger.unshift(record);
    persistLedger();
    return res.status(201).json({ record });
  });

  app.post('/api/audit/verify', (req, res) => {
    const { reportId, submittedReport, submittedHash } = req.body as {
      reportId?: string;
      submittedReport?: unknown;
      submittedHash?: string;
    };

    if (!reportId) {
      return res.status(400).json({ error: 'reportId is required for verification.' });
    }

    const record = auditLedger.find((r) => r.reportId === reportId);
    const computedHash = submittedReport
      ? sha256Hex(canonicalStringify(submittedReport))
      : submittedHash || '';

    if (!record) {
      return res.json({
        reportId,
        verified: false,
        registeredHash: null,
        computedHash,
        network: 'Unregistered',
        registeredAt: null,
        txHash: null,
        diffs: [],
      });
    }

    const verified = record.reportHash.toLowerCase() === computedHash.toLowerCase();
    const diffs =
      !verified && submittedReport ? collectDiffs(record.canonicalReport, submittedReport) : [];

    return res.json({
      reportId: record.reportId,
      verified,
      registeredHash: record.reportHash,
      computedHash,
      network: record.network,
      registeredAt: record.registeredAt,
      txHash: record.txHash,
      diffs,
    });
  });

  app.post('/api/audit/approve', (req, res) => {
    const { reportId, status, reviewer, note } = req.body as {
      reportId?: string;
      status?: ApprovalRecord['status'];
      reviewer?: string;
      note?: string;
    };

    if (!reportId || !status) {
      return res.status(400).json({ error: 'reportId and approval status are required.' });
    }

    const record = auditLedger.find((r) => r.reportId === reportId);
    if (!record) {
      return res.status(404).json({ error: `Report ${reportId} not found in audit ledger.` });
    }

    const timestamp = new Date().toISOString();
    const approval: ApprovalRecord = {
      approvalId: `APR-${String(record.approvals.length + 1).padStart(4, '0')}`,
      status,
      reviewer: reviewer?.trim() || 'Store Manager',
      note: note?.trim() || 'Reviewed and signed.',
      timestamp,
      txHash: makeTxHash(`approval:${reportId}:${status}:${timestamp}`),
    };

    record.approvals.push(approval);
    persistLedger();

    return res.status(201).json({ record, approval });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ShopWatch server running on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start ShopWatch server:', err);
  process.exit(1);
});
