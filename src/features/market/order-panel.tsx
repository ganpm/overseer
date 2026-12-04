import { useState } from "react";
import type { MarketData, TradeQuote } from "pkg/overseer";
import { cn } from "@/lib/utils";
import { useGameStore } from "@/context/game-store";
import { useMoney } from "@/hooks/game";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatMoney, formatSignedPercent } from "@/lib/format";

function QuoteSummary({ title, quote, verb }: { title: string; quote: TradeQuote | null; verb: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-md bg-muted/60 p-2 text-xs">
      <span className="font-medium text-foreground">{title}</span>
      {quote ? (
        <>
          <div className="flex justify-between">
            <span className="text-muted-foreground">{verb}</span>
            <span className="font-medium tabular-nums">{formatMoney(quote.total)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Avg price</span>
            <span className="tabular-nums">{formatMoney(quote.avgPrice)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Slippage</span>
            <span className="tabular-nums">{formatSignedPercent(quote.slippage)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Price after</span>
            <span className="tabular-nums">{formatMoney(quote.priceAfter)}</span>
          </div>
        </>
      ) : (
        <span className="text-muted-foreground">Enter a quantity</span>
      )}
    </div>
  );
}

/** Buy and sell a resource, with a live quote of what the trade would do to the price. */
export function OrderPanel({ market, className }: { market: MarketData; className?: string }) {
  const store = useGameStore();
  const money = useMoney(); // Re-render every tick so the quote follows the live price.
  const [quantityText, setQuantityText] = useState("10");
  const [error, setError] = useState<string | null>(null);

  const { resourceName, amount } = market;
  const quantity = Math.max(0, Math.floor(Number(quantityText) || 0));
  const game = store.getGame();
  const sellQuote = quantity > 0 ? game.quoteTrade(resourceName, -quantity) : null;
  const buyQuote = quantity > 0 ? game.quoteTrade(resourceName, quantity) : null;
  const canSell = quantity > 0 && quantity <= amount;
  const canBuy = buyQuote != null && buyQuote.total <= money;

  const trade = (action: "buy" | "sell") => {
    try {
      store.mutate((g) => (action === "buy" ? g.buy(resourceName, quantity) : g.sell(resourceName, quantity)));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const setMaxSell = () => setQuantityText(String(amount));
  const setMaxBuy = () => setQuantityText(String(game.maxAffordable(resourceName)));

  return (
    <div className={cn("flex flex-col gap-3 rounded-md border border-border bg-card p-3 shadow-md", className)}>
      <div className="flex items-baseline justify-between">
        <span className="text-sm font-medium">Trade</span>
        <span className="text-xs text-muted-foreground tabular-nums">
          {amount.toLocaleString()} in storage
        </span>
      </div>
      <div className="flex items-center gap-2">
        <Input
          type="number"
          min={0}
          inputMode="numeric"
          value={quantityText}
          onChange={(e) => setQuantityText(e.target.value)}
          aria-label="Quantity"
          className="tabular-nums"
        />
        <Button variant="outline" size="sm" onClick={setMaxSell} disabled={amount <= 0}>
          All held
        </Button>
        <Button variant="outline" size="sm" onClick={setMaxBuy}>
          Max buy
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <QuoteSummary title={`Sell ${quantity.toLocaleString()}`} quote={sellQuote} verb="You get" />
        <QuoteSummary title={`Buy ${quantity.toLocaleString()}`} quote={buyQuote} verb="You pay" />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button onClick={() => trade("sell")} disabled={!canSell}>
          Sell
        </Button>
        <Button variant="outline" onClick={() => trade("buy")} disabled={!canBuy}>
          Buy
        </Button>
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
