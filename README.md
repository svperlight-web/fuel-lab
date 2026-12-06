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

Floor fuel and loose fuel in the hopper are dynamic rigid bodies. The hopper has a physical floor and side walls, and guide rails deploy with the intake. Rollers and belts are approximated by a velocity guide while the fuel stays dynamic and collides with other fuel. Fuel bypasses the chassis hull while in the intake, and the feeder bypasses the simplified hopper shell. Precision depends on the source rig and its route. The REBUILT practice layout includes perimeter, hubs, ramps, trenches and simplified towers, outposts and depots. It omits full match rules and uses independent drivetrain and collision tuning.

The garage shows each launcher’s configured exit lanes, fire rate, capacity, and drive limit. Team 9072 published a combined 10 balls per second and a 45-ball hopper for Asura. The other rates and capacities are simulator estimates. CAD landmarks define feeder entry, throat, and exit. Fuel must physically reach those points in sequence before launching. A stalled ball drops back into the hopper or onto the floor. Feeder lanes can admit a trailing ball once the inlet clears, and shots are metered across the lanes. Releasing Intake stops new pickups while accepted fuel finishes crossing the intake. The bin retains stored fuel through turns and stowing, with a separate path for fuel entering the launcher. In field practice, fixed shooters wait for the chassis to settle before releasing a shot. Turrets can fire on the move. Fuel entering a hub returns through its four neutral-facing slots.

References for the handling targets are [MoSim’s REBUILT trailer](https://www.youtube.com/watch?v=Nxmr45kVbKY), [MoSim’s drivetrain documentation](https://docs.mosimulator.com/modding/mechanisms/drivesetup/), and [the official changelog](https://github.com/MoSimulator/MoSimulator-Public/releases). The game, interface, and physics code were built separately.

Turreted robots hold a world direction while the chassis turns in the sandbox. In REBUILT practice each turret aims independently using the blue hub’s modeled AprilTag and the offset to the scoring opening. The turret waits until its outlet is aligned, then launches a simulated arc through the opening. Feeder outlets rotate with the turret pivots. Fixed drums and dumpers follow chassis heading.
