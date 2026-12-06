import {hubEntry,hubChute,HUB_LIP,hubTarget} from './hub.js?v=3';
import {FIELD_FUEL_COUNT,fieldFuel} from './field-fuel.js';
import {loadWorkshopField} from './workshop-field.js?v=20';
import {fuelChannel,shooterProfile} from './shooters.js?v=8';
import {buildArena,HUB_X,TRENCH_CLEARANCE} from './arena.js?v=26';
import {activateSound,initMenu,menuOpen,settings,sound} from './menu.js?v=23';
import * as T from 'three';
import R from './rapier.js';
import {RoomEnvironment} from './RoomEnvironment.js';
import {loadRobot,disposeRobot,FuelGrid} from './robot.js?v=13';
import {STEP,RADIUS,DRIVE_SPEED,clamp,wrap,stick,wheelForce,shotVelocity} from './physics.js?v=23';

const $=id=>document.getElementById(id);
const vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const status=$('status');
const hud=Object.fromEntries(['fuel','mechanism','speed'].map(k=>[k,$(k)]));
const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=T.PCFSoftShadowMap;
renderer.toneMapping=T.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.04;
renderer.setPixelRatio(Math.min(1.5,devicePixelRatio));
$('viewport').append(renderer.domElement);
const scene=new T.Scene();
scene.background=new T.Color('#253447');
scene.fog=new T.FogExp2('#253447',.035);
const pmrem=new T.PMREMGenerator(renderer);
const room=new RoomEnvironment();
scene.environment=pmrem.fromScene(room,.045).texture;
scene.environmentIntensity=1.04;
room.dispose();pmrem.dispose();
const camera=new T.PerspectiveCamera(42,1,.19,75);
camera.position.set(-10,7,5);
const sun=new T.DirectionalLight('#fff8e6',2.8);
sun.position.set(-5,12,6);
sun.castShadow=true;
sun.shadow.mapSize.set(1536,1536);
Object.assign(sun.shadow.camera,{left:-10,right:10,top:8,bottom:-8,near:1,far:30});
sun.shadow.bias=-.0003;
sun.shadow.normalBias=.018;
scene.add(sun,new T.HemisphereLight('#dceafa','#53657c',.86));
function resize(){
    renderer.setSize(innerWidth,innerHeight);
    camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
}
addEventListener('resize',resize);resize();

await R.init();
const world=new R.World({x:0,y:-9.81,z:0});
world.timestep=STEP;
world.integrationParameters.maxCcdSubsteps=3;
const materials={};
function finish(key,color,metalness=0,roughness=.55) {
    return materials[key]??=new T.MeshStandardMaterial({color,metalness,roughness});
}
const fieldMat=finish('carpet','#667483',0,.95);
const carpet=document.createElement('canvas');carpet.width=carpet.height=128;
const ctx=carpet.getContext('2d'), pattern=ctx.createImageData(128,128);
let grain=42;
for(let i=0;i<pattern.data.length;i+=4){
    grain=(Math.imul(grain,1664525)+1013904223)>>>0;
    const g=180+(grain>>>27)*2;
    pattern.data.set([g,g,g,255],i);
}
ctx.putImageData(pattern,0,0);
fieldMat.map=new T.CanvasTexture(carpet);
fieldMat.map.colorSpace=T.SRGBColorSpace;
fieldMat.map.wrapS=fieldMat.map.wrapT=T.RepeatWrapping;
fieldMat.map.repeat.set(750,750);
fieldMat.map.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());

// Render a camera-following patch and use an unbounded physical ground surface.
const ground=new T.Mesh(new T.PlaneGeometry(150,150),fieldMat);
ground.rotation.x=-Math.PI/2;
ground.receiveShadow=true;
scene.add(ground,sun.target);
world.createCollider(new R.ColliderDesc(new R.HalfSpace({x:0,y:1,z:0}))
    .setFriction(.76).setRestitution(.25));
