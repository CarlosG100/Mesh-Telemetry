#!/usr/bin/env python3
"""
ANDY 8: RED - Ground Station hardware bridge

Reads the Ground Station node (G0) over USB serial, prints its output, sends
lines typed in this terminal (LAND / START / KILL) to G0, and writes
dashboard/status.json in the same format as the PC simulator so
dashboard/index.html shows the real drones.

Usage:
  python3 scripts/g0_bridge.py /dev/cu.usbmodem14101
  python3 scripts/g0_bridge.py COM7 --gs-lat 33.81 --gs-lon -84.73

Requires pyserial (pip3 install pyserial). Close the Arduino Serial Monitor
first: only one program can open the port.
"""

import argparse
import glob
import json
import math
import os
import re
import sys
import threading
import time
from collections import deque

try:
    import serial
except ImportError:
    sys.exit("pyserial is missing: pip3 install pyserial")

DRONE_IDS = (1, 2, 3)
STALE_S = 6.0          # A drone or link is shown as down after this long.
WRITE_INTERVAL_S = 0.5
MAX_EVENTS = 12
NO_ROUTE = 255

# Arduino Serial Monitor adds "HH:MM:SS.mmm -> "; raw serial does not.
PREFIX = re.compile(r"^\d\d:\d\d:\d\d\.\d+ -> ")
VIA = re.compile(r"^\[GROUND\] Received via Node (\d+)")
FIELD = re.compile(r"^(Drone ID|Latitude|Longitude|Altitude|Battery|Speed|"
                   r"Heading|GPS fix|Mode|Armed|Health|Sequence): (.*)$")
HELLO_FROM = re.compile(r"^\[Node 0\] HELLO from Node (\d+) RSSI (-?[\d.]+)")
TABLE_ROW = re.compile(r"^(\d+) \| (\w+) \| (-?[\d.]+) \| (-?[\d.]+) \| "
                       r"(ACTIVE|LOST) \| (\d+)$")
EVENT = re.compile(r"^\[(GROUND|MESH)\] (?!Received via|TELEMETRY RECEIVED)")


def number(text):
    match = re.match(r"-?[\d.]+", text)
    return float(match.group(0)) if match else None


def meters_between(lat1, lon1, lat2, lon2):
    north = (lat2 - lat1) * 111320.0
    east = (lon2 - lon1) * 111320.0 * math.cos(math.radians(lat1))
    return math.hypot(north, east)


