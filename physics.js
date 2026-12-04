export const STEP = 1 / 120;
export const RADIUS = .075;
// Baseline from the FRS 2910 reference card, converted from feet to metres.
// This calibrates the fleet's shared practice drivetrain.
export const DRIVE_SPEED = 16.7 * .3048;
export const DRIVE_ACCELERATION = 29 * .3048;
export const ROBOT_MASS = 53 + 4 * .35;
const MODULE_TRACTION = ROBOT_MASS * DRIVE_ACCELERATION / 4;
export const clamp = (x,a,b) => Math.min(b,Math.max(a,x));
export const wrap = a => Math.atan2(Math.sin(a),Math.cos(a));
export function stick(x=0,y=0,deadzone=.12) {
    const mag=Math.hypot(x,y);
    if(mag<deadzone)return [0,0];
    const value=Math.pow(clamp((mag-deadzone)/(1-deadzone),0,1),1.4)/mag;
    return [x*value,y*value];
}
export function wheelForce(current,wish,angle,dt) {
    const speed=Math.hypot(...wish);
    let error=speed>.04?wrap(Math.atan2(wish[1],wish[0])-angle):0;
    let direction=1;
    if(Math.abs(error)>Math.PI/2){error-=Math.sign(error)*Math.PI;direction=-1;}
    angle+=clamp(error,-13.5*dt,13.5*dt);
    const dx=Math.cos(angle),dz=Math.sin(angle);
    const along=current[0]*dx+current[1]*dz;
    const side=-current[0]*dz+current[1]*dx;
    // Rolling motor force falls toward free speed. Lateral scrub shares the traction budget.
    const longitudinal=clamp((direction*speed-along)*120,-MODULE_TRACTION,MODULE_TRACTION);
    const lateral=clamp(-side*112,-MODULE_TRACTION,MODULE_TRACTION);
    const traction=Math.min(1,MODULE_TRACTION/(Math.hypot(longitudinal,lateral)||1));
    return {angle,x:(dx*longitudinal-dz*lateral)*traction,z:(dz*longitudinal+dx*lateral)*traction};
}
export function shotVelocity(start,target,robotVelocity,spin,noise,flightOverride) {
    const dx=target.x-start.x,dz=target.z-start.z;
    const range=Math.hypot(dx,dz);
    const flight=flightOverride??clamp(.57+range*.116,.60,1.27);
    const carry=.22;
    const scatter=(.025+range*.014+Math.hypot(robotVelocity.x,robotVelocity.z)*.027+(1-spin)*.17)*noise;
    return {x:dx/flight+carry*robotVelocity.x-dz/Math.max(range,.1)*scatter,
        y:(target.y-start.y)/flight+4.905*flight+scatter*.33,
        z:dz/flight+carry*robotVelocity.z+dx/Math.max(range,.1)*scatter};
}
