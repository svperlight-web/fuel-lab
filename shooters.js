// Muzzle coordinates are in robot-local glTF axes. Rates are simulator
// tuning estimates, except for Asura's team-published 10 BPS.
const profiles={
    '581':  ['Drum',           14, 40, .42, -.32,.51, 0,    [-.16,0,.16]],
    '1114': ['Wide drum',      24, 55, .44, -.31,.65, 0,    [-.24,-.08,.08,.24]],
    '1425': ['Drum',           12, 42, .45, -.25,.50, 0,    [-.14,.14]],
    '1678': ['Wide dumper',    26, 55, .44, -.35,.52, 0,    [-.24,-.08,.08,.24]],
    '1690': ['Single turret',   7, 60, .79, -.12,.50,.029, [0]],
    '1706': ['Twin turrets',   10, 40, .75, -.24,.50, 0,    [-.224,.220]],
    '4915': ['Single turret',   6, 35, .78, -.22,.50,.147, [0]],
    '5000': ['Single turret',   6, 45, .79, -.11,.51, 0,   [0]],
    '6328': ['Wide drum',      24, 48, .47, -.25,.54, 0,    [-.23,-.077,.077,.23]],
    '7769': ['Wide dumper',    22, 55, .43, -.30,.57, 0,    [-.21,-.07,.07,.21]],
    '9072': ['Twin turrets',   10, 45, .78, -.211,.48, 0,   [-.19,.19]],
    '620':  ['Single turret',   5, 38, .78, -.075,.55, 0,  [0]]
};
export function shooterProfile(id){
    const [type,bps,capacity,flight,x,y,z,lanes]=profiles[id];
    return {type,bps,capacity,flight,bpsSource:id==='9072'?'Team reported':'Sim estimate',
        muzzles:lanes.map(offset=>[x,y,z+offset])};
}

// Pickup, transfer and throat landmarks, in robot-local metres. Broad drums
// distribute their feed across the width, while rotary feeders start centrally.
const feederLandmarks={
    '581':  [[.04,.22,0],[-.18,.33,0],[-.25,.43,0]],
    '1114': [[.13,.23,0],[-.10,.36,0],[-.23,.54,0]],
    '1425': [[.06,.22,0],[-.10,.31,0],[-.17,.42,0]],
    '1678': [[.10,.24,0],[-.13,.33,0],[-.26,.43,0]],
    '1690': [[.17,.19,0],[.063,.26,.029],[.025,.40,.029]],
    '1706': [[.09,.19,0],[-.06,.27,0],[-.16,.41,0]],
    '4915': [[.07,.20,.07],[-.02,.27,.147],[-.13,.42,.147]],
    '5000': [[.11,.17,0],[.012,.25,0],[-.019,.41,0]],
    '6328': [[.10,.25,0],[-.06,.33,0],[-.16,.44,0]],
    '7769': [[.12,.24,0],[-.08,.35,0],[-.20,.47,0]],
    '9072': [[.10,.20,0],[-.015,.275,0],[-.111,.35,0]],
    '620':  [[.055,.19,0],[0,.275,0],[0,.43,0]]
};
export function fuelChannel(id,lane,muzzle){
    const points=feederLandmarks[id];
    const shared=id==='1706'||id==='9072'||profiles[id][7].length>2||id==='1425';
    return points.map(([x,y,z],i)=>[x,y,shared?muzzle[2]*(i===0?.68:1):z])
        .concat([muzzle]);
}
