import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Share2, X } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { recordShare } from "@/lib/state.functions";
import { useAuth, useLang } from "@/lib/providers";

/** Referral loop button: sharing once per day grants +2 AI credits. */
export function ShareButton({ className }: { className?: string }) {
  const { identityKey } = useAuth();
  const { t } = useLang();
  const share = useServerFn(recordShare);
  const queryClient = useQueryClient();

  const onClick = async () => {
    const url = window.location.origin;
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title: "Evoluter", text: url, url }).catch(() => {});
      } else {
        await navigator.clipboard.writeText(url);
      }
    } catch {
      // Sharing cancelled — still credit a deliberate tap of the share button.
    }
    try {
      const res = await share({ data: { identityKey } });
      if (res?.granted) {
        toast.success(t.shareDone);
      } else if (res) {
        toast(t.shareAlready);
      }
      await queryClient.invalidateQueries({ queryKey: ["account-state"] });
    } catch {
      toast.error(t.errGeneric);
    }
  };

  return (
    <button
      onClick={() => void onClick()}
      className={
        "flex items-center justify-center gap-2 rounded-xl border border-primary/40 bg-primary/10 px-4 py-2.5 text-sm font-bold text-primary transition-colors hover:bg-primary/20 " +
        (className ?? "")
      }
    >
      <Share2 className="h-4 w-4" />
      {t.shareEarn}
    </button>
  );
}

/** Freemium paywall prep: UI-only plans, no payments yet. */
export function UpgradeModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useLang();
  if (!open) return null;

  const plans = [
    { name: t.plan1Name, price: t.plan1Price, desc: t.plan1Desc, featured: false },
    { name: t.plan2Name, price: t.plan2Price, desc: t.plan2Desc, featured: true },
    { name: t.plan3Name, price: t.plan3Price, desc: t.plan3Desc, featured: false },
  ];

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-background/85 p-4 backdrop-blur-sm">
      <div className="w-full max-w-2xl rounded-3xl border border-border bg-card p-6 card-glow md:p-8">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-bold">{t.upgradeTitle}</h2>
            <p className="mt-1.5 text-sm text-muted-foreground">{t.upgradeSub}</p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-accent"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          {plans.map((p) => (
            <div
              key={p.name}
              className={
                "rounded-2xl border p-4 " +
                (p.featured
                  ? "border-primary bg-primary/10 glow-ring"
                  : "border-border bg-background")
              }
            >
              <div className="font-display text-sm font-bold text-primary/90">{p.name}</div>
              <div className="mt-1 font-display text-2xl font-bold">{p.price}</div>
              <div className="mt-1.5 text-xs text-muted-foreground">{p.desc}</div>
              <div className="mt-3 rounded-lg bg-secondary px-3 py-1.5 text-center text-xs font-bold text-secondary-foreground">
                {t.upgrade}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">{t.planNote}</p>
          <div className="w-full sm:w-auto">
            <ShareButton className="w-full" />
          </div>
        </div>
      </div>
    </div>
  );
}