let hubLane=0;
let mode='sandbox', arena=null, fieldArt=null, fieldLoad=null;
function showWorkshopField(currentArena){
    fieldLoad??=loadWorkshopField(renderer)
        .catch(error=>{fieldLoad=null;throw error;});
    fieldLoad.then(model=>{
        if(arena!==currentArena)return;
        fieldArt=model;
        fieldArt.traverse(object=>{if(object.isMesh)object.receiveShadow=true;});
        currentArena.group.visible=false;
        scene.add(fieldArt);
    }).catch(error=>console.warn('Using the practice field while the Workshop field is unavailable',error));
}
// Group 2 is fuel. Group 4 is the hopper and guide structure. Group 8
// is the drivetrain. Guided fuel bypasses the drivetrain to enter the intake.
const FUEL=0x0002ffff;
const STORED=0x0020ffff;
const IN_TRANSIT=0x0002fff7;
const IN_SHOOTER=0x0002ffd3;
const CHASSIS=0x0008ffff;
const MECHANISM=0x00040022;
const RETAINER=0x00100020;
const ballMat=finish('fuel','#dfa123',0,.93);
const foam=document.createElement('canvas');
foam.width=foam.height=64;
const foamCtx=foam.getContext('2d'),foamGrain=foamCtx.createImageData(64,64);
let foamSeed=83;
for(let i=0;i<foamGrain.data.length;i+=4){
    foamSeed=(Math.imul(foamSeed,1664525)+1013904223)>>>0;
    const tone=219+(foamSeed>>>28);
    foamGrain.data.set([tone,tone,tone,255],i);
}
foamCtx.putImageData(foamGrain,0,0);
ballMat.map=new T.CanvasTexture(foam);
ballMat.map.colorSpace=T.SRGBColorSpace;
const sandboxCount=152;
const fuelMesh=new T.InstancedMesh(new T.SphereGeometry(RADIUS,14,10),ballMat,FIELD_FUEL_COUNT);
fuelMesh.count=0;
fuelMesh.castShadow=false;
fuelMesh.receiveShadow=true;
fuelMesh.frustumCulled=false;
fuelMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
scene.add(fuelMesh);
const inst=new T.Object3D();
const balls=[];
const grid=new FuelGrid();
let activeModel=null,body=null,robot=null,run=0,loading=true,paused=false,driveView=0;
let hopper=false,deploy=0,extend=0,spin=0,lastFire=0,nextRelease=0,shots=0,elapsed=0,initialClock=0;
let captured=[],stored=[],arrows=[],aim=0,nextLane=0;
const up=vec(0,1,0);
let clocks={}, intakeSide=0, secondaryDeploy=0, previousInputs={};
const closed=()=>{hopper=false;stowOverride=true;};
let stowOverride=false;
const wheels=[0,0,0,0];
const buttons=new Set();
addEventListener('pointerdown',activateSound);
addEventListener('keydown',e=>{
    if(menuOpen()||e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement||e.target instanceof HTMLTextAreaElement)return;
    if(Object.values(settings.bindings).some(binding=>binding.key===e.code))e.preventDefault();
    if(e.code==='Escape'&&!e.repeat)togglePause();
    buttons.add(e.code);
});
addEventListener('keyup',e=>buttons.delete(e.code));
addEventListener('blur',()=>buttons.clear());
$('camera').onclick=()=>{driveView=(driveView+1)%3;$('camera').textContent=['Driver view','Mechanism view','Chase view'][driveView];};
$('pause').onclick=togglePause;
function togglePause(){
    paused=!paused;buttons.clear();
    $('pause').textContent=paused?'Resume':'Pause';
    status.textContent=paused?'Paused':(loading?'Loading robot…':'');
}
const touches=new Map();
for(const key of document.querySelectorAll('[data-touch]')){
    key.onpointerdown=e=>{
        e.preventDefault();key.setPointerCapture(e.pointerId);
        touches.set(e.pointerId,key.dataset.touch);
    };
    key.onlostpointercapture=key.onpointercancel=key.onpointerup=e=>touches.delete(e.pointerId);
}
function releaseControls(){buttons.clear();touches.clear();}
addEventListener('blur',releaseControls);
document.addEventListener('visibilitychange',()=>{if(document.hidden)releaseControls();});
$('main-menu').addEventListener('close',releaseControls);
const cameraOffsets=[vec(-2.85,3.73,4.75),vec(-1.65,2.35,2.15),vec(-1.10,1.05,1.37)];
function control(){
    const pad=Array.from(navigator.getGamepads?.()||[]).find(p=>p?.connected&&p.mapping==='standard');
    const b=settings.bindings;
    const held=id=>Number(buttons.has(b[id].key)||[...touches.values()].includes(id));
    const down=id=>!!(held(id)||(pad?.buttons[b[id].pad]?.value||0)>.18);
    for(const [id,action] of [['hopper',()=>{hopper=true;stowOverride=false;}],['close',closed],
        ['intakeMode',()=>{if(activeModel?.row.id==='5000')intakeSide=(intakeSide+1)%3;}]]){
        const pressed=down(id);
        if(pressed&&!previousInputs[id]&&!paused&&!loading&&!menuOpen())action();
        previousInputs[id]=pressed;
    }
    const intake=down('intake');
    if(!intake)stowOverride=false;
    const [right,downward]=stick(pad?.axes[0]??0,pad?.axes[1]??0,settings.deadzone);
    const offset=cameraOffsets[driveView];
    const forward=vec(-offset.x,0,-offset.z).normalize();
    const screenRight=vec(-forward.z,0,forward.x);
    const move=forward.multiplyScalar(held('forward')-held('back')-downward)
        .addScaledVector(screenRight,held('right')-held('left')+right);
    if(move.lengthSq()>1)move.normalize();
    const turn=stick(pad?.axes[2]??0,0,settings.deadzone)[0];
    return {x:move.x,z:move.z,turn:clamp(turn+held('turnRight')-held('turnLeft'),-1,1),
        intake:intake&&!stowOverride,shoot:down('shoot'),pass:down('pass')};
}
function spawnBalls(){
    for(const b of balls)if(b.body)world.removeRigidBody(b.body);
    balls.length=0;hubLane=0;
    const staging=mode==='field'?fieldFuel():null;
    fuelMesh.count=staging?.length??sandboxCount;
    for(let i=0;i<fuelMesh.count;i++){
        let x,z;
        if(staging){({x,z}=staging[i]);}
        else if(i<104){x=(i%8-3.5)*.175;z=(Math.floor(i/8)-6)*.175;}
        else {let j=i-104; x=(j<24?-1:1)*(5.0+(j%6)*.183);z=(Math.floor((j%24)/6)-1.5)*.20+.17;}
        const seed=staging?.[i];
        if(seed?.staged){
            // Chute inventory shows in its physical location until an outpost
            // release is implemented. It is outside the playable boundary.
            balls.push({staged:seed,state:'outpost'});
            continue;
        }
        const b=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(x,seed?.y??RADIUS+.005,z)
            .setCcdEnabled(true).setLinearDamping(.19).setAngularDamping(.24));
        const collider=world.createCollider(R.ColliderDesc.ball(RADIUS).setCollisionGroups(FUEL).setMass(.215).setFriction(.53).setRestitution(.43),b);
        balls.push({body:b,collider,state:'floor'});
    }
}
function quat(body){
    const q=body.rotation();return new T.Quaternion(q.x,q.y,q.z,q.w);
}
function globalPoint(local){
    const p=body.translation();
    return local.clone().applyQuaternion(quat(body)).add(vec(p.x,p.y,p.z));
}
function localPoint(worldPoint){
    const p=body.translation();
    return vec(worldPoint.x-p.x,worldPoint.y-p.y,worldPoint.z-p.z).applyQuaternion(quat(body).invert());
}
function setMode(next){
    if(arena){
        if(fieldArt){scene.remove(fieldArt);fieldArt=null;}
        scene.remove(arena.group);
        for(const collider of arena.colliders)world.removeCollider(collider,false);
        arena.group.traverse(node=>node.geometry?.dispose());
        for(const material of new Set(arena.group.children.map(node=>node.material)))if(material!==fieldMat)material.dispose();
        arena=null;
    }
    mode=next;ground.visible=mode==='sandbox';
    const backdrop=mode==='field'?'#111722':'#253447';
    scene.background.set(backdrop);scene.fog.color.set(backdrop);
    if(mode==='field'){arena=buildArena(R,world,fieldMat);scene.add(arena.group);showWorkshopField(arena);}
    if(activeModel)setup(activeModel.row);
    $('status').textContent=loading?'Loading robot…':'';
}
function setup(row){
    if(body)world.removeRigidBody(body);
    const [lo,hi]=row.bounds;
    // Use the chassis footprint. Deployed intake overhang is represented by the intake gate.
    const halfX=clamp((hi[0]-lo[0])*.44,.28,.48),halfZ=clamp((hi[1]-lo[1])*.46,.28,.46);
    body=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(-5.38,.02,1.40)
        .setCcdEnabled(true).setLinearDamping(.12).setAngularDamping(1.5)
        .enabledRotations(mode==='field',true,mode==='field'));
    world.createCollider(R.ColliderDesc.cuboid(halfX,.05,halfZ).setTranslation(0,.105,0)
        .setCollisionGroups(CHASSIS).setMass(48).setFriction(.13).setRestitution(.03),body);
    for(const x of [-1,1])for(const z of [-1,1]){
        world.createCollider(R.ColliderDesc.ball(.055).setTranslation(x*halfX*.82,.055,z*halfZ*.82)
            .setCollisionGroups(CHASSIS).setMass(.35).setFriction(.12),body);
    }
    const shooter=shooterProfile(row.id);
    const channels=shooter.muzzles.map((muzzle,lane)=>{
        const points=fuelChannel(row.id,lane,muzzle).map(p=>vec(...p));
        return {points,pivot:shooter.type.includes('turret')?
            (robot.row.id===row.id?robot.turretPivots[lane]:null)??points[2]:null,yaw:0};
    });
    activeModel={row,halfX,halfZ,shooter,channels};
    const height=clamp(hi[2],.37,.89);
    activeModel.clearance=height;
    if(mode==='field'){
        // Separate field-only envelope keeps the shell solid while leaving
        // the existing fuel guides and roller contacts independent.
        const shellBase=.15;
        world.createCollider(R.ColliderDesc.cuboid(
            row.id==='9072'?(hi[0]-lo[0])/2:halfX*.92,
            (height-shellBase)/2,
            row.id==='9072'?(hi[1]-lo[1])/2:halfZ*.92)
            .setTranslation(row.id==='9072'?(hi[0]+lo[0])/2:0,(height+shellBase)/2,
                row.id==='9072'?-(hi[1]+lo[1])/2:0).setDensity(0)
            .setCollisionGroups(0x00800040).setFriction(.12).setRestitution(0),body);
    }
    const points=row.feed||[[halfX+.07,.075,0],[halfX,.13,0],[halfX*.30,.21,0],[0,.24,0],[-halfX*.15,.30,0],[-halfX*.34,height*.78,0],[-halfX*.48,height*.9,0]];
    activeModel.route=points.map(([x,y,z])=>vec(x,y,-z));
    activeModel.magazine=activeModel.route[3];
    const bin=activeModel.magazine;
    const width=halfZ*.90,depth=halfX*.84;
    const floor=Math.max(.057,bin.y-.105);
    // Simbotics has a taller bin than the low-profile drum robots.
    const rim=row.id==='1114'?Math.min(height-.075,.62):
        Math.max(floor+.22,Math.min(height*.80,bin.y+.27));
    const fuelWall=(x,y,z,hx,hy,hz,groups=MECHANISM)=>world.createCollider(R.ColliderDesc.cuboid(hx,hy,hz)
        .setTranslation(x,y,z).setCollisionGroups(groups).setDensity(0).setFriction(.42)
        .setRestitution(.06),body);
    const wallY=(floor+rim)/2, wallH=(rim-floor)/2;
    fuelWall(bin.x,floor-.012,bin.z,depth,.012,width);
    const bumperX=row.id==='581'?.41:halfX+.026;
    const bumperZ=row.id==='581'?.42:halfZ+.025;
    const bumperGroup=0x00080062;
    activeModel.intakeGates=[];
    for(const sign of [-1,1]){
        // A deployed intake needs a low entrance; the closed face contains loose fuel.
        const intakeEnd=sign===Math.sign(activeModel.route[0].x)||row.id==='5000';
        const endH=intakeEnd?Math.min(.035,wallH):wallH;
        fuelWall(bin.x+sign*depth,floor+endH,bin.z,.012,endH,width);
        if(intakeEnd){
            const gate=fuelWall(bin.x+sign*depth,wallY,bin.z,.012,wallH,width);
            activeModel.intakeGates.push({gate,rear:sign!==Math.sign(activeModel.route[0].x)});
        }
        fuelWall(bin.x,wallY,bin.z+sign*width,depth,wallH,.012);
        // Fuel-only bumper faces leave driving and field contacts on the main chassis.
        fuelWall(0,.102,sign*bumperZ,bumperX,.036,.020,bumperGroup);
        fuelWall(sign*bumperX,.102,0,.020,.036,bumperZ,bumperGroup);
    }
    // Keep airborne fuel in the hopper without closing the launcher opening.
    // The cover begins beyond both the outermost muzzle and its feeder throat.
    const coverFront=bin.x+depth;
    const exitEdge=Math.max(...activeModel.shooter.muzzles.map(([x])=>x));
    const coverBack=Math.max(bin.x-depth,exitEdge+RADIUS+.14,
        activeModel.shooter.type.includes('turret')?bin.x+.085:bin.x-.02);
    const coverY=Math.min(height+.015,rim+RADIUS+.055);
    if(coverFront>coverBack){
        fuelWall((coverFront+coverBack)/2,coverY,bin.z,(coverFront-coverBack)/2,.012,width);
    }
    const lanes=row.id==='5000'?[1,-1]:[1];
    activeModel.intakeWalls=lanes.map(side=>[-1,1].map(edge=>
        fuelWall(bin.x,.10,bin.z+edge*width,.105,.065,.018)));
    for(const pair of activeModel.intakeWalls)for(const wall of pair)wall.setEnabled(false);
    // The deployed intake is a one-way handoff. These faces retain fuel
    // already in the bin while allowing a captured ball to enter.
    for(const sign of [-1,1]){
        fuelWall(bin.x+sign*depth,wallY,bin.z,.012,wallH,width,RETAINER);
    }
    activeModel.lid=world.createCollider(R.ColliderDesc.cuboid(depth+.012,.014,width+.012)
        .setTranslation(bin.x,rim+.014,bin.z).setDensity(0).setCollisionGroups(RETAINER),body);
    activeModel.binSize={width,depth,rim};
    hopper=false;deploy=0;secondaryDeploy=0;intakeSide=0;stowOverride=false;extend=0;spin=0;aim=0;lastFire=0;nextRelease=0;shots=0;elapsed=0;
    wheels.fill(0);clocks={};captured=[];stored=[];arrows=[];nextLane=0;run=0;
    spawnBalls();
    buttons.clear();
    paused=false;
    $('pause').textContent='Pause';
}
const response=(n,x,s,dt)=>n+(x-n)*Math.exp(-s*dt);
function drive(cmd,dt) {
    const q=quat(body),forward=vec(1,0,0).applyQuaternion(q);
    const heading=Math.atan2(forward.z,forward.x);
    const velocity=body.linvel(),omega=body.angvel();
    const requested=-cmd.turn*6.4;
    body.resetForces(false);body.resetTorques(false);
    const modules=wheels.map((_,i)=>{
        const r=vec((i&1?1:-1)*activeModel.halfX*.80,0,(i&2?1:-1)*activeModel.halfZ*.81).applyQuaternion(q);
        return {r,wish:[cmd.x*DRIVE_SPEED+requested*r.z,cmd.z*DRIVE_SPEED-requested*r.x]};
    });
    const scale=DRIVE_SPEED/Math.max(DRIVE_SPEED,...modules.map(({wish})=>Math.hypot(...wish)));
    const p=body.translation();
    for(const [i,{r,wish}] of modules.entries()){
        wish[0]*=scale;wish[1]*=scale;
        const v=[velocity.x+omega.y*r.z,velocity.z-omega.y*r.x];
        const force=wheelForce(v,wish,wheels[i]+heading,dt);
        wheels[i]=wrap(force.angle-heading);
        if(Math.abs(force.x)+Math.abs(force.z)<=.01)continue;
        // Probe below the actual wheel location. Fuel can't support a module.
        const wheel=globalPoint(vec((i&1?1:-1)*activeModel.halfX*.82,.055,
            (i&2?1:-1)*activeModel.halfZ*.82));
        const ray=new R.Ray(wheel.clone().add(vec(0,.05,0)),vec(0,-1,0));
        const contact=world.castRayAndGetNormal(ray,.137,true,undefined,0x0008ffdd,undefined,body);
        if(!contact||contact.normal.y<.55)continue;
        const normal=vec(contact.normal.x,contact.normal.y,contact.normal.z);
        const tangent=vec(force.x,0,force.z).projectOnPlane(normal);
        body.addForceAtPoint(tangent,{x:wheel.x,y:wheel.y,z:wheel.z},true);
    }
}
// A velocity target approximates the driven roller or belt. Rapier still
// integrates the ball and resolves contacts, including with other balls.
function driveFuel(ball,point,dt,maxSpeed){
    const target=globalPoint(point),p=ball.body.translation();
    const omega=body.angvel();
    const offset=target.clone().sub(body.translation());
    const velocity=vec(omega.x,omega.y,omega.z).cross(offset).add(body.linvel());
    const speed=target.sub(p).multiplyScalar(ball.state==='feeding'?32:17);
    if(speed.lengthSq()>maxSpeed*maxSpeed)speed.setLength(maxSpeed);
    speed.add(velocity);
    const current=ball.body.linvel();
    const delta=speed.sub(current);
    const maxChange=80*dt;
    if(delta.lengthSq()>maxChange*maxChange)delta.setLength(maxChange);
    ball.body.setLinvel(vec(current.x,current.y,current.z).add(delta),true);
}
// Advance only after the physical ball reaches the current segment.
function guidePoint(guide,dt,maxSpeed,points=guide.points,exitTolerance=.0025){
    const {ball}=guide;
    const current=localPoint(ball.body.translation());
    while(guide.index<points.length-1&&current.distanceToSquared(points[guide.index])<.003){
        guide.index++;
    }
    const destination=points[guide.index];
    guide.time+=dt;
    driveFuel(ball,destination,dt,maxSpeed);
    return guide.index===points.length-1&&current.distanceToSquared(destination)<exitTolerance;
}
function feed(dt,cmd){
    const turreted=activeModel.shooter.type.includes('turret');
    if(turreted){
        const p=body.translation(),rotation=quat(body),inverse=rotation.clone().invert();
        const pass=cmd.pass&&!cmd.shoot;
        const flight=activeModel.shooter.flight;
        const target=vec(...hubTarget(p).opening);
        if(pass)target.set(-HUB_X-1.72,.075,(Math.sign(p.z)||1)*clamp(Math.abs(p.z),1.91,2.60));
        const v=body.linvel(),omega=body.angvel();
        for(const channel of activeModel.channels){
            const {points,pivot,yaw}=channel;
            const muzzleOffset=points.at(-1).clone().sub(pivot).applyAxisAngle(up,yaw)
                .add(pivot).applyQuaternion(rotation);
            const motion=vec(omega.x,omega.y,omega.z).cross(muzzleOffset).add(v);
            const direction=mode==='field'?target.clone().sub(p).sub(muzzleOffset)
                .addScaledVector(motion,-flight*(pass?.36:1)):vec(-1,0,0);
            direction.y=0;
            if(direction.lengthSq()<.04)continue;
            direction.applyQuaternion(inverse);
            const wanted=Math.atan2(direction.z,-direction.x);
            channel.yaw=wrap(yaw+clamp(wrap(wanted-yaw),-4.6*dt,4.6*dt));
        }
        aim=activeModel.channels[0].yaw;
    }
    if(cmd.intake&&!stowOverride)hopper=true;
    const open=Number(hopper);
    const dual=activeModel.row.id==='5000';
    deploy=response(open*Number(!dual||intakeSide!==2),deploy,5.4,dt);
    secondaryDeploy=response(open*Number(dual&&intakeSide!==1),secondaryDeploy,5.4,dt);
    extend=response(Number(hopper),extend,6.3,dt);
    const firing=Boolean(cmd.shoot||cmd.pass);
    // Chassis-aimed launchers need a settled chassis for a field shot.
    const velocity=body.linvel();
    const canRelease=firing&&(cmd.pass||turreted||mode!=='field'||
        (Math.hypot(velocity.x,velocity.z)<.85&&Math.abs(body.angvel().y)<.8));
    spin=response(Number(firing),spin,4.1,dt);
    lastFire-=dt;
    const mouth=activeModel.route[0],bin=activeModel.magazine;
    const {width,depth,rim}=activeModel.binSize;
    // Keep the load below the panels or net in both states. Stow lowers
    // the ceiling gradually, without opening a gap during the animation.
    if(Math.abs(extend-activeModel.lidExtension)>.006||activeModel.lidExtension===undefined){
        activeModel.lid.setTranslationWrtParent({x:bin.x,y:rim-.025+.04*extend,z:bin.z});
        activeModel.lidExtension=extend;
    }
    for(const {gate,rear} of activeModel.intakeGates)gate.setEnabled((rear?secondaryDeploy:deploy)<.35);
    activeModel.intakeWalls.forEach((pair,index)=>{
        const amount=index?secondaryDeploy:deploy;
        const x=mouth.x*(index?-1:1);
        pair.forEach((wall,edge)=>{
            wall.setEnabled(amount>.12);
            if(amount>.12)wall.setTranslationWrtParent({x:x*amount+bin.x*(1-amount),
                y:.105+(1-amount)*.13,z:mouth.z+(edge?1:-1)*(width+.025)});
        });
    });
    for(const t of robot.tracks){
        if(t.mode!=='spin')continue;
        const name=t.node.name;
        if(t.prop!=='quaternion')continue;
        const roll=/intake|kicker/i.test(name);
        const rollerDeploy=dual&&/small/i.test(name)?secondaryDeploy:deploy;
        const force=roll?Number(cmd.intake&&rollerDeploy>.35):/flywheel/i.test(name)?spin:Number(firing||cmd.intake);
        if(force&&(!dual||!/intake/i.test(name)||(/small/i.test(name)?secondaryDeploy:deploy)>.55)){
            const speed=/flywheel/i.test(name)?106:roll?33:17;
            clocks[name]=((clocks[name]||0)+dt*force*speed)%(Math.PI*2);
        }
    }
    if(cmd.intake&&activeModel.row.id==='9072'&&robot.row.id==='9072'&&deploy>.65&&run%3===0){
        robot.apply({deploy,secondaryDeploy,hopper:extend,aim,aims:activeModel.channels.map(channel=>channel.yaw),spin,clock:clocks});
        const rollers=robot.intakeCenters().sort((a,b)=>b.x-a.x);
        if(rollers.length){
            const front=rollers[0],back=rollers.at(-1);
            activeModel.intakeRoute=[
                vec(front.x+.085,.078,front.z),
                vec(front.x+.025,Math.max(.09,front.y-.043),front.z),
                vec(back.x-.045,Math.max(.12,back.y+.043),back.z),
                activeModel.magazine
            ];
        }
    }
    if(cmd.intake&&stored.length+captured.length<activeModel.shooter.capacity){
        const lanes=[];
        if(deploy>.82)lanes.push(activeModel.intakeRoute??activeModel.route);
        if(dual&&secondaryDeploy>.82){
            const [mouth,roller,...inside]=activeModel.route;
            lanes.push([vec(-mouth.x,mouth.y,mouth.z),vec(-roller.x,roller.y,roller.z),...inside]);
        }
        if(lanes.length&&run%3===0){
            grid.cells.clear();
            for(const b of balls)if(b.state==='floor'||(b.state==='flying'&&!(b.clearance>0)))grid.add(b,b.body.translation());
            for(const route of lanes){
                const mouth=route[0],gate=globalPoint(mouth);
                let candidate=null,best=Infinity;
                if(captured.length>=3||stored.length+captured.length>=activeModel.shooter.capacity)break;
                for(const ball of grid.near(gate.x,gate.z)){
                    if(ball.state!=='floor'&&ball.state!=='flying')continue;
                    const entry=localPoint(ball.body.translation());
                    const ahead=(entry.x-mouth.x)*Math.sign(mouth.x);
                    if(ahead<-.12||ahead>.24||Math.abs(entry.z-mouth.z)>activeModel.halfZ*.95||entry.y>.23)continue;
                    // Prefer the fuel already closest to the roller instead of iteration order.
                    const distance=Math.abs(ahead)+.18*Math.abs(entry.z-mouth.z);
                    if(distance<best){candidate={ball,entry};best=distance;}
                }
                if(candidate){
                    const {ball,entry}=candidate;
                    ball.state='intake';ball.collider.setCollisionGroups(IN_TRANSIT);
                    const lateral=clamp(entry.z-mouth.z,-.25,.25);
                    const asura=activeModel.row.id==='9072';
                    const guide=route[1].clone().add(vec(0,asura?0:.045,lateral*.68));
                    const points=[guide,route[2].clone().add(vec(0,asura?0:.065,lateral*.42)),
                        route[3].clone().add(vec(0,.12,lateral*.32))];
                    const drop=points.at(-1);
                    drop.x=clamp(drop.x,bin.x-depth+RADIUS+.025,bin.x+depth-RADIUS-.025);
                    drop.z=clamp(drop.z,bin.z-width+RADIUS+.025,bin.z+width-RADIUS-.025);
                    drop.y=Math.min(drop.y,rim-RADIUS-.045);
                    captured.push({ball,index:0,time:0,points});
                    sound('pickup');
                }
            }
        }
    }
    for(let i=captured.length-1;i>=0;i--){
        const pick=captured[i];
        // Once the mouth accepts a ball, finish its handoff even if the
        // driver releases Intake. Releasing Intake prevents new capture.
        const arrived=guidePoint(pick,dt,pick.index===0?2.3:2.85);
        const ball=pick.ball;
        const p=localPoint(ball.body.translation());
        const inset=RADIUS+.012;
        const inside=Math.abs(p.x-bin.x)<=depth-inset&&Math.abs(p.z-bin.z)<=width-inset&&
            p.y>=bin.y-.06&&p.y<=rim-RADIUS-.015+.04*extend;
        if(inside&&(arrived||pick.index>=2)){
            ball.state='stored';
            ball.collider.setCollisionGroups(STORED);
            stored.push(ball);
        }else if(pick.index===0&&pick.time>=.8){
            ball.state='floor';
            ball.collider.setCollisionGroups(FUEL);
        }else continue;
        captured.splice(i,1);
    }
    const shooter=activeModel.shooter;
    // Permit one trailing ball behind a cleared inlet. The outlet still meters
    // releases across all lanes while Rapier resolves contact between balls.
    const laneAvailable=lane=>{
        let count=0;
        for(const a of arrows){
            if(a.lane!==lane)continue;
            if(++count===2||a.index<2||
                localPoint(a.ball.body.translation()).distanceToSquared(a.points[0])<=(RADIUS*2.2)**2)return false;
        }
        return true;
    };
    const laneCount=shooter.muzzles.length;
    let lane=nextLane%laneCount;
    for(let i=0;i<laneCount&&!laneAvailable(lane);i++)lane=(lane+1)%laneCount;
    if(canRelease&&spin>.84&&stored.length&&lastFire<=0&&laneAvailable(lane)){
        lastFire=1/shooter.bps;
        nextLane=lane+1;
        const {points:route}=activeModel.channels[lane];
        const inlet=route[0];
        let nearest=0,best=Infinity;
        for(let i=0;i<stored.length;i++){
            const p=localPoint(stored[i].body.translation());
            const cost=Math.abs(p.x-inlet.x)+.90*Math.abs(p.z-inlet.z)+.58*Math.max(0,p.y-inlet.y);
            if(cost<best){best=cost;nearest=i;}
        }
        const [ball]=stored.splice(nearest,1);
        ball.collider.setCollisionGroups(IN_SHOOTER);
        ball.state='feeding';
        arrows.push({ball,index:0,time:0,lane,points:route});
    }else if(!firing||spin<=.84||!stored.length)lastFire=Math.max(0,lastFire);
    for(let i=0;i<arrows.length;i++){
        const a=arrows[i],ball=a.ball;
        const {pivot,yaw}=activeModel.channels[a.lane];
        const points=pivot?a.points.map((point,index)=>index<2?point:
            point.clone().sub(pivot).applyAxisAngle(up,yaw).add(pivot)):a.points;
        // A trailing ball follows up to the throat while its lane is occupied.
        const blocked=arrows.slice(0,i).some(other=>other.lane===a.lane);
        const atOutlet=guidePoint(a,dt,4.6,blocked?points.slice(0,-1):points,.000324)&&!blocked;
        if(!atOutlet||spin<.72){
            if(a.time<2)continue;
            const p=localPoint(ball.body.translation());
            const inside=Math.abs(p.x-bin.x)<depth&&Math.abs(p.z-bin.z)<width&&p.y<rim;
            ball.state=inside?'stored':'floor';
            ball.collider.setCollisionGroups(inside?STORED:FUEL);
            if(inside)stored.push(ball);
            arrows.splice(i--,1);
            continue;
        }
        if(!canRelease||elapsed+STEP*.001<nextRelease)continue;
        const p=ball.body.translation();
        const muzzle=globalPoint(points.at(-1));
        const pass=cmd.pass&&!cmd.shoot;
        const direction=vec(-1,0,0);
        if(pivot)direction.applyAxisAngle(up,yaw);
        direction.applyQuaternion(quat(body));
        direction.y=0;
        direction.normalize();
        const passTarget=vec(-HUB_X-1.72,.075,(Math.sign(muzzle.z)||1)*clamp(Math.abs(muzzle.z),1.91,2.60));
        const passRange=mode==='field'?clamp(passTarget.distanceTo(muzzle),2.8,9):6.5;
        const chassis=body.translation();
        const rotation=body.angvel();
        const motion=vec(rotation.x,rotation.y,rotation.z)
            .cross(muzzle.clone().sub(chassis)).add(body.linvel());
        const target=vec(...hubTarget(chassis).opening);
        const hubDelta=target.clone().sub(muzzle);
        hubDelta.y=0;
        const hubShot=mode==='field'&&!pass&&hubDelta.length()>1&&
            (pivot||direction.dot(hubDelta.clone().normalize())>.80);
        const intercept=hubDelta.clone().addScaledVector(motion,-shooter.flight);
        intercept.y=0;
        if(hubShot&&pivot&&direction.dot(intercept.clone().normalize())<Math.cos(.09))continue;
        const shotRange=hubShot?clamp(intercept.dot(direction),.7,15):5;
        const v=hubShot&&pivot?hubLaunchVelocity(muzzle,target,shooter.flight):shotVelocity(muzzle,direction,motion,spin,{
            pass,range:pass?passRange:shotRange,height:pass?.075:hubShot?target.y:muzzle.y,
            seed:Math.imul(Number(activeModel.row.id),1597334677)^Math.imul(shots+1,3812015801),
            flight:shooter.flight
        });
        ball.lastLane=a.lane;
        if(verify){
            const error=localPoint(p).distanceTo(points.at(-1));
            testExits.push({lane:a.lane,error,time:elapsed});
            lastLaunch={lane:a.lane,position:muzzle.toArray(),direction:direction.toArray(),pass,velocity:v};
        }
        // Finish only the last 18 mm at the actual, animated outlet.
        ball.body.setTranslation(muzzle,true);
        nextRelease=elapsed+1/shooter.bps;
        ball.body.setLinvel(v,true);
        ball.body.setAngvel({x:-v.z*11,y:.6,z:v.x*11},true);
        ball.collider.setCollisionGroups(FUEL);
        ball.clearance=.08;
        ball.state='flying';shots++;sound('shot');
        arrows.splice(i--,1);
    }
}
function hubLaunchVelocity(muzzle,target,flight){
    const steps=Math.round(flight/STEP);
    const damping=1/(1+.19*STEP);
    const series=damping*(1-damping**steps)/(1-damping);
    const travel=series*STEP;
    const drop=9.81*STEP*STEP*damping*(steps-series)/(1-damping);
    return {x:(target.x-muzzle.x)/travel,y:(target.y-muzzle.y+drop)/travel,z:(target.z-muzzle.z)/travel};
}
function containStoredFuel(){
    if(!stored.length)return;
    const center=body.translation(),rotation=quat(body),inverse=rotation.clone().invert();
    const bin=activeModel.magazine,{width,depth,rim}=activeModel.binSize;
    const inset=RADIUS+.012;
    const lower=Math.max(.057,bin.y-.105)+RADIUS;
    const upper=rim-.039+.04*extend-RADIUS;
    const motion=body.linvel(),omega=body.angvel();
    for(const ball of stored){
        const position=ball.body.translation();
        const offset=vec(position.x-center.x,position.y-center.y,position.z-center.z);
        const local=offset.clone().applyQuaternion(inverse);
        const x=clamp(local.x,bin.x-depth+inset,bin.x+depth-inset);
        const y=clamp(local.y,lower,upper);
        const z=clamp(local.z,bin.z-width+inset,bin.z+width-inset);
        if(x===local.x&&y===local.y&&z===local.z)continue;
        const carrier=vec(omega.x,omega.y,omega.z).cross(offset).add(motion);
        const v=ball.body.linvel();
        const relative=vec(v.x,v.y,v.z).sub(carrier).applyQuaternion(inverse);
        if(relative.x*(local.x-x)>0)relative.x=0;
        if(relative.y*(local.y-y)>0)relative.y=0;
        if(relative.z*(local.z-z)>0)relative.z=0;
        ball.body.setTranslation(vec(x,y,z).applyQuaternion(rotation).add(center),true);
        ball.body.setLinvel(relative.applyQuaternion(rotation).add(carrier),true);
    }
}
function tick(cmd){
    drive(cmd,STEP);
    feed(STEP,cmd);
    if(mode==='field'){
        for(const ball of balls){
            if((ball.state==='flying'||ball.state==='floor')&&!ball.body.isSleeping()){
                const p=ball.body.translation();
                if(p.y>=HUB_LIP)ball.preHub=p;
            }
            if(ball.state!=='hub')continue;
            ball.hubTime+=STEP;
            const {done,velocity,...point}=hubChute(ball.hub,ball.hubLane,ball.hubTime,RADIUS);
            if(!done){ball.body.setNextKinematicTranslation(point);continue;}
            ball.body.setBodyType(R.RigidBodyType.Dynamic,true);
            ball.body.setTranslation(point,true);
            ball.body.setLinvel(velocity,true);
            ball.collider.setCollisionGroups(FUEL);
            ball.state='flying';ball.clearance=.12;
        }
    }
    world.step();
    containStoredFuel();
    for(const b of balls){
        if(mode==='field'&&b.preHub&&(b.state==='flying'||b.state==='floor')){
            const entry=hubEntry(b.preHub,b.body.translation(),RADIUS);
            b.preHub=null;
            if(entry){
                b.hub=entry;b.hubLane=hubLane++;b.hubTime=0;b.state='hub';
                b.collider.setCollisionGroups(0);
                b.body.setBodyType(R.RigidBodyType.KinematicPositionBased,true);
                b.body.setTranslation(entry,true);
                continue;
            }
        }
        if(b.state!=='flying')continue;
        if(b.clearance>0){
            b.clearance-=STEP;
            if(b.clearance<=0)b.collider.setCollisionGroups(FUEL);
        }
        const p=b.body.translation();
        if(b.state==='flying'&&p.y<=RADIUS+.025&&b.body.linvel().y<.4)b.state='floor';
    }
    elapsed+=STEP;
    run++;
}

