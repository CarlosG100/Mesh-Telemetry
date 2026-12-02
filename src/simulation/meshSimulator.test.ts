import { describe, expect, it } from "vitest";
import {
  advanceSimulation,
  createSimulation,
  exportSimulationCsv,
  getAvailableLinks,
  getLinkQuality,
  HEARTBEAT_TIMEOUT_SECONDS,
  LINK_THRESHOLD,
  setEnvironment,
  setLinkQuality,
  setNodeConnection,
  setPacketLoss,
} from "./meshSimulator";

describe("mesh simulation", () => {
  it("selects the strongest viable graph route and reports available links", () => {
    const simulation = createSimulation();
    expect(simulation.route).toEqual(["D3", "D2", "D1", "GS"]);
    expect(getAvailableLinks(simulation)).toHaveLength(4);
  });

  it("automatically starts on relay failure, counts outage drops, and delivers on the recovered route", () => {
    const disconnected = setNodeConnection(createSimulation(), "D2", false);
    expect(disconnected.running).toBe(true);
    expect(disconnected.networkStatus).toBe("Heartbeat timeout pending");
    const waiting = advanceSimulation(disconnected, HEARTBEAT_TIMEOUT_SECONDS - 1);
    expect(waiting.nodes.D2.detected).toBe(true);
    expect(waiting.route).toEqual(["D3", "D2", "D1", "GS"]);
    expect(waiting.generated).toBe(8);
    expect(waiting.dropped).toBe(8);
    expect(waiting.transmitted).toBe(0);

    const failed = advanceSimulation(waiting);
    expect(failed.nodes.D2.detected).toBe(false);
    expect(failed.route).toEqual([]);
    expect(failed.networkStatus).toBe("Failure detected");
    expect(failed.failureDetectionSeconds).toBe(5);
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
    expect(recovered.routeDiscoverySeconds).toBe(1);
    expect(recovered.routeEstablishmentSeconds).toBe(2);
    const resumed = advanceSimulation(recovered);
    expect(resumed.generated).toBeGreaterThan(recovered.generated);
    expect(resumed.delivered).toBeGreaterThan(0);
    expect(resumed.recoveryTimeSeconds).toBe(8);
    expect(resumed.firstPacketDeliverySeconds).toBe(0);
    expect(
      resumed.events.some((event) => event.message.includes("First packet delivered on recovered route D3 → D1 → GS")),
    ).toBe(true);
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

  it("keeps generating and dropping packets during an unrecoverable outage", () => {
    let simulation = setNodeConnection(createSimulation(), "D1", false);
    simulation = advanceSimulation(simulation, HEARTBEAT_TIMEOUT_SECONDS + 4);
    expect(simulation.networkStatus).toBe("Network partitioned");
    expect(simulation.generated).toBe(18);
    expect(simulation.transmitted).toBe(0);
    expect(simulation.delivered).toBe(0);
    expect(simulation.dropped).toBe(simulation.generated);
    expect(simulation.delivered + simulation.dropped).toBe(simulation.generated);
  });

  it("does not generate telemetry when its D3 source is offline", () => {
    const simulation = advanceSimulation(setNodeConnection(createSimulation(), "D3", false), 8);
    expect(simulation.generated).toBe(0);
    expect(simulation.delivered).toBe(0);
    expect(simulation.dropped).toBe(0);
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
    expect(restored.route).toEqual(["D3", "D2", "D1", "GS"]);
  });

  it("keeps a valid alternate route when an offline node was already outside that route", () => {
    const alternate = advanceSimulation(setLinkQuality(createSimulation(), 10, ["D2", "D1"]));
    expect(alternate.route).toEqual(["D3", "D1", "GS"]);

    const disconnectedRelay = setNodeConnection(alternate, "D2", false);
    const stable = advanceSimulation(disconnectedRelay, HEARTBEAT_TIMEOUT_SECONDS + 1);
    expect(stable.route).toEqual(["D3", "D1", "GS"]);
    expect(stable.networkStatus).toBe("Connected");
    expect(stable.recoveryStartedAt).toBeNull();
    expect(stable.delivered).toBeGreaterThan(alternate.delivered);
  });

  it("applies illustrative urban and terrain line-of-sight penalties to graph edges", () => {
    const open = createSimulation();
    const urban = setEnvironment(open, "urban");
    const mountainous = setEnvironment(open, "mountainous");
    expect(getLinkQuality(open, "D3", "D1")).toBeGreaterThan(15);
    expect(getLinkQuality(urban, "D3", "D1")).toBeGreaterThanOrEqual(LINK_THRESHOLD);
    expect(getLinkQuality(urban, "D3", "D1")).toBeLessThan(getLinkQuality(open, "D3", "D1"));
    expect(getLinkQuality(mountainous, "D3", "D1")).toBeGreaterThanOrEqual(LINK_THRESHOLD);
    expect(getLinkQuality(mountainous, "D3", "D1")).toBeLessThan(getLinkQuality(open, "D3", "D1"));
    expect(getLinkQuality(urban, "D3", "D2")).toBeGreaterThan(15);
    expect(getLinkQuality(urban, "D2", "D1")).toBeGreaterThan(15);
  });

  it("recovers through the degraded alternate route when an urban relay fails", () => {
    let simulation = setEnvironment(createSimulation(), "urban");
    simulation = setNodeConnection(simulation, "D2", false);
    simulation = advanceSimulation(simulation, HEARTBEAT_TIMEOUT_SECONDS + 3);
    expect(simulation.networkStatus).toBe("Communication recovered");
    expect(simulation.route).toEqual(["D3", "D1", "GS"]);
    expect(simulation.generated).toBeGreaterThan(simulation.delivered);
    expect(simulation.dropped).toBeGreaterThan(0);
  });

  it("recovers through the degraded alternate route when a mountainous relay fails", () => {
    let simulation = setEnvironment(createSimulation(), "mountainous");
    simulation = setNodeConnection(simulation, "D2", false);
    simulation = advanceSimulation(simulation, HEARTBEAT_TIMEOUT_SECONDS + 3);
    expect(simulation.networkStatus).toBe("Communication recovered");
    expect(simulation.route).toEqual(["D3", "D1", "GS"]);
  });

  it("calculates generated, transmitted, delivery, loss, modeled latency, and CSV from packets", () => {
    const simulation = advanceSimulation(setPacketLoss(createSimulation(), 50), 3);
    expect(simulation.generated).toBe(6);
    expect(simulation.transmitted).toBe(6);
    expect(simulation.delivered + simulation.dropped).toBe(simulation.generated);
    expect(simulation.latencyTotalMs).toBeGreaterThan(0);
    const csv = exportSimulationCsv(simulation);
    expect(csv).toContain("not physical flight data");
    expect(csv).toContain("Packets generated");
    expect(csv).toContain("Packets transmitted");
    expect(csv).toContain("Packets delivered");
    expect(csv).toContain("Packet loss ratio percent");
    expect(csv).toContain("Network status");
    expect(csv).toContain("Packet ");
  });
});
