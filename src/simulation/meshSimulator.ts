export type NodeId = "D1" | "D2" | "D3" | "GS";
export type EventKind = "INFO" | "WARNING" | "FAILURE" | "RECOVERY" | "PACKET";
export type NetworkStatus =
  | "Connected"
  | "Failure detected"
  | "Discovering alternative route"
  | "Establishing connection"
  | "Communication recovered"
  | "Network partitioned";

export type SimulationEvent = {
  id: number;
  elapsedSeconds: number;
  kind: EventKind;
  node: NodeId | "SYSTEM";
  message: string;
};

export type MeshNode = {
  id: NodeId;
  label: string;
  connected: boolean;
  detected: boolean;
  lastHeartbeat: number;
};

export type MeshSimulation = {
  elapsedSeconds: number;
  running: boolean;
  networkStatus: NetworkStatus;
  nodes: Record<NodeId, MeshNode>;
  links: Record<string, number>;
  packetLossPercent: number;
  packetsPerSecond: number;
  sent: number;
  delivered: number;
  dropped: number;
  latencyTotalMs: number;
  route: NodeId[];
  pendingRoute: NodeId[];
  handoffCount: number;
  recoveryTimeSeconds: number | null;
  recoveryStartedAt: number | null;
  hadRouteBeforeFailure: boolean;
  events: SimulationEvent[];
  nextEventId: number;
};

export const HEARTBEAT_TIMEOUT_SECONDS = 5;
export const LINK_THRESHOLD = 15;
const linkKey = (from: NodeId, to: NodeId) => [from, to].sort().join("-");

const initialNodes = (): Record<NodeId, MeshNode> => ({
  D1: { id: "D1", label: "Gateway", connected: true, detected: true, lastHeartbeat: 0 },
  D2: { id: "D2", label: "Relay", connected: true, detected: true, lastHeartbeat: 0 },
  D3: { id: "D3", label: "Remote node", connected: true, detected: true, lastHeartbeat: 0 },
  GS: { id: "GS", label: "Ground station", connected: true, detected: true, lastHeartbeat: 0 },
});

export function findRoute(simulation: MeshSimulation): NodeId[] {
  const isAvailable = (node: NodeId) => simulation.nodes[node].connected && simulation.nodes[node].detected;
  if (!isAvailable("D3") || !isAvailable("GS")) return [];

  let best: NodeId[] = [];
  let bestBottleneck = -1;
  let bestTotalQuality = -1;
  const visit = (path: NodeId[], bottleneck: number, totalQuality: number) => {
    const current = path[path.length - 1]!;
    if (current === "GS") {
      if (
        bottleneck > bestBottleneck ||
        (bottleneck === bestBottleneck && path.length < best.length) ||
        (bottleneck === bestBottleneck && path.length === best.length && totalQuality > bestTotalQuality)
      ) {
        best = path;
        bestBottleneck = bottleneck;
        bestTotalQuality = totalQuality;
      }
      return;
    }

    const neighbors = (Object.keys(simulation.nodes) as NodeId[])
      .filter((neighbor) => {
        const quality = simulation.links[linkKey(current, neighbor)] ?? 0;
        return isAvailable(neighbor) && !path.includes(neighbor) && quality >= LINK_THRESHOLD;
      })
      .sort((a, b) => (simulation.links[linkKey(current, b)] ?? 0) - (simulation.links[linkKey(current, a)] ?? 0));
    for (const neighbor of neighbors) {
      const quality = simulation.links[linkKey(current, neighbor)] ?? 0;
      visit([...path, neighbor], Math.min(bottleneck, quality), totalQuality + quality);
    }
  };
  visit(["D3"], 100, 0);
  return best;
}

export function getAvailableLinks(simulation: MeshSimulation) {
  return Object.entries(simulation.links)
    .map(([key, quality]) => {
      const [from, to] = key.split("-") as [NodeId, NodeId];
      return { from, to, quality };
    })
    .filter(
      ({ from, to, quality }) =>
        quality >= LINK_THRESHOLD &&
        simulation.nodes[from].connected &&
        simulation.nodes[from].detected &&
        simulation.nodes[to].connected &&
        simulation.nodes[to].detected,
    );
}

