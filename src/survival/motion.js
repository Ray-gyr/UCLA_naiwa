import {RULES as R} from './config.js';
const limit=(n,a,b)=>Math.max(a,Math.min(b,n));

export function cameraMovement(yaw,strafe,forward){
  return {x:Math.cos(yaw)*strafe+Math.sin(yaw)*forward,y:Math.sin(yaw)*strafe-Math.cos(yaw)*forward};
}
export function launchProjectile(player,aim,kind,time){
  const from=aim.origin?{...aim.origin}:{x:player.x,y:player.y,height:48};
  let vx,vz,vy;
  if(aim.direction){
    const d=aim.direction,length=Math.hypot(d.x,d.y,d.z)||1;
    vx=d.x/length*R.throwSpeed;vz=d.z/length*R.throwSpeed;vy=d.y/length*R.throwSpeed+R.throwLift;
  }else{
    const dx=aim.x-player.x,dz=aim.y-player.y,length=Math.hypot(dx,dz)||1,range=Math.min(length,370);
    vx=dx/length*range/.55;vz=dz/length*range/.55;vy=(R.gravity*.55*.55/2-from.height)/.55;
  }
  from.height=Math.max(8,from.height);
  const duration=(vy+Math.sqrt(vy*vy+2*R.gravity*from.height))/R.gravity;
  const x=limit(from.x+vx*duration,10,R.width-10),y=limit(from.y+vz*duration,10,R.height-10);
  return {kind,from,x,y,vx:(x-from.x)/duration,vz:(y-from.y)/duration,vy,born:time,duration};
}
export function projectilePosition(shot,time){
  const t=limit(time-shot.born,0,shot.duration);
  return {x:shot.from.x+shot.vx*t,y:shot.from.y+shot.vz*t,height:Math.max(0,shot.from.height+shot.vy*t-R.gravity*t*t/2),falling:shot.vy-R.gravity*t<=0};
}
