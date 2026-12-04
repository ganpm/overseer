import { createContext, useContext } from "react";
import type { GameStore } from "@/store/game";

export const GameStoreContext = createContext<GameStore | null>(null);

export const useGameStore = (): GameStore => {
  const store = useContext(GameStoreContext);
  if (!store) throw new Error("useGameStore must be used within a GameProvider");
  return store;
};
