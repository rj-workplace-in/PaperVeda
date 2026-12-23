import { useState, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import {
  BookOpen,
  Flame,
  LayoutDashboard,
  Menu,
  Sparkles,
  Target,
  X,
  Zap,
} from "lucide-react";
import { LANGUAGES } from "@/lib/i18n";
import { useAuth, useLang } from "@/lib/providers";
import { useAccountState } from "@/lib/use-account-state";
import { AuthDialog } from "./auth-dialog";
import { UpgradeModal } from "./upgrade-modal";

const NAV = [
  { to: "/", key: "nav_dashboard", icon: LayoutDashboard },
  { to: "/create", key: "nav_create", icon: Sparkles },
  { to: "/tests", key: "nav_tests", icon: BookOpen },
  { to: "/heatmap", key: "nav_heatmap", icon: Target },
] as const;

function activeFor(pathname: string): string | null {
  if (pathname === "/") return "/";
  if (pathname.startsWith("/create")) return "/create";
  if (pathname.startsWith("/tests")) return "/tests";
  if (pathname.startsWith("/heatmap")) return "/heatmap";
  return null;
}

/** Sidebar + top bar layout for the signed-in-or-anonymous app pages. */
export function AppShell({ children }: { children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const active = activeFor(pathname);
  const { lang, setLang, t } = useLang();
  const { user } = useAuth();
  const credits = useAccountState();

  const remaining = credits.creditsRemaining;
  const daily = credits.dailyCredits ?? 5;
  const outOfCredits = remaining === 0;

  const navList = (
    <nav className="flex flex-col gap-1 p-3">
      {NAV.map((item) => {
        const Icon = item.icon;
        const isActive = active === item.to;
        return (
          <Link
            key={item.to}
            to={item.to}
            onClick={() => setMenuOpen(false)}
            className={
              "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors " +
              (isActive
                ? "bg-primary/15 text-primary"
                : "text-muted-foreground hover:bg-accent hover:text-foreground")
            }
          >
            <Icon className="h-4.5 w-4.5" />
            {t[item.key]}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-background">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-border bg-card/50 backdrop-blur md:flex">
        <Link to="/" className="flex items-center gap-2.5 px-5 py-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-primary-glow font-display text-lg font-bold text-primary-foreground glow-ring">
            E
          </div>
          <span className="font-display text-xl font-bold tracking-tight">{t.appName}</span>
        </Link>
        {navList}
        <div className="mt-auto p-4 text-xs text-muted-foreground">{t.creditsResetDaily}</div>
      </aside>

      {/* Mobile drawer */}
      {menuOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            className="absolute inset-0 bg-background/80 backdrop-blur-sm"
            onClick={() => setMenuOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 flex w-64 flex-col border-r border-border bg-card">
            <div className="flex items-center justify-between px-5 py-4">
              <span className="font-display text-lg font-bold">{t.appName}</span>
              <button
                onClick={() => setMenuOpen(false)}
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-accent"
                aria-label="Close menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {navList}
          </aside>
        </div>
      )}

      <div className="md:pl-60">
        <header className="sticky top-0 z-30 border-b border-border bg-background/80 backdrop-blur-md">
          <div className="mx-auto flex max-w-5xl items-center gap-2 px-4 py-3">
            <button
              onClick={() => setMenuOpen(true)}
              className="rounded-lg p-2 text-muted-foreground hover:bg-accent hover:text-foreground md:hidden"
              aria-label={t.menu}
            >
              <Menu className="h-5 w-5" />
            </button>

            {/* Credit badge */}
            <button
              onClick={() => setUpgradeOpen(true)}
              className={
                "flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition-colors " +
                (outOfCredits
                  ? "border-destructive/50 bg-destructive/10 text-destructive"
                  : "border-primary/40 bg-primary/10 text-primary hover:bg-primary/20")
              }
              title={t.creditsLeft}
            >
              <Zap className="h-3.5 w-3.5" />
              {credits.loading || remaining === null || remaining === undefined
                ? "—"
                : `${remaining}/${daily}`}
            </button>

            {(credits.streak ?? 0) > 0 && (
              <span
                className="hidden items-center gap-1.5 rounded-full border border-warning/40 bg-warning/10 px-3 py-1.5 text-xs font-bold text-warning sm:flex"
                title={t.streakTitle}
              >
                <Flame className="h-3.5 w-3.5" />
                {credits.streak}
              </span>
            )}

            <div className="flex-1" />

            {/* Language toggle */}
            <div className="flex rounded-lg border border-border bg-muted p-1">
              {LANGUAGES.map((l) => (
                <button
                  key={l.id}
                  onClick={() => setLang(l.id)}
                  className={
                    "rounded-md px-2.5 py-1 text-xs font-semibold transition-colors " +
                    (lang === l.id
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground")
                  }
                >
                  {l.label}
                </button>
              ))}
            </div>

            {/* Profile / sign-in */}
            <button
              onClick={() => setAuthOpen(true)}
              className="flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-1.5 text-sm font-semibold text-foreground hover:bg-accent"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-primary to-primary-glow text-[11px] font-bold text-primary-foreground">
                {user?.email ? user.email.charAt(0).toUpperCase() : "?"}
              </span>
              <span className="hidden sm:inline">{user ? user.email : t.signIn}</span>
            </button>
          </div>
        </header>

        <main className="mx-auto max-w-5xl px-4 pb-16 pt-6">{children}</main>
      </div>

      <AuthDialog open={authOpen} onClose={() => setAuthOpen(false)} />
      <UpgradeModal open={upgradeOpen} onClose={() => setUpgradeOpen(false)} />
    </div>
  );
}
