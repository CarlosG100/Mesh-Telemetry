# Distributed Mesh Telemetry & Node Handoff

Kennesaw State University · Computer Science Senior Capstone · C-Day 2026 · Team RED

This project explores resilient telemetry routing across three aircraft nodes and a ground station. Its documented
hardware/software stack includes PX4 on a MicroAir743v2 flight controller, MAVLink telemetry, ESP32-S3 mesh nodes,
SX1262 LoRa radios, and a ground-station receiver.

The website's interactive network is a deterministic browser-side teaching model. It is not connected to physical
aircraft and does not issue flight or radio commands. Full physical three-drone validation remains incomplete in the
available project evidence. The prototype material's approximately four-second reroute statement and five-second
heartbeat timeout describe different timing definitions and are not represented as one measured value here.

## Website

- GitHub Pages: <https://drones-dev.github.io/ANDY-8/>
- Repository: <https://github.com/Drones-dev/ANDY-8>
- Organization: <https://github.com/Drones-dev>
- Official C-Day research poster: <https://cmt3.research.microsoft.com/api/CDAY2026/Files/435>

The site preserves the repository and deployment URL. It uses React, TypeScript, Vite, React Router's `HashRouter`,
React Three Fiber, Three.js, Drei, and Framer Motion. The primary routes cover the home page, project overview,
architecture, procedural 3D demo, conceptual hardware explorer, simulated telemetry, development, testing, team,
documentation, and C-Day presentation mode.

## Simulation semantics

The telemetry console runs a deterministic browser simulation. Entering the console starts it; leaving pauses it.
While the D3 source is online, two packets are generated per simulated second. Each packet is either delivered or
dropped, and generated, transmitted, delivered, dropped, loss, and modeled latency metrics come from those packet
events. When D3 is offline, no source packets are generated. Packets are not buffered, so the pending count remains
zero.

An injected node failure is detected after the modeled five-second heartbeat timeout. The simulator then exposes
neighbor discovery and link establishment as separate states, recalculates a viable path through the available graph,
and measures total recovery through the first successful delivery. With default settings and no packet loss, D2's
failure follows D3 → D1 → GS, with five seconds for timeout, one second for discovery, two seconds for establishment,
and first delivery on the establishment tick. These are deterministic interface timings, not measured radio or
aircraft performance.

Urban and mountainous scenes use fixed illustrative obstacle boxes and link-quality penalties. A link remains
available only when its modeled quality meets the simulator threshold. This geometric approximation is not a
propagation model and does not predict real-world RF performance.

## Local development

```bash
pnpm install
pnpm dev
```

Quality checks:

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm format:check
pnpm build
```

The GitHub Pages workflow builds with the `/ANDY-8/` base path. The browser simulator generates its own packet events,
metrics, and CSV export; these values must not be described as physical test results.

## License

MIT — see [LICENSE](LICENSE).


## Repository layout

- `/` - project website (React + Vite), published to GitHub Pages.
- `mesh-firmware/` - ESP32-S3 + SX1262 mesh firmware, PC simulation with PX4 SIH, ground-station dashboard, and tests. Imported from ANDY-8-mesh-firmware with its full history. See `mesh-firmware/README.md`.
