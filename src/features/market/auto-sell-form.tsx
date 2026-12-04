import { useState } from "react";
import type { AutoSellRule, MarketData } from "pkg/overseer";
import { cn } from "@/lib/utils";
import { useGameStore } from "@/context/game-store";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

interface Draft {
  reserve: string;
  minPrice: string;
  maxRate: string;
}

const toDraft = (rule: AutoSellRule): Draft => ({
  reserve: String(rule.reserve),
  minPrice: String(rule.minPrice),
  maxRate: String(rule.maxRate),
});

const parseDraft = (draft: Draft): AutoSellRule => ({
  reserve: Math.max(0, Math.floor(Number(draft.reserve) || 0)),
  minPrice: Math.max(0, Number(draft.minPrice) || 0),
  maxRate: Math.max(0, Number(draft.maxRate) || 0),
});

/** Default rule: keep nothing back, any price, sell at the sweet-spot rate so it never floods the market. */
const defaultRule = (market: MarketData): AutoSellRule => ({ reserve: 0, minPrice: 0, maxRate: market.demand });

function Field({ id, label, hint, value, onChange }: {
  id: string;
  label: string;
  hint: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-xs text-muted-foreground">{label}</label>
      <Input id={id} type="number" min={0} value={value} onChange={(e) => onChange(e.target.value)} className="tabular-nums" />
      <span className="text-[11px] text-muted-foreground">{hint}</span>
    </div>
  );
}

/** Per-resource rule that sells surplus automatically every tick. */
export function AutoSellForm({ market, className }: { market: MarketData; className?: string }) {
  const store = useGameStore();
  const { resourceName, symbol, autoSell } = market;
  const enabled = autoSell != null;
  const [draft, setDraft] = useState<Draft>(() => toDraft(autoSell ?? defaultRule(market)));

  const apply = (rule: AutoSellRule | undefined) => {
    store.mutate((game) => game.setAutoSell(resourceName, rule));
  };

  const toggle = (checked: boolean) => apply(checked ? parseDraft(draft) : undefined);
  const update = (key: keyof Draft) => (value: string) => setDraft((d) => ({ ...d, [key]: value }));
  const dirty = enabled && JSON.stringify(parseDraft(draft)) !== JSON.stringify(autoSell);

  return (
    <div className={cn("flex flex-col gap-3 rounded-md border border-border bg-card p-3 shadow-md", className)}>
      <div className="flex items-center justify-between">
        <label htmlFor={`auto-sell-${symbol}`} className="text-sm font-medium">Auto-sell</label>
        <Switch
          id={`auto-sell-${symbol}`}
          checked={enabled}
          onCheckedChange={toggle}
          className="cursor-pointer data-checked:bg-(--healthy-foreground)"
        />
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Field id={`reserve-${symbol}`} label="Keep" hint="units held back" value={draft.reserve} onChange={update("reserve")} />
        <Field id={`min-price-${symbol}`} label="Min price" hint="pause below" value={draft.minPrice} onChange={update("minPrice")} />
        <Field id={`rate-${symbol}`} label="Rate /s" hint={`sweet spot ${market.demand}`} value={draft.maxRate} onChange={update("maxRate")} />
      </div>
      {enabled && (
        <Button variant="outline" size="sm" onClick={() => apply(parseDraft(draft))} disabled={!dirty}>
          Update rule
        </Button>
      )}
    </div>
  );
}
