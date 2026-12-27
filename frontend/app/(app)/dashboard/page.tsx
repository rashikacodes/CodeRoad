"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/api";
import { useAuthUser } from "@/lib/auth";

interface Summary {
  totals: { solved: number; totalProblems: number; attempted: number; submissions: number; acceptanceRate: number | null; solvedThisWeek: number };
  byDifficulty: { Easy: { solved: number; total: number }; Medium: { solved: number; total: number }; Hard: { solved: number; total: number } };
  streak: { current: number; best: number; activeToday: boolean };
  hints: { averageOnSolves: number | null; solvesCounted: number; independentSolves: number };
  hintTrend: { weekStart: string; solves: number; avgHints: number | null }[];
  topics: { topic: string; solved: number; attempted: number; total: number; independent: number; mastery: number }[];
  recurringPatterns: { tag: string; concept: string; count: number; problems: string[] }[];
  recent: { submissionId: string; problemSlug: string; problemTitle: string; verdict: string; hintsUsed: number; createdAt: string }[];
}

const card = { background: "#0a0810", border: "1px solid #1e1438", borderRadius: "12px", padding: "16px" } as const;
const label = { fontSize: "10px", textTransform: "uppercase", letterSpacing: "0.06em", color: "#6a5888", fontWeight: 600, marginBottom: "6px" } as const;