function appendEvent(
  simulation: MeshSimulation,
  kind: EventKind,
  node: SimulationEvent["node"],
  message: string,
): MeshSimulation {
  return {
    ...simulation,
    nextEventId: simulation.nextEventId + 1,
    events: [
      { id: simulation.nextEventId, elapsedSeconds: simulation.elapsedSeconds, kind, node, message },
      ...simulation.events,
    ].slice(0, 250),
  };
}

function reconcileRoute(previousRoute: NodeId[], simulation: MeshSimulation): MeshSimulation {
  const route = findRoute(simulation);
  if (route.join(">") === previousRoute.join(">")) return { ...simulation, route };
  if (!route.length) {
    const partitioned = { ...simulation, route, pendingRoute: [], networkStatus: "Network partitioned" as const };
    return simulation.networkStatus === "Network partitioned"
      ? partitioned
      : appendEvent(partitioned, "FAILURE", "SYSTEM", "Network partitioned — no available route from D3 to GS");
  }
  const recovered = {
    ...simulation,
    route,
    networkStatus: "Communication recovered" as const,
    recoveryTimeSeconds:
      simulation.recoveryStartedAt === null
        ? simulation.recoveryTimeSeconds
        : simulation.elapsedSeconds - simulation.recoveryStartedAt,
    recoveryStartedAt: null,
    handoffCount: simulation.handoffCount + (previousRoute.length > 0 ? 1 : 0),
  };
  return appendEvent(
    recovered,
    previousRoute.length > 0 ? "RECOVERY" : "INFO",
    "SYSTEM",
    `${previousRoute.length > 0 ? "Route recovered" : "Route selected"}: ${route.join(" → ")}`,
  );
}

export function createSimulation(): MeshSimulation {
  const initial: MeshSimulation = {
    elapsedSeconds: 0,
    running: false,
    networkStatus: "Connected",
    nodes: initialNodes(),
    links: {
      [linkKey("D3", "D2")]: 88,
      [linkKey("D2", "D1")]: 88,
      [linkKey("D3", "D1")]: 70,
      [linkKey("D1", "GS")]: 92,
    },
    packetLossPercent: 0,
    packetsPerSecond: 2,
    sent: 0,
    delivered: 0,
    dropped: 0,
    latencyTotalMs: 0,
    route: [],
    pendingRoute: [],
    handoffCount: 0,
    recoveryTimeSeconds: null,
    recoveryStartedAt: null,
    hadRouteBeforeFailure: false,
    events: [],
    nextEventId: 1,
  };
  const discovered = appendEvent(
    initial,
    "INFO",
    "SYSTEM",
    "Neighbor discovery initialized across the four modeled links",
  );
  const initialized = appendEvent(discovered, "INFO", "SYSTEM", "Simulation initialized");
  const route = findRoute(initialized);
  return appendEvent({ ...initialized, route }, "INFO", "SYSTEM", `Route selected: ${route.join(" → ")}`);
}

export function setRunning(simulation: MeshSimulation, running: boolean): MeshSimulation {
  if (simulation.running === running) return simulation;
  return appendEvent(
    { ...simulation, running },
    "INFO",
    "SYSTEM",
    running ? "Simulation started" : "Simulation paused",
  );
}

export function setNodeConnection(
  simulation: MeshSimulation,
  nodeId: Exclude<NodeId, "GS">,
  connected: boolean,
): MeshSimulation {
  const node = simulation.nodes[nodeId];
  if (node.connected === connected) return simulation;
  return appendEvent(
    {
      ...simulation,
      nodes: {
        ...simulation.nodes,
        [nodeId]: {
          ...node,
          connected,
          ...(connected ? { detected: true, lastHeartbeat: simulation.elapsedSeconds } : {}),
        },
      },
      recoveryStartedAt: simulation.recoveryStartedAt ?? simulation.elapsedSeconds,
    },
    connected ? "INFO" : "WARNING",
    nodeId,
    connected ? `${nodeId} reconnected; heartbeat received` : `${nodeId} stopped responding; heartbeat timeout pending`,
  );
}

