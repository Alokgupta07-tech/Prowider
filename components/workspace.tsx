"use client";
import Link from "next/link";
import { useState } from "react";
import {
  LayoutDashboard,
  FlaskConical,
  LogOut,
  ArrowUpRight,
  LockKeyhole,
} from "lucide-react";
import { Brand } from "./brand";
import { api } from "@/lib/client";
export type Provider = {
  id: number;
  name: string;
  services: number[];
  total: number;
  used: number;
  monthly: number;
  remaining: number;
  active: boolean;
  subscribed_at: string;
};
export function Workspace({
  allowed,
  tools = false,
  children,
}: {
  allowed: boolean;
  tools?: boolean;
  children: React.ReactNode;
}) {
  const [error, set] = useState("");
  async function session(action: string, password?: string) {
    try {
      await api("test/" + action, { password });
      window.location.reload();
    } catch (e) {
      set((e as Error).message);
    }
  }
  if (!allowed)
    return (
      <main className="auth">
        <Brand />
        <form
          className="panel stack"
          onSubmit={(e) => {
            e.preventDefault();
            session(
              "login",
              String(new FormData(e.currentTarget).get("password")),
            );
          }}
        >
          <LockKeyhole color="#175cd3" />
          <h2>Reviewer access</h2>
          <p>
            Sign in to view {tools ? "testing tools" : "the provider dashboard"}
            .
          </p>
          <label>
            Password
            <input
              required
              type="password"
              name="password"
              autoComplete="current-password"
            />
          </label>
          <b role="alert">{error}</b>
          <button className="primary">Sign in</button>
        </form>
      </main>
    );
  return (
    <div className="shell">
      <aside>
        <Brand />
        <nav>
          <Link className={!tools ? "current" : ""} href="/dashboard">
            <LayoutDashboard />
            Dashboard
          </Link>
          <Link className={tools ? "current" : ""} href="/test-tools">
            <FlaskConical />
            Test tools
          </Link>
          <Link href="/request-service" target="_blank">
            <ArrowUpRight />
            New enquiry
          </Link>
        </nav>
        <button className="quiet" onClick={() => session("logout")}>
          <LogOut />
          Sign out
        </button>
        <b>{error}</b>
      </aside>
      <main className="work">{children}</main>
    </div>
  );
}
export function Live({
  error,
  reload,
}: {
  error: unknown;
  reload: () => void;
}) {
  return error ? (
    <button onClick={reload}>Sync failed · Retry</button>
  ) : (
    <span className="live">Live · 3s</span>
  );
}
export function Status({ p }: { p: Provider }) {
  return (
    <span className={"tag " + (!p.active ? "off" : p.remaining ? "" : "warn")}>
      {!p.active ? "Paused" : p.remaining ? "Active" : "At capacity"}
    </span>
  );
}
