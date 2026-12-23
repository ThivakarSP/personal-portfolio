'use strict';
// Small, native-resolution pixel sprites for Spellbound Chase. Their hand-drawn
// silhouettes are raised to game size with nearest-neighbor sampling.
const chasePixelArt=(()=>{
    const spiritCache=new Map(),crystalCache=new Map();
    const palettes={
        shield:{
            light:{outline:'#55734e',deep:'#344c34',mid:'#76916d',light:'#b4c9aa',edge:'#8ca782',glint:'#f7fbef'},
            dark:{outline:'#b0cbaa',deep:'#344d38',mid:'#78976e',light:'#c5d8b9',edge:'#91b18a',glint:'#f4fae9'}
        },
        spirit:{
            light:{outline:'#303b42',deep:'#37454a',mid:'#617478',light:'#90a09d',edge:'#acb8b3',eye:'#f4f3e8',glint:'#ffffff'},
            dark:{outline:'#a4b4b2',deep:'#34434a',mid:'#657d80',light:'#9aaead',edge:'#c1d0c6',eye:'#f6f5e9',glint:'#ffffff'}
        },
        crystal:{
            light:{outline:'#8c7347',mid:'#ba9f6a',light:'#e1cfa3',edge:'#c9af7a',glint:'#fff6df'},
            dark:{outline:'#d8bc87',mid:'#b49a69',light:'#edd9a9',edge:'#d1b782',glint:'#fff7de'}
        },
        damage:{
            light:{outline:'#9a5d57',mid:'#bc8680',light:'#e3bcb2',edge:'#d09e98',glint:'#fff1ec'},
            dark:{outline:'#d69d95',mid:'#b47b77',light:'#eac0b8',edge:'#dbada7',glint:'#fff4ee'}
        }
    };
    const palette=(dark,kind='shield')=>palettes[kind][dark?'dark':'light'];
    const sprite=(w,h)=>{const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;return canvas};
    function polygon(ctx,points,color){
        // Scanline pixel fill keeps the stepped contour sharp at native resolution.
        ctx.fillStyle=color;
        const minY=Math.max(0,Math.floor(Math.min(...points.map(p=>p[1])))),maxY=Math.min(ctx.canvas.height-1,Math.ceil(Math.max(...points.map(p=>p[1]))));
        for(let y=minY;y<=maxY;y++){
            const intersections=[];
            for(let i=0,j=points.length-1;i<points.length;j=i++){
                const a=points[i],b=points[j];if((a[1]>y+.5)!==(b[1]>y+.5))intersections.push(a[0]+(y+.5-a[1])*(b[0]-a[0])/(b[1]-a[1]));
            }
            intersections.sort((a,b)=>a-b);
            for(let i=0;i+1<intersections.length;i+=2){const from=Math.ceil(intersections[i]-.5),to=Math.floor(intersections[i+1]-.5);if(to>=from)ctx.fillRect(from,y,to-from+1,1)}
        }
    }
    function pixel(ctx,x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(Math.round(x),Math.round(y),w,h)}
    function makeSpirit(frame,expression,dark){
        const art=sprite(32,36),ctx=art.getContext('2d'),c=palette(dark,'spirit');
        const phase=frame*Math.PI*2/24,sway=Math.round(Math.sin(phase)*2),curl=Math.round(Math.sin(phase+.9)*2);
        // A small hooded wraith with ragged, flowing cloak and a masked face.
        polygon(ctx,[[16,2],[11,2],[7,4],[4,8],[3,13],[4,19],[7,24],[9,27],[8+sway,32],[13+sway,30],[16+curl,34],[20+sway,29],[25+curl,31],[24,27],[28,22],[29,16],[28,10],[25,5],[20,2]],c.outline);
        polygon(ctx,[[16,4],[11,4],[7,7],[5,12],[6,18],[8,23],[11,26],[10+sway,29],[14+sway,28],[16+curl,31],[20+sway,27],[23+curl,28],[22,25],[26,21],[27,15],[26,10],[23,7],[20,4]],c.mid);
        polygon(ctx,[[11,5],[8,8],[6,13],[7,19],[10,22],[10,26],[13+sway,27],[12,22],[10,19],[10,10],[15,5]],c.light);
        polygon(ctx,[[21,5],[25,9],[26,15],[24,21],[21,25],[20+sway,27],[20,22],[23,18],[23,10]],c.deep);
        // Hood rim, dark face opening, layered folds, and deliberately large readable eyes.
        polygon(ctx,[[12,7],[19,7],[23,10],[24,15],[21,20],[16,23],[11,21],[8,17],[8,12]],c.outline);
        polygon(ctx,[[12,9],[19,9],[21,11],[22,15],[20,18],[16,21],[12,19],[10,16],[10,12]],c.deep);
        pixel(ctx,12,8,6,1,c.edge);pixel(ctx,9,11,1,5,c.light);pixel(ctx,22,11,1,4,c.light);
        if(expression===1){pixel(ctx,11,14,4,1,c.eye);pixel(ctx,18,14,4,1,c.eye)}
        else if(expression===2){pixel(ctx,11,12,4,5,c.eye);pixel(ctx,18,12,4,5,c.eye);pixel(ctx,13,13,1,2,c.deep);pixel(ctx,19,13,1,2,c.deep);pixel(ctx,15,18,3,3,c.outline)}
        else{pixel(ctx,11,12,4,4,c.eye);pixel(ctx,18,12,4,4,c.eye);pixel(ctx,13,13,1,2,c.deep);pixel(ctx,19,13,1,2,c.deep);pixel(ctx,12,11,2,1,c.eye);pixel(ctx,19,11,2,1,c.eye)}
        polygon(ctx,[[13,23],[15,25],[14+sway,29],[16+curl,30],[17,26],[19,23],[17,26],[15,27]],c.deep);
        pixel(ctx,8+sway,25,2,2,c.light);pixel(ctx,22+curl,26,2,1,c.light);
        return art;
    }
    function spirit(frame,expression,dark){const key=`${+dark}-${frame}-${expression}`;if(!spiritCache.has(key))spiritCache.set(key,makeSpirit(frame,expression,dark));return spiritCache.get(key)}
    function makeCrystal(frame,dark){
        const art=sprite(28,32),ctx=art.getContext('2d'),c=palette(dark,'crystal'),a=frame*2*Math.PI/32;
        // Eight real facets rotate around the vertical axis, keeping the gem's silhouette solid.
        const project=(radius,y,theta)=>[14+Math.cos(theta)*radius,y+Math.sin(theta)*radius*.14,Math.sin(theta)*radius];
        const top=project(0,2,0),bottom=project(0,30,0),upper=[],lower=[];
        for(let i=0;i<8;i++){const theta=a+i*Math.PI/4;upper.push(project(7,9,theta));lower.push(project(7,22,theta));}
        const faces=[];
        const face=(vertices,tone)=>faces.push({vertices,tone,depth:vertices.reduce((sum,v)=>sum+v[2],0)/vertices.length});
        for(let i=0;i<8;i++){
            const j=(i+1)%8,theta=a+(i+.5)*Math.PI/4,shade=Math.round(88+100*(.5+.5*Math.cos(theta-.72)));
            const gold=tone=>`rgb(${Math.min(255,tone+24)},${Math.min(255,tone+10)},${Math.max(0,tone-22)})`;
            const bright=Math.min(238,shade+42),dim=Math.max(56,shade-30);
            face([top,upper[i],upper[j]],gold(bright));
            face([upper[i],lower[i],lower[j],upper[j]],gold(shade));
            face([lower[i],bottom,lower[j]],gold(dim));
        }
        // A one-pixel outline is drawn into a second surface around the completed facet silhouette.
        const body=sprite(28,32),paint=body.getContext('2d');faces.sort((a,b)=>a.depth-b.depth).forEach(f=>polygon(paint,f.vertices,f.tone));
        const data=paint.getImageData(0,0,28,32).data;
        for(let y=1;y<31;y++)for(let x=1;x<27;x++)if(!data[(y*28+x)*4+3]&&[[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy])=>data[((y+dy)*28+x+dx)*4+3]))pixel(ctx,x,y,1,1,c.outline);
        ctx.drawImage(body,0,0);
        // A short facet highlight shifts smoothly over the rotating surface.
        const sparkle=project(6.2,10,a+.85);if(sparkle[2]>2){pixel(ctx,Math.round(sparkle[0]),Math.round(sparkle[1]),1,3,c.glint);pixel(ctx,Math.round(sparkle[0])-1,Math.round(sparkle[1])+1,3,1,c.glint)}
        return art;
    }
    function crystal(frame,dark){const key=`${+dark}-${frame}`;if(!crystalCache.has(key))crystalCache.set(key,makeCrystal(frame,dark));return crystalCache.get(key)}
    function drawSpirit(target,e,t,dark,opacity=1,recoil=0){
        const frame=((Math.floor((t*22+e.seed*4))%24)+24)%24,blink=((t+e.seed*2.1)%3.7)<.13;
        const expression=recoil>.1?2:blink?1:0,art=spirit(frame,expression,dark),size=e.r*2.55;
        target.save();target.globalAlpha*=opacity;target.imageSmoothingEnabled=false;target.drawImage(art,-size/2,-size*.45,size,size*36/32);target.restore();
    }
    function drawCrystal(target,q,t,dark){
        const age=Math.max(0,t-(q.born??0)),entry=1-Math.pow(1-Math.min(1,age/.24),3),phase=t*2.8+q.seed;
        const frame=((Math.floor((t*23+q.seed*5))%32)+32)%32,art=crystal(frame,dark),size=(.75+.25*entry)*29,y=q.y+Math.sin(phase)*3;
        target.save();target.translate(q.x,y);target.globalAlpha*=.4+.6*entry;target.imageSmoothingEnabled=false;
        target.drawImage(art,-size/2,-size*16/28,size,size*32/28);
        const sparkle=.5+.5*Math.sin(t*4+q.seed*3);
        if(sparkle>.35){target.globalAlpha*=sparkle*.78;const x=Math.round(12+Math.sin(phase)*3),sy=Math.round(-10+Math.cos(phase)*3),c=palette(dark,'crystal');pixel(target,x-1,sy,3,1,c.outline);pixel(target,x,sy-1,1,3,c.outline)}
        target.restore();
    }
    function drawBurst(target,f,t,dark){
        const k=Math.max(0,Math.min(1,(t-f.t)/.42)),fade=1-k,c=palette(dark,f.kind==='collect'?'crystal':'shield');
        if(fade<=0)return;target.save();target.globalAlpha=fade*.9;
        for(let i=0;i<9;i++){const a=i*Math.PI*2/9+(f.seed??0),r=5+(f.kind==='collect'?30:21)*(1-Math.pow(1-k,2));const x=Math.round(f.x+Math.cos(a)*r),y=Math.round(f.y+Math.sin(a)*r+5*k);const s=i%3===0?3:2;pixel(target,x,y,s,s,i%2?c.outline:c.light);if(i%3===0){pixel(target,x-1,y+1,5,1,c.outline);pixel(target,x+1,y-1,1,5,c.outline)}}
        target.restore();
    }
    // Effects are drawn on a coarse pixel lattice, matching the stepped sprite contours.
    const effectGrid=2.5;
    function effectPixel(target,x,y,size,color){target.fillStyle=color;target.fillRect(Math.round(x/effectGrid)*effectGrid,Math.round(y/effectGrid)*effectGrid,size*effectGrid,size*effectGrid)}
    function pixelRing(target,x,y,r,color,opacity,phase=0,segmented=false){
        if(r<1||opacity<=0)return;
        const steps=Math.max(20,Math.ceil(r*Math.PI*2/effectGrid*1.4)),seen=new Set();
        target.save();target.globalAlpha*=opacity;
        for(let i=0;i<steps;i++){
            const angle=i*Math.PI*2/steps;
            if(segmented&&Math.cos((angle-phase)*12)<.18)continue;
            const px=Math.round((x+Math.cos(angle)*r)/effectGrid),py=Math.round((y+Math.sin(angle)*r)/effectGrid),key=`${px},${py}`;
            if(seen.has(key))continue;seen.add(key);effectPixel(target,px*effectGrid,py*effectGrid,1,color);
        }
        target.restore();
    }
    function pixelLine(target,x,y,endX,endY,color,size=1){
        const count=Math.max(1,Math.ceil(Math.hypot(endX-x,endY-y)/effectGrid)),seen=new Set();
        for(let i=0;i<=count;i++){const f=i/count,px=Math.round((x+(endX-x)*f)/effectGrid),py=Math.round((y+(endY-y)*f)/effectGrid),key=`${px},${py}`;if(seen.has(key))continue;seen.add(key);effectPixel(target,px*effectGrid,py*effectGrid,size,color);}
    }
    function starPixel(target,x,y,scale,color,center){
        const d=effectGrid*scale;effectPixel(target,x-d,y,scale,color);effectPixel(target,x+d,y,scale,color);effectPixel(target,x,y-d,scale,color);effectPixel(target,x,y+d,scale,color);effectPixel(target,x,y,scale,center||color);
    }
    function drawShield(target,p,r,spin,progress,fade,dark){
        const c=palette(dark);if(fade<=0||r<1)return;
        // Concentric pixel rings expand from the same radius used for enemy collision.
        pixelRing(target,p.x,p.y,r,c.outline,fade*.92);
        pixelRing(target,p.x,p.y,Math.max(0,r-3.5),c.edge,fade*.85);
        pixelRing(target,p.x,p.y,Math.max(0,r-9),c.outline,fade*.43,spin,true);
        pixelRing(target,p.x,p.y,Math.max(0,r-16),c.mid,fade*.25,spin+Math.PI/12,true);
        if(r<12)return;
        target.save();target.globalAlpha*=fade;
        // Rotating stepped runes and small square sparks follow the ring throughout the spin.
        for(let i=0;i<12;i++){
            const a=spin+i*Math.PI/6,inner=Math.max(2,r-(i%3===0?14:7));
            const x=p.x+Math.cos(a)*r,y=p.y+Math.sin(a)*r;
            pixelLine(target,p.x+Math.cos(a)*inner,p.y+Math.sin(a)*inner,x,y,c.outline);
            if(i%3===0)starPixel(target,x,y,1,c.outline,c.glint);
        }
        for(let i=0;i<16;i++){
            const a=spin*.62+i*Math.PI/8,band=Math.max(1,r-(i%4)*4-5),spark=.45+.55*Math.sin(progress*Math.PI*2+i*1.8)**2;
            target.globalAlpha=fade*spark*.7;effectPixel(target,p.x+Math.cos(a)*band,p.y+Math.sin(a)*band,i%5===0?2:1,i%2?c.outline:c.edge);
        }
        target.restore();
    }
    function drawImpact(target,f,t,dark){
        const age=t-f.t,progress=Math.max(0,Math.min(1,age/.52)),fade=1-progress,c=palette(dark),direction=f.direction??0;
        if(fade<=0)return;const ease=1-Math.pow(1-progress,2);
        target.save();target.globalAlpha*=fade;
        // The spirit is struck at this point, then fragments spray in the same direction as the impulse.
        const rim=4+ease*23;
        pixelRing(target,f.x,f.y,rim,c.outline,fade*.6,direction,true);
        if(age<.18){const flash=1-age/.18;target.globalAlpha=flash;starPixel(target,f.x,f.y,2,c.outline,c.glint);starPixel(target,f.x-Math.cos(direction)*5,f.y-Math.sin(direction)*5,1,c.edge,c.glint);}
        for(let i=0;i<11;i++){
            const a=direction+(i-5)*.22+Math.sin(i*2+(f.seed??0))*.09;
            const distance=5+ease*(23+(i%4)*7),x=f.x+Math.cos(a)*distance,y=f.y+Math.sin(a)*distance;
            target.globalAlpha=fade*(i%3===0?.95:.72);
            const wake=5+9*fade;pixelLine(target,x-Math.cos(a)*wake,y-Math.sin(a)*wake,x,y,i%2?c.outline:c.light);
            effectPixel(target,x,y,i%4===0?2:1,i%2?c.outline:c.edge);
            if(i%4===0&&progress<.45)starPixel(target,x,y,1,c.outline,c.glint);
        }
        target.restore();
    }
    function drawRecoil(target,e,impact,dark){
        if(impact<=0)return;const c=palette(dark),a=e.knockAngle??0;
        target.save();target.globalAlpha*=impact*.62;
        for(let i=-2;i<=2;i++){
            const offset=i*e.r*.32,x=e.x+Math.cos(a+Math.PI/2)*offset,y=e.y+Math.sin(a+Math.PI/2)*offset;
            const length=(12+14*(1-Math.abs(i)/3))*impact;
            pixelLine(target,x-Math.cos(a)*e.r*.65,y-Math.sin(a)*e.r*.65,x-Math.cos(a)*(e.r*.65+length),y-Math.sin(a)*(e.r*.65+length),i%2?c.edge:c.outline);
        }
        target.restore();
    }
    function drawCast(target,p,t,spin,dark){
        const c=palette(dark),fade=1-Math.min(1,t/.32),r=7+t*55;if(fade<=0)return;
        target.save();target.globalAlpha*=fade;
        for(let i=0;i<8;i++){const a=spin+i*Math.PI/4;starPixel(target,p.x+Math.cos(a)*r,p.y+Math.sin(a)*r,1,c.outline,c.glint);}
        target.restore();
    }
    function drawAbsorbingCrystal(target,event,pose,t,dark){
        const c=palette(dark,'crystal'),progress=pose.progress;
        const size=29*(1-.88*Math.pow(progress,1.5));
        const frame=((Math.floor((t*34+event.seed*5))%32)+32)%32,art=crystal(frame,dark);
        target.save();target.imageSmoothingEnabled=false;target.globalAlpha=.98-.2*progress;
        target.translate(pose.x,pose.y);target.rotate(progress*.35*Math.sin(event.seed));
        target.drawImage(art,-size/2,-size*16/28,size,size*32/28);target.restore();
        // Tiny glints trail the pulled-in crystal, converging with it instead of bursting at its old location.
        target.save();for(let i=0;i<5;i++){
            const q=pose.trail[i];if(!q)continue;const opacity=(1-i/5)*progress*.85;target.globalAlpha=opacity;
            const offset=Math.sin(event.seed+i*2+t*9)*(2+i*.7)*(1-progress*.5);
            effectPixel(target,q.x+q.nx*offset,q.y+q.ny*offset,i===1?2:1,i%2?c.light:c.outline);
        }target.restore();
    }
    function drawAbsorbImpact(target,event,t,dark){
        const age=t-event.arrival,progress=Math.max(0,Math.min(1,age/.5)),fade=1-progress,c=palette(dark,'crystal');
        if(fade<=0)return;
        const x=event.impactX,y=event.impactY,r=5+30*(1-Math.pow(1-progress,2));
        pixelRing(target,x,y,r,c.outline,fade*.55,event.seed,true);
        target.save();target.globalAlpha=fade;
        for(let i=0;i<12;i++){
            const a=event.seed+i*Math.PI/6,dr=4+(1-Math.pow(1-progress,2))*(19+(i%4)*5);
            const px=x+Math.cos(a)*dr,py=y+Math.sin(a)*dr;
            if(i%3===0&&progress<.6)starPixel(target,px,py,1,c.outline,c.glint);
            else effectPixel(target,px,py,i%4===0?2:1,i%2?c.outline:c.edge);
        }
        if(age<.16){target.globalAlpha=1-age/.16;starPixel(target,x,y,2,c.outline,c.glint)}
        target.restore();
    }
    const digitPixels={
        '+':['000','010','111','010','000'],'-':['000','000','111','000','000'],'0':['111','101','101','101','111'],'1':['010','110','010','010','111'],
        '2':['111','001','111','100','111'],'3':['111','001','111','001','111'],'4':['101','101','111','001','001'],
        '5':['111','100','111','001','111'],'6':['111','100','111','101','111'],'7':['111','001','010','010','010'],
        '8':['111','101','111','101','111'],'9':['111','101','111','001','111']
    };
    function drawScorePop(target,event,t,dark){
        const age=t-event.arrival;if(age<0||age>1.0)return;const c=palette(dark,'crystal'),progress=age/1.0;
        const pop=1+Math.sin(Math.PI*Math.min(1,age/.22))*.4;
        const x=event.impactX,y=event.impactY-25-29*(1-Math.pow(1-progress,2)),pixels=2.3*pop,text=`+${event.displayAmount??event.amount}`;
        const total=(text.length*4-1)*pixels,fade=1-Math.max(0,(progress-.58)/.42);
        target.save();target.globalAlpha=fade;target.translate(Math.max(total/2+2,Math.min(898-total/2,x)),Math.max(55,y));
        // Pixel-font digits pop, float upward, and dissolve in the crystal accent.
        for(let i=0;i<text.length;i++){
            const glyph=digitPixels[text[i]];if(!glyph)continue;
            for(let row=0;row<5;row++)for(let col=0;col<3;col++)if(glyph[row][col]==='1'){
                const px=i*4*pixels+col*pixels-total/2,py=row*pixels;
                target.fillStyle=dark?'#101010':'#ffffff';target.fillRect(px-1,py-1,pixels+2,pixels+2);
            }
        }
        for(let i=0;i<text.length;i++){
            const glyph=digitPixels[text[i]];if(!glyph)continue;
            for(let row=0;row<5;row++)for(let col=0;col<3;col++)if(glyph[row][col]==='1'){
                target.fillStyle=c.outline;target.fillRect(i*4*pixels+col*pixels-total/2,row*pixels,pixels,pixels);
            }
        }
        target.restore();
    }
    function drawDamageImpact(target,event,t,dark){
        const age=t-event.t,progress=Math.max(0,Math.min(1,age/.62)),fade=1-progress,c=palette(dark,'damage');
        if(age<0||fade<=0)return;
        const ease=1-Math.pow(1-progress,2),x=event.x,y=event.y,a=event.direction;
        // A restrained warm ring and an outward fan of pixel shards emphasize the collision.
        pixelRing(target,x,y,9+43*ease,c.outline,fade*.65,a,true);
        target.save();
        for(let i=0;i<13;i++){
            const angle=a+(i-6)*.42+Math.sin(event.seed+i)*.11,range=8+ease*(17+(i%4)*8),px=x+Math.cos(angle)*range,py=y+Math.sin(angle)*range+progress*7;
            target.globalAlpha=fade*(i%3===0?.98:.72);
            const streak=3+8*fade;pixelLine(target,px-Math.cos(angle)*streak,py-Math.sin(angle)*streak,px,py,i%2?c.outline:c.light);
            effectPixel(target,px,py,i%4===0?2:1,i%2?c.outline:c.edge);
        }
        if(age<.18){target.globalAlpha=1-age/.18;starPixel(target,x-Math.cos(a)*8,y-Math.sin(a)*8,2,c.outline,c.glint);}
        target.restore();
    }
    const heartMask=['0110110','1111111','1111111','0111110','0011100','0001000'];
    function drawHeart(target,x,y,size,filled,color,outline){
        const isPixel=(r,col)=>heartMask[r]?.[col]==='1';
        for(let row=0;row<heartMask.length;row++)for(let col=0;col<7;col++)if(isPixel(row,col)){
            const border=!isPixel(row-1,col)||!isPixel(row+1,col)||!isPixel(row,col-1)||!isPixel(row,col+1);
            if(!filled&&!border)continue;target.fillStyle=filled?color:outline;target.fillRect(x+(col-3.5)*size,y+(row-3)*size,size,size);
        }
    }
    function drawLives(target,lives,damage,t,dark){
        const c=palette(dark,'damage'),age=t-(damage?.t??-10);
        for(let i=0;i<3;i++){
            const x=425+i*25,y=25,active=i<lives,lost=i===damage?.lostIndex&&age>=0&&age<.65;
            if(!lost){drawHeart(target,x,y,2.25,active,c.outline,c.mid);continue;}
            // The just-lost heart squeezes, cracks, then disperses into small pixel fragments.
            const pop=1+.22*Math.sin(Math.PI*Math.min(1,age/.20)),size=2.25*pop;
            if(age<.23){target.save();target.globalAlpha=1-age/.31;drawHeart(target,x,y,size,true,c.outline,c.mid);target.fillStyle=dark?'#101010':'#ffffff';target.fillRect(x-1,y-4,2,4);target.fillRect(x+1,y,2,5);target.restore();}
            drawHeart(target,x,y,2.25,false,c.outline,c.mid);
            const fade=1-Math.min(1,age/.65),r=5+22*(1-Math.pow(1-Math.min(1,age/.65),2));
            if(age>.08){target.save();target.globalAlpha=fade;for(let j=0;j<6;j++){const a=j*Math.PI/3+.3;effectPixel(target,x+Math.cos(a)*r,y+Math.sin(a)*r,j%3===0?2:1,c.outline)}target.restore();}
        }
    }
    function drawDamagePop(target,event,t,dark){
        const age=t-event.t;if(age<.06||age>.78)return;
        const c=palette(dark,'damage'),progress=(age-.06)/.72,pop=1+.25*Math.sin(Math.PI*Math.min(1,progress/.30));
        const size=2.8*pop,x=Math.max(15,Math.min(885,event.x+Math.cos(event.direction)*11)),y=Math.max(55,event.y-27-24*(1-Math.pow(1-progress,2)));
        const fade=1-Math.max(0,(progress-.48)/.52),text='-1';target.save();target.globalAlpha=fade;target.translate(x-3.5*size,y);
        for(let i=0;i<text.length;i++)for(let row=0;row<5;row++)for(let col=0;col<3;col++)if(digitPixels[text[i]][row][col]==='1'){
            const px=(i*4+col)*size,py=row*size;target.fillStyle=dark?'#101010':'#ffffff';target.fillRect(px-1,py-1,size+2,size+2);
        }
        target.fillStyle=c.outline;for(let i=0;i<text.length;i++)for(let row=0;row<5;row++)for(let col=0;col<3;col++)if(digitPixels[text[i]][row][col]==='1')target.fillRect((i*4+col)*size,row*size,size,size);
        target.restore();
    }
    return{drawSpirit,drawCrystal,drawBurst,drawShield,drawImpact,drawRecoil,drawCast,drawAbsorbingCrystal,drawAbsorbImpact,drawScorePop,drawDamageImpact,drawLives,drawDamagePop};
})();