export function setPacketLoss(simulation: MeshSimulation, percent: number): MeshSimulation {
  return { ...simulation, packetLossPercent: clampInteger(percent, 0, 100) };
}

export function setPacketRate(simulation: MeshSimulation, packetsPerSecond: number): MeshSimulation {
  return { ...simulation, packetsPerSecond: clampInteger(packetsPerSecond, 1, 10) };
}

export function setLinkQuality(
  simulation: MeshSimulation,
  percent: number,
  link?: readonly [NodeId, NodeId],
): MeshSimulation {
  const quality = clampInteger(percent, 0, 100);
  const links = link
    ? { ...simulation.links, [linkKey(link[0], link[1])]: quality }
    : Object.fromEntries(Object.keys(simulation.links).map((key) => [key, quality]));
  return { ...simulation, links };
}

export function advanceSimulation(simulation: MeshSimulation, seconds = 1): MeshSimulation {
  let next = simulation;
  for (let second = 0; second < Math.max(0, Math.floor(seconds)); second += 1) {
    next = { ...next, elapsedSeconds: next.elapsedSeconds + 1 };
    const nodes = { ...next.nodes };
    const timedOutNodes: NodeId[] = [];
    for (const nodeId of ["D1", "D2", "D3", "GS"] as NodeId[]) {
      const node = nodes[nodeId];
      if (node.connected) {
        nodes[nodeId] = { ...node, detected: true, lastHeartbeat: next.elapsedSeconds };
      } else if (node.detected && next.elapsedSeconds - node.lastHeartbeat >= HEARTBEAT_TIMEOUT_SECONDS) {
        nodes[nodeId] = { ...node, detected: false };
        timedOutNodes.push(nodeId);
      }
    }
    next = { ...next, nodes };

    if (timedOutNodes.length) {
      const hadRouteBeforeFailure = next.route.length > 0;
      next = {
        ...next,
        route: [],
        pendingRoute: [],
        networkStatus: "Failure detected",
        recoveryStartedAt: next.recoveryStartedAt ?? next.elapsedSeconds,
        hadRouteBeforeFailure,
      };
      for (const nodeId of timedOutNodes) {
        next = appendEvent(next, "FAILURE", nodeId, `${nodeId} heartbeat timeout after ${HEARTBEAT_TIMEOUT_SECONDS}s`);
        next = appendEvent(next, "WARNING", "SYSTEM", `Communication links through ${nodeId} invalidated`);
      }
      continue;
    }

    if (next.networkStatus === "Failure detected") {
      const pendingRoute = findRoute(next);
      next = {
        ...next,
        pendingRoute,
        networkStatus: "Discovering alternative route",
      };
      next = appendEvent(
        next,
        "INFO",
        "SYSTEM",
        pendingRoute.length
          ? `Neighbor discovery found ${pendingRoute.join(" → ")}`
          : "Neighbor discovery found no viable route to the ground station",
      );
      continue;
    }

    if (next.networkStatus === "Discovering alternative route") {
      next = { ...next, networkStatus: "Establishing connection" };
      next = appendEvent(
        next,
        "INFO",
        "SYSTEM",
        next.pendingRoute.length
          ? `Establishing alternate link along ${next.pendingRoute.join(" → ")}`
          : "No available route can be established",
      );
      continue;
    }

    if (next.networkStatus === "Establishing connection") {
      const route = findRoute(next);
      if (!route.length) {
        next = {
          ...next,
          route: [],
          pendingRoute: [],
          networkStatus: "Network partitioned",
          recoveryStartedAt: null,
        };
        next = appendEvent(next, "FAILURE", "SYSTEM", "Network partitioned — no available route from D3 to GS");
      } else {
        const recoveryTimeSeconds =
          next.recoveryStartedAt === null ? null : next.elapsedSeconds - next.recoveryStartedAt;
        next = {
          ...next,
          route,
          pendingRoute: [],
          networkStatus: "Communication recovered",
          recoveryTimeSeconds: recoveryTimeSeconds ?? next.recoveryTimeSeconds,
          recoveryStartedAt: null,
          handoffCount: next.handoffCount + (next.hadRouteBeforeFailure ? 1 : 0),
          hadRouteBeforeFailure: false,
        };
        next = appendEvent(
          next,
          "RECOVERY",
          "SYSTEM",
          `Communication recovered via ${route.join(" → ")}${recoveryTimeSeconds === null ? "" : ` in ${recoveryTimeSeconds}s`}`,
        );
      }
      continue;
    }

    if (next.networkStatus === "Communication recovered") {
      next = { ...next, networkStatus: "Connected" };
    }

    if (next.networkStatus === "Network partitioned") {
      const route = findRoute(next);
      if (!route.length) continue;
      next = {
        ...next,
        pendingRoute: route,
        networkStatus: "Discovering alternative route",
        recoveryStartedAt: next.elapsedSeconds,
        hadRouteBeforeFailure: false,
      };
      next = appendEvent(next, "INFO", "SYSTEM", `Network restoration discovered ${route.join(" → ")}`);
      continue;
    }

    const pendingHeartbeat = Object.values(next.nodes).some((node) => !node.connected && node.detected);
    const route = pendingHeartbeat ? next.route : findRoute(next);
    if (route.join(">") !== next.route.join(">")) {
      next = reconcileRoute(next.route, next);
      if (next.networkStatus === "Network partitioned") continue;
    }
    if (!pendingHeartbeat && next.networkStatus === "Connected" && next.recoveryStartedAt !== null) {
      next = { ...next, recoveryStartedAt: null };
    }
    if (!route.length || route.some((node) => !next.nodes[node].connected || !next.nodes[node].detected)) continue;

    for (let packet = 0; packet < next.packetsPerSecond; packet += 1) {
      const sent = next.sent + 1;
      const quality = Math.min(
        ...route.slice(0, -1).map((node, index) => next.links[linkKey(node, route[index + 1]!)] ?? 0),
      );
      const lossPercent = Math.min(100, next.packetLossPercent + (100 - quality) * 0.25);
      const lost = (sent * 37) % 100 < lossPercent;
      const latencyMs = route.length * 12 + (100 - quality) * 0.4;
      next = {
        ...next,
        sent,
        delivered: next.delivered + (lost ? 0 : 1),
        dropped: next.dropped + (lost ? 1 : 0),
        latencyTotalMs: next.latencyTotalMs + (lost ? 0 : latencyMs),
      };
      if (!lost) {
        for (let hop = 1; hop < route.length - 1; hop += 1) {
          const relay = route[hop]!;
          next = appendEvent(next, "PACKET", relay, `${relay} forwarded packet ${sent} to ${route[hop + 1]}`);
        }
      }
      next = appendEvent(
        next,
        lost ? "WARNING" : "PACKET",
        lost ? "D3" : "GS",
        lost
          ? `Packet ${sent} dropped on simulated route ${route.join(" → ")}`
          : `Packet ${sent} delivered via ${route.join(" → ")} (${latencyMs.toFixed(1)} ms modeled latency)`,
      );
    }
  }
  return next;
}