let ticket=0;
async function selectRobot(row) {
    const request=++ticket;
    loading=true;
    status.textContent='Loading '+row.id+' · '+row.name+'…';
    try{
        const next=await loadRobot(row);
        if(ticket!==request){disposeRobot(next);return;}
        if(robot){scene.remove(robot.wrapper);disposeRobot(robot);}
        robot=next;scene.add(robot.wrapper);
        setup(row);
        loading=false;status.textContent='';
        initialClock=performance.now();
        $('active-robot').textContent=row.id+' · '+row.name;
        $('dual-intake-help').hidden=row.id!=='5000';
        window.fieldLab.ready=true;
    }catch(e){
        console.error(e);
        if(ticket===request)status.textContent='Could not load robot '+row.id+'. Try another.';
    }
}
$('reset').onclick=()=>{if(!loading&&activeModel){setup(activeModel.row);status.textContent='';accum=0;}};
const focus=vec(),camAt=vec();
let accum=0,last=performance.now(),report=0,pixels=Math.min(devicePixelRatio,1.5), frameMean=16;
const inspection={ready:false,snapshot:()=>({shots,elapsed,mode,intakeSide,secondaryDeploy,team:activeModel?.row.id,loaded:stored.length,inFlight:balls.filter(b=>b.state==='flying').length,intaking:captured.length,deploy,hopper,extend,spin,pixels,sceneMeshes:renderer.info.render.calls,tracks:robot?.tracks.length,physicsSteps:run,
    position:body?.translation(),velocity:body?.linvel()})};
