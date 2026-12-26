"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import Link from "next/link";
import { apiFetch } from "@/lib/api";
import { getToken } from "@/lib/auth";
interface Example {
  input: string;
  output: string;
  explanation?: string;
}


interface Problem {
  _id: string;
  title: string;
  slug: string;
  difficulty: "Easy" | "Medium" | "Hard";
  topics: string[];
  companies: string[];
  description: string;
  examples: Example[];
  constraints: string;
  starterCode: string;
  hintCount: number;
  visibleTestCases: { input: string; expectedOutput: string }[];
}

type SubmissionVerdict =
  | "pending"
  | "accepted"
  | "wrong_answer"
  | "runtime_error"
  | "time_limit_exceeded"
  | "memory_limit_exceeded"
  | "output_limit_exceeded"
  | "compile_error"
  | "internal_error";

interface CaseResult {
  index: number;
  kind: "visible" | "hidden";
  passed: boolean;
  verdict: SubmissionVerdict;
  timeMs: number;
  tag?: string;
  input?: string;
  expected?: string;
  actual?: string;
}

interface Analysis {
  category: string;
  tone: "success" | "failure" | "warning";
  title: string;
  summary: string;
  concept?: string;
  questions: string[];
  location?: { line: number; column?: number };
  signal?: "SIGSEGV" | "SIGFPE" | "SIGABRT" | "OTHER";
  reveal?: string;
  nextHintAvailable: boolean;
}

interface SubmissionResult {
  _id: string;
  mode: "run" | "submit";
  status: "queued" | "running" | "done";
  verdict: SubmissionVerdict;
  passedCount: number;
  totalCount: number;
  runtimeMs: number;
  hintsUsed: number;
  attempt?: number;
  failedTag?: string;
  compileOutput?: string;
  createdAt: string;
  code?: string;
  caseResults?: CaseResult[];
  analysis?: Analysis;
}

const VERDICT_LABELS: Record<SubmissionVerdict, string> = {
  pending: "Pending",
  accepted: "Accepted",
  wrong_answer: "Wrong Answer",
  runtime_error: "Runtime Error",
  time_limit_exceeded: "Time Limit Exceeded",
  memory_limit_exceeded: "Memory Limit Exceeded",
  output_limit_exceeded: "Output Limit Exceeded",
  compile_error: "Compile Error",
  internal_error: "Internal Error",
};

function verdictColor(v: SubmissionVerdict): string {
  if (v === "accepted") return "#28d4b8";
  if (v === "compile_error") return "#e8a020";
  return "#e060a0";
}

function toneColor(tone: Analysis["tone"]): string {
  if (tone === "success") return "#28d4b8";
  if (tone === "warning") return "#e8a020";
  return "#e060a0";
}

function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return "just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export default function ProblemPage() {
  const router = useRouter();
  const params = useParams();
  const slug = params.slug as string;

  const [problem, setProblem] = useState<Problem | null>(null);
  const [loading, setLoading] = useState(true);
  const [code, setCode] = useState("");
  const [activeTab, setActiveTab] = useState<"problem" | "submissions">("problem");
  const [bottomTab, setBottomTab] = useState<"results" | "console">("results");
  const [inFlightMode, setInFlightMode] = useState<"run" | "submit" | null>(null);
  const [submissionResult, setSubmissionResult] = useState<SubmissionResult | null>(null);
  const [submitError, setSubmitError] = useState("");
  const [submissions, setSubmissions] = useState<SubmissionResult[]>([]);
  const [submissionsLoading, setSubmissionsLoading] = useState(false);
  const [showCompilerOutput, setShowCompilerOutput] = useState(false);

  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const editorRef = useRef<HTMLTextAreaElement | null>(null);

  // Hint drawer
  const [hintOpen, setHintOpen] = useState(false);
  const [currentHint, setCurrentHint] = useState(0);
  const [hints, setHints] = useState<string[]>([]);
  const [hintLoading, setHintLoading] = useState(false);
  const [hintError, setHintError] = useState("");
  const [hintsLoaded, setHintsLoaded] = useState(false);

 const diffColor = (d: string) => {
  const x = d.toLowerCase();
  if (x === "easy") return "#28d4b8";
  if (x === "medium") return "#e8a020";
  return "#e060a0";
};

