export type NodeId = "D1" | "D2" | "D3" | "GS";
export type EnvironmentId = "open-field" | "urban" | "mountainous";
export function isEnvironmentId(value: string): value is EnvironmentId {
  return value === "open-field" || value === "urban" || value === "mountainous";
}
export type EventKind = "INFO" | "WARNING" | "FAILURE" | "RECOVERY" | "PACKET";
export type NetworkStatus =
  | "Connected"
  | "Heartbeat timeout pending"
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
  environment: EnvironmentId;
  obstaclesEnabled: boolean;
  packetLossPercent: number;
  packetsPerSecond: number;
  generated: number;
  transmitted: number;
  delivered: number;
  dropped: number;
  pendingPackets: number;
  latencyTotalMs: number;
  route: NodeId[];
  pendingRoute: NodeId[];
  handoffCount: number;
  recoveryTimeSeconds: number | null;
  recoveryStartedAt: number | null;
  failureDetectionSeconds: number | null;
  routeDiscoverySeconds: number | null;
  routeEstablishmentSeconds: number | null;
  firstPacketDeliverySeconds: number | null;
  failureDetectedAt: number | null;
  routeDiscoveredAt: number | null;
  routeEstablishedAt: number | null;
  firstPacketDeliveredAt: number | null;
  hadRouteBeforeFailure: boolean;
  events: SimulationEvent[];
  nextEventId: number;
};

export const HEARTBEAT_TIMEOUT_SECONDS = 5;
export const LINK_THRESHOLD = 15;
const linkKey = (from: NodeId, to: NodeId) => [from, to].sort().join("-");
const nodePositions: Record<NodeId, [number, number, number]> = {
  D3: [-2, 1.1, 0.65],
  D2: [-0.6, 2.2, -0.9],
  D1: [0.8, 1.25, -1.1],
  GS: [2.3, 0.6, 0.1],
};

type ObstacleBounds = { min: [number, number, number]; max: [number, number, number]; attenuation: number };
const environmentObstacles: Record<Exclude<EnvironmentId, "open-field">, ObstacleBounds[]> = {
  urban: [
    // Obstructions attenuate the link, but do not create an artificial hard cut.
    // The alternate D3 → D1 path must remain usable so the mesh can recover.
    { min: [-0.025, 0, -0.825], max: [0.725, 3.2, -0.175], attenuation: 46 },
    { min: [1.35, 0, 0.85], max: [2.1, 2.8, 1.55], attenuation: 40 },
  ],
  mountainous: [
    { min: [-0.3, 0, -0.8], max: [0.5, 1.55, -0.2], attenuation: 44 },
    { min: [1.3, 0, 0.9], max: [2.05, 2.1, 1.5], attenuation: 36 },
  ],
};

function segmentIntersectsObstacle(from: NodeId, to: NodeId, obstacle: ObstacleBounds): boolean {
  const start = nodePositions[from];
  const end = nodePositions[to];
  let tMin = 0;
  let tMax = 1;
  for (let axis = 0; axis < 3; axis += 1) {
    const delta = end[axis]! - start[axis]!;
    if (Math.abs(delta) < 1e-8) {
      if (start[axis]! < obstacle.min[axis]! || start[axis]! > obstacle.max[axis]!) return false;
      continue;
    }
    let near = (obstacle.min[axis]! - start[axis]!) / delta;
    let far = (obstacle.max[axis]! - start[axis]!) / delta;
    if (near > far) [near, far] = [far, near];
    tMin = Math.max(tMin, near);
    tMax = Math.min(tMax, far);
    if (tMin > tMax) return false;
  }
  return tMax >= 0 && tMin <= 1;
}

/** Illustrative line-of-sight attenuation; these values are not measured radio propagation data. */
export function getEnvironmentAdjustedQuality(
  environment: EnvironmentId,
  obstaclesEnabled: boolean,
  from: NodeId,
  to: NodeId,
  baseline: number,
): number {
  const start = nodePositions[from];
  const end = nodePositions[to];
  const distance = Math.hypot(end[0] - start[0], end[1] - start[1], end[2] - start[2]);
  const distanceLoss = Math.max(0, Math.round((distance - 2) * 2));
  const obstacles = obstaclesEnabled ? (environment === "open-field" ? [] : environmentObstacles[environment]) : [];
  const obstructionLoss = obstacles.reduce(
    (loss, obstacle) => loss + (segmentIntersectsObstacle(from, to, obstacle) ? obstacle.attenuation : 0),
    0,
  );
  return Math.max(0, Math.min(100, baseline - distanceLoss - obstructionLoss));
}