export function exportSimulationCsv(simulation: MeshSimulation): string {
  const escape = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;
  const rows: (string | number)[][] = [
    ["Simulated telemetry — generated in browser; not physical flight data"],
    ["Elapsed seconds", simulation.elapsedSeconds],
    ["Current route", simulation.route.length ? simulation.route.join(" -> ") : "No available route"],
    ["Network status", simulation.networkStatus],
    ["Handoff count", simulation.handoffCount],
    ["Last recovery time seconds", simulation.recoveryTimeSeconds ?? "N/A"],
    ["Packets sent", simulation.sent],
    ["Packets delivered", simulation.delivered],
    ["Packets dropped", simulation.dropped],
    ["Delivery ratio percent", simulation.sent ? ((simulation.delivered / simulation.sent) * 100).toFixed(2) : "N/A"],
    [
      "Mean modeled latency ms",
      simulation.delivered ? (simulation.latencyTotalMs / simulation.delivered).toFixed(2) : "N/A",
    ],
    [],
    ["Elapsed seconds", "Kind", "Node", "Event"],
    ...[...simulation.events].reverse().map((event) => [event.elapsedSeconds, event.kind, event.node, event.message]),
  ];
  return rows.map((row) => row.map(escape).join(",")).join("\n");
}

function clampInteger(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}