class GroundState:
    def __init__(self, gs_lat, gs_lon):
        self.lock = threading.Lock()
        self.start = time.time()
        self.gs = (gs_lat, gs_lon) if gs_lat is not None else None
        self.drones = {}        # id -> latest telemetry fields
        self.direct = {}        # id -> time a HELLO was last heard by G0
        self.relayed = {}       # (drone, relay) -> time last relayed
        self.events = deque(maxlen=MAX_EVENTS)
        self.block = None       # Telemetry block being read
        self.block_via = None

    def event(self, text):
        stamp = time.time() - self.start
        self.events.append(f"{stamp:6.1f} s  {text}")

    def line(self, text):
        text = PREFIX.sub("", text).strip()
        if not text:
            return
        with self.lock:
            now = time.time()
            m = VIA.match(text)
            if m:
                self.block_via = int(m.group(1))
                self.block = {}
                return
            m = FIELD.match(text)
            if m and self.block is not None:
                self.block[m.group(1)] = m.group(2).strip()
                if m.group(1) == "Sequence":
                    self.finish_block(now)
                return
            m = HELLO_FROM.match(text)
            if m:
                self.direct[int(m.group(1))] = now
                return
            m = TABLE_ROW.match(text)
            if m and m.group(5) == "ACTIVE":
                self.direct.setdefault(int(m.group(1)), now)
                return
            if EVENT.match(text) and "HELLO" not in text:
                self.event(text)

    def finish_block(self, now):
        block, via = self.block, self.block_via
        self.block = None
        try:
            drone = int(block.get("Drone ID", ""))
        except ValueError:
            return
        if drone not in DRONE_IDS:
            return
        d = self.drones.setdefault(drone, {"count": 0, "battery_pct": 255,
                                           "battery_v": 0.0, "alt_m": 0.0})
        lat, lon = number(block.get("Latitude", "")), number(block.get("Longitude", ""))
        if lat is not None and lon is not None:
            d["lat"], d["lon"] = lat, lon
            if self.gs is None:
                self.gs = (lat, lon)
                self.event(f"Ground Station placed at Drone {drone}'s first fix")
        alt = number(block.get("Altitude", ""))
        if alt is not None:
            d["alt_m"] = alt
        battery = block.get("Battery", "")
        pct = re.search(r"(\d+)%", battery)
        volts = re.search(r"([\d.]+) V", battery)
        if pct:
            d["battery_pct"] = int(pct.group(1))
        if volts:
            d["battery_v"] = float(volts.group(1))
        speed = number(block.get("Speed", ""))
        if speed is not None:
            d["speed_ms"] = speed
        for key, name in (("Mode", "mode"), ("GPS fix", "gps"), ("Health", "health")):
            value = block.get(key, "")
            if value and not value.startswith("N/A"):
                d[name] = value
        armed = block.get("Armed", "")
        if armed in ("YES", "NO"):
            was = d.get("armed")
            d["armed"] = armed == "YES"
            if was is not None and was != d["armed"]:
                self.event(f"Drone {drone} {'ARMED' if d['armed'] else 'disarmed'}")
        if d.get("via") is not None and d["via"] != via:
            self.event(f"Drone {drone} now reaching ground via "
                       f"{'direct link' if via == drone else f'Drone {via}'}")
        d["via"] = via
        d["count"] += 1
        d["rx"] = now
        if via != drone:
            self.relayed[(drone, via)] = now

    def status(self):
        with self.lock:
            now = time.time()
            fresh = lambda t: t is not None and now - t <= STALE_S
            nodes = [{"id": 0, "radio_on": True, "hops": 0, "via": 0,
                      "has_pos": self.gs is not None,
                      "lat": self.gs[0] if self.gs else 0.0,
                      "lon": self.gs[1] if self.gs else 0.0}]
            positions = {0: self.gs}
            for drone in DRONE_IDS:
                d = self.drones.get(drone, {})
                alive = fresh(d.get("rx")) or fresh(self.direct.get(drone))
                route_ok = fresh(d.get("rx"))
                via = d.get("via", drone)
                has_pos = "lat" in d
                positions[drone] = (d["lat"], d["lon"]) if has_pos else None
                nodes.append({
                    "id": drone, "radio_on": bool(alive),
                    "hops": (1 if via == drone else 2) if route_ok else NO_ROUTE,
                    "via": 0 if via == drone else via,
                    "has_pos": has_pos,
                    "lat": d.get("lat", 0.0), "lon": d.get("lon", 0.0)})

            links = []
            ids = (0,) + DRONE_IDS
            for i, a in enumerate(ids):
                for b in ids[i + 1:]:
                    if a == 0:
                        up = fresh(self.direct.get(b))
                    else:
                        up = fresh(self.relayed.get((a, b))) or fresh(self.relayed.get((b, a)))
                    pa, pb = positions.get(a), positions.get(b)
                    dist = round(meters_between(*pa, *pb)) if pa and pb else -1
                    links.append({"a": a, "b": b, "up": bool(up), "distance_m": dist})

            telemetry = []
            for drone in DRONE_IDS:
                d = self.drones.get(drone)
                if not d or "lat" not in d:
                    continue
                telemetry.append({
                    "drone": drone, "lat": d["lat"], "lon": d["lon"],
                    "alt_m": d["alt_m"], "battery_pct": d["battery_pct"],
                    "battery_v": d["battery_v"], "via": d["via"],
                    "count": d["count"], "age_s": round(now - d["rx"], 1),
                    "mode": d.get("mode", "?"), "armed": d.get("armed", False),
                    "speed_ms": d.get("speed_ms", 0.0), "gps": d.get("gps", "?")})

            return {"time_s": round(now - self.start, 1), "topology": "hardware",
                    "range_m": 10, "nodes": nodes, "links": links,
                    "telemetry": telemetry, "events": list(self.events)}