const diffBg = (d: string) => {
  const x = d.toLowerCase();
  if (x === "easy") return "#001a18";
  if (x === "medium") return "#1a0e00";
  return "#1a0818";
};

  useEffect(() => {
  const token = getToken();
  if (!token) { router.push("/login"); return; }

  apiFetch<{ problem?: Problem; data?: Problem }>(`/api/problems/${slug}`)
    .then((data) => {
      const p = (data.problem ?? data.data ?? data) as Problem;

      const normalized: Problem = {
        ...p,
        topics: Array.isArray(p.topics) ? p.topics : [],
        companies: Array.isArray(p.companies) ? p.companies : [],
        examples: Array.isArray(p.examples) ? p.examples : [],
        starterCode: typeof p.starterCode === "string" ? p.starterCode : "",
        hintCount: typeof p.hintCount === "number" ? p.hintCount : 0,
        visibleTestCases: Array.isArray(p.visibleTestCases) ? p.visibleTestCases : [],
      };
      setProblem(normalized);

      const draft = window.localStorage.getItem(`cr_draft_${normalized.slug}`);
      setCode(draft !== null ? draft : normalized.starterCode);
    })
    .catch((error) => {
      console.error("Failed to fetch problem:", error);
      setProblem(null);
    })
    .finally(() => setLoading(false));
}, [slug, router]);
const problemSlug = problem?.slug;

useEffect(() => {
  if (!problemSlug) return;
  const timer = setTimeout(() => {
    window.localStorage.setItem(`cr_draft_${problemSlug}`, code);
  }, 500);
  return () => clearTimeout(timer);
}, [code, problemSlug]);

const loadSubmissions = useCallback(async (targetSlug: string) => {
  setSubmissionsLoading(true);
  try {
    const data = await apiFetch<{ submissions: SubmissionResult[] }>(
      `/api/submissions?problem=${encodeURIComponent(targetSlug)}`
    );
    setSubmissions(Array.isArray(data.submissions) ? data.submissions : []);
  } catch {
    // Keep existing list on transient error
  } finally {
    setSubmissionsLoading(false);
  }
}, []);

useEffect(() => {
  if (!problemSlug) return;
  let cancelled = false;
  apiFetch<{ submissions: SubmissionResult[] }>(
    `/api/submissions?problem=${encodeURIComponent(problemSlug)}`
  )
    .then((data) => {
      if (!cancelled) {
        setSubmissions(Array.isArray(data.submissions) ? data.submissions : []);
      }
    })
    .catch(() => {
      // Keep existing list on transient error
    });
  return () => {
    cancelled = true;
  };
}, [problemSlug]);

useEffect(() => {
  return () => {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
  };
}, []);

useEffect(() => {
  if (!problemSlug) return;
  if (!getToken()) return;
  apiFetch<{ hints?: { content: string }[] }>(`/api/problems/${problemSlug}/hints`)
    .then((data) => {
      if (Array.isArray(data.hints)) {
        setHints(data.hints.map((h) => h.content));
        setCurrentHint(Math.max(data.hints.length - 1, 0));
        setHintsLoaded(true);
      }
    })
    .catch(() => setHintError("Could not load your saved hints. Refresh the page."));
}, [problemSlug]);

