import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";
import { advanceSimulation, createSimulation, type MeshSimulation } from "./meshSimulator";

type SimulationContextValue = {
  simulation: MeshSimulation;
  setSimulation: Dispatch<SetStateAction<MeshSimulation>>;
  speed: number;
  setSpeed: Dispatch<SetStateAction<number>>;
};

const SimulationContext = createContext<SimulationContextValue | null>(null);

export function SimulationProvider({ children }: { children: ReactNode }) {
  const [simulation, setSimulation] = useState(createSimulation);
  const [speed, setSpeed] = useState(1);

  useEffect(() => {
    if (!simulation.running) return;
    const timer = window.setInterval(() => setSimulation((current) => advanceSimulation(current)), 1000 / speed);
    return () => window.clearInterval(timer);
  }, [simulation.running, speed]);

  const value = useMemo(() => ({ simulation, setSimulation, speed, setSpeed }), [simulation, speed]);
  return <SimulationContext.Provider value={value}>{children}</SimulationContext.Provider>;
}

export function useSimulation() {
  const context = useContext(SimulationContext);
  if (!context) throw new Error("useSimulation must be used within SimulationProvider");
  return context;
}
