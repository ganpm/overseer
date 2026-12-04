import type {
  Game,
  BuildingGroupInstance,
  InventoryEntry,
  ThroughputChartData,
  PowerChartData,
  Catalog,
  MarketData,
  FinanceChartData,
} from "pkg/overseer";

export interface GameSnapshot {
  buildings: BuildingGroupInstance[];
  inventory: InventoryEntry[];
  money: number;
}

type Listener = () => void;

export class GameStore {
  private readonly listeners = new Set<Listener>();

  private readonly game: Game;
  private snapshot: GameSnapshot;
  private throughputChartData: ThroughputChartData[];
  private powerChartData: PowerChartData;
  private marketData: MarketData[];
  private financeChartData: FinanceChartData;
  private readonly catalog: Catalog;
  private pause: boolean;

  constructor(game: Game) {
    this.game = game;
    this.snapshot = this.takeSnapshot();
    this.throughputChartData = game.getThroughputChartData();
    this.powerChartData = game.getPowerChartData();
    this.marketData = game.getMarketData();
    this.financeChartData = game.getFinanceChartData();
    this.catalog = game.catalog;
    this.pause = false;
  }

  subscribe = (listener: Listener) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    for (const listener of this.listeners) listener();
  }

  getSnapshot = () => this.snapshot;
  getThroughputChartData = () => this.throughputChartData;
  getPowerChartData = () => this.powerChartData;
  getMarketData = () => this.marketData;
  getFinanceChartData = () => this.financeChartData;
  getGame = () => this.game;
  getCatalog = () => this.catalog;
  getPause = () => this.pause;

  private takeSnapshot(): GameSnapshot {
    return { buildings: this.game.buildings, inventory: this.game.inventory, money: this.game.money };
  }

  tick(deltaMs: number) {
    this.game.tick(deltaMs);
    this.snapshot = this.takeSnapshot();
    this.notify();
  }

  sample(timestamp: number) {
    this.game.sampleThroughputData(timestamp);
    this.game.samplePowerData(timestamp);
    this.game.sampleMarketData(timestamp);
    this.throughputChartData = this.game.getThroughputChartData();
    this.powerChartData = this.game.getPowerChartData();
    this.marketData = this.game.getMarketData();
    this.financeChartData = this.game.getFinanceChartData();
    this.notify();
  }
  
  togglePause = () => {
    this.pause = !this.pause;
    this.notify();
  }

  /**
   * Mutates the external store. Syntax is similar to useState's setter function.
   * 
   * Usage:
   * ```ts
   * store.mutate(game => game.setBuildingEnabled(...))
   * ```
   * @param fn 
   * @returns 
   */
  mutate<T>(fn: (game: Game) => T): T {
    const result = fn(this.game);
    this.snapshot = this.takeSnapshot();
    // Trades and auto-sell rules show up in the market view immediately, not at the next sample.
    this.marketData = this.game.getMarketData();
    this.notify();
    return result;
  }
}