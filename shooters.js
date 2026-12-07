import {packingCells} from './fuel-flow.js?v=2';
// Muzzle coordinates are in robot-local glTF axes. Rates are simulator
// tuning estimates, except for Asura's team-published 10 BPS.
const profiles={
    '581':  ['Drum',           14, .42, -.32,.51, 0,    [-.16,0,.16]],
    '1114': ['Wide drum',      24, .44, -.31,.65, 0,    [-.24,-.08,.08,.24]],
    '1425': ['Drum',           12, .45, -.25,.50, 0,    [-.14,.14]],
    '1678': ['Wide dumper',    26, .44, -.35,.52, 0,    [-.24,-.08,.08,.24]],
    '1690': ['Single turret',   7, .79, -.035,.54,-.144, [0]],
    '1706': ['Twin turrets',   10, .75, -.246,.497,-.045,    [-.224,.220]],
    '4915': ['Single turret',   6, .78, -.135,.579,.041, [0]],
    '5000': ['Single turret',   6, .79,  .11,.523, 0,   [0]],
    '6328': ['Wide drum',      24, .47, -.25,.54, 0,    [-.23,-.077,.077,.23]],
    '7769': ['Wide dumper',    22, .43, -.30,.57, 0,    [-.21,-.07,.07,.21]],
    '9072': ['Twin turrets',   10, .78, -.211,.48, 0,   [-.19,.19]],
};
const exitForward={'1690':[.91,0,.415],'1706':[-.89,0,-.46],'4915':[0,0,-1],'5000':[1,0,0]};
export function shooterProfile(id){
    const [type,bps,flight,x,y,z,lanes]=profiles[id];
    return {type,bps,capacity:packingCells(id).length,flight,forward:exitForward[id]??[-1,0,0],bpsSource:id==='9072'?'Team reported':'Sim estimate',
        muzzles:lanes.map(offset=>[x,y,z+offset])};
}

// Pickup, transfer and throat landmarks, in robot-local metres. Broad drums
// distribute their feed across the width, while rotary feeders start centrally.
const feederLandmarks={
    '581':  [[.04,.22,0],[-.18,.33,0],[-.25,.43,0]],
    '1114': [[.13,.23,0],[-.10,.36,0],[-.23,.54,0]],
    '1425': [[.06,.22,0],[-.10,.31,0],[-.17,.42,0]],
    '1678': [[.10,.24,0],[-.13,.33,0],[-.26,.43,0]],
    '1690': [[.088,.284,-.085],[-.134,.31,-.187],[-.099,.457,-.171]],
    '1706': [[.09,.19,0],[-.06,.27,0],[-.16,.41,0]],
    '4915': [[.12,.265,.12],[-.135,.355,.147],[-.135,.474,.127]],
    '5000': [[.11,.218,0],[-.002,.335,0],[.006,.448,0]],
    '6328': [[.10,.25,0],[-.06,.33,0],[-.16,.44,0]],
    '7769': [[.12,.24,0],[-.08,.35,0],[-.20,.47,0]],
    '9072': [[.10,.20,0],[-.015,.275,0],[-.111,.35,0]],
};
export function fuelChannel(id,muzzle){
    const points=feederLandmarks[id];
    const shared=id==='1706'||id==='9072'||profiles[id][6].length>2||id==='1425';
    const path=points.map(([x,y,z],i)=>[x,y,shared?muzzle[2]*(i===0?.68:1):z]);
    // Align the last few centimeters with the barrel, before handing the
    // ball back to field physics. The individual drum lanes stay separate.
    if(id!=='9072'&&id!=='1678'){
        const [fx,,fz]=exitForward[id]??[-1,0,0];
        path[2]=[muzzle[0]-.064*fx,muzzle[1]-.043,muzzle[2]-.064*fz];
    }
    return [...path,muzzle];
}
