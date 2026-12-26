"use client";

import Link from "next/link";
import { useAuthUser } from "@/lib/auth";

export default function DashboardPage() {
  const user = useAuthUser();

  if (!user) return null;

  return (
    <div style={{ flex: 1, padding: "24px", overflow: "auto" }}>

      {/* Greeting */}
      <div style={{ marginBottom: "20px" }}>
        <div style={{ fontSize: "22px", fontWeight: 800, color: "#e0daf0", letterSpacing: "-0.3px", marginBottom: "4px" }}>
          Good morning, {user.name.split(" ")[0]} 👋
        </div>
        <div style={{ fontSize: "13px", color: "#6a5888" }}>
          {user.goal === "placement" ? "Placement prep mode — companies are watching 👀" : "DSA mastery mode — build real understanding"}
        </div>
      </div>

      {/* Stats row */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "10px", marginBottom: "18px" }}>
        {[
          { label: "Streak", value: "🔥 0", bg: "#1a0e00", border: "#e8a020", color: "#ffd060" },
          { label: "Solved", value: "0", bg: "#0e0b1a", border: "#1e1438", color: "#c4b0f0" },
          { label: "Hints avg", value: "—", bg: "#0e0b1a", border: "#1e1438", color: "#c4b0f0" },
          { label: "Rank", value: "—", bg: "#0e0b1a", border: "#1e1438", color: "#c4b0f0" },
        ].map((stat) => (
          <div key={stat.label} style={{ background: stat.bg, border: `1px solid ${stat.border}`, borderRadius: "10px", padding: "14px" }}>
            <div style={{ fontSize: "10px", textTransform: "uppercase", letterSpacing: "0.06em", color: "#6a5888", marginBottom: "6px", fontWeight: 600 }}>
              {stat.label}
            </div>
            <div style={{ fontSize: "22px", fontWeight: 900, color: stat.color, letterSpacing: "-0.5px" }}>
              {stat.value}
            </div>
          </div>
        ))}
      </div>

      {/* Hint chart + Topic mastery */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px", marginBottom: "14px" }}>
        <div style={{ background: "#0a0810", border: "1px solid #1e1438", borderRadius: "12px", padding: "16px" }}>
          <div style={{ fontSize: "13px", fontWeight: 700, color: "#c4b0f0", marginBottom: "3px" }}>Hint dependency trend</div>
          <div style={{ fontSize: "11px", color: "#6a5888", marginBottom: "14px" }}>This goes down as you get more independent</div>
          <div style={{ height: "200px", display: "flex", alignItems: "center", justifyContent: "center", border: "1px dashed #1e1438", borderRadius: "8px" }}>
            <div style={{ fontSize: "12px", color: "#3a2e58", textAlign: "center" }}>Solve problems to see your trend 📈</div>
          </div>
        </div>

        <div style={{ background: "#0a0810", border: "1px solid #1e1438", borderRadius: "12px", padding: "16px" }}>
          <div style={{ fontSize: "13px", fontWeight: 700, color: "#c4b0f0", marginBottom: "14px" }}>Topic mastery</div>
          <div style={{ height: "200px", display: "flex", alignItems: "center", justifyContent: "center", border: "1px dashed #1e1438", borderRadius: "8px" }}>
            <div style={{ fontSize: "12px", color: "#3a2e58", textAlign: "center" }}>Start solving to track mastery 🧠</div>
          </div>
        </div>
      </div>

      {/* Ready to start */}
      <div style={{ background: "#0a0810", border: "1px solid #7c5fe0", borderLeft: "3px solid #7c5fe0", borderRadius: "12px", padding: "16px", display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "14px" }}>
        <div>
          <div style={{ fontSize: "13px", fontWeight: 700, color: "#c4b0f0", marginBottom: "4px" }}>Ready to start? 🚀</div>
          <div style={{ fontSize: "12px", color: "#6a5888" }}>Pick your first problem and begin the journey</div>
        </div>
        <Link href="/problems" style={{ background: "#7c5fe0", borderRadius: "8px", padding: "9px 18px", fontSize: "13px", fontWeight: 800, color: "#fff", textDecoration: "none", whiteSpace: "nowrap" }}>
          Browse problems →
        </Link>
      </div>

      {/* Recent activity */}
      <div style={{ background: "#0a0810", border: "1px solid #1e1438", borderRadius: "12px", padding: "16px" }}>
        <div style={{ fontSize: "13px", fontWeight: 700, color: "#c4b0f0", marginBottom: "14px" }}>Recent activity</div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "80px", border: "1px dashed #1e1438", borderRadius: "8px" }}>
          <div style={{ fontSize: "12px", color: "#6a5888", textAlign: "center" }}>No activity yet — solve your first problem to see it here</div>
        </div>
      </div>

    </div>
  );
}
