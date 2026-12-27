"use client";

import Sidebar from "@/components/Sidebar";
import { useAuthUser } from "@/lib/auth";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const user = useAuthUser();

  if (!user) {
    return (
      <div style={{ minHeight: "100vh", background: "#0e0b1a", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ color: "#6a5888", fontSize: "14px" }}>Loading...</div>
      </div>
    );
  }
  return (
    <div style={{ minHeight: "100vh", background: "#0e0b1a", display: "flex" }}>
      <Sidebar user={user} />
      <main style={{ flex: 1, minWidth: 0 }}>{children}</main>
    </div>
  );
}