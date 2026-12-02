import SimulationConsole from "../components/SimulationConsole";

export default function Dashboard({ navOffset }: { navOffset?: string }) {
  return (
    <div className={navOffset}>
      <SimulationConsole />
    </div>
  );
}
