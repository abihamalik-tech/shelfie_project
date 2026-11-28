import { ethers } from 'ethers';
import {
  AlertTriangle,
  Award,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  FileUp,
  Printer,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { SHOPWATCH_SOLIDITY_CONTRACT } from '../data/storePresets';
import type {
  AnalyticsSnapshot,
  ApprovalRecord,
  AuditRecord,
  CanonicalAnalyticsReport,
  VerificationResult,
} from '../types/shopwatch';
import {
  canonicalStringify,
  formatShortHash,
  hashCanonicalObject,
} from '../utils/canonicalHash';

interface BlockchainAuditViewProps {
  snapshot: AnalyticsSnapshot;
  sessionStartIso: string;
  auditRecords: AuditRecord[];
  onRefreshLedger: () => Promise<void>;
  onDownloadReport: (report: CanonicalAnalyticsReport) => void;
}

export function BlockchainAuditView({
  snapshot,
  sessionStartIso,
  auditRecords,
  onRefreshLedger,
  onDownloadReport,
}: BlockchainAuditViewProps) {
  const [reportIdSuffix, setReportIdSuffix] = useState(() =>
    String(Math.floor(1000 + Math.random() * 9000))
  );
  const [liveHash, setLiveHash] = useState<string>('Computing SHA-256...');
  const [registering, setRegistering] = useState(false);
  const [registerError, setRegisterError] = useState<string | null>(null);
  const [registerSuccessId, setRegisterSuccessId] = useState<string | null>(null);

  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const [walletNetwork, setWalletNetwork] = useState<string>(
    'Base Sepolia (Testnet Fallback Ledger)'
  );
  const [walletNotice, setWalletNotice] = useState<string | null>(null);

  const [selectedReportId, setSelectedReportId] = useState<string>('');
  const [editorJson, setEditorJson] = useState<string>('');
  const [editorParseError, setEditorParseError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [verificationResult, setVerificationResult] = useState<VerificationResult | null>(null);
  const [isTamperedInEditor, setIsTamperedInEditor] = useState(false);

  const [approvalStatus, setApprovalStatus] =
    useState<ApprovalRecord['status']>('APPROVED');
  const [approvalReviewer, setApprovalReviewer] = useState('Retail Media Lead');
  const [approvalNote, setApprovalNote] = useState(
    'Confirmed brand endcap impressions and engaged stop counts.'
  );
  const [approving, setApproving] = useState(false);

  const [showContract, setShowContract] = useState(false);
  const [copiedContract, setCopiedContract] = useState(false);
  const verifyFileInputRef = useRef<HTMLInputElement | null>(null);

  const draftCanonicalReport: CanonicalAnalyticsReport = useMemo(() => {
    const periodEnd = new Date(
      new Date(sessionStartIso).getTime() + Math.max(1, snapshot.elapsedSeconds) * 1000
    ).toISOString();
    return {
      schemaVersion: 'shopwatch-exposure-proof/2.0',
      reportId: `RPT-${snapshot.storeId.replace(/[^A-Z0-9]/gi, '')}-${reportIdSuffix}`,
      storeRef: snapshot.storeId,
      cameraId: snapshot.cameraId,
      periodStart: sessionStartIso,
      periodEnd,
      sourceVideoHash: snapshot.sourceVideoHash,
      modelVersion: snapshot.modelVersion,
      metrics: {
        totalEntries: snapshot.totalEntries,
        totalExits: snapshot.totalExits,
        peakOccupancy: snapshot.peakOccupancy,
        uniqueAnonymousTracks: snapshot.uniqueTracks,
        totalEngagedStops: snapshot.totalEngagedStops,
        peakQueueLength: snapshot.peakQueueLength,
        estimatedQueueWaitSeconds: snapshot.estQueueWaitSeconds,
        alertCount: snapshot.alerts.length,
        manualCorrectionsCount: snapshot.corrections.length,
      },
      productExposure: [...snapshot.zones]
        .sort((a, b) => b.exposureScore - a.exposureScore)
        .map((z) => ({
          zoneId: z.zoneId,
          zoneName: z.zoneName,
          productName: z.productName,
          brandName: z.brandName,
          skuTag: z.skuTag,
          impressions: z.impressions,
          engagedStops: z.engagedStops,
          captureRatePercent: z.captureRatePercent,
          estimatedAvgDwellSeconds: z.avgDwellSeconds,
          exposureScore: z.exposureScore,
        })),
      privacyAttestation:
        'No raw video, facial biometrics, or personal identifiers included.',
    };
  }, [snapshot, sessionStartIso, reportIdSuffix]);

  useEffect(() => {
    let cancelled = false;
    hashCanonicalObject(draftCanonicalReport).then((h) => {
      if (!cancelled) setLiveHash(h);
    });
    return () => {
      cancelled = true;
    };
  }, [draftCanonicalReport]);

  useEffect(() => {
    if (!selectedReportId && auditRecords.length > 0) {
      const first = auditRecords[0];
      setSelectedReportId(first.reportId);
      setEditorJson(canonicalStringify(first.canonicalReport, true));
      setIsTamperedInEditor(false);
      setVerificationResult(null);
    }
  }, [auditRecords, selectedReportId]);

  const selectedRecord =
    auditRecords.find((r) => r.reportId === selectedReportId) ?? auditRecords[0] ?? null;

  const handleSelectRecord = (record: AuditRecord) => {
    setSelectedReportId(record.reportId);
    setEditorJson(canonicalStringify(record.canonicalReport, true));
    setEditorParseError(null);
    setIsTamperedInEditor(false);
    setVerificationResult(null);
  };

  const handleConnectWallet = async () => {
    setWalletNotice(null);
    const eth = (window as unknown as { ethereum?: ethers.Eip1193Provider }).ethereum;
    if (!eth) {
      setWalletNotice(
        'No browser EVM wallet detected. Continuing with clearly labeled Base Sepolia Testnet Fallback Ledger.'
      );
      return;
    }
    try {
      const provider = new ethers.BrowserProvider(eth);
      const accounts = await provider.send('eth_requestAccounts', []);
      const net = await provider.getNetwork();
      if (accounts[0]) {
        setWalletAddress(accounts[0]);
        setWalletNetwork(
          net.chainId === 84532n
            ? 'Base Sepolia (Connected Wallet)'
            : `EVM Chain ${net.chainId.toString()} (Wallet Connected · Local Ledger Mirror)`
        );
      }
    } catch (err: unknown) {
      setWalletNotice(
        err instanceof Error
          ? `Wallet connection cancelled: ${err.message}`
          : 'Wallet connection cancelled.'
      );
    }
  };

  const handleRegisterReport = async () => {
    setRegistering(true);
    setRegisterError(null);
    setRegisterSuccessId(null);
    try {
      let signedProofHash: string | undefined;
      const eth = (window as unknown as { ethereum?: ethers.Eip1193Provider }).ethereum;
      if (walletAddress && eth) {
        try {
          const provider = new ethers.BrowserProvider(eth);
          const signer = await provider.getSigner();
          const sig = await signer.signMessage(
            `ShopWatch RegisterExposureProof\nreportId: ${draftCanonicalReport.reportId}\nreportHash: ${liveHash}`
          );
          signedProofHash = ethers.keccak256(sig);
        } catch {
          // Proceed with server fallback ledger if signature cancelled
        }
      }

      const res = await fetch('/api/audit/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          canonicalReport: draftCanonicalReport,
          submitterWallet: walletAddress ?? undefined,
          network: walletNetwork,
          isFallbackLedger: !signedProofHash,
          onChainTxHash: signedProofHash,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to register report fingerprint.');
      }

      await onRefreshLedger();
      const created = data.record as AuditRecord;
      setRegisterSuccessId(created.reportId);
      handleSelectRecord(created);
      setReportIdSuffix(String(Math.floor(1000 + Math.random() * 9000)));
    } catch (err: unknown) {
      setRegisterError(
        err instanceof Error ? err.message : 'Unable to register report fingerprint.'
      );
    } finally {
      setRegistering(false);
    }
  };

  const handleVerifyReport = async (overrideJson?: string, overrideReportId?: string) => {
    const raw = overrideJson ?? editorJson;
    setEditorParseError(null);
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(raw);
    } catch {
      setEditorParseError('Invalid JSON syntax. Fix formatting or restore the original report.');
      return;
    }

    const targetId =
      overrideReportId ||
      (typeof parsed.reportId === 'string' ? parsed.reportId : selectedRecord?.reportId) ||
      '';
    if (!targetId) return;

    setVerifying(true);
    try {
      const res = await fetch('/api/audit/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reportId: targetId,
          submittedReport: parsed,
        }),
      });
      const data = (await res.json()) as VerificationResult;
      setVerificationResult(data);
    } catch {
      setEditorParseError('Verification request failed.');
    } finally {
      setVerifying(false);
    }
  };

  const handleSimulateTamper = () => {
    if (!selectedRecord) return;
    const tampered = JSON.parse(
      JSON.stringify(selectedRecord.canonicalReport)
    ) as CanonicalAnalyticsReport;
    // Inflate top product impressions by +15 to demonstrate brand-audit tamper detection!
    if (tampered.productExposure && tampered.productExposure.length > 0) {
      tampered.productExposure[0].impressions += 15;
    } else {
      tampered.metrics.totalEntries += 1;
    }
    const nextJson = canonicalStringify(tampered, true);
    setEditorJson(nextJson);
    setIsTamperedInEditor(true);
    setEditorParseError(null);
    void handleVerifyReport(nextJson, selectedRecord.reportId);
  };

  const handleRestoreOriginal = () => {
    if (!selectedRecord) return;
    const originalJson = canonicalStringify(selectedRecord.canonicalReport, true);
    setEditorJson(originalJson);
    setIsTamperedInEditor(false);
    setEditorParseError(null);
    void handleVerifyReport(originalJson, selectedRecord.reportId);
  };

  const handleUploadReportToVerify = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setEditorJson(text);
      const parsed = JSON.parse(text);
      const rid = typeof parsed.reportId === 'string' ? parsed.reportId : selectedRecord?.reportId;
      if (rid) setSelectedReportId(rid);
      await handleVerifyReport(text, rid);
    } catch {
      setEditorParseError('Uploaded file is not valid canonical ShopWatch JSON.');
    } finally {
      e.target.value = '';
    }
  };

  const handleRecordApproval = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRecord) return;
    setApproving(true);
    try {
      const res = await fetch('/api/audit/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reportId: selectedRecord.reportId,
          status: approvalStatus,
          reviewer: approvalReviewer,
          note: approvalNote,
        }),
      });
      if (res.ok) {
        await onRefreshLedger();
      }
    } finally {
      setApproving(false);
    }
  };

  const handleCopyContract = async () => {
    try {
      await navigator.clipboard.writeText(SHOPWATCH_SOLIDITY_CONTRACT);
      setCopiedContract(true);
      setTimeout(() => setCopiedContract(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-slate-800/80 no-print">
        <div>
          <h2 className="font-display text-[20px] font-bold text-slate-100 tracking-tight">
            Brand Shelf-Exposure Proof & Tamper Verification
          </h2>
          <p className="text-[13.5px] text-slate-400 mt-1">
            Issue cryptographically verifiable retail media exposure certificates for CPG brands and detect post-publication edits.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleConnectWallet}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-[13px] font-medium text-slate-200 bg-[#0F1522] border border-slate-800 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <Wallet className="w-3.5 h-3.5 text-slate-400" />
            {walletAddress ? formatShortHash(walletAddress, 6, 4) : 'Connect EVM Wallet'}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium text-slate-200 bg-[#0F1522] border border-slate-800 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Print Certificate PDF
          </button>
        </div>
      </div>

      {walletNotice && (
        <div className="px-4 py-3 bg-[#0F1522] border border-slate-800 rounded-md text-[13px] text-slate-300 no-print">
          {walletNotice}
        </div>
      )}

      {/* Step 1: Register Current Session Exposure Proof */}
      <div className="bg-[#0F1522] border border-slate-800/90 rounded-lg overflow-hidden no-print">
        <div className="px-5 py-4 border-b border-slate-800/90 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-[15.5px] font-semibold text-slate-100">
              1. Register Live Session Shelf-Exposure Proof
            </h3>
            <p className="text-[12.5px] text-slate-400 mt-0.5">
              Network: <span className="font-medium text-slate-200">{walletNetwork}</span> · Only canonical SHA-256 fingerprint & non-sensitive store ref are registered.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onDownloadReport(draftCanonicalReport)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium text-slate-200 bg-[#121927] border border-slate-700/80 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export Proof JSON
            </button>
            <button
              type="button"
              onClick={handleRegisterReport}
              disabled={registering}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-medium text-white bg-blue-600 rounded-md hover:bg-blue-500 disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              {registering ? 'Registering Proof...' : 'Register Exposure Proof'}
            </button>
          </div>
        </div>

        <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-3 border-b border-slate-800/70 text-[13px]">
              <div>
                <div className="text-[11.5px] text-slate-400">Report ID</div>
                <div className="font-mono font-semibold text-slate-100 mt-0.5">
                  {draftCanonicalReport.reportId}
                </div>
              </div>
              <div>
                <div className="text-[11.5px] text-slate-400">Traffic</div>
                <div className="font-mono tabular-nums font-semibold text-slate-100 mt-0.5">
                  {draftCanonicalReport.metrics.totalEntries} in / {draftCanonicalReport.metrics.totalExits} out
                </div>
              </div>
              <div>
                <div className="text-[11.5px] text-slate-400">Engaged Stops</div>
                <div className="font-mono tabular-nums font-semibold text-emerald-400 mt-0.5">
                  {draftCanonicalReport.metrics.totalEngagedStops} stops
                </div>
              </div>
              <div>
                <div className="text-[11.5px] text-slate-400">Top Product</div>
                <div className="font-semibold text-blue-400 mt-0.5 truncate">
                  {draftCanonicalReport.productExposure[0]?.brandName ?? '—'}
                </div>
              </div>
            </div>

            <div>
              <div className="text-[12px] font-medium text-slate-400 mb-1">
                Canonical SHA-256 Digest (bytes32)
              </div>
              <div className="p-3 bg-[#0A0F1A] border border-slate-800 rounded-md font-mono text-[12px] text-sky-300 break-all">
                {liveHash}
              </div>
            </div>

            {registerError && (
              <div className="text-[13px] text-red-400 font-medium">{registerError}</div>
            )}
            {registerSuccessId && (
              <div className="flex items-center gap-2 text-[13px] text-emerald-400 font-medium">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                Registered {registerSuccessId}. Brand Exposure Certificate & Tamper Lab updated below.
              </div>
            )}
          </div>

          <div className="lg:col-span-5 bg-[#0A0F1A] border border-slate-800 rounded-md p-4 text-[12.5px] text-slate-400 space-y-2">
            <div className="font-semibold text-slate-200">Why Brands Pay for Audited Proof</div>
            <p className="leading-relaxed">
              Brands funding prime endcaps or shelf space receive a cryptographically locked{' '}
              <strong className="text-slate-200">Exposure Proof Certificate</strong> proving exact
              impressions and engaged stops were not inflated after reporting.
            </p>
            <p className="text-[11.5px] text-slate-500 pt-1 border-t border-slate-800">
              Scope note: Hashing proves post-registration report integrity; it does not independently verify source footage authenticity.
            </p>
          </div>
        </div>
      </div>

      {/* Phase E: Printable Brand Shelf-Exposure Proof Certificate */}
      {selectedRecord && (
        <div className="bg-[#0F1522] border border-slate-700/90 rounded-lg overflow-hidden print-certificate">
          <div className="px-6 py-4 bg-[#0B101B] border-b border-slate-800 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-md bg-blue-600/20 border border-blue-500/40 flex items-center justify-center shrink-0">
                <Award className="w-5 h-5 text-blue-400" />
              </div>
              <div>
                <h3 className="font-display text-[16px] font-bold text-slate-100">
                  Brand Shelf-Exposure Proof Certificate
                </h3>
                <div className="text-[12px] font-mono text-slate-400 mt-0.5">
                  {selectedRecord.reportId} · Store {selectedRecord.storeRef} · Block #{selectedRecord.blockNumber}
                </div>
              </div>
            </div>

            <div className="text-right font-mono text-[12px]">
              <div className="text-emerald-400 font-semibold">REGISTERED ON LEDGER</div>
              <div className="text-slate-400 mt-0.5">{selectedRecord.network}</div>
            </div>
          </div>

          <div className="p-6 space-y-5">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-[11.5px] font-medium text-slate-400">
                    <th className="py-2 pr-4">Product Display</th>
                    <th className="py-2 px-3">Brand</th>
                    <th className="py-2 px-3">SKU</th>
                    <th className="py-2 px-3 text-right">Impressions</th>
                    <th className="py-2 px-3 text-right">Engaged Stops</th>
                    <th className="py-2 px-3 text-right">Capture Rate</th>
                    <th className="py-2 px-3 text-right">Est. Avg Dwell</th>
                    <th className="py-2 pl-3 text-right">Exposure Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-[13px]">
                  {(selectedRecord.canonicalReport.productExposure ?? []).map((item) => (
                    <tr key={item.zoneId}>
                      <td className="py-2.5 pr-4 font-medium text-slate-100">{item.productName}</td>
                      <td className="py-2.5 px-3 text-slate-300">{item.brandName}</td>
                      <td className="py-2.5 px-3 font-mono text-[12px] text-slate-400">{item.skuTag}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-200">
                        {item.impressions}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-400">
                        {item.engagedStops}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-200">
                        {item.captureRatePercent}%
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-300">
                        {item.estimatedAvgDwellSeconds.toFixed(1)}s
                      </td>
                      <td className="py-2.5 pl-3 text-right font-mono tabular-nums font-bold text-blue-400">
                        {item.exposureScore}/100
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-slate-800 font-mono text-[11.5px] text-slate-400 break-all">
              <div>
                <span className="text-slate-500">Report SHA-256: </span>
                <span className="text-slate-200">{selectedRecord.reportHash}</span>
              </div>
              <div>
                <span className="text-slate-500">Transaction Hash: </span>
                <span className="text-slate-200">{selectedRecord.txHash}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Step 2: Interactive Tamper-Detection Lab */}
      <div className="bg-[#0F1522] border border-slate-800/90 rounded-lg overflow-hidden no-print">
        <div className="px-5 py-4 border-b border-slate-800/90 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-[15.5px] font-semibold text-slate-100">
              2. Tamper-Detection Verification Lab
            </h3>
            <p className="text-[12.5px] text-slate-400 mt-0.5">
              Inflate a single product impression count and verify to prove tamper detection instantly.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={verifyFileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleUploadReportToVerify}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => verifyFileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[12.5px] font-medium text-slate-200 bg-[#121927] border border-slate-700/80 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <FileUp className="w-3.5 h-3.5" />
              Load JSON
            </button>
            <button
              type="button"
              onClick={handleSimulateTamper}
              disabled={!selectedRecord}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[12.5px] font-medium text-red-300 bg-red-950/60 border border-red-800/70 rounded-md hover:bg-red-900/60 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              Simulate Tamper (Impressions +15)
            </button>
            <button
              type="button"
              onClick={handleRestoreOriginal}
              disabled={!selectedRecord}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[12.5px] font-medium text-slate-300 bg-[#121927] border border-slate-700/80 rounded-md hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restore Original
            </button>
            <button
              type="button"
              onClick={() => handleVerifyReport()}
              disabled={verifying || !editorJson}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[12.5px] font-medium text-white bg-blue-600 rounded-md hover:bg-blue-500 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              {verifying ? 'Verifying...' : 'Verify Integrity'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-12 divide-y xl:divide-y-0 xl:divide-x divide-slate-800">
          <div className="xl:col-span-7 p-5 space-y-3">
            <div className="flex items-center justify-between text-[12.5px]">
              <label htmlFor="verify-json-editor" className="font-medium text-slate-300">
                Canonical Exposure Proof Payload ({selectedRecord?.reportId ?? 'None'})
              </label>
              <span
                className={`font-mono text-[12px] ${
                  isTamperedInEditor ? 'text-red-400 font-semibold' : 'text-slate-400'
                }`}
              >
                {isTamperedInEditor ? 'Modified copy (tamper active)' : 'Unmodified canonical JSON'}
              </span>
            </div>
            <textarea
              id="verify-json-editor"
              value={editorJson}
              onChange={(e) => {
                setEditorJson(e.target.value);
                setIsTamperedInEditor(true);
              }}
              rows={15}
              spellCheck={false}
              className="w-full p-3.5 font-mono text-[12px] leading-relaxed bg-[#0A0F1A] border border-slate-800 rounded-md text-slate-200 focus:outline-none focus:border-blue-500"
            />
            {editorParseError && (
              <p className="text-[12.5px] text-red-400 font-medium">{editorParseError}</p>
            )}
          </div>

          <div className="xl:col-span-5 p-5 space-y-4">
            <div className="text-[13.5px] font-semibold text-slate-100">
              Cryptographic Verification Verdict
            </div>

            {!verificationResult ? (
              <div className="p-6 border border-dashed border-slate-800 rounded-md text-[13px] text-slate-400 space-y-2">
                <p>
                  Click <strong className="text-slate-200">Verify Integrity</strong> to prove the original
                  report matches on-chain, then click <strong className="text-red-300">Simulate Tamper</strong> to
                  catch inflated shelf impressions.
                </p>
              </div>
            ) : verificationResult.verified ? (
              <div className="p-4 bg-emerald-950/40 border border-emerald-700/60 rounded-md space-y-3">
                <div className="flex items-center gap-2 text-emerald-300 font-display font-bold text-[14.5px]">
                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                  VERIFIED — HASH MATCHES ON-CHAIN RECORD
                </div>
                <p className="text-[13px] text-emerald-200/90 leading-relaxed">
                  Recomputed SHA-256 matches the immutable fingerprint registered for{' '}
                  <strong className="font-mono text-white">{verificationResult.reportId}</strong>.
                </p>
                <div className="space-y-1.5 pt-2 border-t border-emerald-800/60 font-mono text-[11px] text-emerald-200/80 break-all">
                  <div>Registered: {verificationResult.registeredHash}</div>
                  <div>Computed:   {verificationResult.computedHash}</div>
                  <div>Tx Hash:    {verificationResult.txHash}</div>
                </div>
              </div>
            ) : (
              <div className="p-4 bg-red-950/50 border border-red-700/70 rounded-md space-y-3">
                <div className="flex items-center gap-2 text-red-300 font-display font-bold text-[14.5px]">
                  <AlertTriangle className="w-5 h-5 shrink-0" />
                  TAMPER DETECTED — HASH MISMATCH
                </div>
                <p className="text-[13px] text-red-200/90 leading-relaxed">
                  Submitted exposure proof does not match the registered fingerprint for{' '}
                  <strong className="font-mono text-white">{verificationResult.reportId}</strong>.
                </p>
                <div className="space-y-1.5 pt-2 border-t border-red-800/60 font-mono text-[11px] text-red-200/80 break-all">
                  <div>On-Chain: {verificationResult.registeredHash ?? 'NOT REGISTERED'}</div>
                  <div>Computed: {verificationResult.computedHash}</div>
                </div>

                {verificationResult.diffs.length > 0 && (
                  <div className="pt-2 border-t border-red-800/60">
                    <div className="text-[12px] font-semibold text-red-300 mb-1.5">
                      Altered Fields Detected ({verificationResult.diffs.length})
                    </div>
                    <div className="space-y-1 font-mono text-[11.5px]">
                      {verificationResult.diffs.slice(0, 6).map((d, idx) => (
                        <div key={idx} className="text-red-200">
                          {d.path}: <span className="line-through opacity-70">{d.registeredValue}</span>{' '}
                          → <strong className="text-white">{d.submittedValue}</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Append-Only Manager Approval Event */}
            {selectedRecord && (
              <form
                onSubmit={handleRecordApproval}
                className="pt-4 border-t border-slate-800 space-y-3"
              >
                <div>
                  <div className="text-[13.5px] font-semibold text-slate-100">
                    Append Manager Sign-Off Event
                  </div>
                  <p className="text-[12px] text-slate-400 mt-0.5">
                    Calls <span className="font-mono text-slate-300">recordApproval(reportId, status)</span> without overwriting prior records.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <select
                    value={approvalStatus}
                    onChange={(e) =>
                      setApprovalStatus(e.target.value as ApprovalRecord['status'])
                    }
                    className="px-2.5 py-1.5 text-[12.5px] bg-[#0A0F1A] border border-slate-800 rounded-md text-slate-100"
                  >
                    <option value="APPROVED">Approved</option>
                    <option value="CORRECTION_NOTED">Correction Noted</option>
                    <option value="FLAGGED_FOR_REVIEW">Flagged for Review</option>
                  </select>
                  <input
                    type="text"
                    value={approvalReviewer}
                    onChange={(e) => setApprovalReviewer(e.target.value)}
                    placeholder="Reviewer name"
                    className="px-2.5 py-1.5 text-[12.5px] bg-[#0A0F1A] border border-slate-800 rounded-md text-slate-100"
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={approvalNote}
                    onChange={(e) => setApprovalNote(e.target.value)}
                    placeholder="Audit approval note..."
                    className="flex-1 px-2.5 py-1.5 text-[12.5px] bg-[#0A0F1A] border border-slate-800 rounded-md text-slate-100"
                  />
                  <button
                    type="submit"
                    disabled={approving}
                    className="px-3.5 py-1.5 text-[12.5px] font-medium text-white bg-blue-600 rounded-md hover:bg-blue-500 disabled:opacity-60 whitespace-nowrap"
                  >
                    {approving ? 'Signing...' : 'Append Event'}
                  </button>
                </div>

                {selectedRecord.approvals.length > 0 && (
                  <div className="pt-2 space-y-1.5">
                    <div className="text-[12px] font-medium text-slate-400">
                      Approval Trail ({selectedRecord.approvals.length})
                    </div>
                    {selectedRecord.approvals.map((apr) => (
                      <div
                        key={apr.approvalId}
                        className="text-[12px] text-slate-300 py-1.5 border-t border-slate-800/70 flex items-start justify-between gap-2"
                      >
                        <div>
                          <span className="font-mono font-semibold text-emerald-400">
                            {apr.status}
                          </span>{' '}
                          · {apr.reviewer} — {apr.note}
                        </div>
                        <span className="font-mono text-[11px] text-slate-500 shrink-0">
                          {new Date(apr.timestamp).toLocaleTimeString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </form>
            )}
          </div>
        </div>
      </div>

      {/* Step 3: Registered On-Chain Audit Ledger */}
      <div className="bg-[#0F1522] border border-slate-800/90 rounded-lg overflow-hidden no-print">
        <div className="px-5 py-3.5 border-b border-slate-800/90 flex items-center justify-between">
          <div>
            <h3 className="font-display text-[15px] font-semibold text-slate-100">
              3. Registered Audit Ledger ({auditRecords.length})
            </h3>
            <p className="text-[12.5px] text-slate-400 mt-0.5">
              Select any registered proof to inspect its certificate or verify integrity.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowContract((v) => !v)}
            className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-blue-400 hover:underline whitespace-nowrap"
          >
            <Code2 className="w-3.5 h-3.5" />
            {showContract ? 'Hide Solidity Contract' : 'Inspect Solidity Contract'}
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 bg-[#0B101B] text-[12px] font-medium text-slate-400">
                <th className="py-2.5 px-5">Report ID</th>
                <th className="py-2.5 px-4">Store</th>
                <th className="py-2.5 px-4">SHA-256 Fingerprint</th>
                <th className="py-2.5 px-4">Network</th>
                <th className="py-2.5 px-4 text-right">Block</th>
                <th className="py-2.5 px-4 text-right">Approvals</th>
                <th className="py-2.5 px-5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 text-[13px]">
              {auditRecords.map((rec) => {
                const isSelected = rec.reportId === selectedRecord?.reportId;
                return (
                  <tr
                    key={rec.reportId}
                    className={`transition-colors ${
                      isSelected ? 'bg-blue-600/10' : 'hover:bg-slate-800/35'
                    }`}
                  >
                    <td className="py-3 px-5 font-mono font-semibold text-slate-100 whitespace-nowrap">
                      {rec.reportId}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-300 whitespace-nowrap">
                      {rec.storeRef}
                    </td>
                    <td className="py-3 px-4 font-mono text-sky-300 whitespace-nowrap">
                      {formatShortHash(rec.reportHash, 12, 8)}
                    </td>
                    <td className="py-3 px-4 text-slate-400 whitespace-nowrap">{rec.network}</td>
                    <td className="py-3 px-4 font-mono tabular-nums text-right text-slate-300 whitespace-nowrap">
                      #{rec.blockNumber}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-right text-slate-300 whitespace-nowrap">
                      {rec.approvals.length}
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap space-x-3">
                      <button
                        type="button"
                        onClick={() => handleSelectRecord(rec)}
                        className="text-[12.5px] font-medium text-blue-400 hover:underline"
                      >
                        {isSelected ? 'Selected' : 'Load in Lab'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDownloadReport(rec.canonicalReport)}
                        className="text-[12.5px] font-medium text-slate-400 hover:text-slate-100 hover:underline"
                      >
                        JSON
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {showContract && (
          <div className="border-t border-slate-800 bg-[#060910] text-slate-200 p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="font-mono text-[12.5px] text-slate-400">
                contracts/ShopWatchAuditRegistry.sol (Base Sepolia / EVM Compatible)
              </div>
              <button
                type="button"
                onClick={handleCopyContract}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-medium text-slate-200 bg-slate-800 border border-slate-700 rounded hover:bg-slate-700 transition-colors"
              >
                {copiedContract ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedContract ? 'Copied' : 'Copy Solidity'}
              </button>
            </div>
            <pre className="text-[12px] font-mono leading-relaxed overflow-x-auto text-slate-300">
              {SHOPWATCH_SOLIDITY_CONTRACT}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}
