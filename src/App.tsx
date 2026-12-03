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
import { PauseButton } from "@/features/simulation/pause-button";
import { ToggleThemeButton } from "@/features/theme/toggle-theme-button";
import { useGameStore } from "@/context/game";
import { useCatalog } from "@/hooks/game";
import { useMediaQuery } from "@/hooks/use-media-query";

type TabValue = "production" | "analytics";

const NotificationDot = ({ className }: { className: string }) => (
  <span className={`absolute size-2 rounded-full bg-destructive ${className}`} aria-label="New activity" />
);

export const App = () => {
  const [tab, setTab] = useState<TabValue>("production");
  const [hasProductionNotification, setHasProductionNotification] = useState(false);
  const store = useGameStore();
  const catalog = useCatalog();
  const hasRunDemo = useRef(false);
  const isDesktop = useMediaQuery("(min-width: 1024px)");

  // Demo mode: build one of every available building and jump to Analytics to showcase the results
  useEffect(() => {
    if (hasRunDemo.current) return;
    hasRunDemo.current = true;

    store.mutate((game) => {
      for (const building of [...catalog.generationBuildings, ...catalog.productionBuildings]) {
        for (const processName of building.processOptions) {
          game.addBuilding(building.name, processName, 1);
        }
      }
    });

    setTab("analytics");
    setHasProductionNotification(true);
  }, [store, catalog]);

  const onTabChange = (value: unknown) => {
    const next = value as TabValue;
    setTab(next);
    if (next === "production") setHasProductionNotification(false);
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
              <TabsTrigger value="production" className="px-3">
                Production
                {hasProductionNotification && <NotificationDot className="top-1 right-1" />}
              </TabsTrigger>
              <TabsTrigger value="analytics" className="px-3">Analytics</TabsTrigger>
            </TabsList>
          </div>
          <div className="flex items-center gap-2">
            <ToggleThemeButton />
            <PauseButton className="w-23" />
          </div>
        </header>
        <Separator />
        <TabsContent value="production" className="min-h-0 px-6 pt-2">
          <ProductionOverview layout="desktop" />
        </TabsContent>
        <TabsContent value="analytics" className="min-h-0 px-6 pt-2">
          <AnalyticsOverview layout="desktop" />
        </TabsContent>
      </Tabs>
    );
  }

  const title = tab === "production" ? "Production" : "Analytics";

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
        <TabsContent value="analytics" className="min-h-0 mx-1 px-3 overflow-auto scrollbar-hidden">
          <AnalyticsOverview />
        </TabsContent>
        <TabsList className="w-full justify-center" variant="line">
          <TabsTrigger value="production" className="relative">
            Production
            {hasProductionNotification && <NotificationDot className="top-0.5 right-1/4" />}
          </TabsTrigger>
          <TabsTrigger value="analytics">Analytics</TabsTrigger>
        </TabsList>
      </Tabs>
    </div>
  );
};
