# ANDY 8: RED — Distributed Mesh Telemetry & Node Hand-off

A self-healing LoRa mesh network for drones. Three PX4 quadcopters relay each other's flight telemetry to a ground
station, hop by hop, and find a new route on their own when a relay drops out. The same mesh carries LAND, START and
KILL commands back out to the drones, so missions are launched and stopped with no RC transmitter.

CS 4850 Senior Project · Kennesaw State University · Fall 2026

**[Website](https://carlosg100.github.io/Mesh-Telemetry/)** ·
**[Final presentation video](https://www.youtube.com/watch?v=gzxkJG0dh1k)** ·
**[Final report (PDF)](public/documents/ANDY8-RED-MeshTelemetry-FinalReport.pdf)** ·
**[Slides (PDF)](public/documents/ANDY8-RED-MeshTelemetry-FinalPresentation.pdf)**

![System overview: three drones relaying telemetry over a LoRa mesh to the ground station](docs/images/system-overview.png)

## What it does

- **Mesh networking:** every node broadcasts a HELLO every 2 s, tracks its neighbors, and routes toward the ground
  station by fewest hops, then strongest signal. A neighbor silent for 5 s is dropped and traffic reroutes around it.
- **Live telemetry:** each drone's mesh node reads PX4 over MAVLink and sends position, altitude, battery, speed,
  heading, GPS fix, flight mode and armed state in a 45-byte packet every 2 s.
- **Ground commands:** the ground station sends LAND, START (fly the uploaded mission) and KILL (force disarm) to one
  drone or all of them, and PX4's answer comes back through the mesh.
- **Simulation first:** the same C++ firmware classes run in a PC simulator against three PX4 SIH drones, so routing
  and commands were tested before any flight.
- **Dashboard:** a browser ground-station view of positions, links, routes, telemetry and events, for both the
  simulation and the real drones.

## Results

| | |
|---|---|
| Drones built | 3 PX4 quadcopters (MicoAir743v2-AIO-45A + XIAO ESP32-S3 / SX1262 mesh node) |
| Autonomous flight | Drones 2 and 3 flew mesh-launched missions, together, on Nov 30, 2026 |
| Multi-hop on real radios | Drone 3's telemetry and commands relayed through Drone 2 to the ground station |
| Ground commands | LAND, START and KILL verified on hardware |
| Self-healing reroute | Drone 2 failure rerouted through Drone 1 in simulation, in about 4 s |
| Automated tests | 4 / 4 suites passing (protocol, simulated radio, routing, commands) |

Drone 1 is grounded by a faulty motor channel, so the three-drone flight and the in-flight relay-failure
demonstration are the next steps.

## Repository layout

```
mesh-firmware/          ESP32-S3 + SX1262 mesh firmware, PC simulator, dashboard, tests, hardware docs
  firmware/mesh-node/   One Arduino sketch for all four nodes
  simulation/           Mesh simulator driving three PX4 SIH drones
  dashboard/            Ground-station dashboard (simulation or live hardware)
  scripts/              Simulation setup, PX4 SIH launcher, live ground-station bridge
  tests/                CTest suites
  docs/                 Simulation guide, hardware validation, custom PX4 firmware
src/, public/           Project website (React + TypeScript + Vite), published to GitHub Pages
docs/                   Website notes and README diagrams
archive/early-sitl/     Early PX4 SITL / Gazebo experiments, kept for reference
```

## Getting started

**Simulation (no hardware):** see [mesh-firmware/README.md](mesh-firmware/README.md). In WSL2 Ubuntu:

```sh
git clone https://github.com/CarlosG100/Mesh-Telemetry.git
cd Mesh-Telemetry/mesh-firmware
./scripts/setup-simulation.sh
```

**Hardware build:** parts, wiring and flashing are in
[mesh-firmware/docs/hardware-validation.md](mesh-firmware/docs/hardware-validation.md) and
[mesh-firmware/docs/px4-firmware.md](mesh-firmware/docs/px4-firmware.md). The custom PX4 v1.17 firmware (QMC5883P
compass driver) is on the
[firmware release](https://github.com/Drones-dev/ANDY-8-mesh-firmware/releases/tag/px4-micoair-v1.17.0-qmc5883p).

![Wiring for one drone](docs/images/drone-wiring.png)

**Website:**

```sh
pnpm install
pnpm dev
```

More in [docs/website.md](docs/website.md).

## How a command travels

![START command path from the ground station to PX4 and back](docs/images/start-command-sequence.png)

## Tech stack

PX4 v1.17 · MAVLink · ESP32-S3 (Arduino, C++) · SX1262 LoRa (RadioLib) · CMake/CTest · PX4 SIH · Python ·
React · TypeScript · Vite · GitHub Actions/Pages

## Team

Carlos Guerrero · Mekai Matia · Maryam Baban · Harom Andargachew · Imani Gad

Kennesaw State University, CS 4850 Senior Project, Section 01, Professor Perry.

## License

MIT — see [LICENSE](LICENSE).