def write_status(state, path, stop):
    tmp = path + ".tmp"
    while not stop.is_set():
        with open(tmp, "w") as f:
            json.dump(state.status(), f, indent=1)
        os.replace(tmp, path)
        stop.wait(WRITE_INTERVAL_S)


class Link:
    """G0's serial port. Reopens it after a USB disconnect; on macOS the port
    name can change on replug, so any /dev/cu.usbmodem* port is tried too."""

    def __init__(self, name, baud):
        self.name, self.baud, self.port = name, baud, None

    def candidates(self):
        names = [self.name]
        if self.name.startswith("/dev/cu.usbmodem"):
            names += sorted(n for n in glob.glob("/dev/cu.usbmodem*") if n != self.name)
        return names

    def open(self, stop):
        warned = False
        while not stop.is_set():
            for name in self.candidates():
                try:
                    self.port = serial.Serial(name, self.baud, timeout=0.5)
                    if name != self.name or warned:
                        print(f"*** Connected to G0 on {name}", flush=True)
                    self.name = name
                    return True
                except (serial.SerialException, OSError):
                    pass
            if not warned:
                print("*** G0 not connected. Check the USB cable; retrying...", flush=True)
                warned = True
            stop.wait(1.0)
        return False

    def readline(self):
        return self.port.readline()

    def write(self, data):
        try:
            if self.port is not None:
                self.port.write(data)
        except (serial.SerialException, OSError):
            print("*** Not sent: G0 is disconnected", flush=True)

    def close(self):
        try:
            if self.port is not None:
                self.port.close()
        except (serial.SerialException, OSError):
            pass
        self.port = None


def read_keyboard(link, stop):
    for typed in sys.stdin:
        typed = typed.strip()
        if typed:
            link.write((typed + "\n").encode())
    stop.set()


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    parser = argparse.ArgumentParser(description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("port", help="G0 serial port, e.g. /dev/cu.usbmodem14101 or COM7")
    parser.add_argument("--baud", type=int, default=115200)
    parser.add_argument("--status", default=os.path.join(here, "..", "dashboard", "status.json"))
    parser.add_argument("--log", help="also save every G0 line to this file")
    parser.add_argument("--gs-lat", type=float)
    parser.add_argument("--gs-lon", type=float)
    args = parser.parse_args()

    state = GroundState(args.gs_lat, args.gs_lon)
    stop = threading.Event()
    link = Link(args.port, args.baud)
    if not link.open(stop):
        return
    log = open(args.log, "a") if args.log else None
    threading.Thread(target=write_status, args=(state, args.status, stop), daemon=True).start()
    threading.Thread(target=read_keyboard, args=(link, stop), daemon=True).start()
    print(f"Bridge running on {link.name}. Type LAND/START/KILL <id|ALL> and Enter. "
          f"Ctrl+C to stop.\nDashboard file: {os.path.abspath(args.status)}")
    try:
        while not stop.is_set():
            try:
                raw = link.readline()
            except (serial.SerialException, OSError):
                print("*** Lost G0 (USB disconnected). Reconnecting...", flush=True)
                state.event("Ground Station USB disconnected")
                link.close()
                if not link.open(stop):
                    break
                state.event("Ground Station USB reconnected")
                continue
            if not raw:
                continue
            text = raw.decode(errors="replace").rstrip()
            print(text, flush=True)
            if log:
                log.write(f"{time.strftime('%H:%M:%S')} {text}\n")
                log.flush()
            state.line(text)
    except KeyboardInterrupt:
        pass
    finally:
        stop.set()
        link.close()
        if log:
            log.close()


if __name__ == "__main__":
    main()
