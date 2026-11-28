import { AlertCircle, RefreshCw, Send, Sparkles } from 'lucide-react';
import { useState } from 'react';
import type {
  AIInsightReport,
  AnalyticsSnapshot,
  ShopWatchEvent,
} from '../types/shopwatch';

interface AIInsightsViewProps {
  snapshot: AnalyticsSnapshot;
  recentEvents: ShopWatchEvent[];
  insightReport: AIInsightReport | null;
  onUpdateInsightReport: (report: AIInsightReport) => void;
}

interface QAEntry {
  question: string;
  answer: string;
  answeredAt: string;
  modelUsed: string;
}

const SUGGESTED_QUESTIONS = [
  'Which product type achieved the highest impact score and stopping power, and why?',
  'Which product category is under-exposed and what layout change should we test next?',
  'Did checkout queue duration create a bottleneck during this session?',
];

export function AIInsightsView({
  snapshot,
  recentEvents,
  insightReport,
  onUpdateInsightReport,
}: AIInsightsViewProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [qaError, setQaError] = useState<string | null>(null);
  const [qaHistory, setQaHistory] = useState<QAEntry[]>([]);

  const topProduct = [...snapshot.zones].sort((a, b) => b.exposureScore - a.exposureScore)[0];

  const handleGenerateBrief = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          snapshot,
          recentEvents: recentEvents.slice(0, 40),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to generate AI operational brief.');
      }
      onUpdateInsightReport(data as AIInsightReport);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to reach AI insights endpoint.');
    } finally {
      setLoading(false);
    }
  };

  const handleAskQuestion = async (qText?: string) => {
    const prompt = (qText ?? question).trim();
    if (!prompt) return;
    setAsking(true);
    setQaError(null);
    try {
      const res = await fetch('/api/insights/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: prompt, snapshot }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to answer operational question.');
      }
      setQaHistory((prev) => [
        {
          question: prompt,
          answer: data.answer,
          answeredAt: data.answeredAt,
          modelUsed: data.modelUsed,
        },
        ...prev,
      ]);
      if (!qText) setQuestion('');
    } catch (err: unknown) {
      setQaError(err instanceof Error ? err.message : 'Unable to answer question.');
    } finally {
      setAsking(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-[#26213C]">
        <div>
          <h2 className="font-display text-[20px] font-bold text-[#F5F3FF] tracking-tight">
            AI Merchandising & Sales Advisor
          </h2>
          <p className="text-[13.5px] text-[#9B93BC] mt-1">
            Turns measured product type exposure, stopping power, and queue metrics into clear retail investment actions.
          </p>
        </div>

        <button
          type="button"
          onClick={handleGenerateBrief}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 text-[13px] font-semibold text-[#101019] bg-[#B6FF00] rounded-lg hover:bg-[#C6FF33] shadow-[0_0_18px_rgba(182,255,0,0.2)] disabled:opacity-60 transition-all whitespace-nowrap"
        >
          {loading ? (
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Sparkles className="w-3.5 h-3.5" />
          )}
          {loading
            ? 'Analyzing Store Data...'
            : insightReport
              ? 'Regenerate Brief from Live Metrics'
              : 'Generate Sales & Exposure Brief'}
        </button>
      </div>

      {/* Measured Telemetry Grounding Strip */}
      <div className="bg-[#171525] border border-[#2A2542] rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 text-[12.5px] text-[#9B93BC]">
        <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
          <span>
            Visitors: <strong className="text-[#F5F3FF]">{snapshot.totalEntries}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Active Browsers: <strong className="text-[#39FF88]">{snapshot.totalEngagedStops}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Top Type:{' '}
            <strong className="text-[#B6FF00]">
              {topProduct ? `${topProduct.productName} (${topProduct.exposureScore}/100)` : '—'}
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Peak Queue: <strong className="text-[#BD5CFF]">{snapshot.peakQueueLength}</strong>
          </span>
        </div>
        <span className="text-[#7E76A6]">Facts strictly separated from hypotheses</span>
      </div>

      {error && (
        <div className="p-4 bg-rose-950/45 border border-rose-500/40 rounded-xl flex items-start gap-3 text-[13.5px] text-rose-200">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-rose-400" />
          <div>
            <div className="font-semibold">Unable to generate sales brief</div>
            <p className="mt-0.5 text-rose-200/90">{error}</p>
          </div>
        </div>
      )}

      {!insightReport && !loading ? (
        <div className="bg-[#171525] border border-[#2A2542] rounded-xl p-10 text-center space-y-3">
          <h3 className="font-display text-[17px] font-semibold text-[#F5F3FF]">
            Ready to synthesize your store exposure session
          </h3>
          <p className="text-[14px] text-[#9B93BC] max-w-xl mx-auto leading-relaxed">
            Click <strong className="text-[#F5F3FF]">Generate Sales & Exposure Brief</strong> to analyze
            which product types captured the most shopper attention, where traffic walked past, and what
            floor or staffing adjustments to test next.
          </p>
        </div>
      ) : loading && !insightReport ? (
        <div className="bg-[#171525] border border-[#2A2542] rounded-xl p-6 space-y-4">
          <div className="h-5 w-48 bg-[#241F3A] rounded animate-pulse" />
          <div className="h-4 w-full bg-[#241F3A]/70 rounded animate-pulse" />
          <div className="h-4 w-5/6 bg-[#241F3A]/70 rounded animate-pulse" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3">
            <div className="h-28 bg-[#241F3A]/60 rounded animate-pulse" />
            <div className="h-28 bg-[#241F3A]/60 rounded animate-pulse" />
          </div>
        </div>
      ) : insightReport ? (
        <div className="space-y-6">
          <div className="bg-[#171525] border border-[#2A2542] rounded-xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <h3 className="font-display text-[15.5px] font-semibold text-[#F5F3FF]">
                Executive Summary
              </h3>
              <span className="text-[12px] font-mono text-[#9B93BC]">
                {new Date(insightReport.generatedAt).toLocaleTimeString()}
              </span>
            </div>
            <p className="text-[15px] text-[#E6E1FF] leading-relaxed max-w-4xl">
              {insightReport.executiveSummary}
            </p>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <div className="xl:col-span-5 bg-[#171525] border border-[#2A2542] rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#2A2542]">
                <h3 className="font-display text-[14.5px] font-semibold text-[#F5F3FF]">
                  1. Measured Facts
                </h3>
                <p className="text-[12px] text-[#9B93BC] mt-0.5">
                  Directly observed from tracked shelf & floor activity
                </p>
              </div>
              <div className="divide-y divide-[#241F3A]">
                {insightReport.measuredFacts.map((fact, idx) => (
                  <div key={idx} className="p-4">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-[13px] font-semibold text-[#F5F3FF]">
                        {fact.metric}
                      </span>
                      <span className="font-mono tabular-nums text-[13px] font-semibold text-[#39FF88] shrink-0">
                        {fact.value}
                      </span>
                    </div>
                    <p className="text-[13px] text-[#9B93BC] mt-1 leading-relaxed">
                      {fact.observation}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="xl:col-span-7 bg-[#171525] border border-[#2A2542] rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#2A2542]">
                <h3 className="font-display text-[14.5px] font-semibold text-[#F5F3FF]">
                  2. Merchandising Hypotheses & Recommended Actions
                </h3>
                <p className="text-[12px] text-[#9B93BC] mt-0.5">
                  Testable hypotheses grounded in cited exposure metrics
                </p>
              </div>
              <div className="divide-y divide-[#241F3A]">
                {insightReport.hypothesesAndRecommendations.map((rec, idx) => (
                  <div key={idx} className="p-5 space-y-2.5">
                    <div className="flex items-baseline justify-between gap-3">
                      <h4 className="font-display text-[14.5px] font-semibold text-[#F5F3FF]">
                        {rec.title}
                      </h4>
                      <span
                        className={`text-[12px] font-semibold whitespace-nowrap shrink-0 ${
                          rec.priority === 'High'
                            ? 'text-[#B6FF00]'
                            : rec.priority === 'Medium'
                              ? 'text-[#BD5CFF]'
                              : 'text-[#9B93BC]'
                        }`}
                      >
                        {rec.priority} Priority
                      </span>
                    </div>
                    <p className="text-[13.5px] text-[#D8D3F0] leading-relaxed">
                      <strong className="font-medium text-[#F5F3FF]">Hypothesis:</strong> {rec.hypothesis}
                    </p>
                    <p className="text-[13.5px] text-[#E6E1FF] leading-relaxed">
                      <strong className="font-medium text-[#F5F3FF]">Recommended Action:</strong> {rec.action}
                    </p>
                    <div className="pt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[#9B93BC]">
                      <span className="font-mono text-[#39FF88]">
                        Triggered by: {rec.citedMetrics.join(' · ')}
                      </span>
                      <span aria-hidden="true">/</span>
                      <span>{rec.confidenceNote}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="bg-[#131120] border border-[#2A2542] rounded-xl p-5">
            <h3 className="font-display text-[13.5px] font-semibold text-[#E6E1FF] mb-2">
              3. Vision Measurement Notes
            </h3>
            <ul className="space-y-1.5 text-[13px] text-[#9B93BC] list-disc pl-5">
              {insightReport.methodologyCaveats.map((c, idx) => (
                <li key={idx} className="leading-relaxed">
                  {c}
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}

      {/* Grounded Manager Q&A */}
      <div className="bg-[#171525] border border-[#2A2542] rounded-xl p-5 space-y-4">
        <div>
          <h3 className="font-display text-[15px] font-semibold text-[#F5F3FF]">
            Ask a Merchandising or Sales Question
          </h3>
          <p className="text-[12.5px] text-[#9B93BC] mt-0.5">
            Answers cite only measured product type reach, stopping power, dwell times, and queue metrics.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {SUGGESTED_QUESTIONS.map((sq, idx) => (
            <button
              key={idx}
              type="button"
              disabled={asking}
              onClick={() => handleAskQuestion(sq)}
              className="text-left text-[12.5px] text-[#D8D3F0] bg-[#12101D] hover:bg-[#1E1A32] border border-[#2A2542] rounded-lg px-3 py-1.5 transition-colors"
            >
              {sq}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAskQuestion();
          }}
          className="flex gap-2.5"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask which product type outperformed or how to relieve checkout bottlenecks..."
            className="flex-1 px-3.5 py-2 text-[13.5px] bg-[#12101D] border border-[#2E284C] rounded-lg text-[#F5F3FF] placeholder:text-[#746B99] focus:outline-none focus:border-[#8B35FF] focus:ring-2 focus:ring-[#8B35FF]/25"
          />
          <button
            type="submit"
            disabled={asking || !question.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-semibold text-white bg-[#8B35FF] rounded-lg hover:bg-[#9E52FF] disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5" />
            {asking ? 'Querying...' : 'Ask'}
          </button>
        </form>

        {qaError && <p className="text-[13px] text-rose-400">{qaError}</p>}

        {qaHistory.length > 0 && (
          <div className="divide-y divide-[#25203B] border-t border-[#2A2542] pt-2">
            {qaHistory.map((item, idx) => (
              <div key={idx} className="py-3.5 space-y-1.5">
                <div className="text-[13px] font-semibold text-[#F5F3FF]">{item.question}</div>
                <p className="text-[13.5px] text-[#D8D3F0] leading-relaxed whitespace-pre-line">
                  {item.answer}
                </p>
                <div className="text-[11.5px] font-mono text-[#7E76A6]">
                  {new Date(item.answeredAt).toLocaleTimeString()}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
