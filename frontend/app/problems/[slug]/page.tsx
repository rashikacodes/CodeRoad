"use client";

import { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import Link from "next/link"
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
  hintCount: number;
  visibleTestCases: { input: string; expectedOutput: string }[];
}

interface TestResult {
  passed: boolean;
  input: string;
  expected: string;
  got?: string;
}

export default function ProblemPage() {
  const router = useRouter();
  const params = useParams();
  const slug = params.slug as string;

  const [problem, setProblem] = useState<Problem | null>(null);
  const [loading, setLoading] = useState(true);
  const [code, setCode] = useState(`#include <bits/stdc++.h>
using namespace std;

class Solution {
public:
    // write your solution here

};`);
  const [activeTab, setActiveTab] = useState<"problem" | "submissions">("problem");
  const [bottomTab, setBottomTab] = useState<"results" | "console">("results");
  const [submitting, setSubmitting] = useState(false);
  const [results, setResults] = useState<TestResult[] | null>(null);
  const [verdict, setVerdict] = useState<"accepted" | "wrong" | null>(null);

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
  const token = localStorage.getItem("cr_token");
  if (!token) { router.push("/login"); return; }

  fetch(`http://localhost:5000/api/problems/${slug}`, {
    headers: { Authorization: `Bearer ${token}` },
  })
    .then(async (res) => {
      const data = await res.json();
      console.log("API response:", res.status, data);

      if (!res.ok) {
        setProblem(null);
        return;
      }

      // unwrap if the backend wraps the problem
      const p = data.problem ?? data.data ?? data;

      setProblem({
        ...p,
        topics: Array.isArray(p.topics) ? p.topics : [],
        companies: Array.isArray(p.companies) ? p.companies : [],
        examples: Array.isArray(p.examples) ? p.examples : [],
        hintCount: typeof p.hintCount === "number" ? p.hintCount : 0,
        visibleTestCases: Array.isArray(p.visibleTestCases) ? p.visibleTestCases : [],
      });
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
  const token = localStorage.getItem("cr_token");
  if (!token) return;
  fetch(`http://localhost:5000/api/problems/${problemSlug}/hints`, {
    headers: { Authorization: `Bearer ${token}` },
  })
    .then((res) => res.json())
    .then((data) => {
      if (Array.isArray(data.hints)) {
        setHints(data.hints.map((h: { content: string }) => h.content));
        setCurrentHint(Math.max(data.hints.length - 1, 0));
        setHintsLoaded(true);
      }
    })
    .catch(() => setHintError("Could not load your saved hints. Refresh the page."));
}, [problemSlug]);

async function revealNextHint() {
  const token = localStorage.getItem("cr_token");
  if (!token || !problem) return;
  setHintLoading(true);
  setHintError("");
  try {
    const res = await fetch(`http://localhost:5000/api/problems/${problem.slug}/hints/next`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    if (!res.ok) {
      setHintError(data.message || "Could not load hint");
      return;
    }
    const nextIndex = hints.length;
    setHints((h) => [...h, data.hint.content]);
    setCurrentHint(nextIndex);
  } catch {
    setHintError("Cannot reach server");
  } finally {
    setHintLoading(false);
  }
}
  function handleSubmit() {
    setSubmitting(true);
    setBottomTab("results");
    // Mock result for now — real judge comes later
    setTimeout(() => {
      setResults([
        { passed: true, input: problem?.visibleTestCases[0]?.input || "", expected: problem?.visibleTestCases[0]?.expectedOutput || "", got: problem?.visibleTestCases[0]?.expectedOutput || "" },
      ]);
      setVerdict("wrong");
      setSubmitting(false);
    }, 1200);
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
            onClick={() => setCode(`#include <bits/stdc++.h>\nusing namespace std;\n\nclass Solution {\npublic:\n    // write your solution here\n\n};`)}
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
              <div style={{ color: "#3a2e58", fontSize: "13px" }}>No submissions yet</div>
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

            <div style={{ padding: "10px 14px", minHeight: "60px", maxHeight: "120px", overflow: "auto" }}>
              {submitting && <div style={{ fontSize: "12px", color: "#6a5888" }}>Running...</div>}
              {!submitting && results === null && (
                <div style={{ fontSize: "12px", color: "#3a2e58" }}>Run or submit to see results</div>
              )}
              {!submitting && results && (
                <div>
                  {verdict === "wrong" && (
                    <div style={{ fontSize: "12px", color: "#e060a0", fontWeight: 700, marginBottom: "6px" }}>
                      ❌ Wrong Answer — check the failure screen below
                    </div>
                  )}
                  {results.map((r, i) => (
                    <div key={i} style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "11px", padding: "3px 0", borderBottom: "1px solid #1e1438" }}>
                      <span style={{ color: r.passed ? "#28d4b8" : "#e060a0" }}>{r.passed ? "✓" : "✗"}</span>
                      <span style={{ color: r.passed ? "#28d4b8" : "#e060a0" }}>Case {i + 1} {r.passed ? "passed" : "failed"}</span>
                    </div>
                  ))}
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
                onClick={handleSubmit}
                style={{ fontSize: "11px", padding: "6px 14px", borderRadius: "7px", border: "1px solid #2e2248", background: "#0a0810", color: "#e0daf0", cursor: "pointer" }}
              >
                ▷ Run
              </button>
              <button
                onClick={handleSubmit}
                disabled={submitting}
                style={{ fontSize: "11px", padding: "6px 18px", borderRadius: "7px", border: "none", background: submitting ? "#3a2e58" : "#7c5fe0", color: "#fff", fontWeight: 800, cursor: submitting ? "not-allowed" : "pointer" }}
              >
                {submitting ? "Judging..." : "Submit ↑"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}