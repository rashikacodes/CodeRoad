"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

interface Problem {
  _id: string;
  title: string;
  slug: string;
  difficulty: "Easy" | "Medium" | "Hard";
  topics: string[];
  companies: string[];
}

export default function ProblemsPage() {
  const router = useRouter();
  const [problems, setProblems] = useState<Problem[]>([]);
  const [search, setSearch] = useState("");
  const [difficulty, setDifficulty] = useState("all");
  const [topic, setTopic] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const token = localStorage.getItem("cr_token");
    if (!token) { router.push("/login"); return; }

    fetch("http://localhost:5000/api/problems", {
  headers: { Authorization: `Bearer ${token}` },
})
  .then(async (res) => {
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || "Failed to load problems");
    setProblems(Array.isArray(data.problems) ? data.problems : []);
  })
  .catch((e) => setError(e.message || "Cannot reach server"))
  .finally(() => setLoading(false));
  }, [router]);

  const difficultyColor = (d: string) => {
  const x = d.toLowerCase();
  if (x === "easy") return "#28d4b8";
  if (x === "medium") return "#e8a020";
  return "#e060a0";
};

  const filtered = problems.filter((p) => {
    const matchSearch = p.title.toLowerCase().includes(search.toLowerCase());
    const matchDiff = difficulty === "all" || p.difficulty.toLowerCase() === difficulty;
    const matchTopic = topic === "all" || p.topics.includes(topic);
    return matchSearch && matchDiff && matchTopic;
  });

  const allTopics = Array.from(new Set(problems.flatMap((p) => p.topics)));

  return (
    <div style={{ minHeight: "100vh", background: "#0e0b1a", display: "flex" }}>

      {/* ── SIDEBAR ── */}
      <div style={{ width: "200px", background: "#08060f", borderRight: "1px solid #1e1438", display: "flex", flexDirection: "column", flexShrink: 0 }}>
        <div style={{ padding: "18px 16px", borderBottom: "1px solid #1e1438" }}>
          <div style={{ fontSize: "16px", fontWeight: 800, letterSpacing: "-0.4px" }}>
            <span style={{ color: "#c4b0f0" }}>Code</span>
            <span style={{ color: "#e8a020" }}>Road</span>
          </div>
        </div>
        <nav style={{ padding: "12px 0", flex: 1 }}>
          {[
            { label: "Dashboard", href: "/dashboard", active: false },
            { label: "Problems", href: "/problems", active: true },
            { label: "Progress", href: "/progress", active: false },
            { label: "Roadmap", href: "/roadmap", active: false },
            { label: "Contests", href: "/contests", active: false },
            { label: "Companies", href: "/companies", active: false },
            { label: "Interview", href: "/interview", active: false },
          ].map((item) => (
            <a key={item.href} href={item.href} style={{
              display: "block",
              padding: "8px 16px",
              margin: "1px 8px",
              borderRadius: "7px",
              fontSize: "13px",
              fontWeight: item.active ? 600 : 400,
              color: item.active ? "#c4b0f0" : "#6a5888",
              background: item.active ? "#1e1438" : "transparent",
              borderLeft: item.active ? "2px solid #7c5fe0" : "2px solid transparent",
              textDecoration: "none",
            }}>
              {item.label}
            </a>
          ))}
        </nav>
        <div style={{ padding: "12px", borderTop: "1px solid #1e1438" }}>
          <div style={{ background: "#1a0e00", border: "1px solid #e8a020", borderRadius: "10px", padding: "12px" }}>
            <div style={{ fontSize: "10px", color: "#7a5010", fontWeight: 600, marginBottom: "4px" }}>DAILY CHALLENGE</div>
            <div style={{ fontSize: "13px", fontWeight: 700, color: "#ffd060", marginBottom: "2px" }}>Climbing Stairs</div>
            <div style={{ fontSize: "10px", color: "#7a5010", marginBottom: "8px" }}>DP · Easy</div>
            <button style={{ width: "100%", background: "#e8a020", border: "none", borderRadius: "6px", padding: "6px", fontSize: "11px", fontWeight: 800, color: "#0e0b1a", cursor: "pointer" }}>
              Solve now →
            </button>
          </div>
        </div>
      </div>

      {/* ── MAIN ── */}
      <div style={{ flex: 1, padding: "24px", overflow: "auto" }}>

        {/* Header */}
        <div style={{ marginBottom: "20px" }}>
          <div style={{ fontSize: "22px", fontWeight: 800, color: "#e0daf0", letterSpacing: "-0.3px", marginBottom: "4px" }}>
            Problems
          </div>
          <div style={{ fontSize: "13px", color: "#6a5888" }}>
            {problems.length} problems · solve them by thinking, not memorising
          </div>
        </div>

        {/* Filters */}
        <div style={{ display: "flex", gap: "10px", marginBottom: "18px", flexWrap: "wrap" }}>
          <input
            placeholder="🔍 Search problems..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{
              flex: 1,
              minWidth: "200px",
              background: "#0a0810",
              border: "1px solid #2e2248",
              borderRadius: "9px",
              padding: "9px 14px",
              fontSize: "13px",
              color: "#e0daf0",
              outline: "none",
            }}
          />
          <select
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value)}
            style={{ background: "#0a0810", border: "1px solid #2e2248", borderRadius: "9px", padding: "9px 12px", fontSize: "13px", color: "#6a5888", outline: "none", cursor: "pointer" }}
          >
            <option value="all">All difficulties</option>
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </select>
          <select
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            style={{ background: "#0a0810", border: "1px solid #2e2248", borderRadius: "9px", padding: "9px 12px", fontSize: "13px", color: "#6a5888", outline: "none", cursor: "pointer" }}
          >
            <option value="all">All topics</option>
            {allTopics.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>

        {/* Table */}
        <div style={{ border: "1px solid #1e1438", borderRadius: "12px", overflow: "hidden" }}>
          {/* Header row */}
          <div style={{ display: "grid", gridTemplateColumns: "40px 1fr 100px 1fr 100px", background: "#08060f", padding: "10px 16px", fontSize: "10px", color: "#3a2e58", textTransform: "uppercase", letterSpacing: "0.07em", fontWeight: 600 }}>
            <span></span>
            <span>Title</span>
            <span>Difficulty</span>
            <span>Topics</span>
            <span>Companies</span>
          </div>

          {/* Loading */}
          {loading && (
            <div style={{ padding: "40px", textAlign: "center", color: "#3a2e58", fontSize: "13px" }}>
              Loading problems...
            </div>
          )}

          {/* Empty */}
          {!loading && filtered.length === 0 && (
            <div style={{ padding: "40px", textAlign: "center", color: "#3a2e58", fontSize: "13px" }}>
              {error || (problems.length === 0 ? "No problems yet — admin needs to add some" : "No problems match your filters")}
            </div>
          )}

          {/* Rows */}
          {filtered.map((problem, i) => (
            <div
              key={problem._id}
              style={{
                display: "grid",
                gridTemplateColumns: "40px 1fr 100px 1fr 100px",
                padding: "12px 16px",
                borderTop: "1px solid #1e1438",
                alignItems: "center",
                background: i % 2 === 0 ? "#0e0b1a" : "#0a0810",
                cursor: "pointer",
              }}
              onClick={() => router.push(`/problems/${problem.slug}`)}
            >
              {/* Status */}
              <span style={{ fontSize: "14px" }}>—</span>

              {/* Title */}
              <div>
                <div style={{ fontSize: "14px", color: "#e0daf0", fontWeight: 600 }}>
                  {problem.title}
                </div>
                {problem.companies.length > 0 && (
                  <div style={{ fontSize: "10px", color: "#3a2e58", marginTop: "2px" }}>
                    {problem.companies.slice(0, 3).join(" · ")}
                  </div>
                )}
              </div>

              {/* Difficulty */}
              <div style={{ display: "flex", alignItems: "center", gap: "5px" }}>
                <div style={{ width: "6px", height: "6px", borderRadius: "50%", background: difficultyColor(problem.difficulty), flexShrink: 0 }} />
                <span style={{ fontSize: "12px", color: difficultyColor(problem.difficulty), fontWeight: 600, textTransform: "capitalize" }}>
                  {problem.difficulty}
                </span>
              </div>

              {/* Topics */}
              <div style={{ display: "flex", gap: "4px", flexWrap: "wrap" }}>
                {problem.topics.slice(0, 2).map((t) => (
                  <span key={t} style={{ fontSize: "10px", padding: "2px 7px", borderRadius: "20px", background: "#1e1438", color: "#c4b0f0", border: "1px solid #7c5fe0" }}>
                    {t}
                  </span>
                ))}
              </div>

              {/* Companies */}
              <div style={{ fontSize: "11px", color: "#3a2e58" }}>
                {problem.companies.slice(0, 2).join(", ")}
              </div>
            </div>
          ))}
        </div>

        {!loading && problems.length > 0 && (
          <div style={{ fontSize: "11px", color: "#3a2e58", textAlign: "center", marginTop: "12px" }}>
            Showing {filtered.length} of {problems.length} problems
          </div>
        )}
      </div>
    </div>
  );
}