async function revealNextHint() {
  if (!getToken() || !problem) return;
  setHintLoading(true);
  setHintError("");
  try {
    const data = await apiFetch<{ hint: { level: number; content: string }; revealed: number; total: number }>(
      `/api/problems/${problem.slug}/hints/next`,
      { method: "POST" }
    );
    const nextIndex = hints.length;
    setHints((h) => [...h, data.hint.content]);
    setCurrentHint(nextIndex);
  } catch (err) {
    setHintError(err instanceof Error ? err.message : "Could not load hint");
  } finally {
    setHintLoading(false);
  }
}
  async function handleRunOrSubmit(mode: "run" | "submit") {
    if (!problem || inFlightMode !== null) return;

    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }

    setInFlightMode(mode);
    setBottomTab("results");
    setSubmitError("");
    setSubmissionResult(null);
    setShowCompilerOutput(false);

    try {
      const created = await apiFetch<{ submissionId: string; status: string }>(
        "/api/submissions",
        {
          method: "POST",
          body: JSON.stringify({
            problemSlug: problem.slug,
            code,
            language: "cpp",
            mode,
          }),
        }
      );

      const startedAt = Date.now();
      pollIntervalRef.current = setInterval(async () => {
        if (Date.now() - startedAt > 60_000) {
          if (pollIntervalRef.current) {
            clearInterval(pollIntervalRef.current);
            pollIntervalRef.current = null;
          }
          setSubmitError("Judging is taking too long, try again");
          setInFlightMode(null);
          return;
        }

        try {
          const sub = await apiFetch<SubmissionResult>(
            `/api/submissions/${created.submissionId}`
          );
          if (sub.status === "done") {
            if (pollIntervalRef.current) {
              clearInterval(pollIntervalRef.current);
              pollIntervalRef.current = null;
            }
            setSubmissionResult(sub);
            setInFlightMode(null);
            if (mode === "submit") {
              void loadSubmissions(problem.slug);
            }
          }
        } catch (err) {
          if (pollIntervalRef.current) {
            clearInterval(pollIntervalRef.current);
            pollIntervalRef.current = null;
          }
          setSubmitError(
            err instanceof Error ? err.message : "Failed to fetch submission status"
          );
          setInFlightMode(null);
        }
      }, 1000);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Failed to submit code"
      );
      setInFlightMode(null);
    }
  }

  async function handleLoadSubmissionCode(submissionId: string) {
    try {
      const sub = await apiFetch<SubmissionResult>(`/api/submissions/${submissionId}`);
      if (typeof sub.code === "string") {
        setCode(sub.code);
      }
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Failed to load code");
    }
  }

  function handleReset() {
    if (!problem) return;
    window.localStorage.removeItem(`cr_draft_${problem.slug}`);
    setCode(problem.starterCode);
  }

  if (loading) return (
    <div style={{ minHeight: "100vh", background: "#0e0b1a", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ color: "#6a5888" }}>Loading...</div>
    </div>
  );

  if (!problem) return (
    <div style={{ minHeight: "100vh", background: "#0e0b1a", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ color: "#e060a0" }}>Problem not found</div>
    </div>
  );

  return (
    <div style={{ height: "100vh", background: "#0e0b1a", display: "flex", flexDirection: "column", overflow: "hidden" }}>

      {/* ── TOP NAV ── */}
      <div style={{ height: "44px", background: "#08060f", borderBottom: "1px solid #1e1438", display: "flex", alignItems: "center", padding: "0 16px", justifyContent: "space-between", flexShrink: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
         <Link href="/problems" style={{ fontSize: "13px", color: "#6a5888", textDecoration: "none" }}>← Problems</Link>
          <span style={{ color: "#1e1438" }}>/</span>
          <span style={{ fontSize: "13px", color: "#e0daf0", fontWeight: 600 }}>{problem.title}</span>
          <span style={{
            fontSize: "10px", padding: "2px 8px", borderRadius: "20px", fontWeight: 600,
            background: diffBg(problem.difficulty),
            color: diffColor(problem.difficulty),
            border: `1px solid ${diffColor(problem.difficulty)}`,
          }}>
            {problem.difficulty}
          </span>
          {problem.topics.map((t) => (
            <span key={t} style={{ fontSize: "10px", padding: "2px 7px", borderRadius: "20px", background: "#1e1438", color: "#c4b0f0", border: "1px solid #7c5fe0" }}>
              {t}
            </span>
          ))}
        </div>
        <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
          <select style={{ background: "#0a0810", border: "1px solid #2e2248", borderRadius: "7px", padding: "4px 8px", fontSize: "12px", color: "#6a5888", outline: "none" }}>
            <option>C++</option>
            <option>Java</option>
          </select>
          <button
            onClick={handleReset}
            style={{ fontSize: "11px", padding: "4px 10px", borderRadius: "6px", border: "1px solid #2e2248", background: "transparent", color: "#6a5888", cursor: "pointer" }}
          >
            Reset
          </button>
        </div>
      </div>

      {/* ── THREE PANELS ── */}
      <div style={{ flex: 1, display: "grid", gridTemplateColumns: "40px 1fr 1fr", overflow: "hidden" }}>

        {/* PANEL 1 — Icon sidebar */}
        <div style={{ background: "#08060f", borderRight: "1px solid #1e1438", display: "flex", flexDirection: "column", alignItems: "center", padding: "12px 0", gap: "6px" }}>
          <div
            onClick={() => setActiveTab("problem")}
            title="Problem"
            style={{ width: "30px", height: "30px", borderRadius: "8px", background: activeTab === "problem" ? "#1e1438" : "transparent", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "14px", cursor: "pointer" }}
          >
            📄
          </div>
          <div
            onClick={() => setActiveTab("submissions")}
            title="Submissions"
            style={{ width: "30px", height: "30px", borderRadius: "8px", background: activeTab === "submissions" ? "#1e1438" : "transparent", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "14px", cursor: "pointer" }}
          >
            📊
          </div>
          <div style={{ flex: 1 }} />
          <div style={{ fontSize: "13px" }} title="Streak">🔥</div>
          <div style={{ fontSize: "9px", color: "#3a2e58", fontWeight: 700 }}>7</div>
        </div>

        {/* PANEL 2 — Problem statement */}
        <div style={{ borderRight: "1px solid #1e1438", overflow: "auto", display: "flex", flexDirection: "column" }}>
          {activeTab === "problem" ? (
            <div style={{ padding: "20px", flex: 1 }}>
              <div style={{ fontSize: "18px", fontWeight: 800, color: "#e0daf0", letterSpacing: "-0.3px", marginBottom: "16px" }}>
                {problem.title}
              </div>
              <div style={{ fontSize: "13px", color: "#8878c0", lineHeight: "1.8", marginBottom: "18px" }}>
                {problem.description}
              </div>

              {/* Examples */}
              {problem.examples.map((ex, i) => (
                <div key={i} style={{ marginBottom: "14px" }}>
                  <div style={{ fontSize: "11px", color: "#6a5888", textTransform: "uppercase", letterSpacing: "0.07em", fontWeight: 600, marginBottom: "6px" }}>
                    Example {i + 1}
                  </div>
                  <div style={{ background: "#08060f", borderLeft: "2px solid #7c5fe0", padding: "10px 12px", borderRadius: "0 8px 8px 0", fontFamily: "monospace", fontSize: "12px", color: "#c4b0f0", lineHeight: "1.8" }}>
                    <div><span style={{ color: "#6a5888" }}>Input: </span>{ex.input}</div>
                    <div><span style={{ color: "#6a5888" }}>Output: </span>{ex.output}</div>
                    {ex.explanation && <div><span style={{ color: "#6a5888" }}>Explanation: </span><span style={{ color: "#8878c0" }}>{ex.explanation}</span></div>}
                  </div>
                </div>
              ))}

              {/* Constraints */}
              {problem.constraints && (
                <div style={{ marginBottom: "14px" }}>
                  <div style={{ fontSize: "11px", color: "#6a5888", textTransform: "uppercase", letterSpacing: "0.07em", fontWeight: 600, marginBottom: "6px" }}>Constraints</div>
                  <div style={{ background: "#08060f", borderLeft: "2px solid #2e2248", padding: "10px 12px", borderRadius: "0 8px 8px 0", fontFamily: "monospace", fontSize: "12px", color: "#6a5888", lineHeight: "1.8" }}>
                    {problem.constraints}
                  </div>
                </div>
              )}

              {/* Companies */}
              {problem.companies.length > 0 && (
                <div>
                  <div style={{ fontSize: "11px", color: "#6a5888", textTransform: "uppercase", letterSpacing: "0.07em", fontWeight: 600, marginBottom: "6px" }}>Asked by</div>
                  <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                    {problem.companies.map((c) => (
                      <span key={c} style={{ fontSize: "11px", padding: "3px 10px", borderRadius: "20px", background: "#1a0e00", color: "#e8a020", border: "1px solid #e8a020" }}>
                        {c}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div style={{ padding: "20px" }}>
              <div style={{ fontSize: "16px", fontWeight: 700, color: "#e0daf0", marginBottom: "14px" }}>Submissions</div>
              {submissionsLoading && (
                <div style={{ color: "#6a5888", fontSize: "13px" }}>Loading submissions...</div>
              )}
              {!submissionsLoading && submissions.length === 0 && (
                <div style={{ color: "#3a2e58", fontSize: "13px" }}>No submissions yet</div>
              )}
              {!submissionsLoading && submissions.length > 0 && (
                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  {submissions.map((sub) => (
                    <div
                      key={sub._id}
                      style={{
                        background: "#08060f",
                        border: "1px solid #1e1438",
                        borderRadius: "8px",
                        padding: "10px 12px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "8px",
                      }}
                    >
                      <div>
                        <div style={{ fontSize: "12px", fontWeight: 700, color: verdictColor(sub.verdict) }}>
                          {VERDICT_LABELS[sub.verdict]}
                        </div>
                        <div style={{ fontSize: "11px", color: "#6a5888", marginTop: "3px" }}>
                          {sub.passedCount}/{sub.totalCount} passed · {sub.runtimeMs} ms · {sub.hintsUsed} hint{sub.hintsUsed === 1 ? "" : "s"} · {formatRelativeTime(sub.createdAt)}
                        </div>
                      </div>
                      <button
                        onClick={() => void handleLoadSubmissionCode(sub._id)}
                        style={{
                          fontSize: "11px",
                          padding: "5px 10px",
                          borderRadius: "6px",
                          border: "1px solid #2e2248",
                          background: "#1e1438",
                          color: "#c4b0f0",
                          cursor: "pointer",
                          whiteSpace: "nowrap",
                        }}
                      >
                        Load code
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* PANEL 3 — Editor + results + hint drawer */}
        <div style={{ display: "flex", flexDirection: "column", overflow: "hidden" }}>

          {/* Editor tab bar */}
          <div style={{ height: "32px", background: "#08060f", borderBottom: "1px solid #1e1438", display: "flex", alignItems: "center", padding: "0 12px", justifyContent: "space-between", flexShrink: 0 }}>
            <span style={{ fontSize: "11px", color: "#7c5fe0", borderBottom: "1.5px solid #7c5fe0", paddingBottom: "2px" }}>solution.cpp</span>
            <span style={{ fontSize: "10px", color: "#3a2e58" }}>C++17</span>
          </div>

          {/* Code textarea */}
          <textarea
            ref={editorRef}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            spellCheck={false}
            style={{
              flex: 1,
              background: "#06040c",
              border: "none",
              outline: "none",
              resize: "none",
              padding: "14px",
              fontFamily: "'Courier New', monospace",
              fontSize: "13px",
              color: "#c4b0f0",
              lineHeight: "1.8",
              minHeight: "0",
            }}
          />

          {/* Hint drawer */}
          <AnimatePresence>
  {hintOpen && (
    <motion.div
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: "auto", opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      transition={{ duration: 0.2 }}
      style={{ background: "#0e0a1a", borderTop: "2px solid #7c5fe0", overflow: "hidden", flexShrink: 0 }}
    >
      <div style={{ padding: "12px 16px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
          <span style={{ fontSize: "11px", color: "#7c5fe0", fontWeight: 700 }}>
            💡 Hint {hints.length === 0 ? 0 : currentHint + 1} of {problem.hintCount}
          </span>
          <div style={{ display: "flex", gap: "3px" }}>
            {Array.from({ length: problem.hintCount }).map((_, i) => (
              <div key={i} style={{ width: "6px", height: "6px", borderRadius: "50%", background: i < hints.length ? "#7c5fe0" : "#2e2248" }} />
            ))}
          </div>
        </div>
        <div style={{ fontSize: "13px", color: hintError ? "#e060a0" : "#8878c0", lineHeight: "1.7", marginBottom: "10px" }}>
          {hintLoading ? "Loading hint..." : hintError || hints[currentHint]}
        </div>
        <div style={{ display: "flex", gap: "6px" }}>
          {(currentHint < hints.length - 1 || hints.length < problem.hintCount) && (
            <button
              onClick={() => (currentHint < hints.length - 1 ? setCurrentHint(currentHint + 1) : revealNextHint())}
              disabled={hintLoading}
              style={{ fontSize: "11px", padding: "5px 12px", borderRadius: "6px", border: "1px solid #7c5fe0", background: "#1e1438", color: "#c4b0f0", cursor: "pointer", fontWeight: 600 }}
            >
              Next hint →
            </button>
          )}
          <button
            onClick={() => setHintOpen(false)}
            style={{ fontSize: "11px", padding: "5px 10px", borderRadius: "6px", border: "1px solid #1e1438", background: "transparent", color: "#6a5888", cursor: "pointer" }}
          >
            Close
          </button>
        </div>
      </div>
    </motion.div>
  )}
</AnimatePresence>
          {/* Results panel */}
          <div style={{ background: "#08060f", borderTop: "1px solid #1e1438", flexShrink: 0 }}>
            <div style={{ display: "flex", borderBottom: "1px solid #1e1438" }}>
              {(["results", "console"] as const).map((t) => (
                <button key={t} onClick={() => setBottomTab(t)} style={{ fontSize: "11px", padding: "6px 14px", background: "transparent", border: "none", borderBottom: bottomTab === t ? "2px solid #7c5fe0" : "2px solid transparent", color: bottomTab === t ? "#7c5fe0" : "#3a2e58", cursor: "pointer", textTransform: "capitalize" }}>
                  {t}
                </button>
              ))}
            </div>

            <div style={{ padding: "10px 14px", minHeight: "80px", maxHeight: "36vh", overflow: "auto" }}>
              {inFlightMode !== null && (
                <div style={{ fontSize: "12px", color: "#6a5888" }}>
                  {inFlightMode === "run" ? "Running..." : "Judging..."}
                </div>
              )}
              {inFlightMode === null && submitError && (
                <div style={{ fontSize: "12px", color: "#e060a0", fontWeight: 600 }}>
                  {submitError}
                </div>
              )}
              {inFlightMode === null && !submitError && submissionResult === null && (
                <div style={{ fontSize: "12px", color: "#3a2e58" }}>Run or submit to see results</div>
              )}
              {inFlightMode === null && submissionResult && (
                <div>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "8px" }}>
                    <span style={{ fontSize: "12px", color: verdictColor(submissionResult.verdict), fontWeight: 700 }}>
                      {VERDICT_LABELS[submissionResult.verdict]}
                    </span>
                    <span style={{ fontSize: "11px", color: "#6a5888" }}>
                      {submissionResult.passedCount} / {submissionResult.totalCount} passed
                    </span>
                  </div>

                  {submissionResult.analysis && (
                    <div
                      style={{
                        background: "#0a0810",
                        border: "1px solid #1e1438",
                        borderLeft: `3px solid ${toneColor(submissionResult.analysis.tone)}`,
                        borderRadius: "8px",
                        padding: "10px 12px",
                        marginBottom: "10px",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", marginBottom: "6px", flexWrap: "wrap" }}>
                        <span style={{ fontSize: "10px", textTransform: "uppercase", letterSpacing: "0.06em", fontWeight: 700, color: toneColor(submissionResult.analysis.tone) }}>
                          {submissionResult.analysis.tone === "success" ? "Nice work" : "Why this happened"}
                        </span>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                          {submissionResult.analysis.location && (
                            <span style={{ fontSize: "10px", padding: "2px 7px", borderRadius: "20px", background: "#1a0e00", color: "#e8a020", border: "1px solid #e8a020" }}>
                              Line {submissionResult.analysis.location.line}
                            </span>
                          )}
                          {submissionResult.analysis.concept && (
                            <span style={{ fontSize: "10px", padding: "2px 7px", borderRadius: "20px", background: "#1e1438", color: "#c4b0f0", border: "1px solid #7c5fe0" }}>
                              {submissionResult.analysis.concept}
                            </span>
                          )}
                        </div>
                      </div>

                      <div style={{ fontSize: "13px", fontWeight: 700, color: "#e0daf0", marginBottom: "4px" }}>
                        {submissionResult.analysis.title}
                      </div>
                      <div style={{ fontSize: "12px", color: "#8878c0", lineHeight: "1.6", marginBottom: "8px" }}>
                        {submissionResult.analysis.summary}
                      </div>

                      {submissionResult.analysis.questions.length > 0 && (
                        <div style={{ display: "flex", flexDirection: "column", gap: "4px", marginBottom: "8px" }}>
                          {submissionResult.analysis.questions.map((q, idx) => (
                            <div key={idx} style={{ fontSize: "12px", color: "#c4b0f0", display: "flex", gap: "6px" }}>
                              <span style={{ color: "#6a5888", fontWeight: 700 }}>?</span>
                              <span>{q}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      {submissionResult.analysis.reveal && (
                        <div style={{ border: "1px solid #1e1438", borderRadius: "6px", padding: "6px 10px", marginBottom: "8px", background: "#06040c" }}>
                          <div style={{ fontSize: "10px", color: "#6a5888", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "2px" }}>
                            More detail
                          </div>
                          <div style={{ fontSize: "11px", color: "#c4b0f0" }}>
                            {submissionResult.analysis.reveal}
                          </div>
                        </div>
                      )}

                      <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" }}>
                        {submissionResult.analysis.nextHintAvailable && (
                          <button
                            onClick={() => {
                              setHintOpen(true);
                              setHintError("");
                              if (hintsLoaded) {
                                void revealNextHint();
                              }
                            }}
                            disabled={!hintsLoaded || hintLoading}
                            style={{
                              fontSize: "11px",
                              padding: "4px 10px",
                              borderRadius: "6px",
                              border: "1px solid #7c5fe0",
                              background: "#1e1438",
                              color: "#c4b0f0",
                              cursor: hintsLoaded ? "pointer" : "not-allowed",
                              opacity: hintsLoaded ? 1 : 0.5,
                              fontWeight: 600,
                            }}
                          >
                            💡 Reveal next hint
                          </button>
                        )}
                        <button
                          onClick={() => editorRef.current?.focus()}
                          style={{
                            fontSize: "11px",
                            padding: "4px 10px",
                            borderRadius: "6px",
                            border: "1px solid #2e2248",
                            background: "transparent",
                            color: "#c4b0f0",
                            cursor: "pointer",
                          }}
                        >
                          Try again
                        </button>
                        {submissionResult.verdict === "compile_error" && submissionResult.compileOutput && (
                          <button
                            onClick={() => setShowCompilerOutput((v) => !v)}
                            style={{
                              fontSize: "11px",
                              padding: "4px 10px",
                              borderRadius: "6px",
                              border: "1px solid #2e2248",
                              background: "transparent",
                              color: "#e8a020",
                              cursor: "pointer",
                            }}
                          >
                            {showCompilerOutput ? "Hide compiler output" : "Show compiler output"}
                          </button>
                        )}
                      </div>

                      {submissionResult.verdict === "compile_error" && showCompilerOutput && submissionResult.compileOutput && (
                        <pre
                          style={{
                            background: "#06040c",
                            border: "1px solid #1e1438",
                            borderRadius: "6px",
                            padding: "8px 10px",
                            fontFamily: "monospace",
                            fontSize: "11px",
                            color: "#e8a020",
                            maxHeight: "100px",
                            overflow: "auto",
                            whiteSpace: "pre-wrap",
                            margin: "8px 0 0",
                          }}
                        >
                          {submissionResult.compileOutput}
                        </pre>
                      )}
                    </div>
                  )}

                  {submissionResult.verdict === "internal_error" && !submissionResult.analysis && (
                    <div style={{ fontSize: "12px", color: "#e060a0" }}>
                      Something went wrong on our side. Try again.
                    </div>
                  )}

                  {submissionResult.caseResults && submissionResult.caseResults.map((c) => {
                    const tag = c.tag || (submissionResult.failedTag && !c.passed ? submissionResult.failedTag : undefined);
                    return (
                      <div key={c.index} style={{ padding: "5px 0", borderBottom: "1px solid #1e1438" }}>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: "11px" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                            <span style={{ color: c.passed ? "#28d4b8" : "#e060a0" }}>{c.passed ? "✓" : "✗"}</span>
                            <span style={{ color: c.passed ? "#28d4b8" : "#e060a0" }}>Case {c.index}</span>
                            {!c.passed && c.kind === "hidden" && (
                              <span style={{ color: "#8878c0" }}>
                                Failed a hidden test{tag ? ` (category: ${tag})` : ""}
                              </span>
                            )}
                          </div>
                          <span style={{ color: "#6a5888" }}>{c.timeMs} ms</span>
                        </div>
                        {!c.passed && c.kind === "visible" && (
                          <div style={{ background: "#08060f", borderLeft: "2px solid #e060a0", padding: "6px 10px", marginTop: "6px", borderRadius: "0 6px 6px 0", fontFamily: "monospace", fontSize: "11px", color: "#c4b0f0", lineHeight: "1.6" }}>
                            <div><span style={{ color: "#6a5888" }}>Input: </span>{c.input}</div>
                            <div><span style={{ color: "#6a5888" }}>Expected: </span>{c.expected}</div>
                            <div><span style={{ color: "#6a5888" }}>Got: </span>{c.actual}</div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Action bar */}
          <div style={{ background: "#08060f", borderTop: "1px solid #1e1438", padding: "8px 14px", display: "flex", alignItems: "center", justifyContent: "space-between", flexShrink: 0 }}>
            <div style={{ display: "flex", gap: "6px" }}>
              <button
                onClick={() => {
  if (hintOpen) { setHintOpen(false); return; }
  setHintOpen(true);
  setHintError("");
  if (problem.hintCount === 0) { setHintError("No hints for this problem yet."); return; }
  if (hints.length === 0) revealNextHint();
  else setCurrentHint(hints.length - 1);
}}
disabled={!hintsLoaded}
                style={{ fontSize: "11px", padding: "6px 12px", borderRadius: "7px", border: "1px solid #2e2248", background: "#1e1438", color: "#c4b0f0", cursor: hintsLoaded ? "pointer" : "not-allowed", opacity: hintsLoaded ? 1 : 0.5, fontWeight: 600 }}
              >
                💡 Hint
              </button>
              <button
                style={{ fontSize: "11px", padding: "6px 12px", borderRadius: "7px", border: "1px solid #3a1820", background: "#200810", color: "#e060a0", cursor: "pointer", fontWeight: 600 }}
              >
                🆘 Stuck
              </button>
            </div>
            <div style={{ display: "flex", gap: "6px" }}>
              <button
                onClick={() => void handleRunOrSubmit("run")}
                disabled={inFlightMode !== null}
                style={{ fontSize: "11px", padding: "6px 14px", borderRadius: "7px", border: "1px solid #2e2248", background: "#0a0810", color: "#e0daf0", cursor: inFlightMode !== null ? "not-allowed" : "pointer", opacity: inFlightMode !== null ? 0.5 : 1 }}
              >
                {inFlightMode === "run" ? "Running..." : "▷ Run"}
              </button>
              <button
                onClick={() => void handleRunOrSubmit("submit")}
                disabled={inFlightMode !== null}
                style={{ fontSize: "11px", padding: "6px 18px", borderRadius: "7px", border: "none", background: inFlightMode !== null ? "#3a2e58" : "#7c5fe0", color: "#fff", fontWeight: 800, cursor: inFlightMode !== null ? "not-allowed" : "pointer" }}
              >
                {inFlightMode === "submit" ? "Judging..." : "Submit ↑"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}