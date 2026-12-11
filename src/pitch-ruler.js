import {axisNames, frequency, pitchName} from './mapping.js';

export function rulerGeometry(width,height,timeMin,timeMax,min,max,expand=false){
    const ts=timeMax-timeMin,ps=max-min;
    let x0=12,x1=Math.max(x0+1,width-80),y0=18,y1=Math.max(y0+1,height-18);
    if(!expand&&ts>0&&ps>0){
        const scale=Math.min((x1-x0)/ts,(y1-y0)/ps),insetX=((x1-x0)-ts*scale)/2,insetY=((y1-y0)-ps*scale)/2;
        x0+=insetX;x1-=insetX;y0+=insetY;y1-=insetY;
    }
    return {
        x0,x1,y0,y1,
        x:t=>ts>0?x0+(t-timeMin)/ts*(x1-x0):(x0+x1)/2,
        y:p=>ps>0?y1-(p-min)/ps*(y1-y0):(y0+y1)/2
    };
}

// Hit testing is in CSS pixels; the returned height is always in model units.
export function snapPitch(lines,x,y,radius=12){
    let hit=null,best=radius;
    for(const l of lines){
        const dx=l.x1-l.x0,dy=l.y1-l.y0,d=dx*dx+dy*dy;
        if(d<1e-8)continue;
        const u=Math.max(0,Math.min(1,((x-l.x0)*dx+(y-l.y0)*dy)/d));
        const xx=l.x0+u*dx,yy=l.y0+u*dy,distance=Math.hypot(xx-x,yy-y);
        if(distance<=best){best=distance;hit={x:xx,y:yy,level:l.p0+u*(l.p1-l.p0)};}
    }
    return hit;
}

export function makePitchRuler(canvas){
    const screen=canvas.getContext('2d');
    let dataset=[],pointer=null,animation=0,dirty=true;
    const backdrop=document.createElement('canvas'),bg=backdrop.getContext('2d');
    const width=()=>canvas.clientWidth,height=()=>canvas.clientHeight;
    let context=null;
    function requestDraw(){if(!animation)animation=requestAnimationFrame(()=>{animation=0;draw();});}
    function draw(){
        if(!width()||!height()||!context)return;
        const {edges,axes,box,anchor,second,secondLabel,expand}=context;
        const w=width(),h=height(),ratio=Math.min(devicePixelRatio||1,2);
        const pw=Math.round(w*ratio),ph=Math.round(h*ratio);
        if(canvas.width!==pw||canvas.height!==ph){
            canvas.width=backdrop.width=pw;canvas.height=backdrop.height=ph;dirty=true;
        }
        if(dirty){
        const c=bg;
        c.setTransform(pw/w,0,0,ph/h,0,0);
        c.clearRect(0,0,w,h);
        const t=axisNames[axes.indexOf('TIME')],p=axisNames[axes.indexOf('PITCH')];
        const lo=box.min[p],hi=box.max[p],geo=rulerGeometry(w,h,box.min[t],box.max[t],lo,hi,expand);
        const {x,y,x0,x1,y0,y1}=geo;
        // Orthographic coordinates stay proportional unless Expand height is selected.
        dataset=edges.map(({a,b})=>({x0:x(a[t]),x1:x(b[t]),y0:y(a[p]),y1:y(b[p]),p0:a[p],p1:b[p]}));
        c.font='11px "IBM Plex Mono", monospace';c.textBaseline='middle';
        const first=Math.ceil((lo-anchor.level)/anchor.half-1e-9),last=Math.floor((hi-anchor.level)/anchor.half+1e-9);
        const step=Math.max(1,Math.ceil((last-first+1)/145));
        const labelEvery=step*Math.max(1,Math.ceil((last-first+1)*15/((y1-y0)*step)));
        for(let n=Math.ceil(first/step)*step;n<=last;n+=step){
            if(n===0)continue;
            const v=y(anchor.level+n*anchor.half);
            c.strokeStyle='#343434';c.beginPath();c.moveTo(x0,v);c.lineTo(x1+4,v);c.stroke();
            if(n%labelEvery===0&&Math.abs(v-y(anchor.level))>13&&(second==null||Math.abs(v-y(second))>13)){
                c.fillStyle='#a7a7a7';c.fillText(pitchName(frequency(anchor.level+n*anchor.half,anchor.level,anchor.half,anchor.hz)),x1+9,v);
            }
        }
        c.strokeStyle='#a2a2a2';c.lineWidth=1;c.beginPath();
        for(const l of dataset){c.moveTo(l.x0,l.y0);c.lineTo(l.x1,l.y1);}
        c.stroke();
        function marked(level,color,label){
            if(level<lo||level>hi)return;
            const v=y(level);c.strokeStyle=color;c.fillStyle=color;
            c.beginPath();c.moveTo(x0,v);c.lineTo(x1+4,v);c.stroke();
            c.fillText(label,x1+9,v);
        }
        marked(anchor.level,'#00ff00',anchor.label??pitchName(anchor.hz));
        if(second!==null&&second!==undefined){let label=pitchName(frequency(second,anchor.level,anchor.half,anchor.hz));marked(second,'#e4cb88',secondLabel??label);}
        dirty=false;
        }
        screen.setTransform(pw/w,0,0,ph/h,0,0);
        screen.clearRect(0,0,w,h);screen.drawImage(backdrop,0,0,w,h);
        if(pointer){
            const c=screen,hit=snapPitch(dataset,...pointer,12);
            if(hit){c.fillStyle='#fff';c.beginPath();c.arc(hit.x,hit.y,3.3,0,Math.PI*2);c.fill();}
        }
    }
    canvas.addEventListener('pointermove',e=>{const r=canvas.getBoundingClientRect();pointer=[e.clientX-r.left,e.clientY-r.top];requestDraw();});
    canvas.addEventListener('pointerleave',()=>{pointer=null;requestDraw();});
    new ResizeObserver(()=>{dirty=true;requestDraw();}).observe(canvas);
    return {
        set(next){context=next;dirty=true;requestDraw();},
        pick(e){const r=canvas.getBoundingClientRect();return snapPitch(dataset,e.clientX-r.left,e.clientY-r.top,e.pointerType==='touch'?22:12);}
    };
}
