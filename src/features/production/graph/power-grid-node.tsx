import { usePowerChartData } from "@/hooks/game";
import { Separator } from "@/components/ui/separator";
import { Zap as PowerIcon, ChevronUp as UpIcon, ChevronDown as DownIcon } from "lucide-react";

const powerFmt = (value: number) => value.toLocaleString(undefined, {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** The single shared power grid: every generator feeds it, every consumer draws from it. */
export function PowerGridNode() {
  const power = usePowerChartData();
  // Consumption values are reported as negative numbers.
  const production = power.currentPowerProduction;
  const consumption = Math.abs(power.currentPowerConsumption);
  const demand = Math.abs(power.maximumPowerConsumption);
  const net = power.currentNetPower;
  const isBrownout = production < consumption;
  const statusColor = isBrownout ? "var(--warning-foreground)" : "var(--healthy-foreground)";

  return (
    <div className="flex flex-col gap-2 shadow-md border border-border rounded-md p-3 w-full bg-card">
      <div className="flex items-center gap-1.5">
        <PowerIcon size={14} stroke={statusColor} fill={statusColor} />
        <span className="font-medium">Power Grid</span>
        <span className="ml-auto text-xs text-muted-foreground">{isBrownout ? "Brownout" : "Stable"}</span>
      </div>
      <Separator />
      <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
        <span className="flex items-center gap-1 text-muted-foreground"><UpIcon size={10} />Production</span>
        <span className="text-right font-medium tabular-nums">{powerFmt(production)} MW</span>
        <span className="flex items-center gap-1 text-muted-foreground"><DownIcon size={10} />Consumption</span>
        <span className="text-right font-medium tabular-nums">{powerFmt(consumption)} MW</span>
        <span className="text-muted-foreground">Demand</span>
        <span className="text-right tabular-nums text-muted-foreground">{powerFmt(demand)} MW</span>
        <span className="text-muted-foreground">Net</span>
        <span className="text-right font-medium tabular-nums" style={{ color: statusColor }}>
          {net >= 0 ? "+" : ""}{powerFmt(net)} MW
        </span>
      </div>
    </div>
  );
}
