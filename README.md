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
