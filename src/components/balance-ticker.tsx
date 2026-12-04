import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { formatMoney } from "@/lib/format";
import { useMoney } from "@/hooks/game";

/** How quickly the displayed balance catches up with the real one (per second). */
const CATCH_UP_RATE = 8;

/** Eases a displayed number toward its target every animation frame. */
function useAnimatedNumber(target: number): number {
  const [displayed, setDisplayed] = useState(target);
  const displayedRef = useRef(target);
  const targetRef = useRef(target);

  useEffect(() => {
    targetRef.current = target;
  }, [target]);

  useEffect(() => {
    let frameId = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      const diff = targetRef.current - displayedRef.current;
      if (Math.abs(diff) > 0.005) {
        displayedRef.current += diff * (1 - Math.exp(-CATCH_UP_RATE * dt));
        setDisplayed(displayedRef.current);
      } else if (displayedRef.current !== targetRef.current) {
        displayedRef.current = targetRef.current;
        setDisplayed(targetRef.current);
      }
      frameId = requestAnimationFrame(step);
    };
    frameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameId);
  }, []);

  return displayed;
}

/** The player's balance, counting up smoothly as money comes in. */
export function BalanceTicker({ className }: { className?: string }) {
  const money = useMoney();
  const displayed = useAnimatedNumber(money);

  return (
    <span
      className={cn("font-medium tabular-nums text-foreground", className)}
      aria-label={`Balance ${formatMoney(money)}`}
    >
      {formatMoney(displayed)}
    </span>
  );
}
