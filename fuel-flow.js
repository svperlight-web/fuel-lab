import {RADIUS} from './physics.js?v=23';

export const FUEL_DIAMETER=2*RADIUS;
const pitch=FUEL_DIAMETER+.006;
const wallInset=RADIUS+.012;

// Bounds describe the space inside the panels in the common stowed pose.
// Coordinates use glTF axes relative to the robot origin.
const hoppers={
    '581':  [[-.22,.235,-.315],[.31,.527,.315]],
    '1114': [[-.35,.316,-.348],[.135,.675,.348]],
    '1425': [[-.14,.152,-.32],[.294,.479,.32]],
    '1678': [[-.135,.224,-.322],[.212,.548,.322]],
    '1690': [[-.045,.219,-.334],[.288,.532,.334]],
    '1706': [[-.015,.197,-.337],[.306,.505,.337]],
    '4915': [[-.09,.162,-.29],[.30,.46,.29]],
    '5000': [[-.21,.155,-.29],[.22,.436,.29]],
    '6328': [[-.15,.15,-.29],[.29,.468,.29]],
    '7769': [[-.158,.207,-.318],[.294,.488,.318]],
    '9072': [[-.02,.176,-.338],[.30,.54,.338]],
};

// Interior stations measured from the animated CAD in chassis coordinates.
// Each floor/roof pair runs from the feeder side to the moving intake wall.
const cadHoppers={
    '1114': {front:[.145,.440],floor:[[.315,.315],[.295,.274]],roof:[[.748,.693],[.706,.693]],width:.355},
    '7769': {front:[.304,.603],floor:[[.217,.205],[.215,.178]],roof:[[.549,.523],[.549,.490]],width:.330},
    '9072': {front:[.249,.528],floor:[[.207,.320],[.210,.315]],roof:[[.459,.630],[.452,.510]],width:.352}
};
const hopperTravel={'1678':.276};
// Measured attachment rails in chassis coordinates, before and after deployment.
export const hopperNetRails={
    '581':  [.320,.578,.338,.539,.643,.527,.339],
    '1114': [-.027,.691,.155,.752,.449,.692,.370],
    '1678': [.227,.552,.235,.581,.538,.699,.335],
    '1690': [.297,.554,.309,.545,.621,.480,.352],
    '1706': [-.009,.521,.321,.504,.625,.492,.371],
    '6328': [.015,.557,.352,.509,.660,.509,.333],
    '7769': [-.020,.554,.322,.521,.624,.492,.349],
    '9072': [.103,.462,.249,.639,.546,.519,.366]
};
export function hopperBounds(id){
    const [min,max]=hoppers[id];
    const cad=cadHoppers[id];
    const net=Object.hasOwn(hopperNetRails,id);
    if(!cad)return {min,max:max.slice(),travel:hopperTravel[id]??0,net,flex:0};
    return {min:[min[0],Math.min(...cad.floor.flat()),-cad.width],
        max:[cad.front[0],Math.max(...cad.roof.flat()),cad.width],
        travel:cad.front[1]-cad.front[0],cad,extension:0,net,flex:0};
}

function panel(bin,pair){
    const profiles=bin.cad[pair],t=bin.extension;
    const start=profiles[0][0]+(profiles[1][0]-profiles[0][0])*t;
    const end=profiles[0][1]+(profiles[1][1]-profiles[0][1])*t;
    return {start,end,slope:(end-start)/(bin.max[0]-bin.min[0])};
}
export function hopperHeights(bin,x,clearance,z=0,bowHeight=bin.flex??0){
    const width=(bin.max[2]-bin.min[2])*.5;
    const center=(bin.max[2]+bin.min[2])*.5;
    const bow=bowHeight*Math.max(0,1-(Math.abs(z-center)+clearance)/width);
    if(!bin.cad)return [bin.min[1]+clearance,bin.max[1]-clearance+bow];
    const floor=panel(bin,'floor'),roof=panel(bin,'roof'),dx=x-bin.min[0];
    return [floor.start+dx*floor.slope+clearance*Math.hypot(1,floor.slope),
        roof.start+dx*roof.slope-clearance*Math.hypot(1,roof.slope)+bow];
}

