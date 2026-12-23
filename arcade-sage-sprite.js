'use strict';
// Sprite turntable: use the original Sage on both side views and matching pixel-art
// views around the rest of the horizontal rotation. Every frame shares a body anchor.
const sageSpriteTurntable=(()=>{
    const flight=new Image(),hover=new Image(),sheet=new Image(),tween=new Image(),hoverSheet=new Image(),leanTween=new Image();
    flight.src='sage-flight.png';hover.src='sage-hover.png';sheet.src='sage-turnaround.png';tween.src='sage-spin-tween.png';hoverSheet.src='sage-hover-turnaround.png';leanTween.src='sage-lean-tween.png';
    const normalized=new Map(),coloredFrames=new Map(),hoodieMasks=new WeakMap();
    const size={width:180,height:120,spriteHeight:72};
    function makeFrame(image,rect,mirror=false,broomStretch=1,trimBroom=false){
        if(!image.complete||!image.naturalWidth)return null;
        const source=document.createElement('canvas');source.width=rect.w;source.height=rect.h;
        const sourceCtx=source.getContext('2d',{willReadFrequently:true});sourceCtx.drawImage(image,rect.x,rect.y,rect.w,rect.h,0,0,rect.w,rect.h);
        const pixels=sourceCtx.getImageData(0,0,rect.w,rect.h),data=pixels.data;
        let minX=rect.w,minY=rect.h,maxX=0,maxY=0;
        for(let y=0;y<rect.h;y++)for(let x=0;x<rect.w;x++){const i=(y*rect.w+x)*4;if(data[i+3]>120){minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y)}}
        if(maxX<=minX||maxY<=minY)return null;
        // The broom can get short in perspective; anchor the rider's head and torso instead of the broom bounding box.
        let centerSum=0,weight=0;
        const upperEnd=Math.round(minY+(maxY-minY)*.51);
        for(let y=minY;y<upperEnd;y++)for(let x=minX;x<=maxX;x++){const alpha=data[(y*rect.w+x)*4+3];if(alpha>120){centerSum+=x*alpha;weight+=alpha}}
        const center=weight?centerSum/weight:(minX+maxX)/2;
        if(trimBroom){const half=(maxY-minY+1)*.23;minX=Math.max(minX,Math.round(center-half));maxX=Math.min(maxX,Math.round(center+half));}
        const result=document.createElement('canvas');result.width=size.width;result.height=size.height;
        const ctx=result.getContext('2d');ctx.imageSmoothingEnabled=true;
        const ratio=size.spriteHeight/(maxY-minY+1),h=(maxY-minY+1)*ratio;
        ctx.translate(size.width/2,size.height/2);if(mirror)ctx.scale(-1,1);
        // The original broom is longer than the turnaround's oblique views. Extend only
        // the outer sections beyond the rider so her face and body keep their proportions.
        const bodyHalf=(maxY-minY+1)*.23;
        const left=Math.max(minX,Math.round(center-bodyHalf)),right=Math.min(maxX+1,Math.round(center+bodyHalf));
        const leftWidth=left-minX,middleWidth=right-left,rightWidth=maxX+1-right;
        const leftEdge=(left-center)*ratio,rightEdge=(right-center)*ratio;
        if(leftWidth>0)ctx.drawImage(source,minX,minY,leftWidth,maxY-minY+1,leftEdge-leftWidth*ratio*broomStretch,-h/2,leftWidth*ratio*broomStretch,h);
        if(middleWidth>0)ctx.drawImage(source,left,minY,middleWidth,maxY-minY+1,leftEdge,-h/2,middleWidth*ratio,h);
        if(rightWidth>0)ctx.drawImage(source,right,minY,rightWidth,maxY-minY+1,rightEdge,-h/2,rightWidth*ratio*broomStretch,h);
        return result;
    }
    function sourceFrame(image,key,mirror=false){
        if(!normalized.has(key)&&image.complete&&image.naturalWidth){const frame=makeFrame(image,{x:0,y:0,w:image.naturalWidth,h:image.naturalHeight},mirror);if(frame)normalized.set(key,frame)}
        return normalized.get(key)||null;
    }
    function viewFrame(index,hovering=false){
        const source=hovering?hover:flight,pose=hovering?'hover':'flight',art=hovering?hoverSheet:sheet;
        if(index===0)return sourceFrame(source,`right-${pose}`);
        if(index===4)return sourceFrame(source,`left-${pose}`,true);
        const key=`${pose}-view-${index}`;
        if(!normalized.has(key)&&art.complete&&art.naturalWidth){
            const col=index%4,row=Math.floor(index/4),w=art.naturalWidth/4,h=art.naturalHeight/2;
            const x=Math.round(col*w),y=Math.round(row*h),right=Math.round((col+1)*w),bottom=Math.round((row+1)*h);
            const frame=makeFrame(art,{x,y,w:right-x,h:bottom-y},false,index%2===1?1.55:1,hovering&&(index===2||index===6));if(frame)normalized.set(key,frame);
        }
        return normalized.get(key)||null;
    }
    function drawPose(target,image,opacity){if(!image||opacity<=0)return;target.globalAlpha=opacity;target.drawImage(image,0,0)}

    // The existing motion atlases store inverted luminance. Restore their original shading
    // and the hoodie's colour using the corresponding original green artwork as a mask.
    // The atlas geometry and interpolated poses are preserved throughout the turn.
    function hoodieMask(frame){
        if(hoodieMasks.has(frame))return hoodieMasks.get(frame);
        const {width,height}=size,data=frame.getContext('2d').getImageData(0,0,width,height).data;
        const mask=new Float32Array(width*height),expanded=new Float32Array(width*height);
        for(let i=0;i<mask.length;i++){
            const p=i*4,r=data[p],g=data[p+1],b=data[p+2],a=data[p+3];
            if(a>100&&g>r+3&&g>b+5)mask[i]=Math.min(1,(g-r)/7,(g-b)/12)*a/255;
        }
        expanded.set(mask);
        // A small soft edge follows the motion-compensated seams between anchor views.
        for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){
            const i=y*width+x;
            expanded[i]=Math.max(mask[i],mask[i-1]*.55,mask[i+1]*.55,mask[i-width]*.55,mask[i+width]*.55);
        }
        hoodieMasks.set(frame,expanded);return expanded;
    }
    function colorSourcesReady(){
        return [flight,hover,sheet,hoverSheet].every(image=>image.complete&&image.naturalWidth>0);
    }
    function colorReferences(index,pose){
        const position=index/8,first=Math.floor(position),fraction=position-first,lean=pose/4;
        const anchors=[
            [first,true,(1-fraction)*(1-lean)],[(first+1)%8,true,fraction*(1-lean)],
            [first,false,(1-fraction)*lean],[(first+1)%8,false,fraction*lean]
        ];
        const refs=[];
        for(const [view,hovering,weight] of anchors){
            if(weight<=.001)continue;
            const frame=viewFrame(view,hovering);
            if(!frame)return null;
            refs.push({mask:hoodieMask(frame),weight});
        }
        return refs;
    }
    function coloredAtlasFrame(index,pose){
        index=(index+64)%64;
        const key=`${pose}-${index}`;
        if(coloredFrames.has(key))return coloredFrames.get(key);
        const refs=colorReferences(index,pose);
        if(!refs)return null;
        const frame=document.createElement('canvas');frame.width=size.width;frame.height=size.height;
        const ctx=frame.getContext('2d',{willReadFrequently:true});
        const image=pose===4?tween:leanTween,atlasIndex=pose===4?index:pose*64+index,columns=pose===4?8:16;
        ctx.drawImage(image,(atlasIndex%columns)*size.width,Math.floor(atlasIndex/columns)*size.height,size.width,size.height,0,0,size.width,size.height);
        const pixels=ctx.getImageData(0,0,size.width,size.height),data=pixels.data;
        for(let i=0;i<data.length;i+=4){
            if(!data[i+3])continue;
            const shade=Math.max(0,Math.min(255,(255-data[i])/.70));
            let green=0;
            for(const ref of refs)green+=ref.mask[i/4]*ref.weight;
            // Protect the original dark contours and pale skin from colour spill.
            const strength=Math.min(1,green*1.35)*Math.min(1,Math.max(0,(shade-48)/32),Math.max(0,(216-shade)/30));
            data[i]=shade-8*strength;
            data[i+1]=shade+9*strength;
            data[i+2]=shade-22*strength;
        }
        ctx.putImageData(pixels,0,0);coloredFrames.set(key,frame);return frame;
    }
    function drawTween(target,index,opacity){
        if(opacity<=0)return;
        drawPose(target,coloredAtlasFrame(index,4),opacity);
    }
    function drawLeanFrame(target,angleIndex,pose,opacity){
        if(opacity<=0)return;
        if(pose===4){drawTween(target,angleIndex,opacity);return;}
        drawPose(target,coloredAtlasFrame(angleIndex,pose),opacity);
    }
    function leanReady(){return leanTween.complete&&leanTween.naturalWidth===2880&&leanTween.naturalHeight===1920;}
    function drawLean(target,position,blend){
        const angle=position*8,frame=Math.floor(angle),angleMix=angle-frame;
        const lean=clamp(blend,0,1)*4,pose=Math.floor(lean),poseMix=lean-pose;
        drawLeanFrame(target,frame,pose,(1-angleMix)*(1-poseMix));
        drawLeanFrame(target,frame+1,pose,angleMix*(1-poseMix));
        if(poseMix>0){drawLeanFrame(target,frame,pose+1,(1-angleMix)*poseMix);drawLeanFrame(target,frame+1,pose+1,angleMix*poseMix);}
    }
    function drawOriginal(target,facing,blend,opacity=1){
        const left=facing<0,side=left?'left':'right';
        const moving=sourceFrame(flight,`${side}-flight`,left),still=sourceFrame(hover,`${side}-hover`,left);
        if(moving&&still){drawPose(target,moving,blend*opacity);drawPose(target,still,(1-blend)*opacity)}else drawPose(target,moving||still,opacity);
    }
    function draw(target,yaw,flightBlend,spinning,spinProgress=0){
        target.clearRect(0,0,size.width,size.height);target.globalCompositeOperation='lighter';
        const position=((Math.PI/2-yaw)/(Math.PI*2)*8%8+8)%8,index=Math.floor(position),mix=position-index;
        // Two-dimensional interpolation across heading and forward-lean amount uses the
        // motion-compensated hover-to-flight poses at every angle, including the original side sprites.
        if(colorSourcesReady()&&leanReady()&&tween.complete&&tween.naturalWidth===1440&&tween.naturalHeight===960){drawLean(target,position,flightBlend);target.globalAlpha=1;target.globalCompositeOperation='source-over';return;}
        const first=viewFrame(index),second=viewFrame((index+1)%8);
        const sideDistance=Math.min(Math.abs(position),Math.abs(position-4),Math.abs(position-8));
        const ready=sheet.complete&&sheet.naturalWidth>0;
        if((!spinning&&sideDistance<.015)||!ready||!first||!second){drawOriginal(target,Math.sin(yaw)>=0?1:-1,flightBlend)}
        else if(colorSourcesReady()&&tween.complete&&tween.naturalWidth===1440&&tween.naturalHeight===960){
            const framePosition=position*8,frame=Math.floor(framePosition),fraction=framePosition-frame;
            const turnOpacity=spinning?Math.min(1,spinProgress/.10,(1-spinProgress)/.10):Math.min(1,sideDistance/.18);
            drawTween(target,frame,(1-fraction)*turnOpacity);drawTween(target,frame+1,fraction*turnOpacity);
            if(turnOpacity<1)drawOriginal(target,Math.sin(yaw)>=0?1:-1,flightBlend,1-turnOpacity);
        }else{
            // Use the original sprite views while the motion atlas loads.
            const eased=mix*mix*(3-2*mix);
            const turnOpacity=spinning?Math.min(1,spinProgress/.10,(1-spinProgress)/.10):Math.min(1,sideDistance/.18);
            drawPose(target,first,(1-eased)*turnOpacity);drawPose(target,second,eased*turnOpacity);
            if(turnOpacity<1)drawOriginal(target,Math.sin(yaw)>=0?1:-1,flightBlend,1-turnOpacity);
        }
        target.globalAlpha=1;target.globalCompositeOperation='source-over';
    }
    function preloadViews(){
        const pending=Array.from({length:16},(_,i)=>({view:i%8,hovering:i>=8}));
        const next=()=>{if(!pending.length)return;const item=pending.shift(),frame=viewFrame(item.view,item.hovering);if(frame)hoodieMask(frame);if(pending.length)schedule()};
        const schedule=()=>window.requestIdleCallback?window.requestIdleCallback(next,{timeout:200}):setTimeout(next,30);
        schedule();
    }
    if(sheet.complete&&sheet.naturalWidth)preloadViews();else sheet.addEventListener('load',preloadViews,{once:true});
    return{draw,viewFrame,ready:()=>sheet.complete&&sheet.naturalWidth>0&&tween.complete&&tween.naturalWidth===1440&&tween.naturalHeight===960,hoverReady:()=>hoverSheet.complete&&hoverSheet.naturalWidth>0,leanReady};
})();