window.fieldLab=inspection;
const query=new URLSearchParams(location.search);
const verify=query.has('verify');
const manualPhysics=verify&&query.has('manual');
let lastLaunch=null;
const testExits=[];
if(verify){
    inspection.reset=()=>setup(activeModel.row);
    inspection.input=control;
    inspection.trimmed=()=>robot.trimmedTriangles;
    inspection.rollerTracks=()=>robot.tracks.filter(t=>t.axis).map(t=>t.node.name);
    inspection.setMode=setMode;
    inspection.fuelCount=()=>({total:balls.length,staged:balls.filter(ball=>ball.staged).length});
    inspection.trenchClearance=()=>({robot:activeModel.clearance,field:TRENCH_CLEARANCE});
    inspection.fieldReady=()=>!!fieldArt;
    inspection.shooter=id=>shooterProfile(id);
    inspection.turrets=()=>({aim,pivots:robot.turretPivots.map(x=>x.toArray()),lastLaunch});
    inspection.heading=radians=>{
        const heading=new T.Quaternion().setFromAxisAngle(up,radians);
        body.setRotation(heading,true);
    };
    inspection.burst=(id,heading=0,passing=false,position)=>{
        const original=activeModel.row;
        setup(roster.find(row=>row.id===id));
        if(position)inspection.place(...position);
        inspection.heading(heading);
        lastLaunch=null;testExits.length=0;
        const {bps,muzzles}=activeModel.shooter;
        const count=Math.min(24,Math.ceil(bps));
        for(let i=0;i<count;i++){
            const ball=balls[i];
            ball.state='stored';ball.collider.setCollisionGroups(STORED);
            ball.body.setTranslation(globalPoint(activeModel.magazine.clone()
                .add(vec((i%3-1)*.12,.10+Math.floor(i/9)*.14,(Math.floor(i/3)%3-1)*.13))),true);
            stored.push(ball);
        }
        for(let i=0;i<(position?490:370);i++)tick({x:0,z:0,turn:0,intake:false,shoot:!passing,pass:passing});
        const lanes=[...new Set(balls.slice(0,count).map(b=>b.lastLane).filter(Number.isInteger))].sort();
        const result={shots,lanes,expected:muzzles.length,aim,lastLaunch,exits:testExits.slice(),hubEntries:hubLane};
        setup(original);
        return result;
    };
    inspection.loadedTurn=()=>{
        setup(activeModel.row);
        const bin=activeModel.magazine;
        const fuel=balls.slice(0,9);
        for(const [i,ball] of fuel.entries()){
            ball.state='stored';
            ball.collider.setCollisionGroups(STORED);
            ball.body.setTranslation(globalPoint(bin.clone().add(vec((i%3-1)*.155,.08,
                (Math.floor(i/3)-1)*.155))),true);
            stored.push(ball);
        }
        hopper=true;
        const input={x:.8,z:0,turn:1,intake:false,shoot:false,pass:false};
        for(let i=0;i<210;i++){
            if(i===100){input.x=-.8;input.turn=-1;hopper=false;}
            tick(input);
        }
        const {depth,width,rim}=activeModel.binSize;
        const outside=fuel.filter(ball=>{
            const p=localPoint(ball.body.translation());
            return Math.abs(p.x-bin.x)+RADIUS>depth+.001||
                Math.abs(p.z-bin.z)+RADIUS>width+.001||p.y+RADIUS>rim+.002;
        }).length;
        return {retained:stored.length,outside};
    };
    inspection.contact=id=>{
        const original=activeModel.row;
        setup(roster.find(row=>row.id===id));
        const fuel=balls[0].body, neighbor=balls[1].body;
        const {x,z}=body.translation();
        const edge=activeModel.halfZ;
        fuel.setTranslation({x,y:RADIUS+.002,z:z+edge+.6},true);
        fuel.setLinvel({x:0,y:0,z:-3},true);
        neighbor.setTranslation({x,y:RADIUS+.002,z:z+edge+.31},true);
        neighbor.setLinvel({x:0,y:0,z:0},true);
        let neighborSpeed=0;
        for(let i=0;i<110;i++){
            world.step();
            neighborSpeed=Math.max(neighborSpeed,Math.abs(neighbor.linvel().z));
        }
        const stopped=neighbor.translation().z-body.translation().z>=edge+.05;
        setup(original);
        return {stopped,neighborSpeed};
    };
    inspection.step=(cmd,n)=>{for(let i=0;i<n;i++)tick({x:0,z:0,turn:0,intake:false,shoot:false,...cmd});return inspection.snapshot();};
    inspection.place=(x,z)=>{body.setTranslation({x,y:.035,z},true);body.setLinvel({x:0,y:0,z:0},true);};
    inspection.choose=id=>selectRobot(roster.find(row=>row.id===id));
    inspection.net=()=>robot.tracks.filter(t=>t.prop==='morphTargetInfluences')
        .map(t=>t.node.morphTargetInfluences.reduce((a,b)=>a+b,0));
    inspection.exercise=(id=activeModel.row.id)=>{
        const original=activeModel.row;
        setup(roster.find(row=>row.id===id));
        // Place floor fuel at the measured entrance and verify the full physical handoff.
        if(id==='9072')for(let i=0;i<75;i++)tick({x:0,z:0,turn:0,intake:true,shoot:false});
        const b=balls[0],p=globalPoint((activeModel.intakeRoute??activeModel.route)[0]);
        b.body.setTranslation(p,true);b.body.setLinvel({x:0,y:0,z:0},true);
        const input={x:0,z:0,turn:0,intake:true,shoot:false};
        for(let i=0;i<170;i++)tick(input);
        const intake=stored.length;
        let inFlight=0;
        for(let i=0;i<300;i++){
            tick({...input,intake:false,shoot:true});
            inFlight=Math.max(inFlight,balls.filter(x=>x.state==='flying').length);
        }
        const result={intake,inFlight,shots};
        if(original.id!==id)setup(original);
        return result;
    };
}
if(!manualPhysics)requestAnimationFrame(function draw(now){
    requestAnimationFrame(draw);
    const raw=now-last;
    const dt=clamp(raw/1000,0,.065);
    frameMean=response(raw,frameMean,1.2,dt);
    last=now;
    const input=control();
    if(robot&&!paused&&!loading&&!document.hidden&&!menuOpen()){
        accum+=dt;
        for(let i=0;accum>=STEP&&i<8;i++,accum-=STEP)tick(input);
    }else accum=0;
    if(robot&&body){
        const p=body.translation(),rotation=body.rotation();
        robot.wrapper.position.set(p.x,p.y,p.z);
        robot.wrapper.quaternion.set(rotation.x,rotation.y,rotation.z,rotation.w);
        robot.apply({deploy,secondaryDeploy,hopper:extend,aim,aims:activeModel.channels.map(channel=>channel.yaw),spin,clock:clocks});
        focus.lerp(vec(p.x,.30,p.z),1-Math.exp(-6.5*dt));
        const desired=focus.clone().add(cameraOffsets[driveView]);
        camera.position.lerp(desired,1-Math.exp(-5*dt));
        camAt.copy(focus);
        ground.position.set(Math.floor(p.x),0,Math.floor(p.z));
        sun.target.position.set(p.x,0,p.z);
        sun.position.set(p.x-5,12,p.z+6);
        camera.lookAt(camAt);
    }
    let fuelMoved=false;
    for(let i=0;i<balls.length;i++){
        const b=balls[i],sleeping=b.staged||b.body.isSleeping();
        if(b.renderedSleeping&&sleeping)continue;
        b.renderedSleeping=sleeping;
        fuelMoved=true;
        const pos=b.staged??b.body.translation(),rot=b.body?.rotation();
        inst.position.set(pos.x,pos.y,pos.z);
        if(rot)inst.quaternion.set(rot.x,rot.y,rot.z,rot.w);else inst.quaternion.identity();
        inst.updateMatrix();
        fuelMesh.setMatrixAt(i,inst.matrix);
    }
    if(fuelMoved)fuelMesh.instanceMatrix.needsUpdate=true;
    if(now>report){
        report=now+110;
        const update=(k,x)=>{if(hud[k].textContent!==String(x))hud[k].textContent=x;};
        update('fuel',stored.length);
        update('speed',body?Math.hypot(body.linvel().x,body.linvel().z).toFixed(1):'0.0');
        const intakeLabel=activeModel?.row.id==='5000'?' · '+['BOTH','LARGE','SMALL'][intakeSide]:'';
        update('mechanism',(extend>.95?'OPEN':extend>.04?'MOVING':'STOWED')+intakeLabel);
        if(now-initialClock>2800&&frameMean>25&&pixels>.82){
            pixels=Math.max(.82,pixels-.12);renderer.setPixelRatio(pixels);initialClock=now;
        }
    }
    renderer.render(scene,camera);
});
const roster=await (await fetch('./fleet.json?v=14')).json();
const initial=roster.find(row=>row.id==='9072')||roster[0];
initMenu({roster,selected:initial.id,choose:selectRobot,play:setMode});
await selectRobot(initial);