// Round fuel packs in staggered rows. Every candidate has wall clearance
// and a full diameter of clearance from every installed neighboring cell.
export function packingCells(id){
    const {min,max}=hopperBounds(id);
    // Choose the fuller of two layouts that fit the same measured interior.
    const layouts=[[],[]];
    for(const [variant,cells] of layouts.entries()){
        const rowPitch=variant?pitch:pitch*Math.sqrt(3)/2;
        const layerPitch=variant?pitch:pitch*Math.sqrt(2/3);
        for(let layer=0,y=min[1]+wallInset;y<=max[1]-wallInset+1e-6;layer++,y+=layerPitch){
            const offset=variant?0:layer%2*rowPitch/3;
            for(let row=0,x=min[0]+wallInset+offset;x<=max[0]-wallInset+1e-6;row++,x+=rowPitch){
                const start=min[2]+wallInset+(!variant&&(row+layer)%2?pitch/2:0);
                const count=1+Math.floor((max[2]-wallInset-start+1e-6)/pitch);
                for(let col=0;col<count;col++){
                    const z=start+col*pitch;
                    if(cells.every(([a,b,c])=>(a-x)**2+(b-y)**2+(c-z)**2>=pitch**2-1e-8))cells.push([x,y,z]);
                }
            }
        }
    }
    return layouts[0].length>=layouts[1].length?layouts[0]:layouts[1];
}


// [mouth, roller nip, transfer] in the deployed pose, where floor fuel first
// meets the roller and then follows the measured lift into the hopper.
const intakes={
    '581': [[.65,.078,0],[.54,.138,0],[.38,.253,0]],
    '1114': [[.475,.078,0],[.398,.147,0],[.222,.311,0]],
    '1425': [[.64,.078,0],[.558,.164,0],[.342,.23,0]],
    '1678': [[.55,.078,0],[.448,.146,0],[.269,.227,0]],
    '1690': [[.625,.078,0],[.563,.115,0],[.462,.237,0]],
    '1706': [[.653,.078,0],[.577,.146,0],[.383,.218,0]],
    '4915': [[.55,.078,0],[.474,.152,0],[.329,.239,0]],
    '5000': [[0,.078,-.655],[0,.138,-.559],[0,.213,-.36]],
    '6328': [[.68,.078,0],[.59,.112,0],[.397,.244,0]],
    '7769': [[.64,.078,0],[.561,.125,0],[.379,.245,0]],
    '9072': [[.617,.078,0],[.531,.133,0],[.291,.234,0]],
};
export const intakePath=id=>intakes[id];

