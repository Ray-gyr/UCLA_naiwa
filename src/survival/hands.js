import * as THREE from 'three';

// First-person naiwa hands: stubby, rounded mitten fingers in the character's skin
// colour. The right hand cups the held item from below, the left one steadies it
// from the side (like holding an egg up to the camera).
const ease=t=>t<0?0:t>1?1:t*t*(3-2*t);

function hand(material,side){
  const g=new THREE.Group();
  const palm=new THREE.Mesh(new THREE.SphereGeometry(.05,20,14),material);palm.scale.set(1,.5,1.15);g.add(palm);
  // Four short round fingers along the front edge, curling up around the item.
  for(let i=0;i<4;i++){
    const f=new THREE.Mesh(new THREE.CapsuleGeometry(.0135,.03,6,10),material);
    const x=(-.033+i*.022)*side;f.position.set(x,.016,-.054+Math.abs(i-1.5)*.004);f.rotation.set(-1.0-Math.abs(i-1.5)*.08,0,(i-1.5)*-.12*side);g.add(f);
  }
  const thumb=new THREE.Mesh(new THREE.CapsuleGeometry(.015,.03,6,10),material);thumb.position.set(-.05*side,.02,-.012);thumb.rotation.set(-.35,0,.95*side);g.add(thumb);
  // Forearm disappearing off the bottom of the screen.
  const arm=new THREE.Mesh(new THREE.CapsuleGeometry(.036,.32,6,12),material);arm.position.set(.03*side,-.07,.17);arm.rotation.set(1.05,0,-.18*side);g.add(arm);
  return g;
}

export class Hands{
  constructor(camera){
    this.material=new THREE.MeshStandardMaterial({color:'#f6d44c',roughness:.55,emissive:'#3a2a00',emissiveIntensity:1});
    this.root=new THREE.Group();camera.add(this.root);
    this.right=hand(this.material,1);this.left=hand(this.material,-1);
    this.socket=new THREE.Group();this.right.add(this.socket);this.socket.position.set(0,.028,-.008);
    this.root.add(this.right,this.left);
    this.base={right:new THREE.Vector3(.16,-.235,-.37),left:new THREE.Vector3(.065,-.21,-.36)};
    this.right.rotation.set(.2,-.12,0);this.left.rotation.set(.1,.25,-1.25);
    this.item=null;this.kind=null;this.want=null;this.throwAt=-9;this.swapAt=-9;this.dead=null;this.bob=0;
  }
  setColor(color){this.material.color.set(color);this.material.emissive.set(color).multiplyScalar(.09);}
  // `make(kind)` builds a fresh item model; null kind = empty hands. The change is applied in update().
  hold(kind,make){this.make=make;this.want=kind;}
  apply(kind){if(this.item)this.socket.remove(this.item);this.kind=kind;this.item=kind?this.make(kind):null;if(this.item)this.socket.add(this.item);}
  throw(now){this.throwAt=now;if(this.item){this.socket.remove(this.item);this.item=null;}this.kind=null;}
  die(now){this.dead=now;}
  reset(){this.dead=null;this.throwAt=-9;this.swapAt=-9;this.want=null;if(this.item)this.socket.remove(this.item);this.item=null;this.kind=null;}
  update(now,dt,moving,airborne,view={}){
    if(this.want!==this.kind&&now-this.throwAt>=.32){
      if(this.kind&&this.want){if(now-this.swapAt>.24)this.swapAt=now;else if(now-this.swapAt>=.11)this.apply(this.want);}
      else this.apply(this.want);
    }
    this.bob+=dt*(moving?9:1.6);
    const sway=moving?.012:.004,bx=Math.sin(this.bob*.5)*sway,by=Math.abs(Math.sin(this.bob*.5))*sway*1.3+(airborne?-.03:0);
    const r=this.right.position.copy(this.base.right),l=this.left.position.copy(this.base.left);
    r.x+=bx;r.y+=by;l.x+=bx;l.y+=by;
    this.right.rotation.set(.2,-.12,0);this.left.rotation.set(.1,.25,-1.25);
    // Hands trail behind fast turns and look-ups, which sells the speed of the camera.
    const lag=(x,m)=>Math.max(-m,Math.min(m,x));this.root.position.set(lag(-(view.turn||0)*.005,.04),lag(-(view.tilt||0)*.005,.03)-(view.speed||0)*.012,0);this.root.rotation.z=lag((view.turn||0)*.01,.06);
    // Throw: right hand snaps forward and up, left hand lets go, then both come back.
    const t=now-this.throwAt;
    if(t<.55){const out=ease(t/.12)*(1-ease((t-.18)/.37));r.z-=.12*out;r.y+=.07*out;this.right.rotation.x-=1.1*out;l.x-=.05*out;l.y-=.04*out;}
    // Item switch: dip out of frame and come back with the new thing.
    const s=now-this.swapAt;if(s<.24){const dip=Math.sin(s/.24*Math.PI);r.y-=.09*dip;l.y-=.09*dip;}
    // Empty hands: lowered, palms open, a slight tremble.
    if(!this.kind&&t>=.55){const tremble=Math.sin(now*37)*.0016;r.y-=.03-tremble;l.y-=.03+tremble;l.x-=.02;this.left.rotation.z=-.9;}
    // Caught: you let go and the hands drop out of frame, leaving nothing between you and him.
    if(this.dead!==null){const k=ease((now-this.dead)/.18);r.y-=.4*k;l.y-=.4*k;r.x+=.08*k;l.x-=.08*k;this.right.rotation.z-=.6*k;this.left.rotation.z+=.6*k;}
  }
}
