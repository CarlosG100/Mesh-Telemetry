# Early PX4 SITL experiments

Kept for reference. These files come from the first weeks of the project, before the mesh firmware and its PX4 SIH
simulator (`mesh-firmware/`) replaced them. They are not used by the website or the firmware.

- `launch_three_drones.sh` starts three PX4 SITL drones in Gazebo.
- `control/fly_triangle.py` flies them with MAVSDK (`requirements.txt`).
- `nodes/node.cpp` is a UDP stand-in for a mesh node.
