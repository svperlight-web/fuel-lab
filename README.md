# REBUILT Fuel Sandbox

Launch `Start Field Lab.command` on macOS, or run `python3 serve.py` from this folder and open http://localhost:8767. Running a local server lets the browser load the robot assets and physics engine. The game has no external runtime dependencies.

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

Floor fuel and loose fuel in the hopper are dynamic rigid bodies. The hopper has a physical floor and side walls, and guide rails deploy with the intake. Rollers and belts are approximated by a velocity guide while the fuel stays dynamic and collides with other fuel. Fuel bypasses the chassis hull while in the intake, and the feeder bypasses the simplified hopper shell. Precision depends on the source rig and its route. The REBUILT practice layout includes perimeter, hubs, ramps, trenches and simplified towers, outposts and depots. It omits full match rules and uses independent drivetrain and collision tuning.

The garage shows each launcher’s configured exit lanes, fire rate, capacity, and drive limit. Team 9072 published a combined 10 balls per second and a 45-ball hopper for Asura. The other rates and capacities are simulator estimates. CAD landmarks define feeder entry, throat, and exit. Fuel must physically reach those points in sequence before launching. A stalled ball drops back into the hopper or onto the floor.

References for the handling targets are [MoSim’s REBUILT trailer](https://www.youtube.com/watch?v=Nxmr45kVbKY), [MoSim’s drivetrain documentation](https://docs.mosimulator.com/modding/mechanisms/drivesetup/), and [the official changelog](https://github.com/MoSimulator/MoSimulator-Public/releases). The game, interface, and physics code were built separately.

Turreted robots hold a world direction while the chassis turns in the sandbox. In REBUILT practice they track the blue hub. Feeder outlets and shot directions rotate with the turret pivots. Fixed drums and dumpers follow chassis heading.