// A small physics world follows the chassis. This keeps the pile in robot
// coordinates while its spheres exchange momentum and roll on the panels.
export function createHopperWorld(R,bin,dt){
    const world=new R.World({x:0,y:-9.81,z:0});
    world.timestep=dt;
    world.numSolverIterations=10;
    world.integrationParameters.normalizedAllowedLinearError=.0002;
    const {min,max}=bin;
    const skin=.003,thickness=.06;
    const [x0,y0,z0]=min,[x1,y1,z1]=max;
    const center={x:(x0+x1)/2,y:(y0+y1)/2,z:(z0+z1)/2};
    const half={x:(x1-x0)/2,y:(y1-y0)/2,z:(z1-z0)/2};
    const stretch=[],panels=[];
    let front,previousEdge=x1,previousFlex=0;
    const axes=['x','y','z'];
    for(const axis of axes){
        for(const sign of [-1,1]){
            const size={x:half.x+thickness,y:half.y+thickness,z:half.z+thickness};
            size[axis]=thickness;
            const position={...center,[axis]:center[axis]+sign*(half[axis]+thickness-skin)};
            const wall=world.createCollider(R.ColliderDesc.cuboid(size.x,size.y,size.z)
                .setTranslation(position.x,position.y,position.z)
                .setFriction(axis==='y'?.22:.16).setRestitution(.24));
            if(axis==='y'&&(bin.cad||(bin.net&&sign>0)))panels.push({wall,sign});
            else if(axis!=='x')stretch.push({wall,size,position});
            else if(sign>0)front={wall,position};
        }
    }
    function placePanels(){
        for(const {wall,sign} of panels){
            const {start,end,slope}=bin.cad?panel(bin,sign>0?'roof':'floor'):{start:y1,end:y1,slope:0};
            const angle=Math.atan(slope),offset=sign*(thickness-skin);
            const span=bin.max[0]-min[0];
            wall.setHalfExtents({x:Math.hypot(span,end-start)*.5+.07,y:thickness,z:half.z+thickness});
            wall.setTranslation({x:(bin.max[0]+min[0])*.5-Math.sin(angle)*offset,
                y:(start+end)*.5+Math.cos(angle)*offset+(sign>0?bin.flex:0),z:center.z});
            wall.setRotation({x:0,y:0,z:Math.sin(angle/2),w:Math.cos(angle/2)});
        }
    }
    placePanels();
    const guides=new Map();
    const ballCollider=(radius,group,friction)=>R.ColliderDesc.ball(radius)
        .setCollisionGroups(group).setFriction(friction).setRestitution(.29);
    return {
        add(ball,velocity,angular){
            const {x,y,z}=ball.local;
            const rigid=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(x,y,z)
                .setLinvel(velocity.x,velocity.y,velocity.z).setAngvel(angular)
                .setCanSleep(false).setCcdEnabled(true).setLinearDamping(.44).setAngularDamping(.38));
            world.createCollider(ballCollider(RADIUS,0x0001ffff,.24).setContactSkin(.0013).setMass(.215),rigid);
            ball.hopperBody=rigid;
        },
        remove(ball,empty){
            world.removeRigidBody(ball.hopperBody);
            ball.hopperBody=null;
            if(empty){
                for(const rigid of guides.values())world.removeRigidBody(rigid);
                guides.clear();
            }
        },
        free(){world.free();},
        step(balls,gravity,turn,turnAcceleration,roller,intakes,feeders){
            if(!balls.length)return;
            world.gravity=gravity;
            if(bin.net){
                let pressure=0;
                for(const {local,hopperBody} of balls){
                    const [,roof]=hopperHeights(bin,local.x,RADIUS,local.z,0);
                    const centerBias=Math.max(0,1-Math.abs(local.z-center.z)/half.z);
                    const lead=Math.min(.025,Math.max(0,hopperBody.linvel().y)*dt*3);
                    pressure=Math.max(pressure,Math.min(1,Math.max(0,(local.y+lead-roof+.01)/.038))*centerBias);
                }
                // Damped fabric response under load, capped by the straps.
                const want=pressure*.058;
                bin.flex+=(want-bin.flex)*(1-Math.exp(-dt*(want>bin.flex?32:5)));
            }
            const extension=max[0]-x1;
            if(Math.abs(max[0]-previousEdge)>.0005){
                for(const {wall,size,position} of stretch){
                    wall.setHalfExtents({...size,x:size.x+extension*.5});
                    wall.setTranslation({...position,x:position.x+extension*.5});
                }
                front.wall.setTranslation({...front.position,x:front.position.x+extension});
                previousEdge=max[0];
            }
            if(panels.length&&(Math.abs(bin.flex-previousFlex)>.0005||Math.abs(extension-(front?.extension??0))>.0005)){
                placePanels();
                previousFlex=bin.flex;
                if(front)front.extension=extension;
            }
            const active=new Set();
            for(const {ball} of [...intakes,...feeders]){
                const p=ball.local;
                if(p.x<min[0]-.12||p.x>max[0]+.12||p.y<min[1]-.12||p.y>max[1]+.12||
                    p.z<min[2]-.12||p.z>max[2]+.12)continue;
                active.add(ball);
                let rigid=guides.get(ball);
                if(!rigid){
                    rigid=world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(p.x,p.y,p.z));
                    world.createCollider(ballCollider(RADIUS-.002,0x00020001,.16),rigid);
                    guides.set(ball,rigid);
                }else rigid.setNextKinematicTranslation(p);
            }
            for(const [ball,rigid] of guides){
                if(active.has(ball))continue;
                world.removeRigidBody(rigid);
                guides.delete(ball);
            }
            for(const {hopperBody:rigid,local} of balls){
                const v=rigid.linvel();
                // Apparent acceleration in the turning chassis and the drive
                // from the roller bed only where a ball can touch it.
                const [floor]=hopperHeights(bin,local.x,RADIUS);
                const floorDrive=local.y<floor+.018?roller:null;
                const tw=turn*turn;
                rigid.applyImpulse({
                    x:dt*.215*(-turn*2*v.z+tw*local.x-turnAcceleration*local.z+(floorDrive?.x??0)),
                    y:0,
                    z:dt*.215*(turn*2*v.x+tw*local.z+turnAcceleration*local.x+(floorDrive?.z??0))
                },true);
            }
            world.step();
            for(const ball of balls){
                const p=ball.hopperBody.translation(),v=ball.hopperBody.linvel();
                let outside=false;
                for(const [i,axis] of axes.entries()){
                    const [low,high]=axis==='y'?hopperHeights(bin,p.x,RADIUS+.0005,p.z):
                        [min[i]+RADIUS+.0005,max[i]-RADIUS-.0005];
                    if(p[axis]>=low&&p[axis]<=high)continue;
                    p[axis]=Math.min(high,Math.max(low,p[axis]));
                    if(p[axis]===low&&v[axis]<0||p[axis]===high&&v[axis]>0)v[axis]=0;
                    outside=true;
                }
                if(outside){
                    ball.hopperBody.setTranslation(p,true);
                    ball.hopperBody.setLinvel(v,true);
                }
                ball.local.set(p.x,p.y,p.z);
            }
        }
    };
}
