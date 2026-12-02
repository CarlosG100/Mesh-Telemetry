import { describe, expect, it } from "vitest";
import {
  advanceSimulation,
  createSimulation,
  exportSimulationCsv,
  getAvailableLinks,
  HEARTBEAT_TIMEOUT_SECONDS,
  setLinkQuality,
  setNodeConnection,
  setPacketLoss,
  setRunning,
} from "./meshSimulator";

describe("mesh simulation", () => {
  it("selects the strongest viable graph route and reports available links", () => {
    const simulation = createSimulation();
    expect(simulation.route).toEqual(["D3", "D2", "D1", "GS"]);
    expect(getAvailableLinks(simulation)).toHaveLength(4);
  });

  it("detects D2's missed heartbeat, discovers D3-D1, establishes the handoff, and resumes packets", () => {
    const running = setRunning(createSimulation(), true);
    const disconnected = setNodeConnection(running, "D2", false);
    const waiting = advanceSimulation(disconnected, HEARTBEAT_TIMEOUT_SECONDS - 1);
    expect(waiting.nodes.D2.detected).toBe(true);
    expect(waiting.route).toEqual(["D3", "D2", "D1", "GS"]);
    expect(waiting.sent).toBe(0);

    const failed = advanceSimulation(waiting);
    expect(failed.nodes.D2.detected).toBe(false);
    expect(failed.route).toEqual([]);
    expect(failed.networkStatus).toBe("Failure detected");
    expect(getAvailableLinks(failed).some(({ from, to }) => [from, to].includes("D2"))).toBe(false);

    const discovered = advanceSimulation(failed);
    expect(discovered.networkStatus).toBe("Discovering alternative route");
    expect(discovered.pendingRoute).toEqual(["D3", "D1", "GS"]);
    const establishing = advanceSimulation(discovered);
    expect(establishing.networkStatus).toBe("Establishing connection");

    const recovered = advanceSimulation(establishing);
    expect(recovered.networkStatus).toBe("Communication recovered");
    expect(recovered.route).toEqual(["D3", "D1", "GS"]);
    expect(recovered.handoffCount).toBe(1);
    expect(recovered.recoveryTimeSeconds).toBe(8);
    const resumed = advanceSimulation(recovered);
    expect(resumed.sent).toBeGreaterThan(0);
    expect(resumed.events.some((event) => event.message.includes("Communication recovered via D3 → D1 → GS"))).toBe(
      true,
    );
  });

  it("reports partitioning when the only ground-station gateway fails", () => {
    const disconnected = setNodeConnection(createSimulation(), "D1", false);
    const partitioned = advanceSimulation(disconnected, HEARTBEAT_TIMEOUT_SECONDS + 3);
    expect(partitioned.route).toEqual([]);
    expect(partitioned.networkStatus).toBe("Network partitioned");
    expect(partitioned.events.some((event) => event.message.includes("Network partitioned"))).toBe(true);
  });

  it("reports partitioning when the source node fails", () => {
    const partitioned = advanceSimulation(
      setNodeConnection(createSimulation(), "D3", false),
      HEARTBEAT_TIMEOUT_SECONDS + 3,
    );
    expect(partitioned.route).toEqual([]);
    expect(partitioned.networkStatus).toBe("Network partitioned");
  });

  it("keeps a failed alternative from being selected and supports multiple offline nodes", () => {
    let simulation = createSimulation();
    simulation = setLinkQuality(simulation, 10, ["D3", "D1"]);
    simulation = setNodeConnection(simulation, "D2", false);
    simulation = setNodeConnection(simulation, "D1", false);
    const partitioned = advanceSimulation(simulation, HEARTBEAT_TIMEOUT_SECONDS + 3);
    expect(partitioned.route).toEqual([]);
    expect(partitioned.networkStatus).toBe("Network partitioned");
    expect(partitioned.events.some((event) => event.message.includes("no viable route"))).toBe(true);
  });

  it("restores routing when nodes and links become available again", () => {
    let simulation = advanceSimulation(
      setNodeConnection(createSimulation(), "D1", false),
      HEARTBEAT_TIMEOUT_SECONDS + 3,
    );
    simulation = setNodeConnection(simulation, "D1", true);
    simulation = advanceSimulation(simulation, 3);
    expect(simulation.networkStatus).toBe("Communication recovered");
    expect(simulation.route).toEqual(["D3", "D2", "D1", "GS"]);
    expect(simulation.nodes.D1.detected).toBe(true);
  });

  it("makes a reconnected relay eligible for the strongest route again", () => {
    let simulation = advanceSimulation(
      setNodeConnection(createSimulation(), "D2", false),
      HEARTBEAT_TIMEOUT_SECONDS + 3,
    );
    expect(simulation.route).toEqual(["D3", "D1", "GS"]);
    simulation = advanceSimulation(setNodeConnection(simulation, "D2", true));
    expect(simulation.route).toEqual(["D3", "D2", "D1", "GS"]);
    expect(getAvailableLinks(simulation).some(({ from, to }) => [from, to].includes("D2"))).toBe(true);
  });

  it("cancels the recovery timer when a node reconnects before heartbeat expiry", () => {
    let simulation = setNodeConnection(createSimulation(), "D2", false);
    simulation = advanceSimulation(simulation, 2);
    simulation = setNodeConnection(simulation, "D2", true);
    simulation = advanceSimulation(simulation);
    expect(simulation.networkStatus).toBe("Connected");
    expect(simulation.route).toEqual(["D3", "D2", "D1", "GS"]);
    expect(simulation.recoveryStartedAt).toBeNull();
  });

  it("recalculates paths when signal quality changes", () => {
    const weakenedPrimary = setLinkQuality(createSimulation(), 10, ["D2", "D1"]);
    const alternate = advanceSimulation(weakenedPrimary);
    expect(alternate.route).toEqual(["D3", "D1", "GS"]);

    const unavailable = advanceSimulation(setLinkQuality(weakenedPrimary, 0));
    expect(unavailable.route).toEqual([]);
    expect(unavailable.networkStatus).toBe("Network partitioned");
    const restored = advanceSimulation(setLinkQuality(unavailable, 80), 3);
    expect(restored.networkStatus).toBe("Communication recovered");
    expect(restored.route).toEqual(["D3", "D1", "GS"]);
  });

  it("calculates delivery, drops, modeled latency, and CSV rows from generated packets", () => {
    const simulation = advanceSimulation(setPacketLoss(setRunning(createSimulation(), true), 50), 3);
    expect(simulation.sent).toBe(6);
    expect(simulation.delivered + simulation.dropped).toBe(simulation.sent);
    expect(simulation.latencyTotalMs).toBeGreaterThan(0);
    const csv = exportSimulationCsv(simulation);
    expect(csv).toContain("not physical flight data");
    expect(csv).toContain("Packets delivered");
    expect(csv).toContain("Network status");
    expect(csv).toContain("Packet ");
  });
});
