"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { clearSession, User } from "@/lib/auth";

interface NavItem {
  label: string;
  href: string;
  soon?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/dashboard" },
  { label: "Problems", href: "/problems" },
  { label: "Progress", href: "/progress", soon: true },
  { label: "Roadmap", href: "/roadmap", soon: true },
  { label: "Contests", href: "/contests", soon: true },
  { label: "Companies", href: "/companies", soon: true },
  { label: "Interview", href: "/interview", soon: true },
];

export default function Sidebar({ user }: { user: User }) {
  const pathname = usePathname();
  const router = useRouter();

  function handleLogout() {
    clearSession();
    router.push("/login");
  }

  return (
    <div style={{ width: "200px", background: "#08060f", borderRight: "1px solid #1e1438", display: "flex", flexDirection: "column", flexShrink: 0 }}>
      <div style={{ padding: "18px 16px", borderBottom: "1px solid #1e1438" }}>
        <div style={{ fontSize: "16px", fontWeight: 800, letterSpacing: "-0.4px" }}>
          <span style={{ color: "#c4b0f0" }}>Code</span>
          <span style={{ color: "#e8a020" }}>Road</span>
        </div>
        <div style={{ fontSize: "11px", color: "#6a5888", marginTop: "4px" }}>
          {user.name.split(" ")[0]} · {user.goal}
        </div>
      </div>

      <nav style={{ padding: "12px 0", flex: 1 }}>
        {NAV_ITEMS.map((item) => {
          const active = !item.soon && pathname === item.href;
          const style = {
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "8px 16px",
            margin: "1px 8px",
            borderRadius: "7px",
            fontSize: "13px",
            fontWeight: active ? 600 : 400,
            color: active ? "#c4b0f0" : "#6a5888",
            background: active ? "#1e1438" : "transparent",
            borderLeft: active ? "2px solid #7c5fe0" : "2px solid transparent",
            textDecoration: "none",
          };

          if (item.soon) {
            return (
              <div key={item.href} style={{ ...style, cursor: "default" }}>
                <span>{item.label}</span>
                <span style={{ fontSize: "10px", color: "#6a5888", opacity: 0.7 }}>Soon</span>
              </div>
            );
          }

          return (
            <Link key={item.href} href={item.href} style={style}>
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div style={{ padding: "0 12px 10px" }}>
        <button
          onClick={handleLogout}
          style={{
            width: "100%",
            padding: "7px 12px",
            borderRadius: "7px",
            border: "1px solid #1e1438",
            background: "transparent",
            color: "#6a5888",
            fontSize: "12px",
            cursor: "pointer",
            textAlign: "left",
          }}
        >
          Log out
        </button>
      </div>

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
  );
}
