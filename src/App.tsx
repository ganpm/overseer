import { useEffect, useRef, useState } from "react";
import { MenuBar } from "@/components/menu-bar";
import {
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
} from "@/components/ui/tabs";
import { Separator } from "@/components/ui/separator";
import { ProductionOverview } from "@/features/production/production.tsx";
import { AnalyticsOverview } from "@/features/analytics/analytics.tsx";
import { MarketOverview } from "@/features/market/market-overview";
import { FinanceOverview } from "@/features/finance/finance-overview";
import { BalanceTicker } from "@/components/balance-ticker";
import { PauseButton } from "@/features/simulation/pause-button";
import { ToggleThemeButton } from "@/features/theme/toggle-theme-button";
import { useGameStore } from "@/context/game-store";
import { useCatalog } from "@/hooks/game";
import { useMediaQuery } from "@/hooks/use-media-query";

type TabValue = "production" | "market" | "finance" | "analytics";

const TAB_TITLES: Record<TabValue, string> = {
  production: "Production",
  market: "Market",
  finance: "Finance",
  analytics: "Analytics",
};

const NotificationDot = ({ className }: { className: string }) => (
  <span className={`absolute size-2 rounded-full bg-destructive ${className}`} aria-label="New activity" />
);

export const App = () => {
  const [tab, setTab] = useState<TabValue>("production");
  const [hasAnalyticsNotification, setHasAnalyticsNotification] = useState(false);
  const store = useGameStore();
  const catalog = useCatalog();
  const hasRunDemo = useRef(false);
  const isDesktop = useMediaQuery("(min-width: 1024px)");

  // Demo mode: build one of every available building and showcase them in the Production graph view.
  // The demo buildings are paid for, so the player still starts with their own starting money.
  useEffect(() => {
    if (hasRunDemo.current) return;
    hasRunDemo.current = true;

    store.mutate((game) => {
      for (const building of [...catalog.generationBuildings, ...catalog.productionBuildings]) {
        for (const processName of building.processOptions) {
          game.addMoney(game.buildingCost(building.name, 1));
          game.addBuilding(building.name, processName, 1);
        }
      }
      game.resetFinanceHistory();
    });

    setHasAnalyticsNotification(true);
  }, [store, catalog]);

  const onTabChange = (value: unknown) => {
    const next = value as TabValue;
    setTab(next);
    if (next === "analytics") setHasAnalyticsNotification(false);
  };

  if (isDesktop) {
    return (
      <Tabs
        value={tab}
        onValueChange={onTabChange}
        className="flex flex-col gap-0 h-screen w-full overflow-hidden bg-background"
      >
        <header className="flex items-center justify-between gap-6 px-6 h-14 shrink-0">
          <div className="flex items-center gap-6">
            <span className="text-base font-semibold tracking-tight text-foreground">Overseer</span>
            <TabsList>
              <TabsTrigger value="production" className="px-3">Production</TabsTrigger>
              <TabsTrigger value="market" className="px-3">Market</TabsTrigger>
              <TabsTrigger value="finance" className="px-3">Finance</TabsTrigger>
              <TabsTrigger value="analytics" className="px-3">
                Analytics
                {hasAnalyticsNotification && <NotificationDot className="top-1 right-1" />}
              </TabsTrigger>
            </TabsList>
          </div>
          <div className="flex items-center gap-2">
            <BalanceTicker className="mr-2 text-base" />
            <ToggleThemeButton />
            <PauseButton className="w-23" />
          </div>
        </header>
        <Separator />
        <TabsContent value="production" className="min-h-0 px-6 pt-2">
          <ProductionOverview layout="desktop" />
        </TabsContent>
        <TabsContent value="market" className="min-h-0 px-6 pt-2">
          <MarketOverview layout="desktop" />
        </TabsContent>
        <TabsContent value="finance" className="min-h-0 px-6 pt-2">
          <FinanceOverview layout="desktop" />
        </TabsContent>
        <TabsContent value="analytics" className="min-h-0 px-6 pt-2">
          <AnalyticsOverview layout="desktop" />
        </TabsContent>
      </Tabs>
    );
  }

  const title = TAB_TITLES[tab];

  return (
    <div className="flex flex-col h-screen items-center w-full bg-[oklch(0.269_0_0)] overflow-hidden">
      <Tabs
        value={tab}
        onValueChange={onTabChange}
        className="flex-1 flex flex-col gap-2 min-h-0 w-full md:w-md bg-background"
      >
        <MenuBar title={title} className="mx-4 mt-2" />
        <Separator />
        <TabsContent value="production" className="min-h-0 mx-1 px-3 overflow-auto scrollbar-hidden">
          <ProductionOverview />
        </TabsContent>
        <TabsContent value="market" className="min-h-0 mx-1 px-3 overflow-auto scrollbar-hidden">
          <MarketOverview />
        </TabsContent>
        <TabsContent value="finance" className="min-h-0 mx-1 px-3 overflow-auto scrollbar-hidden">
          <FinanceOverview />
        </TabsContent>
        <TabsContent value="analytics" className="min-h-0 mx-1 px-3 overflow-auto scrollbar-hidden">
          <AnalyticsOverview />
        </TabsContent>
        <TabsList className="w-full justify-center" variant="line">
          <TabsTrigger value="production">Production</TabsTrigger>
          <TabsTrigger value="market">Market</TabsTrigger>
          <TabsTrigger value="finance">Finance</TabsTrigger>
          <TabsTrigger value="analytics" className="relative">
            Analytics
            {hasAnalyticsNotification && <NotificationDot className="top-0.5 right-1/4" />}
          </TabsTrigger>
        </TabsList>
      </Tabs>
    </div>
  );
};