function timeAgo(iso: string): string {
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function shortDate(key: string): string {
  return new Date(`${key}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

function verdictStyle(v: string): { color: string; text: string } {
  if (v === "accepted") return { color: "#28d4b8", text: "Accepted" };
  if (v === "compile_error") return { color: "#e8a020", text: "Compile error" };
  return { color: "#e060a0", text: v.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()) };
}

export default function DashboardPage() {
  const user = useAuthUser() as unknown as { name?: string; goal?: string } | null;
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    apiFetch<Summary>(`/api/progress/summary?tz=${encodeURIComponent(tz)}`)
      .then((d) => { if (!cancelled) setData(d); })
      .catch((e: Error) => { if (!cancelled) setError(e.message || "Could not load your progress"); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [reloadKey]);

  function retry() {
    setLoading(true);
    setError("");
    setReloadKey((k) => k + 1);
  }

  if (loading) return <div style={{ padding: "24px", color: "#6a5888", fontSize: "14px" }}>Loading your progress...</div>;

  if (error || !data) {
    return (
      <div style={{ padding: "24px" }}>
        <div style={{ background: "#1a0818", border: "1px solid #e060a0", borderRadius: "10px", padding: "14px 16px", color: "#e060a0", fontSize: "13px", maxWidth: "460px" }}>
          {error || "Could not load your progress"}
          <div>
            <button onClick={retry} style={{ marginTop: "10px", fontSize: "12px", padding: "6px 14px", borderRadius: "7px", border: "1px solid #e060a0", background: "transparent", color: "#e060a0", cursor: "pointer", fontWeight: 600 }}>
              Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const firstName = user?.name ? user.name.split(" ")[0] : "";

  const points = data.hintTrend.filter((w) => w.avgHints !== null) as { weekStart: string; solves: number; avgHints: number }[];
  const maxAvg = Math.max(1, ...points.map((p) => p.avgHints));
  const lastPoint = points[points.length - 1];
  const prevPoint = points[points.length - 2];
  const improving = !!prevPoint && lastPoint.avgHints < prevPoint.avgHints;
  let trendText = "Solve more problems to see your trend.";
  let trendColor = "#6a5888";
  if (points.length >= 2) {
    const first = points[0].avgHints;
    const last = lastPoint.avgHints;
    if (last < first) { trendText = `Down from ${first} to ${last} hints per solve.`; trendColor = "#28d4b8"; }
    else if (last > first) { trendText = `Up from ${first} to ${last} hints per solve.`; trendColor = "#e8a020"; }
    else { trendText = `Holding steady at ${last} hints per solve.`; trendColor = "#c4b0f0"; }
  }

  const stats = [
    { label: "Streak", value: `🔥 ${data.streak.current}`, sub: `best ${data.streak.best}`, bg: "#1a0e00", border: "#e8a020", color: "#ffd060" },
    { label: "Solved", value: `${data.totals.solved} / ${data.totals.totalProblems}`, sub: data.totals.acceptanceRate === null ? "no submissions yet" : `${data.totals.acceptanceRate}% acceptance`, bg: "#0e0b1a", border: "#1e1438", color: "#c4b0f0" },
    { label: "Hints avg", value: data.hints.averageOnSolves === null ? "—" : `${data.hints.averageOnSolves}${improving ? " ↓" : ""}`, sub: `${data.hints.independentSolves} solved with no hints`, bg: "#0e0b1a", border: "#1e1438", color: improving ? "#28d4b8" : "#c4b0f0" },
    { label: "This week", value: String(data.totals.solvedThisWeek), sub: "problems solved", bg: "#0e0b1a", border: "#1e1438", color: "#c4b0f0" },
  ];

  return (
    <div style={{ padding: "24px" }}>
      <div style={{ marginBottom: "16px" }}>
        <div style={{ fontSize: "22px", fontWeight: 800, color: "#e0daf0", letterSpacing: "-0.3px", marginBottom: "4px" }}>
          {greeting}{firstName ? `, ${firstName}` : ""}
        </div>
        <div style={{ fontSize: "13px", color: "#6a5888" }}>
          {user?.goal === "placement" ? "Placement prep mode — companies are watching 👀" : "DSA mastery mode — build real understanding"}
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "10px", marginBottom: "8px" }}>
        {stats.map((s) => (
          <div key={s.label} style={{ background: s.bg, border: `1px solid ${s.border}`, borderRadius: "10px", padding: "14px" }}>
            <div style={label}>{s.label}</div>
            <div style={{ fontSize: "22px", fontWeight: 900, color: s.color, letterSpacing: "-0.5px" }}>{s.value}</div>
            <div style={{ fontSize: "11px", color: "#6a5888", marginTop: "2px" }}>{s.sub}</div>
          </div>
        ))}
      </div>
      <div style={{ fontSize: "12px", color: "#6a5888", marginBottom: "16px" }}>
        Easy {data.byDifficulty.Easy.solved}/{data.byDifficulty.Easy.total} · Medium {data.byDifficulty.Medium.solved}/{data.byDifficulty.Medium.total} · Hard {data.byDifficulty.Hard.solved}/{data.byDifficulty.Hard.total}
      </div>

      {data.totals.solved === 0 && (
        <div style={{ ...card, border: "1px solid #7c5fe0", borderLeft: "3px solid #7c5fe0", display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "14px" }}>
          <div>
            <div style={{ fontSize: "13px", fontWeight: 700, color: "#c4b0f0", marginBottom: "4px" }}>Ready to start? 🚀</div>
            <div style={{ fontSize: "12px", color: "#6a5888" }}>Pick your first problem and begin the journey</div>
          </div>
          <Link href="/problems" style={{ background: "#7c5fe0", borderRadius: "8px", padding: "9px 18px", fontSize: "13px", fontWeight: 800, color: "#fff", textDecoration: "none", whiteSpace: "nowrap" }}>
            Browse problems →
          </Link>
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px", marginBottom: "14px" }}>
        <div style={card}>
          <div style={{ fontSize: "13px", fontWeight: 700, color: "#c4b0f0", marginBottom: "3px" }}>Hint dependency trend</div>
          <div style={{ fontSize: "11px", color: "#6a5888", marginBottom: "14px" }}>Average hints per first solve, last 8 weeks. Lower is better.</div>
          <div style={{ display: "flex", alignItems: "flex-end", gap: "8px", height: "110px" }}>
            {data.hintTrend.map((w) => {
              const isLast = w.avgHints !== null && w === lastPoint;
              return (
                <div key={w.weekStart} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", height: "100%" }}>
                  {w.avgHints === null ? (
                    <div style={{ width: "100%", height: "10px", border: "1px dashed #2e2248", borderRadius: "3px" }} />
                  ) : (
                    <>
                      <div style={{ fontSize: "10px", color: isLast ? "#28d4b8" : "#e8a020", marginBottom: "3px", fontWeight: 700 }}>{w.avgHints}</div>
                      <div style={{ width: "100%", height: `${Math.max(12, (w.avgHints / maxAvg) * 80)}px`, background: isLast ? "#28d4b8" : "#e8a020", borderRadius: "3px 3px 0 0" }} />
                    </>
                  )}
                  <div style={{ fontSize: "9px", color: "#6a5888", marginTop: "5px", whiteSpace: "nowrap" }}>{shortDate(w.weekStart)}</div>
                </div>
              );
            })}
          </div>
          <div style={{ fontSize: "12px", color: trendColor, fontWeight: 600, marginTop: "12px" }}>{trendText}</div>
        </div>

        <div style={card}>
          <div style={{ fontSize: "13px", fontWeight: 700, color: "#c4b0f0", marginBottom: "14px" }}>Topic mastery</div>
          <div style={{ display: "grid", gap: "10px" }}>
            {data.topics.length === 0 && <div style={{ fontSize: "12px", color: "#6a5888" }}>No topics yet.</div>}
            {data.topics.map((t) => {
              const notStarted = t.solved === 0 && t.attempted === 0;
              const color = t.mastery >= 80 ? "#7c5fe0" : t.mastery >= 50 ? "#e8a020" : "#e060a0";
              return (
                <div key={t.topic}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", marginBottom: "4px" }}>
                    <span style={{ color: "#c4b0f0" }}>{t.topic}</span>
                    <span style={{ color: notStarted ? "#6a5888" : color, fontWeight: 700 }}>
                      {notStarted ? "Not started" : `${t.solved}/${t.total} · ${t.mastery}%`}
                    </span>
                  </div>
                  {!notStarted && (
                    <div style={{ background: "#1e1438", borderRadius: "3px", height: "4px" }}>
                      <div style={{ background: color, height: "4px", borderRadius: "3px", width: `${t.mastery}%` }} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px" }}>
        <div style={{ ...card, border: "1px solid #3a1830" }}>
          <div style={{ fontSize: "13px", fontWeight: 700, color: "#e060a0", marginBottom: "12px" }}>Watch out for</div>
          {data.recurringPatterns.length === 0 && <div style={{ fontSize: "12px", color: "#6a5888" }}>No recurring mistakes yet.</div>}
          {data.recurringPatterns.map((p) => (
            <div key={p.tag} style={{ marginBottom: "10px" }}>
              <div style={{ fontSize: "13px", color: "#e0daf0", fontWeight: 600 }}>
                {p.concept} <span style={{ color: "#e060a0", fontSize: "11px" }}>· {p.count} {p.count === 1 ? "time" : "times"}</span>
              </div>
              <div style={{ fontSize: "11px", color: "#6a5888" }}>{p.problems.join(" · ")}</div>
            </div>
          ))}
        </div>

        <div style={card}>
          <div style={{ fontSize: "13px", fontWeight: 700, color: "#c4b0f0", marginBottom: "12px" }}>Recent activity</div>
          {data.recent.length === 0 && <div style={{ fontSize: "12px", color: "#6a5888" }}>No submissions yet. Solve your first problem.</div>}
          {data.recent.map((r) => {
            const v = verdictStyle(r.verdict);
            return (
              <div key={r.submissionId} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", padding: "6px 0", borderBottom: "1px solid #1e1438", fontSize: "12px" }}>
                <Link href={`/problems/${r.problemSlug}`} style={{ color: "#e0daf0", textDecoration: "none", fontWeight: 600 }}>{r.problemTitle}</Link>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", whiteSpace: "nowrap" }}>
                  <span style={{ color: v.color, fontWeight: 700 }}>{v.text}</span>
                  <span style={{ color: "#6a5888" }}>{r.hintsUsed} {r.hintsUsed === 1 ? "hint" : "hints"} · {timeAgo(r.createdAt)}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}