export function getLinkQuality(simulation: MeshSimulation, from: NodeId, to: NodeId): number {
  return getEnvironmentAdjustedQuality(
    simulation.environment,
    simulation.obstaclesEnabled,
    from,
    to,
    simulation.links[linkKey(from, to)] ?? 0,
  );
}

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
        const quality = getLinkQuality(simulation, current, neighbor);
        return isAvailable(neighbor) && !path.includes(neighbor) && quality >= LINK_THRESHOLD;
      })
      .sort((a, b) => getLinkQuality(simulation, current, b) - getLinkQuality(simulation, current, a));
    for (const neighbor of neighbors) {
      const quality = getLinkQuality(simulation, current, neighbor);
      visit([...path, neighbor], Math.min(bottleneck, quality), totalQuality + quality);
    }
  };
  visit(["D3"], 100, 0);
  return best;
}

export function getAvailableLinks(simulation: MeshSimulation) {
  return Object.keys(simulation.links)
    .map((key) => {
      const [from, to] = key.split("-") as [NodeId, NodeId];
      return { from, to, quality: getLinkQuality(simulation, from, to) };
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
    environment: "open-field",
    obstaclesEnabled: true,
    links: {
      [linkKey("D3", "D2")]: 88,
      [linkKey("D2", "D1")]: 88,
      [linkKey("D3", "D1")]: 70,
      [linkKey("D1", "GS")]: 92,
    },
    packetLossPercent: 0,
    packetsPerSecond: 2,
    generated: 0,
    transmitted: 0,
    delivered: 0,
    dropped: 0,
    pendingPackets: 0,
    latencyTotalMs: 0,
    route: [],
    pendingRoute: [],
    handoffCount: 0,
    recoveryTimeSeconds: null,
    recoveryStartedAt: null,
    failureDetectionSeconds: null,
    routeDiscoverySeconds: null,
    routeEstablishmentSeconds: null,
    firstPacketDeliverySeconds: null,
    failureDetectedAt: null,
    routeDiscoveredAt: null,
    routeEstablishedAt: null,
    firstPacketDeliveredAt: null,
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
  const affectsRoute = simulation.route.includes(nodeId);
  const recovering =
    !connected && affectsRoute && ["Connected", "Communication recovered"].includes(simulation.networkStatus);
  const pendingFailures = Object.values(simulation.nodes).some(
    (candidate) => candidate.id !== nodeId && !candidate.connected && candidate.detected,
  );
  const cancelsPendingDetection =
    connected && simulation.networkStatus === "Heartbeat timeout pending" && !pendingFailures;
  const started = !connected && !simulation.running;
  const next = {
    ...simulation,
    running: simulation.running || !connected,
    networkStatus: cancelsPendingDetection
      ? ("Connected" as const)
      : connected
        ? simulation.networkStatus
        : recovering
          ? ("Heartbeat timeout pending" as const)
          : simulation.networkStatus,
    nodes: {
      ...simulation.nodes,
      [nodeId]: {
        ...node,
        connected,
        ...(connected ? { detected: true, lastHeartbeat: simulation.elapsedSeconds } : {}),
      },
    },
    recoveryStartedAt: recovering
      ? simulation.elapsedSeconds
      : cancelsPendingDetection
        ? null
        : simulation.recoveryStartedAt,
    failureDetectionSeconds: recovering ? null : simulation.failureDetectionSeconds,
    routeDiscoverySeconds: recovering ? null : simulation.routeDiscoverySeconds,
    routeEstablishmentSeconds: recovering ? null : simulation.routeEstablishmentSeconds,
    firstPacketDeliverySeconds: recovering ? null : simulation.firstPacketDeliverySeconds,
    failureDetectedAt: recovering ? null : simulation.failureDetectedAt,
    routeDiscoveredAt: recovering ? null : simulation.routeDiscoveredAt,
    routeEstablishedAt: recovering ? null : simulation.routeEstablishedAt,
    firstPacketDeliveredAt: recovering ? null : simulation.firstPacketDeliveredAt,
    hadRouteBeforeFailure: recovering ? true : cancelsPendingDetection ? false : simulation.hadRouteBeforeFailure,
  };
  let updated = appendEvent(
    next,
    connected ? "INFO" : "WARNING",
    nodeId,
    connected ? `${nodeId} reconnected; heartbeat received` : `${nodeId} stopped responding; heartbeat timeout pending`,
  );
  if (started) {
    updated = appendEvent(updated, "INFO", "SYSTEM", "Simulation resumed automatically after node failure injection");
  }
  return updated;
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

export function setEnvironment(simulation: MeshSimulation, environment: EnvironmentId): MeshSimulation {
  if (simulation.environment === environment) return simulation;
  return appendEvent(
    { ...simulation, environment },
    "INFO",
    "SYSTEM",
    `Illustrative ${environment.replace("-", " ")} environment selected; geometric obstruction attenuation is active`,
  );
}

export function setObstaclesEnabled(simulation: MeshSimulation, enabled: boolean): MeshSimulation {
  if (simulation.obstaclesEnabled === enabled) return simulation;
  return appendEvent(
    { ...simulation, obstaclesEnabled: enabled },
    "INFO",
    "SYSTEM",
    `Environmental obstacle attenuation ${enabled ? "enabled" : "disabled"}`,
  );
}

function generatePackets(simulation: MeshSimulation): MeshSimulation {
  const source = simulation.nodes.D3;
  if (!source.connected || !source.detected) return simulation;

  let next = simulation;
  for (let index = 0; index < simulation.packetsPerSecond; index += 1) {
    const packetId = next.generated + 1;
    const route = next.route;
    const routeAvailable =
      route.length >= 2 &&
      route[0] === "D3" &&
      route[route.length - 1] === "GS" &&
      route.every((node) => next.nodes[node].connected && next.nodes[node].detected) &&
      route.slice(0, -1).every((node, hop) => {
        const quality = getLinkQuality(next, node, route[hop + 1]!);
        return quality !== undefined && quality >= LINK_THRESHOLD;
      });

    next = { ...next, generated: packetId };
    if (!routeAvailable) {
      next = { ...next, dropped: next.dropped + 1 };
      next = appendEvent(
        next,
        "WARNING",
        "D3",
        `Packet ${packetId} dropped — no viable route while network is ${next.networkStatus.toLowerCase()}`,
      );
      continue;
    }

    const routeQuality = Math.min(
      ...route.slice(0, -1).map((node, hop) => getLinkQuality(next, node, route[hop + 1]!)),
    );
    const lossPercent = Math.min(100, next.packetLossPercent + (100 - routeQuality) * 0.25);
    const lost = (packetId * 37) % 100 < lossPercent;
    const latencyMs = route.length * 12 + (100 - routeQuality) * 0.4;
    next = { ...next, transmitted: next.transmitted + 1 };
    if (lost) {
      next = { ...next, dropped: next.dropped + 1 };
      next = appendEvent(next, "WARNING", "D3", `Packet ${packetId} dropped on simulated route ${route.join(" → ")}`);
      continue;
    }

    next = {
      ...next,
      delivered: next.delivered + 1,
      latencyTotalMs: next.latencyTotalMs + latencyMs,
    };
    for (let hop = 1; hop < route.length - 1; hop += 1) {
      const relay = route[hop]!;
      next = appendEvent(next, "PACKET", relay, `${relay} forwarded packet ${packetId} to ${route[hop + 1]}`);
    }
    next = appendEvent(
      next,
      "PACKET",
      "GS",
      `Packet ${packetId} delivered via ${route.join(" → ")} (${latencyMs.toFixed(1)} ms modeled latency)`,
    );
    if (next.recoveryStartedAt !== null && next.firstPacketDeliveredAt === null) {
      const firstPacketDeliverySeconds = next.elapsedSeconds - (next.routeEstablishedAt ?? next.elapsedSeconds);
      const recoveryTimeSeconds = next.elapsedSeconds - next.recoveryStartedAt;
      next = {
        ...next,
        firstPacketDeliveredAt: next.elapsedSeconds,
        firstPacketDeliverySeconds,
        recoveryTimeSeconds,
        recoveryStartedAt: null,
      };
      next = appendEvent(
        next,
        "RECOVERY",
        "SYSTEM",
        `First packet delivered on recovered route ${route.join(" → ")}; total recovery ${recoveryTimeSeconds}s`,
      );
    }
  }
  return next;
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
      const activeRouteAffected = timedOutNodes.some((nodeId) => next.route.includes(nodeId));
      next = {
        ...next,
        route: activeRouteAffected ? [] : next.route,
        pendingRoute: activeRouteAffected ? [] : next.pendingRoute,
        networkStatus: activeRouteAffected ? "Failure detected" : next.networkStatus,
        recoveryStartedAt: activeRouteAffected
          ? (next.recoveryStartedAt ?? next.elapsedSeconds)
          : next.recoveryStartedAt,
        failureDetectedAt: activeRouteAffected ? next.elapsedSeconds : next.failureDetectedAt,
        failureDetectionSeconds:
          activeRouteAffected && next.recoveryStartedAt !== null
            ? next.elapsedSeconds - next.recoveryStartedAt
            : next.failureDetectionSeconds,
        hadRouteBeforeFailure: activeRouteAffected ? hadRouteBeforeFailure : next.hadRouteBeforeFailure,
      };
      for (const nodeId of timedOutNodes) {
        next = appendEvent(next, "FAILURE", nodeId, `${nodeId} heartbeat timeout after ${HEARTBEAT_TIMEOUT_SECONDS}s`);
        next = appendEvent(next, "WARNING", "SYSTEM", `Communication links through ${nodeId} invalidated`);
      }
      next = generatePackets(next);
      continue;
    }

    if (next.networkStatus === "Failure detected") {
      const routeDiscoveredAt = next.elapsedSeconds;
      const pendingRoute = findRoute(next);
      next = {
        ...next,
        pendingRoute,
        networkStatus: "Discovering alternative route",
        routeDiscoveredAt,
        routeDiscoverySeconds: next.failureDetectedAt === null ? null : routeDiscoveredAt - next.failureDetectedAt,
      };
      next = appendEvent(
        next,
        "INFO",
        "SYSTEM",
        pendingRoute.length
          ? `Neighbor discovery found ${pendingRoute.join(" → ")}`
          : "Neighbor discovery found no viable route to the ground station",
      );
      next = generatePackets(next);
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
      next = generatePackets(next);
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
        };
        next = appendEvent(next, "FAILURE", "SYSTEM", "Network partitioned — no available route from D3 to GS");
      } else {
        const routeEstablishedAt = next.elapsedSeconds;
        next = {
          ...next,
          route,
          pendingRoute: [],
          networkStatus: "Communication recovered",
          routeEstablishedAt,
          routeEstablishmentSeconds:
            next.routeDiscoveredAt === null ? null : routeEstablishedAt - next.routeDiscoveredAt,
          handoffCount: next.handoffCount + (next.hadRouteBeforeFailure ? 1 : 0),
          hadRouteBeforeFailure: false,
        };
        next = appendEvent(next, "RECOVERY", "SYSTEM", `Alternate route established: ${route.join(" → ")}`);
      }
      next = generatePackets(next);
      continue;
    }

    if (next.networkStatus === "Communication recovered") {
      next = { ...next, networkStatus: "Connected" };
    }

    if (next.networkStatus === "Network partitioned") {
      const route = findRoute(next);
      if (!route.length) {
        next = generatePackets(next);
        continue;
      }
      next = {
        ...next,
        pendingRoute: route,
        networkStatus: "Discovering alternative route",
        recoveryStartedAt: next.recoveryStartedAt ?? next.elapsedSeconds,
        hadRouteBeforeFailure: false,
      };
      next = appendEvent(next, "INFO", "SYSTEM", `Network restoration discovered ${route.join(" → ")}`);
      next = generatePackets(next);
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
    next = generatePackets(next);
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
    ["Failure detection seconds", simulation.failureDetectionSeconds ?? "N/A"],
    ["Route discovery seconds", simulation.routeDiscoverySeconds ?? "N/A"],
    ["Route establishment seconds", simulation.routeEstablishmentSeconds ?? "N/A"],
    ["First packet after route seconds", simulation.firstPacketDeliverySeconds ?? "N/A"],
    ["Total recovery to first delivery seconds", simulation.recoveryTimeSeconds ?? "N/A"],
    ["Packets generated", simulation.generated],
    ["Packets transmitted", simulation.transmitted],
    ["Packets delivered", simulation.delivered],
    ["Packets dropped", simulation.dropped],
    ["Packets pending", simulation.pendingPackets],
    [
      "Delivery ratio percent",
      simulation.generated ? ((simulation.delivered / simulation.generated) * 100).toFixed(2) : "N/A",
    ],
    [
      "Packet loss ratio percent",
      simulation.generated ? ((simulation.dropped / simulation.generated) * 100).toFixed(2) : "N/A",
    ],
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
