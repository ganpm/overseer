import { useSyncExternalStore } from "react";
import { useGameStore } from "@/context/game-store";
import type { GameSnapshot } from "@/store/game";
import type { ThroughputChartData, PowerChartData, Catalog, MarketData, FinanceChartData } from "pkg/overseer";

// Selector hooks

export const useGameSnapshot = (): GameSnapshot => {
  const store = useGameStore();
  return useSyncExternalStore(store.subscribe, store.getSnapshot);
}

// Prevents charts from re-rendering every tick interval instead of every sample interval

export const useThroughputChartData = (): ThroughputChartData[] => {
  const store = useGameStore();
  return useSyncExternalStore(store.subscribe, store.getThroughputChartData);
}

export const usePowerChartData = (): PowerChartData => {
  const store = useGameStore();
  return useSyncExternalStore(store.subscribe, store.getPowerChartData);
}

export const useCatalog = (): Catalog => {
  const store = useGameStore();
  return useSyncExternalStore(store.subscribe, store.getCatalog);
}

export const usePause = (): [boolean, () => void] => {
  const store = useGameStore();
  return [useSyncExternalStore(store.subscribe, store.getPause), store.togglePause];
}

export const useMoney = (): number => {
  const store = useGameStore();
  return useSyncExternalStore(store.subscribe, () => store.getSnapshot().money);
}

export const useMarketData = (): MarketData[] => {
  const store = useGameStore();
  return useSyncExternalStore(store.subscribe, store.getMarketData);
}

export const useFinanceChartData = (): FinanceChartData => {
  const store = useGameStore();
  return useSyncExternalStore(store.subscribe, store.getFinanceChartData);
}
