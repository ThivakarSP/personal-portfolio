'use strict';
// Sage is the player's cursor. Collect crystals and evade spirits in a 35-second round.
const spellboundChase = {
    id:'chase', rankKey:'chase-v4', title:'Spellbound Chase', genre:'Survival', duration:35,
    path:'M12 2l2 7 7 3-7 2-2 8-2-8-7-2 7-3zM4 19l4-4',
    how:'Guide Sage with your cursor to collect crystals and dodge spirits. Click or tap for a brief protective shield every two seconds.',
    customCursor:true, init:chaseInit, update:chaseUpdate, draw:chaseDraw, action:chaseShield, displayScore:()=>Math.round(state.displayScore??score), timeLimitMessage:()=>state.fatalAt!==undefined?'Out of lives.':undefined
};
const chaseHudHeight=48;
const chaseLifeBonus=200;
const chaseWaveRadius=140;
const chaseSpinDuration=.72;
const chaseWaveDuration=chaseSpinDuration;
const chaseTickRate=40, chaseTickSeconds=1/chaseTickRate;
function chaseRand(a,b){
    let x=state.randomSeed>>>0;x^=x<<13;x^=x>>>17;x^=x<<5;state.randomSeed=x>>>0;
    return a+(state.randomSeed/4294967296)*(b-a);
}
function chaseEdge(){
    const side=Math.floor(chaseRand(0,4));
    return{x:side===0?0:side===1?W:chaseRand(0,W),y:side===2?0:side===3?H:chaseRand(0,H),r:chaseRand(13,20),speed:chaseRand(65,105)};
}
const chasePoseCanvas=document.createElement('canvas');chasePoseCanvas.width=180;chasePoseCanvas.height=120;
const chasePoseCtx=chasePoseCanvas.getContext('2d');
function chaseSpinProgress(age){const p=clamp(age/chaseSpinDuration,0,1);return p*p*(3-2*p)}
function chaseWaveSize(age){return chaseWaveRadius*chaseSpinProgress(age)}
function chaseSpinAngle(age,direction){return direction*TAU*chaseSpinProgress(age)}
function chaseAngleStep(current,target,dt,rate=13){const delta=Math.atan2(Math.sin(target-current),Math.cos(target-current));return current+delta*(1-Math.exp(-dt*rate))}
function chaseKnockback(e,p,wave,dt){
    const age=elapsed-state.shieldAt,d=distance(e,p);
    // Each spirit takes a single outward impulse when the expanding ring reaches it.
    if(age<=chaseWaveDuration+dt&&d<wave+e.r&&e.waveHit!==state.shieldAt){
        const a=d>0?angle(p,e):e.seed;
        const force=550+300*(1-clamp(d/chaseWaveRadius,0,1));
        e.waveHit=state.shieldAt;e.knockAt=elapsed;e.knockVx=Math.cos(a)*force;e.knockVy=Math.sin(a)*force;
        playGameSound('impact');
        e.knockAngle=a;e.knockTrail=[];chaseFlash(e.x,e.y,28,'knock',a);
    }
    const recoilAge=elapsed-(e.knockAt??-10),knocking=recoilAge<.72;
    if(knocking){
        e.knockTrail.push({x:e.x,y:e.y,t:elapsed});
        e.knockVx*=Math.exp(-dt*4.2);e.knockVy*=Math.exp(-dt*4.2);
        const returnToChase=clamp((recoilAge-.38)/.34,0,1),a=angle(e,p),speed=e.speed+elapsed*1.55;
        e.knockVx+=(Math.cos(a)*speed-e.knockVx)*returnToChase*dt*7;
        e.knockVy+=(Math.sin(a)*speed-e.knockVy)*returnToChase*dt*7;
        e.x+=e.knockVx*dt;e.y+=e.knockVy*dt;
        // Soft arena-edge rebound keeps spirits visible and preserves their recoil momentum.
        if(e.x<-18||e.x>W+18){e.x=clamp(e.x,-18,W+18);e.knockVx*=-.35}
        if(e.y<-18||e.y>H+18){e.y=clamp(e.y,-18,H+18);e.knockVy*=-.35}
    }else toward(e,p,dt,e.speed+elapsed*1.55);
    const desired=knocking&&recoilAge<.42?e.knockAngle:angle(e,p);
    e.heading=chaseAngleStep(e.heading??desired,desired,dt);
    e.knockTrail=(e.knockTrail||[]).filter(q=>elapsed-q.t<.28);
    return knocking;
}
function chasePalette(){
    const dark=document.documentElement.classList.contains('chase-dark');
    return dark
        ?{bg:'#19211c',edge:'#111713',grid:'#758277',ink:'#e8ede5',muted:'#a5b0a4',particle:'#a8c29f',bar:'#39483b',accent:'#9eb69a'}
        :{bg:'#fbfcf9',edge:'#e8eee5',grid:'#a0ad9d',ink:'#222a23',muted:'#687567',particle:'#738d6a',bar:'#d5dfd0',accent:'#5e7957'};
}
function chaseCrystal(){
    const p=state.player,items=state.items||[];let candidate;
    for(let i=0;i<18;i++){
        candidate={x:chaseRand(45,855),y:chaseRand(75,455),seed:chaseRand(0,TAU),born:elapsed};
        if(distance(candidate,p)>70&&items.every(q=>distance(candidate,q)>55))return candidate;
    }
    return candidate;
}
function chaseSpawn(){
    const p=state.player;
    let e=chaseEdge();
    // Avoid spawning a pursuer directly on Sage, especially near the arena edge.
    for(let i=0;i<8&&distance(e,p)<160;i++){const candidate=chaseEdge();if(distance(candidate,p)>distance(e,p))e=candidate;}
    e.r=chaseRand(12,17);e.seed=chaseRand(0,TAU);e.speed=chaseRand(72,103);state.enemies.push(e);
}
function chaseVisualPose(p,s,t){
    const waveAge=t-s.shieldAt,spinning=waveAge>=0&&waveAge<chaseSpinDuration;
    const spin=spinning?chaseSpinAngle(waveAge,s.spinFacing??p.turnDirection):0;
    const activation=spinning?Math.sin(Math.PI*clamp(waveAge/chaseSpinDuration,0,1)):0;
    const yaw=(spinning?(s.spinStartYaw??p.yaw):p.yaw)+spin;
    const hover=1-p.flight,phase=t*TAU/2.65;
    // Slow buoyant drift and a small broom rock fade out naturally as she accelerates.
    let drift=Math.sin(phase*.78+.5)*1.5*hover;
    let bob=(Math.sin(phase)*5.2+Math.sin(phase*2+.65)*.7)*hover+Math.sin(t*7)*.9*p.flight-activation*5;
    const rock=Math.sin(phase+.7)*.047*hover;
    let rotation=p.tilt*Math.sin(yaw)*(spinning?.18:1)+rock*(spinning?.18:1);
    const damageAge=t-(s.damage?.t??-10),hurt=damageAge>=0&&damageAge<.60;
    const spring=hurt?Math.sin(Math.PI*clamp(damageAge/.60,0,1))*Math.exp(-damageAge*4.2):0;
    const direction=s.damage?.direction??0;
    drift+=Math.cos(direction)*spring*25;bob+=Math.sin(direction)*spring*25-spring*4;
    rotation+=spring*(Math.cos(direction)*.34+Math.sin(damageAge*25)*.12);
    const scaleX=1-spring*.13,scaleY=1+spring*.15;
    // Keep the full broom and rider clear of the HUD and canvas edges, including recoil and lean.
    const cos=Math.abs(Math.cos(rotation)),sin=Math.abs(Math.sin(rotation));
    const halfWidth=65*scaleX*cos+38*scaleY*sin;
    const halfHeight=65*scaleX*sin+38*scaleY*cos;
    drift=clamp(p.x+drift,halfWidth,W-halfWidth)-p.x;
    bob=clamp(p.y+bob,chaseHudHeight+halfHeight,H-halfHeight)-p.y;
    const flash=damageAge>=0&&damageAge<.18?1-damageAge/.18:0;
    const blink=damageAge>=.18&&damageAge<.85?.24*Math.sin(Math.PI*(damageAge-.18)/.67)**2*(.6+.4*Math.sin(damageAge*24)**2):0;
    return{waveAge,spinning,yaw,drift,bob,rotation,scaleX,scaleY,flash,opacity:1-blink};
}
function chaseBroomTip(p,pose){
    // Project the back of the broom using the same heading and rocking transform as the sprite.
    const x=-Math.sin(pose.yaw)*(52+10*p.flight)*pose.scaleX,y=(12-Math.cos(pose.yaw)*(10+3*p.flight))*pose.scaleY;
    const co=Math.cos(pose.rotation),si=Math.sin(pose.rotation);
    return{x:p.x+pose.drift+x*co-y*si,y:p.y+pose.bob+x*si+y*co};
}
function chaseTrailLength(speed){return 26+170*clamp(speed/650,0,1);}
function chaseRecordWake(s,p,travel){
    if(travel>.15&&p.speed>22){
        const tip=chaseBroomTip(p,chaseVisualPose(p,s,elapsed)),strength=clamp(p.speed/650,0,1);
        const previous=s.wake.at(-1),gap=previous?distance(previous,tip):0;
        const count=previous&&elapsed-previous.t<.09?Math.max(1,Math.min(14,Math.ceil(gap/8))):1;
        for(let i=1;i<=count;i++){
            const f=i/count,join=previous&&elapsed-previous.t<.09;
            s.wake.push({x:join?previous.x+(tip.x-previous.x)*f:tip.x,y:join?previous.y+(tip.y-previous.y)*f:tip.y,t:join?previous.t+(elapsed-previous.t)*f:elapsed,strength,life:.18+strength*.40,break:!join});
        }
    }
    s.wake=s.wake.filter(q=>elapsed-q.t<q.life);
    if(s.wake.length>110)s.wake.splice(0,s.wake.length-110);
}
function chaseTrailSamples(wake,t){
    if(wake.length<2)return [];
    const last=wake.at(-1),limit=chaseTrailLength(last.strength*650),samples=[];let length=0;
    for(let i=wake.length-1;i>=0;i--){
        const q=wake[i];if(i<wake.length-1){if(wake[i+1].break)break;length+=distance(q,wake[i+1]);}
        if(length>limit)break;
        const timeFade=clamp(1-(t-q.t)/q.life,0,1),lengthFade=clamp(1-length/limit,0,1);
        const fade=Math.min(timeFade,lengthFade);
        samples.push({...q,fade,width:(1.8+5.5*q.strength)*Math.sqrt(fade),arcLength:length});
    }
    return samples.reverse();
}
function chaseDrawWake(wake,t,color){
    const samples=chaseTrailSamples(wake,t);if(samples.length<2)return;
    // Overlapping rounded quadratic segments create a continuous, tapered ink ribbon.
    const midpoint=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
    for(const pass of [{width:2.1,opacity:.08},{width:1.0,opacity:.38},{width:.28,opacity:.40}]){
        ctx.save();ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle=color;
        for(let i=0;i<samples.length;i++){
            const q=samples[i];if(q.fade<=0)continue;
            const start=i?midpoint(samples[i-1],q):q,end=i<samples.length-1?midpoint(q,samples[i+1]):q;
            ctx.globalAlpha=q.fade*pass.opacity*q.strength;ctx.lineWidth=Math.max(.4,q.width*pass.width);
            ctx.beginPath();ctx.moveTo(start.x,start.y);ctx.quadraticCurveTo(q.x,q.y,end.x,end.y);ctx.stroke();
        }
        ctx.restore();
    }
}
function chaseInit(){
    Object.assign(state,{player:{x:state.player.x,y:state.player.y,yaw:Math.PI/2,targetYaw:Math.PI/2,turnDirection:1,tilt:0,flight:0,speed:0},lives:3,crystals:0,combo:0,shieldAt:-10,items:[],enemies:[],fx:[],wake:[],pickups:[],displayScore:0,displayGoal:0,spawn:1,lastHit:-10});
    pointer.x=state.player.x;pointer.y=state.player.y;for(let i=0;i<3;i++)state.items.push(chaseCrystal());chaseSpawn();chaseSpawn();
}
function chaseFlash(x,y,r,kind='shock',direction=0){state.fx.push({x,y,r,kind,direction,t:elapsed,seed:rand(0,TAU)})}
function chaseShield(){
    state.shieldRequested=true;
}
function chaseActivateShield(){
    const s=state,p=s.player;if(s.fatalAt!==undefined||elapsed-s.shieldAt<2)return;s.shieldAt=elapsed;s.spinFacing=p.turnDirection;s.spinStartYaw=p.yaw;
    playGameSound('shield');
    burst(p.x,p.y,chasePalette().particle,20);
}
const chaseAbsorbDuration=.32;
function chaseAbsorbTarget(p,s,t){const pose=chaseVisualPose(p,s,t);return{x:p.x+pose.drift,y:p.y+pose.bob-3};}
function chaseAbsorbPose(event,p,s,t){
    const progress=clamp((t-event.t)/chaseAbsorbDuration,0,1),end=chaseAbsorbTarget(p,s,t);
    const dx=end.x-event.x,dy=end.y-event.y,d=Math.hypot(dx,dy),nx=d>1?-dy/d:Math.cos(event.seed),ny=d>1?dx/d:Math.sin(event.seed);
    const bend=16+Math.min(22,d*.25),control={x:(event.x+end.x)/2+nx*bend*event.bend,y:(event.y+end.y)/2+ny*bend*event.bend};
    const point=k=>{const e=k*k*(2-k),one=1-e;return{x:one*one*event.x+2*one*e*control.x+e*e*end.x,y:one*one*event.y+2*one*e*control.y+e*e*end.y,nx,ny};};
    const location=point(progress),trail=[];for(let i=1;i<=5;i++)if(progress>i*.05)trail.push(point(progress-i*.05));
    return{...location,progress,trail};
}
function chaseUpdatePickups(s,p,dt){
    for(const event of s.pickups){
        if(event.arrival!==undefined||elapsed-event.t<chaseAbsorbDuration)continue;
        const target=chaseAbsorbTarget(p,s,elapsed);event.arrival=elapsed;event.impactX=target.x;event.impactY=target.y;
        // Merge nearly simultaneous arrivals into one readable score popup without changing the earned total.
        const recent=s.pickups.find(other=>other!==event&&other.arrival!==undefined&&!other.hideScore&&elapsed-other.arrival<.1&&Math.hypot(other.impactX-event.impactX,other.impactY-event.impactY)<38);
        if(recent){recent.displayAmount=(recent.displayAmount??recent.amount)+event.amount;event.hideScore=true;}
        s.displayGoal+=event.amount;
        s.scoreAnimation?.cancel();s.scoreAnimation=$('score').animate([{transform:'scale(1)'},{transform:'scale(1.17)',offset:.38},{transform:'scale(1)'}],{duration:260,easing:'ease-out'});
    }
    s.displayScore+=(s.displayGoal-s.displayScore)*(1-Math.exp(-dt*14));
    if(Math.abs(s.displayGoal-s.displayScore)<.5)s.displayScore=s.displayGoal;
    s.pickups=s.pickups.filter(event=>event.arrival===undefined||elapsed-event.arrival<1.04);
}
function chaseUpdate(dt){
    const s=state,p=s.player;
    if(s.fatalAt!==undefined){p.speed=0;p.flight*=Math.exp(-dt*6);s.wake=s.wake.filter(q=>elapsed-q.t<q.life);chaseUpdatePickups(s,p,dt);status('LIVES','♡♡♡');if(s.tick-s.fatalTick>=24)end('Out of lives.');return;}
    const previous={x:p.x,y:p.y},dx=pointer.x-p.x,dy=pointer.y-p.y;
    const distanceToPointer=Math.hypot(dx,dy), ease=1-Math.exp(-dt*28);
    // Sub-frame cursor smoothing with a short maximum gap keeps the sprite and collision position together.
    const travel=Math.min(distanceToPointer,1800*dt,Math.max(distanceToPointer*ease,distanceToPointer-18));
    const fraction=distanceToPointer>0?travel/distanceToPointer:0;
    p.x+=dx*fraction;p.y+=dy*fraction;
    const speed=travel/Math.max(dt,.001);
    p.speed+=(Math.min(speed,650)-p.speed)*(1-Math.exp(-dt*12));
    // The artwork's front faces screen-down; screen-up is the rear view.
    // Turn toward the real travel vector, preserving the final heading when the cursor stops.
    if(distanceToPointer>2.5)p.targetYaw=Math.atan2(dx,dy);
    if(elapsed-s.shieldAt>=chaseSpinDuration){
        const previousYaw=p.yaw;p.yaw=chaseAngleStep(p.yaw,p.targetYaw,dt,17);
        const change=p.yaw-previousYaw;if(Math.abs(change)>.002)p.turnDirection=Math.sign(change);
    }
    p.tilt+=(clamp(dy*.022,-.26,.26)-p.tilt)*(1-Math.exp(-dt*13));
        // Ease from the relaxed hover into a stronger forward lean as actual flight speed increases.
    const leanTarget=clamp((p.speed-12)/520,0,1);
    const leanRate=leanTarget>p.flight?9:6;
    p.flight+=(leanTarget-p.flight)*(1-Math.exp(-dt*leanRate));
    chaseRecordWake(s,p,travel);
    if(s.spawn<=0){chaseSpawn();s.spawn=Math.max(.5,1.7-elapsed*.033)}
    for(let i=0;i<s.items.length;i++){
        const q=s.items[i];if(segDistance(q,previous,p)>26)continue;
        s.crystals++;s.combo++;const amount=100+Math.min(10,s.combo)*10;score+=amount;
        playGameSound('collect',{combo:s.combo});
        s.pickups.push({x:q.x,y:q.y+Math.sin(elapsed*2.8+q.seed)*3,seed:q.seed,bend:Math.sin(q.seed)>0?1:-1,t:elapsed,amount});s.items[i]=chaseCrystal();
    }
    chaseUpdatePickups(s,p,dt);
    const waveAge=elapsed-s.shieldAt,shielded=waveAge<chaseWaveDuration;
    for(const e of s.enemies){
        chaseKnockback(e,p,chaseWaveSize(waveAge),dt);
        if(segDistance(e,previous,p)<e.r+12&&elapsed-s.lastHit>=1&&!shielded){
            s.lastHit=elapsed;s.lives--;s.combo=0;s.damage={x:p.x,y:p.y,t:elapsed,direction:angle(e,p),lostIndex:s.lives,seed:rand(0,TAU)};
            playGameSound('damage');
            e.x=e.x<p.x?0:W;e.y=chaseRand(45,455);e.knockAt=-10;e.knockTrail=[];status('LIVES','♥'.repeat(s.lives)+'♡'.repeat(3-s.lives));const lifeText=$('extra').querySelector('strong');s.lifeAnimation?.cancel();s.lifeAnimation=lifeText?.animate([{transform:'scale(1)'},{transform:'scale(.84)',offset:.22},{transform:'scale(1.14)',offset:.52},{transform:'scale(1)'}],{duration:440,easing:'ease-out'});if(s.lives<=0){s.fatalAt=elapsed;s.fatalTick=s.tick;note('Out of lives.');return}
        }
    }
    s.fx=s.fx.filter(f=>elapsed-f.t<.65);
    status('LIVES','♥'.repeat(s.lives)+'♡'.repeat(3-s.lives));note(shielded?'Shield active':elapsed-s.shieldAt>=2?'Shield ready · Click or tap to protect Sage.':'Collect crystals · Shield recharging.');
}
function chaseDraw(now){
    const s=state,p=s.player,t=elapsed,c=chasePalette(),dark=document.documentElement.classList.contains('chase-dark');
    const bg=ctx.createRadialGradient(450,245,60,450,245,535);bg.addColorStop(0,c.bg);bg.addColorStop(1,c.edge);ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
    // Low-contrast geometry keeps the arena calm and the game objects easy to read.
    ctx.save();ctx.globalAlpha=.17;for(let r=70;r<430;r+=58){ctx.strokeStyle=c.grid;ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(450,250,r,r*.58,0,0,TAU);ctx.stroke()}
    for(let i=0;i<16;i++){const a=i*TAU/16;line(450+Math.cos(a)*74,250+Math.sin(a)*43,450+Math.cos(a)*430,250+Math.sin(a)*250,c.grid,1)}ctx.restore();
    for(let i=0;i<32;i++){const x=(i*137.5+t*(9+i%4*4))%900,y=55+(i*83.3+Math.sin(t*.7+i)*16)%400;ctx.globalAlpha=.08+.19*(.5+.5*Math.sin(i+t*1.7));circle(x,y,i%4===0?1.7:1,c.ink)}ctx.globalAlpha=1;
    for(const q of s.items)chasePixelArt.drawCrystal(ctx,q,t,dark);
    for(const f of s.fx){
        if(f.kind==='knock'){chasePixelArt.drawImpact(ctx,f,t,dark);}
        else if(f.kind==='collect'){
            chasePixelArt.drawBurst(ctx,f,t,dark);
            const age=t-f.t,fade=1-clamp(age/.38,0,1);if(fade>0){ctx.save();ctx.globalAlpha=fade*.20;ring(f,Math.max(3,f.r*clamp(age/.38,0,1)),c.ink,1);ctx.restore();}
        }else{
            const k=clamp((t-f.t)/.65,0,1),r=Math.max(2,f.r*Math.min(1,k*2.6));ctx.save();ctx.globalAlpha=(1-k)*.8;ring(f,r,c.ink,2);ring(f,r*.75,c.muted,1);ctx.restore();
        }
    }
    for(const event of s.pickups){if(event.arrival===undefined)chasePixelArt.drawAbsorbingCrystal(ctx,event,chaseAbsorbPose(event,p,s,t),t,dark);else chasePixelArt.drawAbsorbImpact(ctx,event,t,dark);}
    chaseDrawWake(s.wake,t,c.accent);
    for(const e of s.enemies){
        const recoil=t-(e.knockAt??-10),impact=clamp(1-recoil/.64,0,1),a=e.heading??angle(e,p);
        const bob=Math.sin(t*3.5+e.seed)*2.9+Math.sin(t*7+e.seed)*.6;
        if(e.knockTrail?.length){
            for(let i=0;i<e.knockTrail.length;i+=3){const q=e.knockTrail[i],fade=clamp(1-(t-q.t)/.28,0,1);ctx.save();ctx.translate(q.x,q.y);ctx.rotate((e.knockAngle??a)+Math.PI/2);ctx.scale(.75,.75);chasePixelArt.drawSpirit(ctx,e,q.t,dark,fade*.15,impact);ctx.restore();}
            chasePixelArt.drawRecoil(ctx,e,impact,dark);
        }
        const tumble=Math.sin(recoil*15)*.30*impact,flutter=Math.sin(t*5+e.seed)*.035;
        ctx.save();ctx.translate(e.x,e.y+bob);ctx.rotate(a+Math.PI/2+tumble+flutter);ctx.scale(1-impact*.17,1+impact*.29);chasePixelArt.drawSpirit(ctx,e,t,dark,1,impact);ctx.restore();
    }
    // The stepped shield uses exactly the same radius, progress and angle as Sage's spin and recoil physics.
    const waveAge=t-s.shieldAt;
    if(waveAge>=0&&waveAge<chaseSpinDuration+.22){
        const radius=chaseWaveSize(waveAge),progress=chaseSpinProgress(waveAge),spin=chaseSpinAngle(waveAge,s.spinFacing??p.turnDirection);
        const fade=1-clamp((waveAge-chaseSpinDuration)/.22,0,1);
        chasePixelArt.drawShield(ctx,p,radius,spin,progress,fade,dark);
    }
    if(s.damage)chasePixelArt.drawDamageImpact(ctx,s.damage,t,dark);
    const recharge=clamp((t-s.shieldAt)/2,0,1);ctx.save();ctx.globalAlpha=.95;ctx.fillStyle=c.bg;ctx.fillRect(0,0,W,chaseHudHeight);ctx.restore();line(0,chaseHudHeight,W,chaseHudHeight,c.grid,1);
    label(`${s.crystals} CRYSTALS`,90,29,c.ink,15);chasePixelArt.drawLives(ctx,s.lives,s.damage,t,dark);
    label(recharge===1?'SHIELD READY':'SHIELD RECHARGING',760,20,c.ink,12);ctx.fillStyle=c.bar;ctx.fillRect(690,31,140,5);ctx.fillStyle=c.accent;ctx.fillRect(690,31,140*recharge,5);
    const pose=chaseVisualPose(p,s,t),bob=pose.bob;
    sageSpriteTurntable.draw(chasePoseCtx,pose.yaw,p.flight,pose.spinning,clamp(waveAge/chaseSpinDuration,0,1));
    ctx.save();ctx.translate(p.x+pose.drift,p.y+bob);ctx.rotate(pose.rotation);ctx.scale(pose.scaleX,pose.scaleY);ctx.globalAlpha=pose.opacity;
    const outline=dark?'drop-shadow(0px 0px 1.2px rgba(200,219,196,.75))':'drop-shadow(0px 1px 1px rgba(30,40,30,.20))';
    ctx.filter=pose.flash>0?`brightness(${1+pose.flash*.75}) ${outline}`:outline;
    ctx.globalCompositeOperation='source-over';ctx.imageSmoothingEnabled=true;
    if(phase==='playing'||!chaseCompanionJoined)ctx.drawImage(chasePoseCanvas,-90,-60);
    ctx.restore();
    if(waveAge>=0&&waveAge<.32)chasePixelArt.drawCast(ctx,{x:p.x,y:p.y+bob},waveAge,chaseSpinAngle(waveAge,s.spinFacing??p.turnDirection),dark);
    for(const event of s.pickups)if(event.arrival!==undefined&&!event.hideScore)chasePixelArt.drawScorePop(ctx,event,t,dark);
    if(s.damage)chasePixelArt.drawDamagePop(ctx,s.damage,t,dark);
}
