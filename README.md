# REBUILT Fuel Sandbox

Run `python3 -m http.server 8770 --bind 127.0.0.1` from this folder and open http://127.0.0.1:8770. Running a local server lets the browser load the robot assets and physics engine. The game has no external runtime dependencies.

| Xbox-style controller | Keyboard | Action |
| --- | --- | --- |
| Left stick | WASD | Field-relative drive |
| Right stick | Q / E | Turn |
| LT | F | Intake fuel |
| Y | H | Open hopper |
| X | X | Stow hopper and intake |
| LB | C | Cycle 5000 between both, large and small intakes |
| RT | Space | Spin up and shoot |

The menu includes robot selection, an endless sandbox, a REBUILT practice layout, saved button and keyboard mappings, stick deadzone, and audio volume. Intake opens the selected mechanism and holds the open position until stowed.

Floor fuel and launched shots are dynamic rigid bodies. Once a roller accepts a ball, it follows the intake’s guide into an available hopper position. Each robot’s simulated capacity comes from the number of non-overlapping ball positions that fit inside its modeled hopper. Fuel already in the robot follows the chassis through turns and stowing. Staged fuel is position-guided and uses simplified interior geometry.

Shooter lanes have separate paths through the pickup, throat, and outlet. Fixed drum launchers follow the chassis, with a settle check for field shots. Turrets use a modeled blue hub AprilTag to aim at the opening. Fuel that scores returns through the four front slots.

The REBUILT practice layout includes perimeter walls, hubs, ramps, trenches and simplified towers, outposts and depots. The garage shows configured drive and fire rate targets. Modeled hopper capacities are estimates based on the usable space in the supplied assets.

References for the handling targets are [MoSim’s REBUILT trailer](https://www.youtube.com/watch?v=Nxmr45kVbKY), [MoSim’s drivetrain documentation](https://docs.mosimulator.com/modding/mechanisms/drivesetup/), and [the official changelog](https://github.com/MoSimulator/MoSimulator-Public/releases). The game, interface, and physics code were built separately.

Turreted robots hold a world direction while the chassis turns in the sandbox. In REBUILT practice each turret aims independently using the blue hub’s modeled AprilTag and the offset to the scoring opening. The turret waits until its outlet is aligned, then launches a simulated arc through the opening. Feeder outlets rotate with the turret pivots. Fixed drums and dumpers follow chassis heading.
