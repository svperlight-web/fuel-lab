import * as T from 'three';

export function buildArena(R, world, carpet) {
    const group=new T.Group();
    const colliders=[];
    const blue=new T.MeshStandardMaterial({color:'#246cca',roughness:.72});
    const red=new T.MeshStandardMaterial({color:'#c63e4d',roughness:.72});
    const steel=new T.MeshStandardMaterial({color:'#5e7183',metalness:.45});
    const glass=new T.MeshPhysicalMaterial({color:'#a9d3e6',transparent:true,opacity:.23,depthWrite:false});
    const frame=new T.MeshStandardMaterial({color:'#171e29',metalness:.4,roughness:.46});
    const signMaterial=new T.MeshStandardMaterial({color:'#eaf3ff',roughness:.75});
    const strip=new T.MeshStandardMaterial({color:'#a7bacb',metalness:.4});
    const tape=new T.MeshStandardMaterial({color:'#d3e1ed'});
    function box(x,y,z,w,h,d,mat,solid=true){
        const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),mat);
        mesh.position.set(x,y,z);mesh.receiveShadow=true;
        group.add(mesh);
        if(solid)colliders.push(world.createCollider(R.ColliderDesc.cuboid(w/2,h/2,d/2)
            .setTranslation(x,y,z).setFriction(.8).setRestitution(.23)));
    }
    function bump(x,z,mat){
        const vertices=new Float32Array([
            -.564,0,-.927, 0,.1654,-.927, .564,0,-.927,
            -.564,0,.927, 0,.1654,.927, .564,0,.927
        ]);
        const collider=R.ColliderDesc.convexHull(vertices).setTranslation(x,0,z).setFriction(.76);
        colliders.push(world.createCollider(collider));
        const geo=new T.BufferGeometry();
        geo.setAttribute('position',new T.BufferAttribute(vertices,3));
        geo.setIndex([0,3,4,0,4,1,1,4,5,1,5,2,0,1,2,3,5,4,0,2,5,0,5,3]);
        geo.computeVertexNormals();
        const mesh=new T.Mesh(geo,mat);mesh.receiveShadow=true;mesh.position.set(x,0,z);group.add(mesh);
    }
    // Keep the play surface and collisions aligned. Extra trim is render-only.
    box(0,-.18,0,16.79,.25,8.3,frame,false);
    box(0,-.055,0,16.54,.10,8.07,carpet,false);
    box(0,.002,0,.035,.003,8.06,tape,false);
    for(const sign of [-1,1]){
        const mat=sign<0?blue:red;
        const x=sign*4.24;
        box(0,.23,sign*4.085,16.65,.46,.10,glass);
        box(0,.07,sign*4.085,16.65,.14,.12,steel,false);
        box(0,.47,sign*4.085,16.65,.04,.12,steel,false);
        box(sign*8.32,.55,0,.10,1.1,8.2,glass);
        box(sign*8.28,.27,0,.14,.54,8.2,steel,false);
        box(x,.61,0,1.19,1.22,1.05,steel);
        box(x,.003,0,.033,.004,8.03,mat,false);
        for(let i=-8;i<=8;i++){
            box(i,.24,sign*4.088,.034,.48,.081,frame,false);
        }
        for(let i=-2;i<=2;i++){
            box(sign*8.31,.66,i*1.58,.15,.94,.052,strip,false);
        }
        for(const face of [-1,1]){
            box(x+face*.598,.76,0,.018,.76,.94,frame,false);
            box(x+face*.611,1.22,0,.024,.095,1.03,mat,false);
            for(const z of [-.31,0,.31]){
                box(x+face*.625,1.17,z,.01,.119,.119,signMaterial,false);
                box(x+face*.632,1.17,z,.008,.064,.064,frame,false);
                box(x+face*.638,1.163,z+.01,.006,.022,.022,signMaterial,false);
            }
        }
        // Thin lines sketch the rear catch screen without filling its opening.
        const points=[];
        const panelX=x+sign*.53;
        for(let i=0;i<=20;i++){
            const z=-.52+i*.052,y=1.83+i*.052;
            points.push(panelX,1.83,z,panelX+sign*.28,2.87,z,
                panelX+sign*(i/20)*.28,y,-.52,panelX+sign*(i/20)*.28,y,.52);
        }
        const net=new T.BufferGeometry();
        net.setAttribute('position',new T.Float32BufferAttribute(points,3));
        group.add(new T.LineSegments(net,new T.LineBasicMaterial({color:'#84909a',transparent:true,opacity:.48})));
        for(const side of [-1,1]){
            box(x+side*.49,1.53,0,.10,.60,1.07,mat);
            box(x,1.53,side*.49,.88,.60,.10,mat);
            bump(x,side*(.525+.927),mat);
            box(x,.61,side*3.35,1.19,.09,1.38,mat);
            box(x,.664,side*3.35,1.19,.021,1.37,frame,false);
            box(x,.678,side*3.35,1.19,.007,.052,mat,false);
            box(x,.30,side*2.55,.43,.60,.20,steel);
            box(x,.30,side*4.00,.43,.60,.14,steel);
            box(sign*7.68,.95,side*.41,.09,1.90,.09,mat);
            for(const y of [.69,1.18,1.69])box(sign*7.68,y,0,.10,.042,.91,mat);
        }
        box(sign*7.8,.015,sign*2.65,.88,.03,.08,mat);
        box(sign*7.36,.015,sign*3.15,.08,.03,1.08,mat);
        box(sign*8.18,.62,-sign*2.82,.22,1.24,1.28,mat,false);
    }
    return {group,colliders};
}
