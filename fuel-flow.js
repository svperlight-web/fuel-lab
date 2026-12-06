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
    '1678': [[-.135,.224,-.322],[.212,.565,.322]],
    '1690': [[-.045,.219,-.334],[.288,.532,.334]],
    '1706': [[-.015,.197,-.337],[.306,.505,.337]],
    '4915': [[-.09,.162,-.29],[.30,.46,.29]],
    '5000': [[-.21,.155,-.29],[.22,.436,.29]],
    '6328': [[-.15,.15,-.29],[.29,.468,.29]],
    '7769': [[-.158,.207,-.318],[.294,.527,.318]],
    '9072': [[-.02,.176,-.338],[.30,.54,.338]],
};

export function hopperBounds(id){
    const [min,max]=hoppers[id];
    return {min,max};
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

// The pile is simulated in hopper coordinates so acceleration and impacts
// stir the fuel without letting it tunnel through a moving wall.
export function stepHopper(balls,bin,force,dt){
    if(!balls.length)return;
    const {min,max}=bin;
    const axes=['x','y','z'];
    const limit=ball=>{
        for(const [i,axis] of axes.entries()){
            const lo=min[i]+RADIUS+.005,hi=max[i]-RADIUS-.005;
            const p=ball.local,v=ball.hopperVelocity;
            if(p[axis]<lo){p[axis]=lo;v[axis]=Math.max(0,-v[axis]*.20);}
            if(p[axis]>hi){p[axis]=hi;v[axis]=Math.min(0,-v[axis]*.20);}
        }
    };
    for(const ball of balls){
        ball.hopperVelocity.addScaledVector(force,dt).multiplyScalar(Math.exp(-2.4*dt));
        ball.local.addScaledVector(ball.hopperVelocity,dt);
        limit(ball);
    }
    for(let pass=0;pass<24;pass++){
        let contact=false;
        for(let i=0;i<balls.length;i++)for(let j=i+1;j<balls.length;j++){
            const a=balls[i],b=balls[j];
            const x=b.local.x-a.local.x,y=b.local.y-a.local.y,z=b.local.z-a.local.z;
            const squared=x*x+y*y+z*z;
            const separation=FUEL_DIAMETER+.004;
            if(squared>=separation*separation)continue;
            const length=Math.sqrt(squared);
            const nx=length>1e-6?x/length:1,ny=length>1e-6?y/length:0,nz=length>1e-6?z/length:0;
            const shift=(separation-length)*.51;
            a.local.x-=nx*shift;a.local.y-=ny*shift;a.local.z-=nz*shift;
            b.local.x+=nx*shift;b.local.y+=ny*shift;b.local.z+=nz*shift;
            if(!pass){
                const va=a.hopperVelocity,vb=b.hopperVelocity;
                const impact=Math.min(0,(vb.x-va.x)*nx+(vb.y-va.y)*ny+(vb.z-va.z)*nz)*.58;
                va.x+=nx*impact;va.y+=ny*impact;va.z+=nz*impact;
                vb.x-=nx*impact;vb.y-=ny*impact;vb.z-=nz*impact;
            }
            limit(a);limit(b);contact=true;
        }
        if(!contact)break;
    }
}
