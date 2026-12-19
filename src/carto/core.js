  function confirmCloseClassifyWindow(){
    return new Promise((resolve)=>{
      const backdrop = document.createElement("div");
      backdrop.style.position = "absolute";
      backdrop.style.inset = "0";
      backdrop.style.background = "rgba(0,0,0,0.25)";
      backdrop.style.display = "flex";
      backdrop.style.alignItems = "center";
      backdrop.style.justifyContent = "center";
      backdrop.style.zIndex = "10000010";

      const box = document.createElement("div");
      box.style.background = "#fff";
      box.style.border = "1px solid #111";
      box.style.borderRadius = "12px";
      box.style.padding = "18px";
      box.style.width = "min(520px, calc(100% - 28px))";
      box.style.boxShadow = "0 20px 60px rgba(0,0,0,.25)";
      box.style.fontSize = "14px";
      box.setAttribute("role","dialog");
      box.setAttribute("aria-modal","true");
      box.innerHTML = `
        <div style="font-weight:800; margin-bottom:10px;">⚠️ Attention</div>
        <div style="line-height:1.35; margin-bottom:14px;">
          Les données seront perdues. Êtes-vous sûr ?
        </div>
        <div style="display:flex; justify-content:flex-end; gap:10px;">
          <button type="button" data-confirm="no" style="border:1px solid #111; border-radius:10px; background:#fff; padding:8px 12px;">Non</button>
          <button type="button" data-confirm="yes" style="border:1px solid #111; border-radius:10px; background:#111; color:#fff; padding:8px 12px;">Oui</button>
        </div>
      `;
      let done = false;
      const finish = (v)=>{
        if (done) return;
        done = true;
        try{ window.removeEventListener("keydown", onKey); }catch(e){}
        try{ backdrop.remove(); }catch(e){}
        resolve(v);
      };
      backdrop.addEventListener("mousedown", (ev)=>{ if (ev.target === backdrop) finish(false); });
      box.querySelector('[data-confirm="yes"]').addEventListener("click", ()=>finish(true));
      box.querySelector('[data-confirm="no"]').addEventListener("click", ()=>finish(false));
      const onKey = (ev)=>{
        if (ev.key === "Escape"){ ev.preventDefault(); finish(false); }
        if (ev.key === "Enter"){ ev.preventDefault(); finish(true); }
      };
      window.addEventListener("keydown", onKey);
      workspace.appendChild(backdrop);
      backdrop.appendChild(box);
      try{ box.querySelector('[data-confirm="no"]').focus(); }catch(e){}
    });
  }

  function computeClassifyTitleBlockHeight(title, maxWidth){
    const cleanTitle = String(title == null ? "" : title).trim();
    // Même sans titre visible, conserver la bande supérieure : le croquis ne
    // vient pas se coller au bord haut et l'export garde sa mise en page.
    if (!cleanTitle) return 42;
    const measureC = document.createElement("canvas");
    const measureCtx = measureC.getContext("2d");
    measureCtx.font = "bold 18px system-ui";
    const lines = wrapCanvasText(measureCtx, cleanTitle, Math.max(80, maxWidth - 20));
    return Math.max(42, lines.length * 22 + 24);
  }

  function clonePointSymbols(arr){
    return (Array.isArray(arr) ? arr : []).map(p => {
      const copy = { ...p };
      if (String(copy.shape || "") === "line") copy.linearType = getLinearType(copy);
      if (String(copy.shape || "") === "texture") migrateLegacyTextureToPolygon(copy);
      return copy;
    });
  }

  function normalizeCartoPolygonVertices(value){
    const source = Array.isArray(value) ? value : [];
    const vertices = [];
    source.forEach(point=>{
      const x=Number(point && point.x), y=Number(point && point.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      const previous=vertices[vertices.length-1];
      if (previous && Math.hypot(x-previous.x,y-previous.y)<0.001) return;
      vertices.push({x,y});
    });
    if (vertices.length>1 && Math.hypot(vertices[0].x-vertices[vertices.length-1].x,vertices[0].y-vertices[vertices.length-1].y)<0.001) vertices.pop();
    return vertices;
  }

  function cartoPolygonCentroid(vertices){
    const points=normalizeCartoPolygonVertices(vertices);
    if (!points.length) return {x:0,y:0};
    return {
      x:points.reduce((sum,point)=>sum+point.x,0)/points.length,
      y:points.reduce((sum,point)=>sum+point.y,0)/points.length
    };
  }

  function cartoPolygonBounds(vertices, width, height){
    const points=normalizeCartoPolygonVertices(vertices);
    if (points.length<3) return null;
    let minX=Math.min(...points.map(point=>point.x));
    let maxX=Math.max(...points.map(point=>point.x));
    let minY=Math.min(...points.map(point=>point.y));
    let maxY=Math.max(...points.map(point=>point.y));
    if (Number.isFinite(Number(width))){ minX=Math.max(0,Math.floor(minX)); maxX=Math.min(Number(width)-1,Math.ceil(maxX)); }
    if (Number.isFinite(Number(height))){ minY=Math.max(0,Math.floor(minY)); maxY=Math.min(Number(height)-1,Math.ceil(maxY)); }
    if (minX>maxX || minY>maxY) return null;
    return {minX,maxX,minY,maxY,width:maxX-minX,height:maxY-minY};
  }

  function cartoPointInPolygon(x, y, vertices){
    const points=normalizeCartoPolygonVertices(vertices);
    if (points.length<3) return false;
    let inside=false;
    for (let i=0,j=points.length-1;i<points.length;j=i++){
      const a=points[j], b=points[i];
      const cross=(x-a.x)*(b.y-a.y)-(y-a.y)*(b.x-a.x);
      const onSegment=Math.abs(cross)<=1e-8 && x>=Math.min(a.x,b.x)-1e-8 && x<=Math.max(a.x,b.x)+1e-8 && y>=Math.min(a.y,b.y)-1e-8 && y<=Math.max(a.y,b.y)+1e-8;
      if (onSegment) return true;
      if (((b.y>y)!==(a.y>y)) && x<(a.x-b.x)*(y-b.y)/(a.y-b.y)+b.x) inside=!inside;
    }
    return inside;
  }

  function cartoSegmentIntersectsRect(a, b, minX, minY, maxX, maxY){
    const x1=Number(a&&a.x),y1=Number(a&&a.y),x2=Number(b&&b.x),y2=Number(b&&b.y);
    if (![x1,y1,x2,y2,minX,minY,maxX,maxY].every(Number.isFinite)) return false;
    const inside=(x,y)=>x>=minX&&x<=maxX&&y>=minY&&y<=maxY;
    if (inside(x1,y1)||inside(x2,y2)) return true;
    const dx=x2-x1,dy=y2-y1;
    const p=[-dx,dx,-dy,dy],q=[x1-minX,maxX-x1,y1-minY,maxY-y1];
    let from=0,to=1;
    for (let index=0;index<4;index++){
      if (Math.abs(p[index])<1e-12){if(q[index]<0)return false;continue;}
      const ratio=q[index]/p[index];
      if (p[index]<0) from=Math.max(from,ratio);
      else to=Math.min(to,ratio);
      if (from>to) return false;
    }
    return true;
  }

  function cartoPolygonTouchesPixel(px, py, vertices){
    const points=normalizeCartoPolygonVertices(vertices);
    if (points.length<3) return false;
    if (cartoPointInPolygon(px+0.5,py+0.5,points)) return true;
    for (let index=0;index<points.length;index++){
      if (cartoSegmentIntersectsRect(points[index],points[(index+1)%points.length],px,py,px+1,py+1)) return true;
    }
    return false;
  }

  function cartoPolygonEdgeDistance(x, y, vertices){
    const points=normalizeCartoPolygonVertices(vertices);
    let distance=Infinity;
    for (let i=0;i<points.length;i++){
      const a=points[i], b=points[(i+1)%points.length];
      distance=Math.min(distance,pointToSegmentDistance(x,y,a.x,a.y,b.x,b.y));
    }
    return distance;
  }

  function traceCartoPolygon(ctx, vertices){
    const points=normalizeCartoPolygonVertices(vertices);
    ctx.beginPath();
    if (points.length<3) return false;
    ctx.moveTo(points[0].x,points[0].y);
    for (let i=1;i<points.length;i++) ctx.lineTo(points[i].x,points[i].y);
    ctx.closePath();
    return true;
  }

  function getTexturePolygonVertices(sym){
    return normalizeCartoPolygonVertices(sym && sym.vertices);
  }

  function syncTexturePolygonCenter(sym){
    const vertices=getTexturePolygonVertices(sym);
    const center=cartoPolygonCentroid(vertices);
    sym.vertices=vertices.map(point=>({x:point.x,y:point.y}));
    sym.x=center.x;
    sym.y=center.y;
    return sym;
  }

  function migrateLegacyTextureToPolygon(sym){
    if (!sym || String(sym.shape || "")!=="texture") return sym;
    let vertices=getTexturePolygonVertices(sym);
    if (vertices.length<3){
      const legacyPolyline=getTextureShapePolyline(sym);
      const sampleCount=Math.min(16,legacyPolyline.length);
      vertices=Array.from({length:sampleCount},(_,index)=>{
        const sourceIndex=Math.floor(index*legacyPolyline.length/sampleCount)%legacyPolyline.length;
        const point=legacyPolyline[sourceIndex];
        return textureLocalToWorld(sym,point.x,point.y);
      });
    }
    sym.vertices=normalizeCartoPolygonVertices(vertices).map(point=>({x:point.x,y:point.y}));
    syncTexturePolygonCenter(sym);
    ["rx","ry","width","height","angle","warpX","warpY"].forEach(key=>delete sym[key]);
    textureCurveSides.forEach(side=>{
      delete sym[textureCurveField(side,"x")];
      delete sym[textureCurveField(side,"y")];
    });
    return sym;
  }

  function startCartoPolygonDraft(winObj, options={}){
    if (!winObj || !winObj.canvas || !winObj.el) return null;
    if (winObj.__cartoPolygonDraftController && typeof winObj.__cartoPolygonDraftController.cancel==="function") winObj.__cartoPolygonDraftController.cancel("replaced");
    const canvas=winObj.canvas;
    const content=winObj.el.querySelector(".content");
    if (!content) return null;
    const svgNs="http://www.w3.org/2000/svg";
    const overlay=document.createElementNS(svgNs,"svg");
    overlay.setAttribute("aria-hidden","true");
    Object.assign(overlay.style,{position:"absolute",display:"none",pointerEvents:"none",zIndex:"40",overflow:"hidden"});
    content.appendChild(overlay);
    let points=[];
    let hover=null;
    let closed=false;
    let pendingTap=null;
    let frame=null;
    let destroyed=false;
    let color=String(options.color || "#0078d7");
    const tapToleranceMouse=6;
    const tapToleranceTouch=14;

    function svgElement(name,attrs){
      const element=document.createElementNS(svgNs,name);
      Object.entries(attrs||{}).forEach(([key,value])=>element.setAttribute(key,String(value)));
      return element;
    }
    function toImagePoint(event){
      const rect=canvas.getBoundingClientRect(),dpr=window.devicePixelRatio||1;
      return {x:(((event.clientX-rect.left)*dpr)-winObj.state.tx)/winObj.state.scale,y:(((event.clientY-rect.top)*dpr)-winObj.state.ty)/winObj.state.scale};
    }
    function imageToOverlay(point){
      const dpr=window.devicePixelRatio||1;
      return {x:(winObj.state.tx+point.x*winObj.state.scale)/dpr,y:(winObj.state.ty+point.y*winObj.state.scale)/dpr};
    }
    function render(){
      if (destroyed || !points.length){ overlay.style.display="none"; return; }
      const canvasRect=canvas.getBoundingClientRect(),contentRect=content.getBoundingClientRect();
      overlay.style.left=(canvasRect.left-contentRect.left+content.scrollLeft)+"px";
      overlay.style.top=(canvasRect.top-contentRect.top+content.scrollTop)+"px";
      overlay.style.width=canvasRect.width+"px";
      overlay.style.height=canvasRect.height+"px";
      overlay.setAttribute("viewBox",`0 0 ${Math.max(1,canvasRect.width)} ${Math.max(1,canvasRect.height)}`);
      overlay.replaceChildren();
      const displayed=points.map(imageToOverlay);
      const linePoints=displayed.slice();
      if (!closed && hover) linePoints.push(imageToOverlay(hover));
      const lineAttr=linePoints.map(point=>`${point.x},${point.y}`).join(" ");
      if (closed){
        overlay.appendChild(svgElement("polygon",{points:displayed.map(point=>`${point.x},${point.y}`).join(" "),fill:color,"fill-opacity":String(Number(options.fillOpacity ?? 0.18)),stroke:"none"}));
      }
      [
        {stroke:"#fff",width:5},
        {stroke:color,width:2.5}
      ].forEach(style=>overlay.appendChild(svgElement(closed?"polygon":"polyline",{points:lineAttr,fill:"none",stroke:style.stroke,"stroke-width":style.width,"stroke-linejoin":"round","stroke-linecap":"round"})));
      displayed.forEach((point,index)=>{
        overlay.appendChild(svgElement("circle",{cx:point.x,cy:point.y,r:index===0?7:4.5,fill:index===0?color:"#fff",stroke:index===0?"#fff":color,"stroke-width":index===0?3:2}));
        if (index===0) overlay.appendChild(svgElement("circle",{cx:point.x,cy:point.y,r:3,fill:"#fff",stroke:color,"stroke-width":1.5}));
      });
      overlay.style.display="block";
    }
    function scheduleRender(){
      if (destroyed || frame!=null) return;
      frame=requestAnimationFrame(()=>{frame=null;render();});
    }
    function notify(){
      if (typeof options.onChange==="function") options.onChange({vertices:points.map(point=>({...point})),closed});
    }
    function onPointerDown(event){
      if (destroyed || closed || event.button!==0){pendingTap=null;return;}
      if (pendingTap){pendingTap=null;return;}
      pendingTap={id:event.pointerId,x:event.clientX,y:event.clientY,touch:!!(event.pointerType&&event.pointerType!=="mouse")};
    }
    function onPointerUp(event){
      if (destroyed || closed || !pendingTap || pendingTap.id!==event.pointerId){pendingTap=null;return;}
      const tap=pendingTap;
      pendingTap=null;
      const tolerance=tap.touch?tapToleranceTouch:tapToleranceMouse;
      if (Math.hypot(event.clientX-tap.x,event.clientY-tap.y)>tolerance) return;
      const point=toImagePoint(event);
      if (point.x<0||point.y<0||point.x>=classifyOut.w||point.y>=classifyOut.h) return;
      if (points.length){
        const first=imageToOverlay(points[0]);
        const rect=canvas.getBoundingClientRect();
        const closeRadius=tap.touch?24:12;
        if (Math.hypot(event.clientX-(rect.left+first.x),event.clientY-(rect.top+first.y))<=closeRadius){
          if (points.length<3) return;
          closed=true;
          hover=null;
          render();
          notify();
          if (typeof options.onComplete==="function") options.onComplete(points.map(vertex=>({...vertex})),controller);
          return;
        }
      }
      points.push(point);
      hover=null;
      render();
      notify();
    }
    function onPointerMove(event){
      if (destroyed || closed) return;
      const point=toImagePoint(event);
      hover=(!event.buttons&&point.x>=0&&point.y>=0&&point.x<classifyOut.w&&point.y<classifyOut.h)?point:null;
      scheduleRender();
    }
    function onPointerLeave(){hover=null;scheduleRender();}
    function onPointerCancel(){pendingTap=null;hover=null;scheduleRender();}
    function onWheel(){scheduleRender();}
    function onResize(){requestAnimationFrame(()=>requestAnimationFrame(render));}
    function onKeyDown(event){if (event.key==="Escape"){event.preventDefault();controller.cancel("escape");}}
    function onSessionReset(){controller.cancel("session-reset");}
    const fitButton=winObj.el.querySelector(".titlebar .iconBtn");
    function onFit(){requestAnimationFrame(()=>requestAnimationFrame(render));}
    function removeListeners(){
      canvas.removeEventListener("pointerdown",onPointerDown);
      canvas.removeEventListener("pointerup",onPointerUp);
      canvas.removeEventListener("pointermove",onPointerMove);
      canvas.removeEventListener("pointermove",scheduleRender);
      canvas.removeEventListener("pointerleave",onPointerLeave);
      canvas.removeEventListener("pointercancel",onPointerCancel);
      canvas.removeEventListener("wheel",onWheel);
      canvas.removeEventListener("edupix-carto-session-reset",onSessionReset);
      window.removeEventListener("resize",onResize);
      window.removeEventListener("keydown",onKeyDown);
      if (fitButton) fitButton.removeEventListener("click",onFit);
    }
    const controller={
      getVertices:()=>points.map(point=>({...point})),
      isClosed:()=>closed,
      setColor(value){color=String(value||"#0078d7");render();},
      destroy(){
        if (destroyed) return;
        const capturedPointerId=pendingTap&&pendingTap.id;
        destroyed=true;
        if (frame!=null) cancelAnimationFrame(frame);
        removeListeners();
        if (capturedPointerId!=null&&typeof canvas.hasPointerCapture==="function"&&canvas.hasPointerCapture(capturedPointerId)){
          try{canvas.releasePointerCapture(capturedPointerId);}catch(error){}
        }
        pendingTap=null;
        hover=null;
        closed=false;
        points=[];
        overlay.replaceChildren();
        overlay.style.display="none";
        try{overlay.remove();}catch(error){}
        if (winObj.__cartoPolygonDraftController===controller) winObj.__cartoPolygonDraftController=null;
        winObj.__cartoPolygonDraftActive=false;
      },
      cancel(reason="cancel"){
        if (destroyed) return;
        const hadPoints=points.length>0;
        controller.destroy();
        if (typeof options.onCancel==="function") options.onCancel(reason,hadPoints);
      }
    };
    canvas.addEventListener("pointerdown",onPointerDown);
    canvas.addEventListener("pointerup",onPointerUp);
    canvas.addEventListener("pointermove",onPointerMove);
    canvas.addEventListener("pointermove",scheduleRender);
    canvas.addEventListener("pointerleave",onPointerLeave);
    canvas.addEventListener("pointercancel",onPointerCancel);
    canvas.addEventListener("wheel",onWheel,{passive:true});
    canvas.addEventListener("edupix-carto-session-reset",onSessionReset);
    window.addEventListener("resize",onResize);
    window.addEventListener("keydown",onKeyDown);
    if (fitButton) fitButton.addEventListener("click",onFit);
    winObj.__cartoPolygonDraftActive=true;
    winObj.__cartoPolygonDraftController=controller;
    return controller;
  }

  function cloneCartoTexts(arr){
    return (Array.isArray(arr) ? arr : []).map((t,i) => ({
      ...t,
      id:String((t && t.id) || `txt_legacy_${i}`),
      angle:normalizeTextAngle(t && t.angle)
    }));
  }

  function getCartoPointSymbols(){
    return clonePointSymbols(window.__lastClsPointSymbols);
  }

  function getCartoTexts(){
    return cloneCartoTexts(window.__lastClsCartoTexts);
  }

  function uint16ArrayToBase64(arr){
    if (!(arr instanceof Uint16Array)) return "";
    const bytes = new Uint8Array(arr.buffer);
    let binary = "";
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk){
      binary += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(bytes.length, i + chunk)));
    }
    return btoa(binary);
  }

  function base64ToUint16Array(b64, expectedLength){
    const raw = atob(String(b64 || ""));
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    const evenLength = bytes.length - (bytes.length % 2);
    const view = new Uint16Array(bytes.buffer.slice(0, evenLength));
    if (Number.isFinite(expectedLength) && expectedLength > 0 && view.length !== expectedLength){
      if (view.length < expectedLength) throw new Error("Carte de classes incomplète dans le fichier .pix.");
      return view.slice(0, expectedLength);
    }
    return view;
  }

  function renderClassificationRgbaFromMap(classMap, classes, mapWidth){
    // Fonction volontairement autonome : pendant l'import d'un .pix, la
    // nouvelle carte de classes doit pouvoir être rendue avant même d'être
    // affectée à classifyOut.
    if (!(classMap instanceof Uint16Array)) return null;
    const out = new Uint8ClampedArray(classMap.length * 4);
    const palette = (Array.isArray(classes) ? classes : []).map(c => hexToRgb((c && c.color) || "#777777"));
    const patterns = (Array.isArray(classes) ? classes : []).map(getClassFillPattern);
    const fallback = hexToRgb("#777777");
    const width = Math.max(1, Math.round(Number(mapWidth) || Number(classifyOut && classifyOut.w) || classMap.length));
    for (let i = 0, p = 0, x = 0, y = 0; i < classMap.length; i++, p += 4){
      const classEntry = Array.isArray(classes) ? classes[classMap[i]] : null;
      const rgb = palette[classMap[i]] || fallback;
      const pattern = patterns[classMap[i]] || "solid";
      const patternedPixel = pattern === "solid" || classPatternPixelVisibleNormalized(pattern, x, y);
      out[p] = patternedPixel ? rgb.r : 255;
      out[p+1] = patternedPixel ? rgb.g : 255;
      out[p+2] = patternedPixel ? rgb.b : 255;
      // La visibilité cartographique est indépendante de la présence en
      // légende. Les pixels restent toujours dans classMap : seule leur couche
      // d'affichage devient transparente.
      out[p+3] = classEntry && classEntry.mapVisible === false ? 0 : 255;
      x++;
      if (x >= width){ x=0; y++; }
    }
    return out;
  }

  function getClassificationRgba(classes){
    if (!classifyOut) return null;
    if (classifyOut.classMap instanceof Uint16Array) return renderClassificationRgbaFromMap(classifyOut.classMap, classes || classCfg);
    return classifyOut.rgba;
  }

  function inferClassMapFromRgba(rgba, classes){
    if (!(rgba instanceof Uint8ClampedArray) || !Array.isArray(classes) || !classes.length) return null;
    const pixelCount = Math.floor(rgba.length / 4);
    if (!pixelCount) return null;
    const palette = classes.map(c => hexToRgb((c && c.color) || "#777777"));
    const hidden = classes.map((c, i) => c && c.mapVisible === false ? i : -1).filter(i => i >= 0);
    const map = new Uint16Array(pixelCount);
    for (let i = 0, p = 0; i < pixelCount; i++, p += 4){
      // Les anciennes sauvegardes sans classMap peuvent contenir des pixels
      // transparents. S'il n'y avait qu'une classe masquée, leur origine reste
      // non ambiguë et peut donc être restaurée.
      if (rgba[p+3] === 0 && hidden.length === 1){
        map[i] = hidden[0];
        continue;
      }
      let best = 0;
      let bestD = Infinity;
      for (let k = 0; k < palette.length; k++){
        const c = palette[k];
        const dr = rgba[p] - c.r, dg = rgba[p+1] - c.g, db = rgba[p+2] - c.b;
        const d = dr*dr + dg*dg + db*db;
        if (d < bestD){ bestD = d; best = k; if (d === 0) break; }
      }
      map[i] = best;
    }
    return map;
  }

  function getCartoNorth(){
    return window.__lastClsNorth && typeof window.__lastClsNorth === "object" ? { ...window.__lastClsNorth } : null;
  }

  function getCartoScale(){
    return window.__lastClsScale && typeof window.__lastClsScale === "object" ? { ...window.__lastClsScale } : null;
  }

  function normalizeImageFingerprint(value){
    const fingerprint = String(value || "").trim().toLowerCase();
    return /^[0-9a-f]{64}$/.test(fingerprint) ? fingerprint : null;
  }

  function stableFingerprintNumber(value){
    const number = Number(value);
    return Number.isFinite(number) ? Number(number.toPrecision(12)) : null;
  }

  function extractCartoGeoReferenceFromImage(image){
    try{
      const geoKeys = image && image.getGeoKeys ? image.getGeoKeys() : null;
      const bbox = image && image.getBoundingBox ? image.getBoundingBox() : null;
      const epsg = geoKeys ? Number(geoKeys.ProjectedCSTypeGeoKey || geoKeys.GeographicTypeGeoKey || 0) : 0;
      const isUtmMeters = (epsg >= 32601 && epsg <= 32660) || (epsg >= 32701 && epsg <= 32760);
      const isDeclaredMeters = Number(geoKeys && geoKeys.ProjLinearUnitsGeoKey) === 9001;
      const kind = epsg === 4326 ? "geographic" : (isUtmMeters || isDeclaredMeters) ? "metric" : "";
      return normalizeCartoGeoReference({ epsg, kind, bbox:Array.from(bbox || []) });
    }catch(e){ return null; }
  }

  async function sha256Hex(text){
    if (!(globalThis.crypto && globalThis.crypto.subtle && typeof TextEncoder !== "undefined")){
      debugWarn("Empreinte image indisponible : crypto.subtle ou TextEncoder non accessible.");
      return null;
    }
    const digest = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(text)));
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  }

  function sampleGeoTiffBytes(arrayBuffer){
    const bytes = new Uint8Array(arrayBuffer || new ArrayBuffer(0));
    if (!bytes.length) return [];
    const samples = [];
    const sampleCount = 16;
    const bytesPerSample = 16;
    for (let i = 0; i < sampleCount; i++){
      const center = Math.floor((i + 0.5) * bytes.length / sampleCount);
      const start = Math.max(0, Math.min(bytes.length - 1, center - Math.floor(bytesPerSample / 2)));
      let hex = "";
      for (let j = start; j < Math.min(bytes.length, start + bytesPerSample); j++){
        hex += bytes[j].toString(16).padStart(2, "0");
      }
      samples.push(hex);
    }
    return samples;
  }

  async function buildCurrentImageReference(arrayBuffer, image, rasterInfo){
    let geoKeys = {}, bbox = [], resolution = [];
    try{ geoKeys = image && image.getGeoKeys ? image.getGeoKeys() : {}; }catch(e){}
    try{ bbox = image && image.getBoundingBox ? Array.from(image.getBoundingBox() || []) : []; }catch(e){}
    try{ resolution = image && image.getResolution ? Array.from(image.getResolution() || []) : []; }catch(e){}
    const fingerprintInput = {
      width:Number(rasterInfo && rasterInfo.width) || 0,
      height:Number(rasterInfo && rasterInfo.height) || 0,
      bands:Number(rasterInfo && rasterInfo.bandCount) || 0,
      samplesPerPixel:Number(rasterInfo && rasterInfo.samplesPerPixel) || 0,
      imageCount:Number(rasterInfo && rasterInfo.imageCount) || 0,
      epsg:Number(geoKeys && (geoKeys.ProjectedCSTypeGeoKey || geoKeys.GeographicTypeGeoKey)) || 0,
      bbox:bbox.map(stableFingerprintNumber),
      resolution:resolution.map(stableFingerprintNumber),
      byteLength:Number(arrayBuffer && arrayBuffer.byteLength) || 0,
      contentSamples:sampleGeoTiffBytes(arrayBuffer)
    };
    let fingerprint = null;
    try{ fingerprint = normalizeImageFingerprint(await sha256Hex(JSON.stringify(fingerprintInput))); }catch(e){ fingerprint = null; }
    return { fingerprint, geoReference:extractCartoGeoReferenceFromImage(image) };
  }

  function isCurrentImageCompatibleWithCarto(){
    // Les anciens .pix n'ont pas d'empreinte : ils conservent exactement le
    // comportement historique, sans prétendre garantir l'association.
    if (!cartoImageFingerprint) return true;
    return !!(currentImageReference && currentImageReference.fingerprint === cartoImageFingerprint);
  }

  function refreshCartoImageDependentControls(){
    try{ refreshOpenCartoOverlayIfNeeded(); }catch(e){}
    const estimateButton = classifyWin && classifyWin.el ? classifyWin.el.querySelector("#btnEstimateSurfaces") : null;
    if (estimateButton){
      const available = canEstimateClassSurfaces();
      estimateButton.disabled = !available;
      estimateButton.title = available ? "Calculer la surface estimée de chaque classe" : "Surface indisponible : métadonnées géographiques insuffisantes";
    }
    if (!canEstimateClassSurfaces() && surfaceEstimateWin && surfaceEstimateWin.el){
      try{ surfaceEstimateWin.el.remove(); }catch(e){}
      surfaceEstimateWin = null;
    }
    try{
      if (cartoHabillageWin && typeof cartoHabillageWin.__refreshImageDependentControls === "function"){
        cartoHabillageWin.__refreshImageDependentControls();
      }
    }catch(e){}
  }

  function normalizeCartoGeoReference(value){
    if (!value || typeof value !== "object" || !Array.isArray(value.bbox) || value.bbox.length !== 4) return null;
    const bbox = value.bbox.map(Number);
    if (!bbox.every(Number.isFinite) || bbox[0] === bbox[2] || bbox[1] === bbox[3]) return null;
    const epsg = Number(value.epsg);
    const kind = value.kind === "geographic" ? "geographic" : value.kind === "metric" ? "metric" : "";
    if (!kind || !Number.isInteger(epsg)) return null;
    if (kind === "geographic"){
      if (epsg !== 4326 || bbox[0] < -180 || bbox[2] > 180 || bbox[1] < -90 || bbox[3] > 90) return null;
    }
    return { epsg, kind, bbox };
  }

  function getCartoGeoReference(){
    return normalizeCartoGeoReference(window.__lastClsGeoReference);
  }

  function captureCartoGeoReferenceFromMainImage(){
    const ref = normalizeCartoGeoReference(currentImageReference && currentImageReference.geoReference) || extractCartoGeoReferenceFromImage(mainImage);
    window.__lastClsGeoReference = ref;
    cartoImageFingerprint = normalizeImageFingerprint(currentImageReference && currentImageReference.fingerprint);
    // Une nouvelle classification ne reprend jamais l'échelle d'un croquis précédent.
    window.__lastClsScale = null;
    return ref;
  }

  function cartoGroundWidthMeters(ref){
    const geo = normalizeCartoGeoReference(ref);
    if (!geo) return null;
    const [minX, minY, maxX, maxY] = geo.bbox;
    if (geo.kind === "metric") return Math.abs(maxX - minX);
    const earthRadius = 6371008.8;
    const centerLat = ((minY + maxY) / 2) * Math.PI / 180;
    const lonSpan = Math.abs(maxX - minX) * Math.PI / 180;
    return earthRadius * Math.max(0, Math.cos(centerLat)) * lonSpan;
  }

  function buildNiceScaleValues(widthMeters){
    if (!(widthMeters > 0)) return null;
    const target = widthMeters * 0.20;
    const values = [];
    for (let exponent = -1; exponent <= 7; exponent++){
      const power = Math.pow(10, exponent);
      [1, 2, 5].forEach(multiplier => values.push(multiplier * power));
    }
    const usable = values.filter(v => v >= 1 && v <= widthMeters * 0.55);
    if (!usable.length) return null;
    let autoIndex = 0;
    usable.forEach((v, i) => {
      if (Math.abs(Math.log(v / target)) < Math.abs(Math.log(usable[autoIndex] / target))) autoIndex = i;
    });
    const optionIndexes = [...new Set([
      Math.max(0, autoIndex - 1),
      autoIndex,
      Math.min(usable.length - 1, autoIndex + 1)
    ])];
    return { auto:usable[autoIndex], options:optionIndexes.map(i => usable[i]) };
  }

  function resolveCartoScale(scaleObj){
    const scale = scaleObj && typeof scaleObj === "object" ? scaleObj : null;
    const geo = getCartoGeoReference();
    const widthMeters = cartoGroundWidthMeters(geo);
    const choices = buildNiceScaleValues(widthMeters);
    if (!scale || !choices || !(classifyOut && classifyOut.w > 0)) return null;
    const manual = Number(scale.valueMeters);
    const valueMeters = scale.mode === "manual" && manual > 0 ? manual : choices.auto;
    const pixelLength = valueMeters / widthMeters * classifyOut.w;
    if (!(pixelLength > 0) || pixelLength > classifyOut.w * 0.75) return null;
    return { valueMeters, pixelLength, choices };
  }

  function formatScaleDistance(meters){
    const value = Number(meters) || 0;
    if (value >= 1000) return `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits:value % 1000 ? 1 : 0 }).format(value / 1000)} km`;
    return `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits:0 }).format(value)} m`;
  }

  function computeEstimatedClassSurfaces(){
    const geo = getCartoGeoReference();
    const map = classifyOut && classifyOut.classMap;
    const w = Number(classifyOut && classifyOut.w), h = Number(classifyOut && classifyOut.h);
    if (!canEstimateClassSurfaces()) return null;
    const counts = new Array(classCfg.length).fill(0);
    const squareMeters = new Array(classCfg.length).fill(0);
    if (geo.kind === "metric"){
      const cellArea = Math.abs((geo.bbox[2] - geo.bbox[0]) * (geo.bbox[3] - geo.bbox[1])) / (w * h);
      if (!(cellArea > 0)) return null;
      for (let i = 0; i < map.length; i++) if (map[i] < counts.length) counts[map[i]]++;
      counts.forEach((count, i) => { squareMeters[i] = count * cellArea; });
    } else {
      const earthRadius = 6371008.8;
      const lonRadiansPerCell = Math.abs(geo.bbox[2] - geo.bbox[0]) * Math.PI / 180 / w;
      const latSpan = geo.bbox[3] - geo.bbox[1];
      for (let y = 0; y < h; y++){
        const latTop = (geo.bbox[3] - y * latSpan / h) * Math.PI / 180;
        const latBottom = (geo.bbox[3] - (y + 1) * latSpan / h) * Math.PI / 180;
        const cellArea = earthRadius * earthRadius * lonRadiansPerCell * Math.abs(Math.sin(latTop) - Math.sin(latBottom));
        const offset = y * w;
        for (let x = 0; x < w; x++){
          const classIndex = map[offset + x];
          if (classIndex < counts.length){ counts[classIndex]++; squareMeters[classIndex] += cellArea; }
        }
      }
    }
    return classCfg.map((cls, classIndex) => ({
      classIndex,
      label:String(cls && cls.label != null ? cls.label : ""),
      color:window.edupixSafeColor(cls && cls.color, "#777777"),
      fillPattern:getClassFillPattern(cls),
      visible:!cls || cls.visible !== false,
      pixels:counts[classIndex],
      hectares:squareMeters[classIndex] / 10000
    }));
  }

  function canEstimateClassSurfaces(){
    const geo = getCartoGeoReference();
    const map = classifyOut && classifyOut.classMap;
    const w = Number(classifyOut && classifyOut.w), h = Number(classifyOut && classifyOut.h);
    return !!(geo && map instanceof Uint16Array && map.length === w * h && Array.isArray(classCfg) && classCfg.length);
  }

  function openSurfaceEstimateWindow(){
    const results = computeEstimatedClassSurfaces();
    if (!results) return;
    if (surfaceEstimateWin && surfaceEstimateWin.el && surfaceEstimateWin.el.isConnected){
      try{ surfaceEstimateWin.el.remove(); }catch(e){}
    }
    const mobile = isMobileCartoLayout();
    surfaceEstimateWin = createWindow({
      title:"Surfaces estimées",
      x:mobile ? 10 : 210,
      y:mobile ? 56 : 110,
      w:mobile ? Math.max(300, Math.min(390, workspace.clientWidth - 20)) : 430,
      h:mobile ? Math.max(360, Math.min(620, workspace.clientHeight - 90)) : 540,
      onClose:()=>{ surfaceEstimateWin = null; }
    });
    const surfaceLocale = (window.EDUPIXSAT_I18N && window.EDUPIXSAT_I18N.getLanguage && window.EDUPIXSAT_I18N.getLanguage() === "en") ? "en-GB" : "fr-FR";
    const number = new Intl.NumberFormat(surfaceLocale, { maximumFractionDigits:0 });
    const hectare = new Intl.NumberFormat(surfaceLocale, { maximumFractionDigits:results.some(r => r.hectares > 0 && r.hectares < 10) ? 1 : 0 });
    const blocks = results.map(item => `
      <div style="border:1px solid #d9dee5;border-radius:11px;padding:11px 12px;background:#fff;">
        <div style="display:flex;align-items:center;gap:9px;font-weight:800;line-height:1.25;">
          <span style="width:44px;display:inline-flex;align-items:center;justify-content:center;flex:0 0 44px;">${makeClassSwatchSvg(item)}</span>
          <span data-i18n-no-legacy>${escapeHtml(item.label)}</span>
        </div>
        <div style="margin-top:7px;color:#374151;font-size:13px;line-height:1.35;">${number.format(item.pixels)} pixel${item.pixels > 1 ? "s" : ""} · ≈ ${hectare.format(item.hectares)} ha${item.visible ? "" : " <span style='color:#64748b;'>(hors légende)</span>"}</div>
      </div>`).join("");
    setWindowHtml(surfaceEstimateWin, `
      <div style="padding:12px;background:#f3f6fa;min-height:100%;box-sizing:border-box;font-size:13px;">
        <div class="carto-intro" style="margin-bottom:10px;"><strong>Surface estimée de chaque classe</strong></div>
        <div style="display:flex;flex-direction:column;gap:9px;">${blocks}</div>
      </div>`, { padding:"0", background:"#f3f6fa", overflow:"auto" });
  }

  function getPointGroupId(sym){
    return String((sym && (sym.groupId || sym.id)) || "");
  }

  // Compatibilité anciens .pix : certaines versions mémorisaient l'id d'une
  // occurrence dans legendRows.pointId, d'autres le groupId du figuré.
  function pointMatchesGroupReference(sym, reference){
    const ref = String(reference || "");
    if (!ref || !sym) return false;
    return getPointGroupId(sym) === ref || String(sym.id || "") === ref;
  }

  function resolvePointGroupReference(pointSymbols, reference){
    const ref = String(reference || "");
    const list = Array.isArray(pointSymbols) ? pointSymbols : [];
    const found = list.find(p => pointMatchesGroupReference(p, ref));
    return found ? getPointGroupId(found) : ref;
  }

  function updatePointGroup(pointSymbols, reference, updater){
    const list = Array.isArray(pointSymbols) ? pointSymbols : [];
    const resolved = resolvePointGroupReference(list, reference);
    list.forEach(sym => {
      if (getPointGroupId(sym) === resolved || String(sym.id || "") === String(reference || "")) updater(sym);
    });
  }

  function getPointGroupFirst(pointSymbols, groupId){
    const ref = String(groupId || "");
    return clonePointSymbols(pointSymbols).find(p => pointMatchesGroupReference(p, ref)) || null;
  }

  function getTextureRadiusLimit(axis){
    const dimension = axis === "y" ? Number(classifyOut && classifyOut.h) : Number(classifyOut && classifyOut.w);
    return Math.max(220, Math.round(Number.isFinite(dimension) ? dimension : 220));
  }

  function clampTextureRadius(value, forLegend, axis){
    const n = Number(value);
    const minV = forLegend ? 6 : 12;
    const maxV = forLegend ? 18 : getTextureRadiusLimit(axis);
    const fallback = forLegend ? 11 : 48;
    return Math.max(minV, Math.min(maxV, Math.round(Number.isFinite(n) ? n : fallback)));
  }

  function getTextureDims(sym, forLegend){
    const rx = clampTextureRadius(sym && (sym.rx ?? sym.width), forLegend, "x");
    const ry = clampTextureRadius(sym && (sym.ry ?? sym.height), forLegend, "y");
    return { rx, ry };
  }

  function getTexturePatternKey(sym){
    const key = String((sym && sym.pattern) || "hatch");
    return ["hatch", "cross", "dots", "diag2"].includes(key) ? key : "hatch";
  }

  function normalizeClassFillPattern(value){
    const key = String(value || "solid");
    if (key === "cross") return "cross";
    if (key === "hatch" || key === "diagonal" || key === "diag2") return "hatch";
    return "solid";
  }

  function normalizeTextureDisplayPattern(value){
    const key=String(value || "solid");
    if (key === "cross" || key === "dots") return key;
    if (key === "hatch" || key === "diagonal" || key === "diag2") return "hatch";
    return "solid";
  }

  function getClassFillPattern(classEntry){
    return normalizeClassFillPattern(classEntry && (classEntry.fillPattern ?? classEntry.pattern));
  }

  function getTextureDisplayPattern(sym){
    if (getTextureFillMode(sym) === "solid") return "solid";
    const key = getTexturePatternKey(sym);
    return key === "cross" || key === "dots" ? key : "hatch";
  }

  function setTextureDisplayPattern(sym, value){
    const key = normalizeTextureDisplayPattern(value);
    if (key === "solid"){
      sym.fillMode = "solid";
    } else {
      sym.fillMode = "hatch";
      sym.pattern = key;
    }
    return sym;
  }

  // Même grille logique que les motifs canvas : pas de calcul ou de donnée
  // ajoutée aux pixels, seulement une décision d'affichage selon x/y.
  function classPatternPixelVisible(pattern, x, y){
    const key = normalizeClassFillPattern(pattern);
    return classPatternPixelVisibleNormalized(key,x,y);
  }

  function classPatternPixelVisibleNormalized(key, x, y){
    if (key === "solid") return true;
    if (key === "dots"){
      // Grille de 6 px en quinconce : suffisamment serrée pour rester lisible
      // dans les petites classes et les échantillons de légende.
      const row = Math.floor(y / 6);
      const shift = (row & 1) ? 3 : 0;
      const localX = ((x - shift) % 6 + 6) % 6;
      const rawDx = Math.abs(localX - 3);
      const dx = Math.min(rawDx,6-rawDx);
      const dy = (y % 6) - 3;
      return dx*dx + dy*dy <= 1.5625;
    }
    const diagA = (x - y) & 7;
    if (diagA === 0) return true;
    if (key === "cross"){
      const diagB = (x + y) & 7;
      return diagB === 0;
    }
    return false;
  }

  function getTextureFillMode(sym){
    return String(sym && sym.fillMode || "hatch") === "solid" ? "solid" : "hatch";
  }

  const textureCurveSides = ["top", "topRight", "right", "bottomRight", "bottom", "bottomLeft", "left", "topLeft"];
  const textureMainCurveSides = new Set(["top", "right", "bottom", "left"]);
  const textureCurveBases = Object.freeze({
    top:{x:0,y:-1},
    topRight:{x:Math.SQRT1_2,y:-Math.SQRT1_2},
    right:{x:1,y:0},
    bottomRight:{x:Math.SQRT1_2,y:Math.SQRT1_2},
    bottom:{x:0,y:1},
    bottomLeft:{x:-Math.SQRT1_2,y:Math.SQRT1_2},
    left:{x:-1,y:0},
    topLeft:{x:-Math.SQRT1_2,y:-Math.SQRT1_2}
  });

  function textureCurveField(side, axis){
    return `curve${side[0].toUpperCase()}${side.slice(1)}${axis.toUpperCase()}`;
  }

  function clampTextureCurveOffset(x, y){
    x = Number.isFinite(Number(x)) ? Number(x) : 0;
    y = Number.isFinite(Number(y)) ? Number(y) : 0;
    const max = 0.9;
    const length = Math.hypot(x, y);
    if (length > max){ x *= max / length; y *= max / length; }
    if (Math.hypot(x, y) < 0.015) return { x:0, y:0 };
    return { x, y };
  }

  // Huit points de courbure indépendants, sur le même principe que la
  // poignée centrale des lignes courbes. Les anciens warpX/warpY des versions antérieures
  // sont relus comme une déformation approchée, puis remplacés dès qu'une des
  // nouvelles poignées est manipulée.
  function getTextureCurveOffsets(sym){
    const explicit = textureCurveSides.some(side =>
      Number.isFinite(Number(sym && sym[textureCurveField(side, "x")])) ||
      Number.isFinite(Number(sym && sym[textureCurveField(side, "y")]))
    );
    if (explicit){
      const out = {};
      textureCurveSides.forEach(side => {
        out[side] = clampTextureCurveOffset(
          sym && sym[textureCurveField(side, "x")],
          sym && sym[textureCurveField(side, "y")]
        );
      });
      return out;
    }
    const oldX = Number(sym && sym.warpX);
    const oldY = Number(sym && sym.warpY);
    const wx = Number.isFinite(oldX) ? oldX : 0;
    const wy = Number.isFinite(oldY) ? oldY : 0;
    const migrated = {};
    textureCurveSides.forEach(side => {
      const base = textureCurveBases[side];
      const scale = 0.62 * (wx * base.x + wy * base.y);
      migrated[side] = clampTextureCurveOffset(base.x * scale, base.y * scale);
    });
    return migrated;
  }

  function textureCurvesAreNeutral(curves){
    return textureCurveSides.every(side => curves[side].x === 0 && curves[side].y === 0);
  }

  function getTextureCurveHandlesLocal(sym, extraRadius=0){
    const dims = getTextureDims(sym, false);
    const rx = Math.max(1, dims.rx + Number(extraRadius || 0));
    const ry = Math.max(1, dims.ry + Number(extraRadius || 0));
    const curves = getTextureCurveOffsets(sym);
    const out = {};
    textureCurveSides.forEach(side => {
      const base = textureCurveBases[side];
      out[side] = {
        x:(base.x + curves[side].x) * rx,
        y:(base.y + curves[side].y) * ry,
        side,
        kind:textureMainCurveSides.has(side) ? "curve" : "curve-secondary"
      };
    });
    return out;
  }

  function getTextureShapeNodes(sym, extraRadius=0){
    const h = getTextureCurveHandlesLocal(sym, extraRadius);
    return textureCurveSides.map(side => h[side]);
  }

  function textureSplineControls(nodes, index){
    const count = nodes.length;
    const p0 = nodes[(index - 1 + count) % count];
    const p1 = nodes[index % count];
    const p2 = nodes[(index + 1) % count];
    const p3 = nodes[(index + 2) % count];
    return {
      p1, p2,
      c1:{x:p1.x+(p2.x-p0.x)/6,y:p1.y+(p2.y-p0.y)/6},
      c2:{x:p2.x-(p3.x-p1.x)/6,y:p2.y-(p3.y-p1.y)/6}
    };
  }

  // Chemin unique pour les hachures et les aplats. Sans courbure explicite,
  // les anciens .pix retrouvent exactement leur ellipse régulière.
  function traceTextureShape(ctx, sym, extraRadius=0){
    const dims = getTextureDims(sym, false);
    const rx = Math.max(1, dims.rx + Number(extraRadius || 0));
    const ry = Math.max(1, dims.ry + Number(extraRadius || 0));
    const curves = getTextureCurveOffsets(sym);
    ctx.beginPath();
    if (textureCurvesAreNeutral(curves)){
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      return;
    }
    const nodes = getTextureShapeNodes(sym, extraRadius);
    ctx.moveTo(nodes[0].x, nodes[0].y);
    for (let i = 0; i < nodes.length; i++){
      const segment = textureSplineControls(nodes, i);
      ctx.bezierCurveTo(segment.c1.x, segment.c1.y, segment.c2.x, segment.c2.y, segment.p2.x, segment.p2.y);
    }
    ctx.closePath();
  }

  function cubicTexturePoint(segment, t){
    const u = 1 - t;
    return {
      x:u*u*u*segment.p1.x + 3*u*u*t*segment.c1.x + 3*u*t*t*segment.c2.x + t*t*t*segment.p2.x,
      y:u*u*u*segment.p1.y + 3*u*u*t*segment.c1.y + 3*u*t*t*segment.c2.y + t*t*t*segment.p2.y
    };
  }

  function getTextureShapePolyline(sym, extraRadius=0){
    const curves = getTextureCurveOffsets(sym);
    if (textureCurvesAreNeutral(curves)){
      const dims = getTextureDims(sym, false);
      const rx = Math.max(1, dims.rx + Number(extraRadius || 0));
      const ry = Math.max(1, dims.ry + Number(extraRadius || 0));
      return Array.from({length:64}, (_,i)=>{
        const angle = i * Math.PI * 2 / 64;
        return {x:rx*Math.cos(angle),y:ry*Math.sin(angle)};
      });
    }
    const nodes = getTextureShapeNodes(sym, extraRadius);
    const points = [];
    for (let i = 0; i < nodes.length; i++){
      const segment = textureSplineControls(nodes, i);
      for (let step = 0; step < 8; step++) points.push(cubicTexturePoint(segment, step/8));
    }
    return points;
  }

  function getTextureShapeBounds(sym, extraRadius=0){
    const points = getTextureShapePolyline(sym, extraRadius);
    let minX=Infinity, minY=Infinity, maxX=-Infinity, maxY=-Infinity;
    points.forEach(point=>{
      minX=Math.min(minX,point.x); minY=Math.min(minY,point.y);
      maxX=Math.max(maxX,point.x); maxY=Math.max(maxY,point.y);
    });
    return {minX,minY,maxX,maxY,width:maxX-minX,height:maxY-minY};
  }

  function texturePointInPolygon(point, polygon){
    let inside = false;
    for (let i=0, j=polygon.length-1; i<polygon.length; j=i++){
      const a=polygon[i], b=polygon[j];
      if (((a.y>point.y)!==(b.y>point.y)) && point.x < (b.x-a.x)*(point.y-a.y)/(b.y-a.y)+a.x) inside=!inside;
    }
    return inside;
  }

  function textureLocalToWorld(sym, localX, localY){
    const angle = (Number(sym && sym.angle || 0) * Math.PI) / 180;
    const cosAngle = Math.cos(angle);
    const sinAngle = Math.sin(angle);
    const cx = Number(sym && sym.x || 0);
    const cy = Number(sym && sym.y || 0);
    return { x:cx + localX * cosAngle - localY * sinAngle, y:cy + localX * sinAngle + localY * cosAngle };
  }

  function textureWorldToLocal(sym, worldX, worldY){
    const angle = -((Number(sym && sym.angle || 0) * Math.PI) / 180);
    const dx = worldX - Number(sym && sym.x || 0);
    const dy = worldY - Number(sym && sym.y || 0);
    return { x:dx * Math.cos(angle) - dy * Math.sin(angle), y:dx * Math.sin(angle) + dy * Math.cos(angle) };
  }

  function getTextureCurveHandles(sym){
    if (String(sym && sym.shape || "") !== "texture") return [];
    const local = getTextureCurveHandlesLocal(sym);
    return textureCurveSides.map(side => ({...textureLocalToWorld(sym, local[side].x, local[side].y),side,kind:local[side].kind}));
  }

  function getNearestTextureCurveHandle(sym, x, y, tol){
    return getTextureCurveHandles(sym)
      .map(handle=>({handle,distance:Math.hypot(x-handle.x,y-handle.y)}))
      .filter(item=>cartoHandleHit(item.handle,x,y,tol))
      .sort((a,b)=>a.distance-b.distance)[0]?.handle || null;
  }

  function getNearestTexturePolygonVertex(sym,x,y,tol){
    const radius=9+Number(tol||0);
    return getTexturePolygonVertices(sym)
      .map((point,index)=>({point,index,distance:Math.hypot(x-point.x,y-point.y)}))
      .filter(item=>item.distance<=radius)
      .sort((a,b)=>a.distance-b.distance)[0] || null;
  }

  function materializeTextureCurves(sym){
    const curves = getTextureCurveOffsets(sym);
    textureCurveSides.forEach(side => {
      sym[textureCurveField(side,"x")] = Math.round(curves[side].x*1000)/1000;
      sym[textureCurveField(side,"y")] = Math.round(curves[side].y*1000)/1000;
    });
    delete sym.warpX;
    delete sym.warpY;
  }

  function resetTextureCurves(sym){
    textureCurveSides.forEach(side=>{
      delete sym[textureCurveField(side,"x")];
      delete sym[textureCurveField(side,"y")];
    });
    delete sym.warpX;
    delete sym.warpY;
    return sym;
  }

  function createTexturePattern(ctx, color, key){
    try{
      const tile = document.createElement("canvas");
      const patternKey = getTexturePatternKey({ pattern:key });
      // Ne resserrer que les points ; les deux trames hachurées conservent
      // strictement leur tuile et leur espacement actuels.
      tile.width = patternKey === "dots" ? 12 : 16;
      tile.height = patternKey === "dots" ? 12 : 16;
      const tctx = tile.getContext("2d");
      tctx.clearRect(0, 0, tile.width, tile.height);
      tctx.strokeStyle = color || "#cc0000";
      tctx.fillStyle = color || "#cc0000";
      tctx.lineWidth = 1.35;
      if (patternKey === "dots"){
        [[3,3],[9,3],[0,9],[6,9],[12,9]].forEach(([x,y])=>{ tctx.beginPath(); tctx.arc(x, y, 1.15, 0, Math.PI * 2); tctx.fill(); });
      } else if (patternKey === "cross"){
        tctx.beginPath();
        tctx.moveTo(0, 0); tctx.lineTo(16, 16);
        tctx.moveTo(-8, 0); tctx.lineTo(8, 16);
        tctx.moveTo(8, 0); tctx.lineTo(24, 16);
        tctx.moveTo(16, 0); tctx.lineTo(0, 16);
        tctx.moveTo(8, 0); tctx.lineTo(-8, 16);
        tctx.moveTo(24, 0); tctx.lineTo(8, 16);
        tctx.stroke();
      } else if (patternKey === "diag2"){
        tctx.beginPath();
        tctx.moveTo(0, 16); tctx.lineTo(16, 0);
        tctx.moveTo(-8, 16); tctx.lineTo(8, 0);
        tctx.moveTo(8, 16); tctx.lineTo(24, 0);
        tctx.stroke();
      } else {
        tctx.beginPath();
        tctx.moveTo(0, 0); tctx.lineTo(16, 16);
        tctx.moveTo(-8, 0); tctx.lineTo(8, 16);
        tctx.moveTo(8, 0); tctx.lineTo(24, 16);
        tctx.stroke();
      }
      return ctx.createPattern(tile, "repeat");
    }catch(err){
      return null;
    }
  }

  function getPointSizePx(size, shape, forLegend){
    const shp = String(shape || "");
    let px = Number(size);
    if (!Number.isFinite(px)){
      if (shp === "arrow") {
        if (size === "small") px = 26;
        else if (size === "large") px = 38;
        else px = 32;
      } else {
        if (size === "small") px = 16;
        else if (size === "large") px = 26;
        else px = 21;
      }
    }
    const minPx = shp === "arrow" ? 12 : 10;
    const maxPx = shp === "arrow" ? 72 : 80;
    px = Math.max(minPx, Math.min(maxPx, Math.round(px)));
    if (forLegend){
      const legendMin = shp === "arrow" ? 12 : 10;
      const legendMax = shp === "arrow" ? 26 : 25;
      // Compression progressive : une grande différence sur la carte reste visible
      // dans la légende sans produire un symbole disproportionné.
      const sourceMin = shp === "arrow" ? 12 : 10;
      const sourceMax = shp === "arrow" ? 72 : 80;
      const t = Math.max(0, Math.min(1, (px - sourceMin) / Math.max(1, sourceMax - sourceMin)));
      const compressed = legendMin + Math.sqrt(t) * (legendMax - legendMin);
      return Math.max(legendMin, Math.min(legendMax, Math.round(compressed)));
    }
    return px;
  }

  function makeTextureSwatchSvg(sym, svgW=44, svgH=28){
    const rawColor = (sym && sym.color) || "#cc0000";
    const color = escapeHtml(rawColor);
    const previewBg = getContrastPreviewBg(rawColor);
    const key = getTexturePatternKey(sym);
    const fillMode = getTextureFillMode(sym);
    const opacity = Math.max(0.2, Math.min(1, Number(sym && sym.opacity != null ? sym.opacity : 0.85) || 0.85));
    const x = 8, y = 7, w = 28, h = 14;
    const clipId = 'txclip_' + Math.random().toString(36).slice(2, 9);
    let motif = '';
    if (fillMode === 'solid'){
      motif = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="${color}"/>`;
    } else if (key === 'dots'){
      const dots = [];
      for (let yy = y + 3, row = 0; yy <= y + h; yy += 6, row++){
        const shift = row % 2 ? 3 : 0;
        for (let xx = x + 3 + shift; xx <= x + w; xx += 6){
          dots.push(`<circle cx="${xx}" cy="${yy}" r="1.15" fill="${color}"/>`);
        }
      }
      motif = dots.join('');
    } else {
      const lines = [];
      const spacing = 7;
      if (key === 'cross'){
        for (let k = -h; k < w + h; k += spacing){
          lines.push(`<path d="M ${x+k} ${y} L ${x+k+h} ${y+h}"/>`);
          lines.push(`<path d="M ${x+k+h} ${y} L ${x+k} ${y+h}"/>`);
        }
      } else if (key === 'diag2'){
        for (let k = -h; k < w + h; k += spacing){
          lines.push(`<path d="M ${x+k} ${y+h} L ${x+k+h} ${y}"/>`);
        }
      } else {
        for (let k = -h; k < w + h; k += spacing){
          lines.push(`<path d="M ${x+k} ${y} L ${x+k+h} ${y+h}"/>`);
        }
      }
      motif = `<g fill="none" stroke="${color}" stroke-width="1.35" stroke-linecap="round">${lines.join('')}</g>`;
    }
    return `<svg width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}" aria-hidden="true"><defs><clipPath id="${clipId}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2"/></clipPath></defs><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="${previewBg}"/><g clip-path="url(#${clipId})" opacity="${opacity}">${motif}</g><rect x="${x+.5}" y="${y+.5}" width="${w-1}" height="${h-1}" rx="2" fill="none" stroke="#334155" stroke-width="1"/></svg>`;
  }

  function makeClassSwatchSvg(classEntry, svgW=44, svgH=28){
    const pattern = getClassFillPattern(classEntry);
    return makeTextureSwatchSvg({
      color:(classEntry && classEntry.color) || "#777777",
      fillMode:pattern === "solid" ? "solid" : "hatch",
      pattern,
      opacity:1
    }, svgW, svgH);
  }

  function drawClassLegendSwatch(ctx, classEntry, x, y, width, height){
    const color=(classEntry && classEntry.color) || "#777777";
    const pattern=getClassFillPattern(classEntry);
    ctx.save();
    ctx.fillStyle="#ffffff";
    ctx.fillRect(x,y,width,height);
    if (pattern === "solid"){
      ctx.fillStyle=color;
      ctx.fillRect(x,y,width,height);
    } else {
      const canvasPattern=createTexturePattern(ctx,color,pattern);
      if (canvasPattern){ ctx.fillStyle=canvasPattern; ctx.fillRect(x,y,width,height); }
    }
    ctx.strokeStyle="#111";
    ctx.lineWidth=1;
    ctx.strokeRect(x+.5,y+.5,Math.max(0,width-1),Math.max(0,height-1));
    ctx.restore();
  }

  function getLineEnds(sym){
    const x1 = Number(sym && sym.x1);
    const y1 = Number(sym && sym.y1);
    const x2 = Number(sym && sym.x2);
    const y2 = Number(sym && sym.y2);
    if ([x1,y1,x2,y2].every(Number.isFinite)) return { x1, y1, x2, y2 };
    const cx = Number(sym && sym.x || 0);
    const cy = Number(sym && sym.y || 0);
    return { x1:cx-55, y1:cy, x2:cx+55, y2:cy };
  }

  // Le point de courbure n'est mémorisé que lorsqu'il a été déplacé. Ainsi,
  // les anciens fichiers .pix et les nouveaux figurés non courbés restent
  // parfaitement droits et leur poignée centrale suit naturellement les bouts.
  function getLineControl(sym){
    const e = getLineEnds(sym);
    const curveX = Number(sym && sym.curveX);
    const curveY = Number(sym && sym.curveY);
    if (Number.isFinite(curveX) && Number.isFinite(curveY)) return { x:curveX, y:curveY, explicit:true };
    return { x:(e.x1+e.x2)/2, y:(e.y1+e.y2)/2, explicit:false };
  }

  function resetLineCurve(sym){
    if (!sym) return sym;
    delete sym.curveX;
    delete sym.curveY;
    return sym;
  }

  function moveLineFromPointer(sym, pointerX, pointerY, grabOffsetX, grabOffsetY){
    const le = getLineEnds(sym);
    const cx = (le.x1 + le.x2) / 2;
    const cy = (le.y1 + le.y2) / 2;
    const target = getPointerDragTarget(pointerX,pointerY,grabOffsetX,grabOffsetY);
    const targetX = target.x;
    const targetY = target.y;
    const moveX = targetX - cx;
    const moveY = targetY - cy;
    const lc = getLineControl(sym);
    sym.x1 = le.x1 + moveX;
    sym.y1 = le.y1 + moveY;
    sym.x2 = le.x2 + moveX;
    sym.y2 = le.y2 + moveY;
    sym.x = targetX;
    sym.y = targetY;
    if (lc.explicit){
      sym.curveX = lc.x + moveX;
      sym.curveY = lc.y + moveY;
    }
    return sym;
  }

  function getPointerDragTarget(pointerX, pointerY, grabOffsetX, grabOffsetY){
    return {
      x:Number(pointerX) - Number(grabOffsetX || 0),
      y:Number(pointerY) - Number(grabOffsetY || 0)
    };
  }

  function quadraticPoint(e, c, t){
    const u = 1 - t;
    return {
      x:u*u*e.x1 + 2*u*t*c.x + t*t*e.x2,
      y:u*u*e.y1 + 2*u*t*c.y + t*t*e.y2
    };
  }

  // La poignée centrale représente un point réellement traversé par la courbe.
  // Conversion vers le point de contrôle mathématique d'une Bézier quadratique.
  function lineHandleToBezierControl(e, h){
    return {
      x:2*h.x-(e.x1+e.x2)/2,
      y:2*h.y-(e.y1+e.y2)/2
    };
  }

  function getQuadraticPolyline(e, c, steps=64){
    const pts = [];
    const n = Math.max(12, Math.min(160, Math.round(steps) || 64));
    let total = 0;
    for (let i=0; i<=n; i++){
      const p = quadraticPoint(e, c, i/n);
      if (pts.length) total += Math.hypot(p.x-pts[pts.length-1].x, p.y-pts[pts.length-1].y);
      pts.push({ ...p, d:total });
    }
    return { pts, total };
  }

  function pointToQuadraticDistance(px, py, e, c){
    const poly = getQuadraticPolyline(e, c, 48).pts;
    let best = Infinity;
    for (let i=1; i<poly.length; i++) best = Math.min(best, pointToSegmentDistance(px,py,poly[i-1].x,poly[i-1].y,poly[i].x,poly[i].y));
    return best;
  }

  function getLineWidth(sym){
    return Math.max(1, Math.min(16, Number(sym && sym.lineWidth) || 4));
  }

  function legendDashPattern(shaftLen, strokeWidth){
    // Pour une miniature de légende, un motif proportionnel à l'épaisseur donne
    // un nombre de tirets imprévisible et souvent tronqué. Ici on fixe plutôt
    // le nombre de coupures (moins pour un trait épais, pour rester lisible) et
    // on dimensionne tirets/espaces pour qu'ils remplissent exactement la
    // longueur disponible — jamais de fragment coupé, quelle que soit l'épaisseur.
    const n = strokeWidth > 3.5 ? 2 : 3;
    const dashRatio = 1.3;
    const units = n * dashRatio + (n - 1);
    const unit = shaftLen / Math.max(units, 0.001);
    return { dash: unit * dashRatio, gap: unit };
  }

  function getLegendDashSegments(shaftLen, strokeWidth){
    if (!(shaftLen > 0)) return [];
    const count = strokeWidth > 3.5 ? 2 : 3;
    const pattern = legendDashPattern(shaftLen, strokeWidth);
    const used = count * pattern.dash + (count - 1) * pattern.gap;
    const offset = Math.max(0, (shaftLen - used) / 2);
    const segments = [];
    for (let i = 0; i < count; i++){
      const a = offset + i * (pattern.dash + pattern.gap);
      const b = Math.min(shaftLen, a + pattern.dash);
      if (b > a) segments.push([a, b]);
    }
    return segments;
  }

  // Moteur unique pour tout figuré linéaire (ligne ou flèche), utilisé à la
  // fois par la carte et par la légende canvas. Remplace l'ancienne approche
  // "gros trait sombre + trait coloré fin" (stroke + lineCap) par une
  // géométrie explicitement remplie :
  // - le corps (plein ou pointillé) est une suite de rectangles orientés,
  //   chacun avec son propre liseré sombre sur les 4 côtés — jamais de
  //   capsule arrondie, jamais de tiret non encapsulé ;
  // - la flèche est un unique polygone fermé (corps + tête), rempli puis
  //   contourné en un seul tracé — aucune ligne ne traverse la pointe.
  function drawLinearSymbol(ctx, o){
    const arrowEnd = !!(o.arrow || o.arrowEnd);
    const arrowStart = !!o.arrowStart;
    const curveX = Number(o.curveX), curveY = Number(o.curveY);
    const midX = (o.x1 + o.x2) / 2, midY = (o.y1 + o.y2) / 2;
    const curved = Number.isFinite(curveX) && Number.isFinite(curveY) && Math.hypot(curveX-midX, curveY-midY) > 0.35;
    if (curved){
      const e = { x1:o.x1, y1:o.y1, x2:o.x2, y2:o.y2 };
      const c = lineHandleToBezierControl(e, {x:curveX,y:curveY});
      const poly = getQuadraticPolyline(e, c, Math.max(48, Math.ceil(Math.hypot(o.x2-o.x1,o.y2-o.y1)/5)));
      const outlineW = o.outlineWidth != null ? o.outlineWidth : 1;
      const maxArrowLen = poly.total * (arrowStart && arrowEnd ? 0.32 : 0.45);
      const startArrowLen = arrowStart ? Math.min(o.arrowLength, maxArrowLen) : 0;
      const endArrowLen = arrowEnd ? Math.min(o.arrowLength, maxArrowLen) : 0;
      const shaftStart = startArrowLen;
      const shaftLimit = Math.max(shaftStart, poly.total - endArrowLen);
      function pointAtDistance(distance){
        const target=Math.max(0,Math.min(poly.total,distance));
        for(let i=1;i<poly.pts.length;i++){
          const b=poly.pts[i], a=poly.pts[i-1];
          if(b.d+0.0001<target) continue;
          const span=Math.max(0.0001,b.d-a.d);
          const q=Math.max(0,Math.min(1,(target-a.d)/span));
          return {x:a.x+(b.x-a.x)*q,y:a.y+(b.y-a.y)*q,d:target};
        }
        const last=poly.pts[poly.pts.length-1];
        return {x:last.x,y:last.y,d:target};
      }
      const shaftPts = [pointAtDistance(shaftStart)];
      for (const p of poly.pts){
        if (p.d > shaftStart && p.d < shaftLimit) shaftPts.push(p);
      }
      shaftPts.push(pointAtDistance(shaftLimit));
      function strokeCurve(color, width, dash, gap, lineCap){
        if (shaftPts.length < 2) return;
        ctx.save();
        ctx.beginPath(); ctx.moveTo(shaftPts[0].x, shaftPts[0].y);
        for (let i=1; i<shaftPts.length; i++) ctx.lineTo(shaftPts[i].x, shaftPts[i].y);
        ctx.strokeStyle=color; ctx.lineWidth=width; ctx.lineCap=lineCap||"butt"; ctx.lineJoin="round";
        if (o.dashed) ctx.setLineDash([Math.max(1,dash), Math.max(1,gap)]);
        ctx.stroke(); ctx.restore();
      }
      strokeCurve(o.outlineColor, o.width + outlineW*2, o.dashLength||8, o.gapLength||6, "square");
      strokeCurve(o.color, o.width, o.dashLength||8, o.gapLength||6, "butt");

      function drawCurveHead(tip, adjacent, base, arrowLen){
        const tangentLen = Math.max(0.001, Math.hypot(tip.x-adjacent.x,tip.y-adjacent.y));
        const ux=(tip.x-adjacent.x)/tangentLen, uy=(tip.y-adjacent.y)/tangentLen;
        const px=-uy, py=ux;
        const baseX=base.x, baseY=base.y;
        const hw=o.arrowHalfWidth;
        function fillCurvePoly(pts, fill){ ctx.beginPath(); ctx.moveTo(pts[0][0],pts[0][1]); for(let i=1;i<pts.length;i++)ctx.lineTo(pts[i][0],pts[i][1]); ctx.closePath(); ctx.fillStyle=fill; ctx.fill(); }
        fillCurvePoly([[tip.x,tip.y],[baseX+px*(hw+outlineW),baseY+py*(hw+outlineW)],[baseX-px*(hw+outlineW),baseY-py*(hw+outlineW)]],o.outlineColor);
        const inset=Math.min(outlineW*1.45,arrowLen*.18), innerHw=Math.max(0,hw-outlineW*1.15);
        const bridgeStartX=baseX-ux*outlineW, bridgeStartY=baseY-uy*outlineW;
        const bridgeEndX=baseX+ux*(outlineW*2), bridgeEndY=baseY+uy*(outlineW*2);
        fillCurvePoly([[bridgeStartX+px*(o.width/2),bridgeStartY+py*(o.width/2)],[bridgeEndX+px*(o.width/2),bridgeEndY+py*(o.width/2)],[bridgeEndX-px*(o.width/2),bridgeEndY-py*(o.width/2)],[bridgeStartX-px*(o.width/2),bridgeStartY-py*(o.width/2)]],o.color);
        fillCurvePoly([[tip.x-ux*inset,tip.y-uy*inset],[baseX+ux*outlineW+px*innerHw,baseY+uy*outlineW+py*innerHw],[baseX+ux*outlineW-px*innerHw,baseY+uy*outlineW-py*innerHw]],o.color);
      }
      if (arrowStart && poly.pts.length >= 2) drawCurveHead(poly.pts[0], poly.pts[1], shaftPts[0], startArrowLen);
      if (arrowEnd && poly.pts.length >= 2) drawCurveHead(poly.pts[poly.pts.length-1], poly.pts[poly.pts.length-2], shaftPts[shaftPts.length-1], endArrowLen);
      return;
    }
    const dx = o.x2 - o.x1, dy = o.y2 - o.y1;
    const len = Math.max(0.001, Math.hypot(dx, dy));
    const ux = dx / len, uy = dy / len;
    const px = -uy, py = ux;
    const startArrowLen = arrowStart ? Math.min(o.arrowLength, len * (arrowEnd ? 0.32 : 0.45)) : 0;
    const endArrowLen = arrowEnd ? Math.min(o.arrowLength, len * (arrowStart ? 0.32 : 0.45)) : 0;
    const shaftStart = startArrowLen;
    const shaftLen = Math.max(0, len - startArrowLen - endArrowLen);
    const outlineW = o.outlineWidth != null ? o.outlineWidth : 1;
    const halfWOuter = o.width / 2 + outlineW;
    const halfWInner = o.width / 2;

    function rectPts(a, b, halfW, extend){
      const a2 = extend ? a - outlineW : a;
      const b2 = extend ? b + outlineW : b;
      const sx = o.x1 + ux * (shaftStart+a2), sy = o.y1 + uy * (shaftStart+a2);
      const ex = o.x1 + ux * (shaftStart+b2), ey = o.y1 + uy * (shaftStart+b2);
      return [
        [sx + px * halfW, sy + py * halfW],
        [ex + px * halfW, ey + py * halfW],
        [ex - px * halfW, ey - py * halfW],
        [sx - px * halfW, sy - py * halfW]
      ];
    }
    function fillPoly(pts, fill){
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    }

    // Segments du corps : un seul en trait plein, plusieurs en pointillé.
    let segments;
    if (o.dashed && shaftLen > 0){
      segments = [];
      if (o.fixedSegments){
        segments = getLegendDashSegments(shaftLen, o.width);
      } else {
        const dash = o.dashLength, gap = o.gapLength, cycle = dash + gap;
        const nFull = Math.floor(shaftLen / cycle);
        const leftover = shaftLen - nFull * cycle;
        let pos = leftover / 2;
        while (pos < shaftLen){
          segments.push([Math.max(0, pos), Math.min(shaftLen, pos + dash)]);
          pos += cycle;
        }
      }
    } else {
      segments = shaftLen > 0 ? [[0, shaftLen]] : [];
    }

    // Liseré d'abord (rectangles étendus en longueur pour encapsuler chaque
    // tiret sur ses 4 côtés), puis la couleur réelle par-dessus.
    segments.forEach(([a,b]) => { if (b > a) fillPoly(rectPts(a, b, halfWOuter, true), o.outlineColor); });
    segments.forEach(([a,b]) => { if (b > a) fillPoly(rectPts(a, b, halfWInner, false), o.color); });

    function drawStraightHead(tipX, tipY, dirX, dirY, baseX, baseY, arrowLen){
      const headPx=-dirY, headPy=dirX;
      const hw = o.arrowHalfWidth;
      const outerHead = [
        [tipX, tipY],
        [baseX + headPx * (hw + outlineW), baseY + headPy * (hw + outlineW)],
        [baseX - headPx * (hw + outlineW), baseY - headPy * (hw + outlineW)]
      ];
      const inset = Math.min(outlineW * 1.45, arrowLen * 0.18);
      const innerTipX = tipX - dirX * inset, innerTipY = tipY - dirY * inset;
      const innerBaseX = baseX + dirX * outlineW;
      const innerBaseY = baseY + dirY * outlineW;
      const innerHw = Math.max(0, hw - outlineW * 1.15);
      const innerHead = [
        [innerTipX, innerTipY],
        [innerBaseX + headPx * innerHw, innerBaseY + headPy * innerHw],
        [innerBaseX - headPx * innerHw, innerBaseY - headPy * innerHw]
      ];
      fillPoly(outerHead, o.outlineColor);
      // Pont central : masque le bord arrière du triangle et fusionne visuellement
      // le corps avec la tête, tout en conservant le contour sur les épaulements.
      const bridgeStartX = baseX - dirX * outlineW;
      const bridgeStartY = baseY - dirY * outlineW;
      const bridgeEndX = baseX + dirX * (outlineW * 2);
      const bridgeEndY = baseY + dirY * (outlineW * 2);
      fillPoly([
        [bridgeStartX + headPx * halfWInner, bridgeStartY + headPy * halfWInner],
        [bridgeEndX + headPx * halfWInner, bridgeEndY + headPy * halfWInner],
        [bridgeEndX - headPx * halfWInner, bridgeEndY - headPy * halfWInner],
        [bridgeStartX - headPx * halfWInner, bridgeStartY - headPy * halfWInner]
      ], o.color);
      fillPoly(innerHead, o.color);
    }
    if (arrowStart) drawStraightHead(o.x1, o.y1, -ux, -uy, o.x1+ux*startArrowLen, o.y1+uy*startArrowLen, startArrowLen);
    if (arrowEnd) drawStraightHead(o.x2, o.y2, ux, uy, o.x2-ux*endArrowLen, o.y2-uy*endArrowLen, endArrowLen);
  }

  function getLegendLineMetrics(sym){
    const sourceWidth = getLineWidth(sym);
    // Échelle propre à la légende : l'épaisseur cartographique n'est pas reproduite
    // à l'identique, mais sa hiérarchie est nettement perceptible.
    // 1–16 px sur la carte deviennent environ 1,35–7 px dans la légende.
    // La courbe légèrement concave différencie bien les valeurs moyennes et fortes,
    // tout en plafonnant les traits très épais pour préserver la lisibilité.
    const t = Math.max(0, Math.min(1, (sourceWidth - 1) / 15));
    const width = 1.35 + 5.65 * Math.pow(t, 0.82);
    const dashed = String(sym && sym.lineStyle || "solid") === "dashed";
    // Le rythme des pointillés suit l'épaisseur de légende : des tirets plus longs
    // et des intervalles plus ouverts évitent l'effet de ruban aux fortes valeurs.
    const dash = dashed ? Math.max(5.5, 4.2 + width * 1.75) : 0;
    const gap = dashed ? Math.max(4.8, 3.4 + width * 1.45) : 0;
    return { sourceWidth, width, dash, gap };
  }

  function getLinearType(sym){
    if (String(sym && sym.shape || "") !== "line") return "line";
    const type=String(sym && sym.linearType || "line");
    return type === "arrow" || type === "doubleArrow" ? type : "line";
  }

  function isLinearArrow(sym){
    return getLinearType(sym) !== "line";
  }

  function isLinearDoubleArrow(sym){
    return getLinearType(sym) === "doubleArrow";
  }

  function getMapLineMetrics(sym){
    const width = getLineWidth(sym);
    const dashed = String(sym && sym.lineStyle || "solid") === "dashed";
    // Sur le croquis, on espace davantage le motif que dans la légende :
    // les pointillés restent distincts même avec une épaisseur moyenne/forte.
    // La légende conserve volontairement son rythme compact actuel.
    const dash = dashed ? Math.max(13, width * 2.60) : 0;
    const gap = dashed ? Math.max(10, width * 2.05) : 0;
    // La pointe grandit avec l'épaisseur, mais beaucoup moins vite que le trait.
    const arrowLength = Math.max(13, Math.min(34, 11 + width * 1.45));
    const arrowHalfWidth = Math.max(7, Math.min(20, 5.5 + width * 0.72));
    return { width, dash, gap, arrowLength, arrowHalfWidth };
  }

  function pointToSegmentDistance(px, py, x1, y1, x2, y2){
    const dx=x2-x1, dy=y2-y1;
    const len2=dx*dx+dy*dy;
    if (!len2) return Math.hypot(px-x1, py-y1);
    const t=Math.max(0, Math.min(1, ((px-x1)*dx+(py-y1)*dy)/len2));
    return Math.hypot(px-(x1+t*dx), py-(y1+t*dy));
  }

  function getCartoResizeHandle(sym){
    const shape=String((sym && sym.shape)||'circle');
    if (shape==='line') return null;
    const cx=Number(sym && sym.x || 0), cy=Number(sym && sym.y || 0);
    if (shape==='texture') return null;
    const size=getPointSizePx(sym && sym.size, shape);
    return { x:cx+size/2+11, y:cy+size/2+11 };
  }

  function cartoHandleHit(handle, x, y, tol){
    if (!handle) return false;
    const radius=9+(Number(tol)||0);
    return Math.hypot(x-handle.x, y-handle.y)<=radius;
  }

  function makePointRowPreviewHtml(sym){
    const color = escapeHtml(sym.color || "#ff3b30");
    const shape = String(sym.shape || "circle");
    const svgW = 44;
    const svgH = 28;
    const cx = 22;
    const cy = 14;
    const angle = Number(sym && sym.angle || 0);
    if (shape === "texture") return makeTextureSwatchSvg(sym, svgW, svgH);
    if (shape === "line") {
      const lm = getLegendLineMetrics(sym);
      const dashed = !!lm.dash;
      const arrowEnd = isLinearArrow(sym);
      const arrowStart = isLinearDoubleArrow(sym);
      const arrowLen = Math.max(6, Math.min(8.5, 4.8 + lm.width * 0.72));
      const xStart = 5, xTip = 38;
      const bodyStart = xStart + (arrowStart ? arrowLen : 0);
      const shaftLen = (arrowEnd ? xTip - arrowLen : xTip) - bodyStart;
      const outlineW = 1;
      const halfOuter = lm.width / 2 + outlineW;
      const halfInner = lm.width / 2;
      // Segments du corps : rectangles horizontaux, un seul en trait plein,
      // plusieurs (coupures fixes) en pointillé — jamais de fragment tronqué.
      let segs = shaftLen > 0 ? [[0, shaftLen]] : [];
      if (dashed && shaftLen > 0){
        segs = getLegendDashSegments(shaftLen, lm.width);
      }
      const rectsOuter = segs.map(([a,b]) => {
        const ax = a - outlineW, bx = b + outlineW;
        return `<rect x="${(bodyStart+ax).toFixed(1)}" y="${(14-halfOuter).toFixed(1)}" width="${Math.max(0,bx-ax).toFixed(1)}" height="${(halfOuter*2).toFixed(1)}" fill="#111"/>`;
      }).join("");
      const rectsInner = segs.map(([a,b]) =>
        `<rect x="${(bodyStart+a).toFixed(1)}" y="${(14-halfInner).toFixed(1)}" width="${(b-a).toFixed(1)}" height="${(halfInner*2).toFixed(1)}" fill="${color}"/>`
      ).join("");
      const headInset = 1.2;
      const headHalf = arrowLen * .58;
      const endHead = arrowEnd ? `<path d="M ${xTip} 14 L ${xTip-arrowLen} ${14-headHalf-1} L ${xTip-arrowLen} ${14+headHalf+1} Z" fill="#111"/><rect x="${xTip-arrowLen-outlineW}" y="${14-halfInner}" width="${outlineW*3}" height="${halfInner*2}" fill="${color}"/><path d="M ${xTip-headInset} 14 L ${xTip-arrowLen+headInset} ${14-headHalf+headInset} L ${xTip-arrowLen+headInset} ${14+headHalf-headInset} Z" fill="${color}"/>` : "";
      const startHead = arrowStart ? `<path d="M ${xStart} 14 L ${xStart+arrowLen} ${14-headHalf-1} L ${xStart+arrowLen} ${14+headHalf+1} Z" fill="#111"/><rect x="${xStart+arrowLen-outlineW*2}" y="${14-halfInner}" width="${outlineW*3}" height="${halfInner*2}" fill="${color}"/><path d="M ${xStart+headInset} 14 L ${xStart+arrowLen-headInset} ${14-headHalf+headInset} L ${xStart+arrowLen-headInset} ${14+headHalf-headInset} Z" fill="${color}"/>` : "";
      return `<svg width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}" aria-hidden="true">${rectsOuter}${rectsInner}${startHead}${endHead}</svg>`;
    }
    const size = getPointSizePx(sym && sym.size, sym && sym.shape, true);
    const half = Math.max(5, Math.round(size / 2));
    if (shape === "square") return `<svg width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}" aria-hidden="true"><rect x="${cx-half}" y="${cy-half}" width="${size}" height="${size}" fill="${color}" stroke="#111" stroke-width="1.2" rx="1.2"/></svg>`;
    if (shape === "diamond") return `<svg width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}" aria-hidden="true"><path d="M ${cx} ${cy-half} L ${cx+half} ${cy} L ${cx} ${cy+half} L ${cx-half} ${cy} Z" fill="${color}" stroke="#111" stroke-width="1.2" stroke-linejoin="round"/></svg>`;
    if (shape === "triangle") return `<svg width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}" aria-hidden="true"><path d="M ${cx} ${cy-half} L ${cx+half} ${cy+half} L ${cx-half} ${cy+half} Z" fill="${color}" stroke="#111" stroke-width="1.2" stroke-linejoin="round"/></svg>`;
    if (shape === "arrow") return `<svg width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}" aria-hidden="true"><g transform="rotate(${angle} ${cx} ${cy})"><path d="M ${cx-half} ${cy-3} L ${cx+half-6} ${cy-3} L ${cx+half-6} ${cy-7} L ${cx+half} ${cy} L ${cx+half-6} ${cy+7} L ${cx+half-6} ${cy+3} L ${cx-half} ${cy+3} Z" fill="${color}" stroke="#111" stroke-width="1.2" stroke-linejoin="round"/></g></svg>`;
    return `<svg width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}" aria-hidden="true"><circle cx="${cx}" cy="${cy}" r="${Math.max(4.5, half)}" fill="${color}" stroke="#111" stroke-width="1.2"/></svg>`;
  }

  function drawLegendPointSymbol(ctx, sym, x, y, rectW, rectH){
    const safeRectW = Math.max(18, Number(rectW) || 28);
    const safeRectH = Math.max(12, Number(rectH) || 14);
    const cx = x + safeRectW / 2;
    const cy = y + safeRectH / 2;
    const color = (sym && sym.color) || "#ff3b30";
    const shape = String((sym && sym.shape) || "circle");
    if (shape === "line"){
      ctx.save();
      const lm = getLegendLineMetrics(sym);
      const dashed = !!lm.dash;
      const arrow = isLinearArrow(sym);
      const arrowStart = isLinearDoubleArrow(sym);
      const x1 = x + 2;
      const xTip = x + safeRectW - 2;
      const ah = Math.max(5.5, Math.min(8.5, 4.8 + lm.width * 0.72));
      drawLinearSymbol(ctx, {
        x1, y1: cy, x2: xTip, y2: cy,
        width: lm.width, color, outlineColor: "#111", outlineWidth: 1,
        dashed, fixedSegments: dashed ? (lm.width > 3.5 ? 2 : 3) : 0,
        arrow, arrowStart, arrowLength: ah, arrowHalfWidth: ah * 0.58
      });
      ctx.restore();
      return;
    }

    if (shape === "texture"){
      const opacity = Math.max(0.2, Math.min(1, Number(sym && sym.opacity != null ? sym.opacity : 0.85) || 0.85));
      const key = getTexturePatternKey(sym);
      const fillMode = getTextureFillMode(sym);
      ctx.save();
      ctx.fillStyle = getContrastPreviewBg(color);
      ctx.fillRect(x, y, safeRectW, safeRectH);
      ctx.beginPath();
      ctx.rect(x, y, safeRectW, safeRectH);
      ctx.clip();
      ctx.globalAlpha = opacity;
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 1.35;
      ctx.lineCap = "round";
      const spacing = 7;
      if (fillMode === "solid"){
        ctx.fillRect(x, y, safeRectW, safeRectH);
      } else if (key === "dots"){
        for (let yy = y + 3, row = 0; yy <= y + safeRectH; yy += 6, row++){
          const shift = row % 2 ? 3 : 0;
          for (let xx = x + 3 + shift; xx <= x + safeRectW; xx += 6){
            ctx.beginPath(); ctx.arc(xx, yy, 1.15, 0, Math.PI * 2); ctx.fill();
          }
        }
      } else {
        for (let k = -safeRectH; k < safeRectW + safeRectH; k += spacing){
          ctx.beginPath();
          if (key === "diag2"){
            ctx.moveTo(x + k, y + safeRectH); ctx.lineTo(x + k + safeRectH, y);
          } else {
            ctx.moveTo(x + k, y); ctx.lineTo(x + k + safeRectH, y + safeRectH);
          }
          ctx.stroke();
          if (key === "cross"){
            ctx.beginPath();
            ctx.moveTo(x + k + safeRectH, y); ctx.lineTo(x + k, y + safeRectH);
            ctx.stroke();
          }
        }
      }
      ctx.restore();
      ctx.save();
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, safeRectW - 1, safeRectH - 1);
      ctx.restore();
      return;
    }

    const legendSym = { ...(sym || {}) };
    const size = getPointSizePx(legendSym.size, legendSym.shape, true);
    legendSym.size = size;
    drawPointSymbol(ctx, legendSym, cx, cy);
  }

  function drawPointSymbol(ctx, sym, cx, cy){
    const color = (sym && sym.color) || "#ff3b30";
    const shape = String((sym && sym.shape) || "circle");
    if (shape === "line") {
      const e=getLineEnds(sym);
      const m=getMapLineMetrics(sym);
      const arrow=isLinearArrow(sym);
      const arrowStart=isLinearDoubleArrow(sym);
      const dashed = String(sym && sym.lineStyle || "solid") === "dashed";
      ctx.save();
      drawLinearSymbol(ctx, {
        x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2,
        curveX: getLineControl(sym).explicit ? getLineControl(sym).x : undefined,
        curveY: getLineControl(sym).explicit ? getLineControl(sym).y : undefined,
        width: m.width, color, outlineColor: "#111", outlineWidth: Math.max(1.2, m.width * 0.28),
        dashed, dashLength: m.dash, gapLength: m.gap,
        arrow, arrowStart, arrowLength: m.arrowLength, arrowHalfWidth: m.arrowHalfWidth
      });
      ctx.restore(); return;
    }
    ctx.save();
    ctx.fillStyle = color;
    ctx.strokeStyle = "#111";
    ctx.lineWidth = 1;
    const angle = (Number((sym && sym.angle) || 0) * Math.PI) / 180;
    if (shape === "texture") {
      const withStroke = !!(sym && sym.withStroke !== false);
      const vertices=getTexturePolygonVertices(sym);
      if (vertices.length<3){ctx.restore();return;}

      const opacity = Math.max(0, Math.min(1, Number(sym && sym.opacity != null ? sym.opacity : 0.85) || 0.85));

      // Fond très léger pour garantir une zone visible même si le motif ne se charge pas.
      traceCartoPolygon(ctx,vertices);
      ctx.fillStyle = 'rgba(255,255,255,0.01)';
      ctx.fill();

      if (getTextureFillMode(sym) === "solid"){
        ctx.save();
        ctx.globalAlpha = opacity;
        traceCartoPolygon(ctx,vertices);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.restore();
      } else {
        const pattern = createTexturePattern(ctx, color, getTexturePatternKey(sym));
        if (pattern){
          ctx.save();
          ctx.globalAlpha = opacity;
          traceCartoPolygon(ctx,vertices);
          ctx.clip();
          ctx.fillStyle = pattern;
          const bounds = cartoPolygonBounds(vertices);
          const margin = 18;
          ctx.fillRect(bounds.minX-margin, bounds.minY-margin, bounds.width+margin*2, bounds.height+margin*2);
          ctx.restore();
        }
      }

      if (withStroke){
        traceCartoPolygon(ctx,vertices);
        ctx.strokeStyle = "#334155"; // même contour neutre que la légende, au lieu de la couleur du figuré
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.restore();
      return;
    }
    const size = getPointSizePx(sym && sym.size, sym && sym.shape);
    const half = size / 2;
    if (shape === "square") {
      ctx.beginPath();
      ctx.rect(cx - half, cy - half, size, size);
      ctx.fill();
      ctx.stroke();
    } else if (shape === "diamond") {
      ctx.beginPath();
      ctx.moveTo(cx, cy - half);
      ctx.lineTo(cx + half, cy);
      ctx.lineTo(cx, cy + half);
      ctx.lineTo(cx - half, cy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (shape === "triangle") {
      ctx.beginPath();
      ctx.moveTo(cx, cy - half);
      ctx.lineTo(cx + half, cy + half);
      ctx.lineTo(cx - half, cy + half);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (shape === "arrow") {
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      const body = Math.max(10, size - 8);
      const head = Math.max(7, Math.round(size * 0.34));
      ctx.beginPath();
      ctx.moveTo(-body / 2, -3);
      ctx.lineTo(body / 2 - head, -3);
      ctx.lineTo(body / 2 - head, -head/1.15);
      ctx.lineTo(body / 2, 0);
      ctx.lineTo(body / 2 - head, head/1.15);
      ctx.lineTo(body / 2 - head, 3);
      ctx.lineTo(-body / 2, 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(cx, cy, half, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  function getCartoSymbolLayerPriority(sym){
    const shape = String((sym && sym.shape) || "circle");
    if (shape === "texture") return 0;
    if (shape === "line") return 1;
    return 2;
  }

  function pointSymbolHit(sym, x, y, tol){
    const extra = Number(tol) || 0;
    const shape = String((sym && sym.shape) || "circle");
    if (shape === "line") {
      const e=getLineEnds(sym), c=getLineControl(sym);
      const distance = c.explicit ? pointToQuadraticDistance(x,y,e,lineHandleToBezierControl(e,c)) : pointToSegmentDistance(x,y,e.x1,e.y1,e.x2,e.y2);
      return distance <= (getLineWidth(sym)/2 + 7 + extra);
    }
    if (shape === "texture"){
      const vertices=getTexturePolygonVertices(sym);
      return cartoPointInPolygon(x,y,vertices) || cartoPolygonEdgeDistance(x,y,vertices)<=6+extra;
    }
    const size = getPointSizePx(sym && sym.size, sym && sym.shape);
    const half = size / 2 + 4 + extra;
    return Math.abs(x - Number(sym.x || 0)) <= half && Math.abs(y - Number(sym.y || 0)) <= half;
  }

  function selectCartoPointInstance(sym){
    const id = String((sym && sym.id) || "");
    if (!id) return;
    edupixSelectedCartoPointId = id;
    edupixSelectedCartoTextId = null;
    edupixSelectionFlashUntil = Date.now() + 1000;
  }

  function clearCartoPointSelection(refresh=true){
    edupixSelectedCartoPointId = null;
    edupixSelectionFlashUntil = 0;
    if (refresh) refreshCartoSelectionFlash();
  }

  function selectCartoTextInstance(txt){
    const id=String((txt && txt.id) || "");
    if (!id) return;
    edupixSelectedCartoTextId=id;
    edupixSelectedCartoPointId=null;
    edupixSelectionFlashUntil=Date.now()+1000;
  }

  function clearCartoTextSelection(refresh=true){
    edupixSelectedCartoTextId=null;
    if (refresh) refreshCartoSelectionFlash();
  }

  function drawCartoSelectedPointMarker(ctx, sym){
    if (!ctx || !sym) return;
    const shape = String((sym && sym.shape) || "circle");
    const cx = Number(sym.x || 0);
    const cy = Number(sym.y || 0);
    const now = Date.now();
    const flash = now < Number(edupixSelectionFlashUntil || 0);
    ctx.save();
    ctx.globalAlpha = flash ? 0.96 : 0.72;
    ctx.lineWidth = flash ? 3 : 2;
    ctx.strokeStyle = "rgba(255,255,255,0.96)";
    ctx.setLineDash(flash ? [6, 4] : [4, 4]);
    function strokeTwice(){
      ctx.stroke();
      ctx.strokeStyle = "rgba(0,120,215,0.95)";
      ctx.lineWidth = flash ? 1.6 : 1.1;
      ctx.stroke();
    }
    if (shape === "line") {
      const e=getLineEnds(sym);
      const c=getLineControl(sym);
      ctx.beginPath(); ctx.moveTo(e.x1,e.y1);
      if (c.explicit){ const bc=lineHandleToBezierControl(e,c); ctx.quadraticCurveTo(bc.x,bc.y,e.x2,e.y2); }
      else ctx.lineTo(e.x2,e.y2);
      strokeTwice();
    } else if (shape === "texture"){
      traceCartoPolygon(ctx,getTexturePolygonVertices(sym));
      strokeTwice();
    } else if (shape === "arrow"){
      const size = getPointSizePx(sym && sym.size, sym && sym.shape);
      const body = Math.max(10, size - 8);
      const head = Math.max(7, Math.round(size * 0.34));
      ctx.translate(cx, cy);
      ctx.rotate((Number(sym.angle || 0) * Math.PI) / 180);
      ctx.beginPath();
      ctx.rect(-body / 2 - 6, -head - 4, body + 12, head * 2 + 8);
      strokeTwice();
    } else {
      const size = getPointSizePx(sym && sym.size, sym && sym.shape);
      const r = Math.max(10, size / 2 + 7);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      strokeTwice();
    }
    ctx.restore();
    // Les surfaces polygonales exposent uniquement leurs sommets ; les autres
    // objets conservent leurs poignées historiques.
    ctx.save();
    ctx.setLineDash([]);
    ctx.fillStyle="#ffffff"; ctx.strokeStyle="#0078d7"; ctx.lineWidth=2;
    const handles = shape === "line" ? [
      {x:getLineEnds(sym).x1,y:getLineEnds(sym).y1,kind:"end"},
      {x:getLineEnds(sym).x2,y:getLineEnds(sym).y2,kind:"end"},
      {...getLineControl(sym),kind:"curve"}
    ] : shape === "texture" ? getTexturePolygonVertices(sym).map((point,index)=>({...point,kind:"polygon-vertex",index})) : [getCartoResizeHandle(sym)];
    handles.filter(Boolean).forEach(h=>{
      ctx.beginPath();
      if (h.kind === "curve"){
        ctx.moveTo(h.x,h.y-7); ctx.lineTo(h.x+7,h.y); ctx.lineTo(h.x,h.y+7); ctx.lineTo(h.x-7,h.y); ctx.closePath();
      } else if (h.kind === "curve-secondary") ctx.arc(h.x,h.y,5,0,Math.PI*2);
      else ctx.arc(h.x,h.y,7,0,Math.PI*2);
      ctx.fill(); ctx.stroke();
    });
    ctx.restore();
  }

  function refreshCartoSelectionFlash(){
    if (!(classifyWin && classifyWin.el && classifyWin.el.isConnected)) return;
    refreshClassifyWindowView({
      title: classifyWin.el.querySelector("#classifyTitleMain")?.textContent || getCartoTitle(),
      rows: classifyWin.__pointRows || getCartoLegendRows(),
      classes: classCfg,
      points: classifyWin.__pointSymbols || getCartoPointSymbols(),
      texts: classifyWin.__cartoTexts || getCartoTexts(),
      north: classifyWin.__northObj !== undefined ? classifyWin.__northObj : getCartoNorth(),
      scale: classifyWin.__scaleObj !== undefined ? classifyWin.__scaleObj : getCartoScale()
    }, {
      enablePointDrag: !!classifyWin.__pointDragEnabled,
      onPointSymbolsChange: classifyWin.__onPointSymbolsChange,
      onCartoTextsChange: classifyWin.__onCartoTextsChange,
      onNorthChange: classifyWin.__onNorthChange,
      onScaleChange: classifyWin.__onScaleChange
    });
  }

  function drawNorthSymbol(ctx, north, cx, cy){
    const color = (north && north.color) || "#ffffff";
    const size = 28;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = color;
    ctx.strokeStyle = "#111";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -size/2);
    ctx.lineTo(size*0.22, 0);
    ctx.lineTo(size*0.06, 0);
    ctx.lineTo(size*0.06, size/2);
    ctx.lineTo(-size*0.06, size/2);
    ctx.lineTo(-size*0.06, 0);
    ctx.lineTo(-size*0.22, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#111";
    ctx.font = "bold 12px system-ui";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText("N", 0, -size/2 - 4);
    ctx.restore();
  }

  function northSymbolHit(north, x, y, tol){
    if (!north) return false;
    const extra = Number(tol) || 0;
    const halfW = 14 + extra;
    const halfH = 22 + extra;
    return Math.abs(x - Number(north.x || 0)) <= halfW && Math.abs(y - Number(north.y || 0)) <= halfH;
  }

  function getEffectiveScalePosition(scaleObj){
    const defaultX = classifyOut && classifyOut.w > 0 ? classifyOut.w * 0.78 : 0;
    const defaultY = classifyOut && classifyOut.h > 0 ? classifyOut.h * 0.88 : 0;
    const x = Number(scaleObj?.x ?? defaultX);
    const y = Number(scaleObj?.y ?? defaultY);
    return {
      x:Number.isFinite(x) ? x : defaultX,
      y:Number.isFinite(y) ? y : defaultY
    };
  }

  function drawScaleBar(ctx, scaleObj){
    const resolved = resolveCartoScale(scaleObj);
    if (!resolved) return;
    const { x:cx, y:cy } = getEffectiveScalePosition(scaleObj);
    const color = String((scaleObj && scaleObj.color) || "#ffffff");
    const { r, g, b } = hexToRgb(color);
    const outline = (r * 0.299 + g * 0.587 + b * 0.114) > 155 ? "#111111" : "#ffffff";
    const half = resolved.pixelLength / 2;
    const cap = 8;
    ctx.save();
    ctx.lineCap = "butt";
    ctx.lineJoin = "round";
    ctx.strokeStyle = outline;
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(cx-half, cy); ctx.lineTo(cx+half, cy); ctx.moveTo(cx-half, cy-cap); ctx.lineTo(cx-half, cy+cap); ctx.moveTo(cx+half, cy-cap); ctx.lineTo(cx+half, cy+cap); ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(cx-half, cy); ctx.lineTo(cx+half, cy); ctx.moveTo(cx-half, cy-cap); ctx.lineTo(cx-half, cy+cap); ctx.moveTo(cx+half, cy-cap); ctx.lineTo(cx+half, cy+cap); ctx.stroke();
    ctx.font = "bold 13px system-ui";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.lineWidth = 4;
    ctx.strokeStyle = outline;
    ctx.strokeText(formatScaleDistance(resolved.valueMeters), cx, cy - cap - 3);
    ctx.fillStyle = color;
    ctx.fillText(formatScaleDistance(resolved.valueMeters), cx, cy - cap - 3);
    ctx.restore();
  }

  function scaleBarHit(scaleObj, x, y, tol){
    const resolved = resolveCartoScale(scaleObj);
    if (!resolved) return false;
    const position = getEffectiveScalePosition(scaleObj);
    const extra = Number(tol) || 0;
    return Math.abs(x - position.x) <= resolved.pixelLength / 2 + 10 + extra &&
      Math.abs(y - position.y) <= 28 + extra;
  }

  function getCartoTextFontPx(size){
    const n = Number(size);
    return Number.isFinite(n) ? Math.max(10, Math.min(72, Math.round(n))) : 18;
  }

  function normalizeTextAngle(value){
    const angle = Number(value);
    if (!Number.isFinite(angle)) return 0;
    return ((Math.round(angle) % 360) + 360) % 360;
  }

  function drawCartoText(ctx, txt, x, y){
    const value = String((txt && txt.text) || "").trim();
    if (!value) return;
    const fontPx = getCartoTextFontPx(txt && txt.size);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(normalizeTextAngle(txt && txt.angle) * Math.PI / 180);
    ctx.font = `bold ${fontPx}px system-ui`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    if (txt && txt.outlineEnabled){
      ctx.strokeStyle = (txt && txt.outlineColor) || "#ffffff";
      ctx.lineWidth = Math.max(1.2, Math.round(fontPx * 0.11 * 10) / 10);
      ctx.strokeText(value, 0, 0);
    }
    ctx.fillStyle = (txt && txt.color) || "#0066cc";
    ctx.fillText(value, 0, 0);
    ctx.restore();
  }

  function cartoTextHit(txt, x, y, tol){
    const value = String((txt && txt.text) || "").trim();
    if (!value) return false;
    const extra = Number(tol) || 0;
    const fontPx = getCartoTextFontPx(txt && txt.size);
    const approxW = Math.max(fontPx * 0.8, value.length * fontPx * 0.62);
    const halfW = approxW / 2 + 8 + extra;
    const halfH = fontPx / 2 + 8 + extra;
    const dx=x-Number(txt.x||0), dy=y-Number(txt.y||0);
    const angle=-normalizeTextAngle(txt && txt.angle)*Math.PI/180;
    const localX=dx*Math.cos(angle)-dy*Math.sin(angle);
    const localY=dx*Math.sin(angle)+dy*Math.cos(angle);
    return Math.abs(localX) <= halfW && Math.abs(localY) <= halfH;
  }

  function getCartoTextSelectionGeometry(txt){
    const value=String((txt && txt.text) || "").trim();
    const fontPx=getCartoTextFontPx(txt && txt.size);
    const width=Math.max(fontPx*.8,value.length*fontPx*.62);
    const halfW=width/2+8;
    const halfH=fontPx/2+8;
    const handleDistance=halfH+24;
    return {halfW,halfH,handleDistance};
  }

  function getCartoTextRotationHandle(txt){
    const cx=Number(txt && txt.x || 0), cy=Number(txt && txt.y || 0);
    const {handleDistance}=getCartoTextSelectionGeometry(txt);
    const angle=normalizeTextAngle(txt && txt.angle)*Math.PI/180;
    return {
      x:cx+Math.sin(angle)*handleDistance,
      y:cy-Math.cos(angle)*handleDistance
    };
  }

  function cartoTextRotationHandleHit(txt,x,y,tol){
    const handle=getCartoTextRotationHandle(txt);
    return Math.hypot(x-handle.x,y-handle.y) <= 12+(Number(tol)||0);
  }

  function cartoTextAngleFromPointer(txt,x,y){
    const dx=Number(x)-Number(txt && txt.x||0);
    const dy=Number(y)-Number(txt && txt.y||0);
    const raw=Math.atan2(dy,dx)*180/Math.PI+90;
    return normalizeTextAngle(Math.round(raw/5)*5);
  }

  function drawCartoSelectedTextMarker(ctx,txt){
    if (!ctx || !txt) return;
    const cx=Number(txt.x||0), cy=Number(txt.y||0);
    const angle=normalizeTextAngle(txt.angle)*Math.PI/180;
    const {halfW,halfH,handleDistance}=getCartoTextSelectionGeometry(txt);
    const flash=Date.now()<Number(edupixSelectionFlashUntil||0);
    ctx.save();
    ctx.translate(cx,cy);
    ctx.rotate(angle);
    ctx.globalAlpha=flash ? 0.96 : 0.78;
    ctx.strokeStyle="#ffffff";
    ctx.lineWidth=flash?3:2;
    ctx.setLineDash(flash?[6,4]:[4,4]);
    ctx.strokeRect(-halfW,-halfH,halfW*2,halfH*2);
    ctx.strokeStyle="rgba(0,120,215,.95)";
    ctx.lineWidth=flash?1.6:1.1;
    ctx.strokeRect(-halfW,-halfH,halfW*2,halfH*2);
    ctx.setLineDash([]);
    ctx.strokeStyle="#0078d7";
    ctx.lineWidth=1.5;
    ctx.beginPath(); ctx.moveTo(0,-halfH); ctx.lineTo(0,-handleDistance); ctx.stroke();
    ctx.fillStyle="#ffffff";
    ctx.beginPath(); ctx.arc(0,-handleDistance,6,0,Math.PI*2); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  function buildClassifyRenderCanvas(pointSymbols, northObj, cartoTexts, classes, renderScale=1, scaleObj=getCartoScale()){
    const scale = Math.max(1, Number(renderScale) || 1);
    const imgCanvas = document.createElement("canvas");
    imgCanvas.width = Math.max(1, Math.round(classifyOut.w * scale));
    imgCanvas.height = Math.max(1, Math.round(classifyOut.h * scale));
    const ictx = imgCanvas.getContext("2d");
    const rgba = getClassificationRgba(classes);
    const imgData = new ImageData(rgba, classifyOut.w, classifyOut.h);
    if (scale === 1){
      ictx.putImageData(imgData, 0, 0);
    } else {
      const baseCanvas = document.createElement("canvas");
      baseCanvas.width = classifyOut.w;
      baseCanvas.height = classifyOut.h;
      baseCanvas.getContext("2d").putImageData(imgData, 0, 0);
      ictx.imageSmoothingEnabled = false;
      ictx.drawImage(baseCanvas, 0, 0, imgCanvas.width, imgCanvas.height);
      ictx.save();
      ictx.scale(scale, scale);
    }
    const orderedSymbols = clonePointSymbols(pointSymbols);
    orderedSymbols.filter(sym => getCartoSymbolLayerPriority(sym) === 0).forEach(sym => drawPointSymbol(ictx, sym, Number(sym.x || 0), Number(sym.y || 0)));
    orderedSymbols.filter(sym => getCartoSymbolLayerPriority(sym) === 1).forEach(sym => drawPointSymbol(ictx, sym, Number(sym.x || 0), Number(sym.y || 0)));
    orderedSymbols.filter(sym => getCartoSymbolLayerPriority(sym) === 2).forEach(sym => drawPointSymbol(ictx, sym, Number(sym.x || 0), Number(sym.y || 0)));
    cloneCartoTexts(cartoTexts).forEach(txt => drawCartoText(ictx, txt, Number(txt.x || 0), Number(txt.y || 0)));
    if (northObj) drawNorthSymbol(ictx, northObj, Number(northObj.x || 26), Number(northObj.y || 34));
    if (scaleObj) drawScaleBar(ictx, scaleObj);
    if (scale !== 1) ictx.restore();
    return imgCanvas;
  }

  function populateClassifyLegend(host, rows, classes, pointSymbols){
    if (!host) return;
    const pointMap = new Map();
    clonePointSymbols(pointSymbols).forEach(p => { const gid = getPointGroupId(p); if (gid && !pointMap.has(gid)) pointMap.set(gid, p); });
    host.innerHTML = "";
    // Même espacement entre toutes les informations de la légende : classes,
    // figurés ponctuels/linéaires/surfaciques et sous-titres.
    const itemGap = 18;
    const visibleRows = rows.filter((row, i) => {
      if (row && row.type === "class"){
        const classIndex = Number.isInteger(row.classIndex) ? row.classIndex : i;
        const classEntry = classes[classIndex];
        if (classEntry && classEntry.visible === false) return false;
      }
      return true;
    });
    visibleRows.forEach((row, i)=>{
      const item = document.createElement("div");
      item.style.display = "flex";
      item.style.alignItems = "center";
      item.style.gap = "10px";
      const isLast = i === visibleRows.length - 1;
      item.style.marginBottom = isLast ? "0" : itemGap + "px";
      if (row && row.type === "subtitle"){
        item.innerHTML = `<div data-i18n-no-legacy style="font-size:13px; font-weight:700;">${escapeHtml(row.text || "Sous-titre")}</div>`;
      } else if (row && row.type === "point") {
        const p = pointMap.get(String(row.pointId));
        if (!p) return;
        item.style.minHeight = "28px";
        const legendPoint = { ...p, angle: 0 };
        item.innerHTML = `<div style="width:48px; display:flex; justify-content:center; align-items:center; flex:0 0 48px;">${makePointRowPreviewHtml(legendPoint)}</div><div data-i18n-no-legacy style="font-size:13px;">${escapeHtml(String(p.label ?? ""))}</div>`;
      } else {
        item.style.minHeight = "28px";
        const c = classes[row.classIndex] || classes[i] || { color:"#777777", label:("Classe " + (i+1)), fillPattern:"solid" };
        item.innerHTML = `<div style="width:48px; flex:0 0 48px; display:flex; align-items:center; justify-content:center;">${makeClassSwatchSvg(c)}</div><div data-i18n-no-legacy style="font-size:13px;">${escapeHtml(String(c.label ?? ""))}</div>`;
      }
      host.appendChild(item);
    });
  }

  function refreshClassifyWindowView(snapshot, opts){
    opts = opts || {};
    if (!classifyWin || !classifyWin.el || !classifyWin.el.isConnected || !classifyOut) return;
    const classes = (snapshot && snapshot.classes) ? snapshot.classes.map(c => ({ ...c })) : classCfg.map(c => ({ ...c }));
    const rows = (snapshot && snapshot.rows) ? snapshot.rows.map(r => ({ ...r })) : getCartoLegendRows().map(r => ({ ...r }));
    const pointSymbols = (snapshot && snapshot.points) ? clonePointSymbols(snapshot.points) : getCartoPointSymbols();
    const cartoTexts = (snapshot && snapshot.texts) ? cloneCartoTexts(snapshot.texts) : getCartoTexts();
    const northObj = (snapshot && snapshot.north !== undefined) ? (snapshot.north ? { ...snapshot.north } : null) : getCartoNorth();
    const scaleObj = (snapshot && snapshot.scale !== undefined) ? (snapshot.scale ? { ...snapshot.scale } : null) : getCartoScale();
    const title = (snapshot && snapshot.title != null) ? String(snapshot.title || "") : getCartoTitle();
    const titleEl = classifyWin.el.querySelector("#classifyTitleMain");
    if (titleEl) titleEl.textContent = title;
    // Le titre peut changer alors que la fenêtre est déjà ouverte (étape 3 du
    // croquis) : on recalcule la bande de titre et on repositionne tout ce qui
    // en dépend, pour ne jamais revivre le débordement d'un titre long.
    try{
      const titleBarEl = classifyWin.el.querySelector("#classifyTitleBar");
      if (titleBarEl){
        const winW = classifyWin.el.clientWidth || 720;
        const newTitleBlockH = computeClassifyTitleBlockHeight(title, winW);
        titleBarEl.style.display = "flex";
        titleBarEl.style.height = newTitleBlockH + "px";
        if (classifyWin.canvas) classifyWin.canvas.style.top = newTitleBlockH + "px";
        const legendPanelEl = classifyWin.el.querySelector("#classifyLegendPanel");
        if (legendPanelEl) legendPanelEl.style.top = newTitleBlockH + "px";
        const backdropEl = classifyWin.el.querySelector("#classifyLegendBackdrop");
        if (backdropEl) backdropEl.style.top = newTitleBlockH + "px";
      }
    }catch(e){}
    populateClassifyLegend(classifyWin.el.querySelector("#legendItems"), rows, classes, pointSymbols);
    const display = buildClassifyDisplayLayers(pointSymbols, northObj, cartoTexts, classes, scaleObj);
    if (classifyWin.updateImageLayers) classifyWin.updateImageLayers(display.layers, display.width, display.height);
    else classifyWin.updateImageCanvas(buildClassifyDisplayCanvas(pointSymbols, northObj, cartoTexts, classes, scaleObj));
    classifyWin.__pointSymbols = pointSymbols;
    classifyWin.__pointRows = rows;
    classifyWin.__cartoTexts = cartoTexts;
    classifyWin.__onPointSymbolsChange = typeof opts.onPointSymbolsChange === "function" ? opts.onPointSymbolsChange : null;
    classifyWin.__onCartoTextsChange = typeof opts.onCartoTextsChange === "function" ? opts.onCartoTextsChange : null;
    classifyWin.__northObj = northObj;
    classifyWin.__onNorthChange = typeof opts.onNorthChange === "function" ? opts.onNorthChange : null;
    classifyWin.__scaleObj = scaleObj;
    classifyWin.__onScaleChange = typeof opts.onScaleChange === "function" ? opts.onScaleChange : (scale => { window.__lastClsScale = scale ? { ...scale } : null; });
    classifyWin.__pointDragEnabled = !!opts.enablePointDrag;
  }

  function installClassifyPointDrag(winObj){
    if (!winObj || !winObj.canvas || winObj.__pointDragInstalled) return;
    const canvas = winObj.canvas;
    let drag = null;
    let lastTextureVertexTap = null;
    let lastLineCurveTap = null;
    let lastTextRotateTap = null;
    function toImagePoint(clientX, clientY){
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const cx = (clientX - rect.left) * dpr;
      const cy = (clientY - rect.top) * dpr;
      return { x: (cx - winObj.state.tx) / winObj.state.scale, y: (cy - winObj.state.ty) / winObj.state.scale };
    }
    function refreshFromCurrentState(points, texts, northObj, scaleObj){
      const cb = winObj.__onPointSymbolsChange;
      const cbTexts = winObj.__onCartoTextsChange;
      const cbNorth = winObj.__onNorthChange;
      const cbScale = winObj.__onScaleChange;
      refreshClassifyWindowView({
        title: classifyWin.el.querySelector("#classifyTitleMain")?.textContent || getCartoTitle(),
        rows: winObj.__pointRows || getCartoLegendRows(),
        classes: classCfg,
        points: points || winObj.__pointSymbols || getCartoPointSymbols(),
        texts: texts || winObj.__cartoTexts || getCartoTexts(),
        north: northObj !== undefined ? northObj : winObj.__northObj,
        scale: scaleObj !== undefined ? scaleObj : winObj.__scaleObj
      }, { enablePointDrag:true, onPointSymbolsChange: cb, onCartoTextsChange: cbTexts, onNorthChange: cbNorth, onScaleChange: cbScale });
    }
    canvas.addEventListener("pointerdown", (e)=>{
      if (!winObj.__pointDragEnabled) return;
      if (winObj.__cartoPolygonDraftActive) return;
      const pts = Array.isArray(winObj.__pointSymbols) ? winObj.__pointSymbols : [];
      const txts = Array.isArray(winObj.__cartoTexts) ? winObj.__cartoTexts : [];
      const ip = toImagePoint(e.clientX, e.clientY);
      const northObj = winObj.__northObj;
      const scaleObj = winObj.__scaleObj;
      // Doigt/stylet : zone de saisie élargie (proportionnée au zoom courant) pour
      // compenser l'imprécision tactile, sans changer le comportement souris.
      const touchTol = (e.pointerType && e.pointerType !== "mouse")
        ? (16 / (winObj.state.scale || 1))
        : 0;
      const selectedTextId=String(edupixSelectedCartoTextId||"");
      const selectedTextIndex=txts.findIndex(txt=>String((txt&&txt.id)||"")===selectedTextId);
      if (selectedTextIndex>=0 && cartoTextRotationHandleHit(txts[selectedTextIndex],ip.x,ip.y,touchTol)){
        drag={pointerId:e.pointerId,kind:"text-rotate",index:selectedTextIndex,startX:ip.x,startY:ip.y,moved:false};
        try{canvas.setPointerCapture(e.pointerId);}catch(err){}
        e.preventDefault();e.stopPropagation();return;
      }
      if (northObj && northSymbolHit(northObj, ip.x, ip.y, touchTol)) {
        clearCartoPointSelection(false);
        clearCartoTextSelection(false);
        drag = { pointerId:e.pointerId, kind:"north", startX:ip.x, startY:ip.y, grabOffsetX:ip.x-Number(northObj.x||0), grabOffsetY:ip.y-Number(northObj.y||0) };
        try{ canvas.setPointerCapture(e.pointerId); }catch(err){}
        e.preventDefault(); e.stopPropagation(); return;
      }
      if (scaleObj && scaleBarHit(scaleObj, ip.x, ip.y, touchTol)) {
        clearCartoPointSelection(false);
        clearCartoTextSelection(false);
        drag = { pointerId:e.pointerId, kind:"scale", startX:ip.x, startY:ip.y, grabOffsetX:ip.x-Number(scaleObj.x||0), grabOffsetY:ip.y-Number(scaleObj.y||0) };
        try{ canvas.setPointerCapture(e.pointerId); }catch(err){}
        e.preventDefault(); e.stopPropagation(); return;
      }
      for (let i = txts.length - 1; i >= 0; i--) {
        if (cartoTextHit(txts[i], ip.x, ip.y, touchTol)) {
          selectCartoTextInstance(txts[i]);
          drag = { pointerId:e.pointerId, kind:"text", index:i, startX:ip.x, startY:ip.y, grabOffsetX:ip.x-Number(txts[i].x||0), grabOffsetY:ip.y-Number(txts[i].y||0) };
          try{ canvas.setPointerCapture(e.pointerId); }catch(err){}
          refreshFromCurrentState(pts,txts,northObj,scaleObj);
          e.preventDefault(); e.stopPropagation(); return;
        }
      }
      if (!pts.length) return;
      const selectedId=String(edupixSelectedCartoPointId||"");
      const selectedIndex=pts.findIndex(p=>String((p&&p.id)||"")===selectedId);
      if (selectedIndex>=0){
        const selected=pts[selectedIndex];
        const shp=String(selected.shape||"circle");
        if (shp==="line"){
          const le=getLineEnds(selected);
          if (cartoHandleHit({x:le.x1,y:le.y1},ip.x,ip.y,touchTol)){ drag={pointerId:e.pointerId,kind:"line-start",index:selectedIndex}; try{canvas.setPointerCapture(e.pointerId);}catch(err){} e.preventDefault();e.stopPropagation();return; }
          if (cartoHandleHit({x:le.x2,y:le.y2},ip.x,ip.y,touchTol)){ drag={pointerId:e.pointerId,kind:"line-end",index:selectedIndex}; try{canvas.setPointerCapture(e.pointerId);}catch(err){} e.preventDefault();e.stopPropagation();return; }
          const lc=getLineControl(selected);
          if (cartoHandleHit(lc,ip.x,ip.y,touchTol)){ drag={pointerId:e.pointerId,kind:"line-curve",index:selectedIndex,startX:ip.x,startY:ip.y,moved:false}; try{canvas.setPointerCapture(e.pointerId);}catch(err){} e.preventDefault();e.stopPropagation();return; }
        } else if (shp === "texture"){
          const vertex=getNearestTexturePolygonVertex(selected,ip.x,ip.y,touchTol);
          if (vertex){drag={pointerId:e.pointerId,kind:"texture-vertex",vertexIndex:vertex.index,index:selectedIndex,startX:ip.x,startY:ip.y,moved:false};try{canvas.setPointerCapture(e.pointerId);}catch(err){}e.preventDefault();e.stopPropagation();return;}
        } else {
          const handle=getCartoResizeHandle(selected);
          if (cartoHandleHit(handle,ip.x,ip.y,touchTol)){ drag={pointerId:e.pointerId,kind:"resize",index:selectedIndex,startX:ip.x,startY:ip.y,moved:false}; try{canvas.setPointerCapture(e.pointerId);}catch(err){} e.preventDefault();e.stopPropagation();return; }
        }
      }
      const hitOrder = [2, 1, 0];
      for (const layerPriority of hitOrder) {
        let hitIndex = -1;
        for (let i = pts.length - 1; i >= 0; i--) {
          if (getCartoSymbolLayerPriority(pts[i]) === layerPriority && pointSymbolHit(pts[i], ip.x, ip.y, touchTol)) {
            hitIndex = i;
            break;
          }
        }
        if (hitIndex >= 0) {
          const hitId = String((pts[hitIndex] && pts[hitIndex].id) || "");
          const wasSelected = hitId && hitId === selectedId;
          const hitPoint = pts[hitIndex];
          const hitShape = String(hitPoint && hitPoint.shape || "");
          const hitCenter = hitShape === "line"
            ? (()=>{ const ends=getLineEnds(hitPoint); return {x:(ends.x1+ends.x2)/2,y:(ends.y1+ends.y2)/2}; })()
            : {x:Number(hitPoint && hitPoint.x || 0),y:Number(hitPoint && hitPoint.y || 0)};
          selectCartoPointInstance(pts[hitIndex]);
          drag = { pointerId: e.pointerId, kind: "point", index: hitIndex, selectedId: hitId, wasSelected, moved:false, startX:ip.x, startY:ip.y, grabOffsetX:ip.x-hitCenter.x, grabOffsetY:ip.y-hitCenter.y };
          try{ canvas.setPointerCapture(e.pointerId); }catch(err){}
          refreshFromCurrentState(pts, txts, northObj);
          setTimeout(()=>{ refreshCartoSelectionFlash(); }, 1050);
          e.preventDefault(); e.stopPropagation(); return;
        }
      }
      if (selectedId || selectedTextId){ clearCartoPointSelection(false); clearCartoTextSelection(false); refreshFromCurrentState(pts, txts, northObj); }
    }, true);
    canvas.addEventListener("pointermove", (e)=>{
      if (!drag || drag.pointerId !== e.pointerId) return;
      const pts = clonePointSymbols(winObj.__pointSymbols || []);
      const txts = cloneCartoTexts(winObj.__cartoTexts || []);
      const ip = toImagePoint(e.clientX, e.clientY);
      if (drag && Number.isFinite(drag.startX) && Number.isFinite(drag.startY) && Math.hypot(ip.x-drag.startX, ip.y-drag.startY) > 3) drag.moved = true;
      let northObj = winObj.__northObj ? { ...winObj.__northObj } : null;
      let scaleObj = winObj.__scaleObj ? { ...winObj.__scaleObj } : null;
      const cb = winObj.__onPointSymbolsChange;
      const cbTexts = winObj.__onCartoTextsChange;
      const cbNorth = winObj.__onNorthChange;
      const cbScale = winObj.__onScaleChange;
      if (drag.kind === "north" && northObj) {
        const target=getPointerDragTarget(ip.x,ip.y,drag.grabOffsetX,drag.grabOffsetY);
        northObj.x = Math.max(12, Math.min(classifyOut.w - 12, Math.round(target.x)));
        northObj.y = Math.max(20, Math.min(classifyOut.h - 16, Math.round(target.y)));
        if (typeof cbNorth === "function") cbNorth({ ...northObj });
      } else if (drag.kind === "scale" && scaleObj) {
        const target=getPointerDragTarget(ip.x,ip.y,drag.grabOffsetX,drag.grabOffsetY);
        const resolved = resolveCartoScale(scaleObj);
        const half = resolved ? resolved.pixelLength / 2 + 10 : 24;
        scaleObj.x = Math.max(half, Math.min(classifyOut.w - half, Math.round(target.x)));
        scaleObj.y = Math.max(30, Math.min(classifyOut.h - 12, Math.round(target.y)));
        if (typeof cbScale === "function") cbScale({ ...scaleObj });
      } else if (drag.kind === "text" && txts[drag.index]) {
        const target=getPointerDragTarget(ip.x,ip.y,drag.grabOffsetX,drag.grabOffsetY);
        txts[drag.index].x = Math.max(8, Math.min(classifyOut.w - 8, Math.round(target.x)));
        txts[drag.index].y = Math.max(8, Math.min(classifyOut.h - 8, Math.round(target.y)));
        if (typeof cbTexts === "function") cbTexts(cloneCartoTexts(txts));
      } else if (drag.kind === "text-rotate" && txts[drag.index]) {
        const txt=txts[drag.index];
        txt.angle=cartoTextAngleFromPointer(txt,ip.x,ip.y);
        if (typeof cbTexts === "function") cbTexts(cloneCartoTexts(txts));
      } else if (pts[drag.index]) {
        const p=pts[drag.index];
        if (drag.selectedId) edupixSelectedCartoPointId = drag.selectedId;
        if (drag.kind === "line-start" || drag.kind === "line-end"){
          const le=getLineEnds(p);
          if (drag.kind === "line-start"){ p.x1=Math.round(ip.x); p.y1=Math.round(ip.y); p.x2=le.x2; p.y2=le.y2; }
          else { p.x1=le.x1; p.y1=le.y1; p.x2=Math.round(ip.x); p.y2=Math.round(ip.y); }
          p.x=(p.x1+p.x2)/2; p.y=(p.y1+p.y2)/2;
        } else if (drag.kind === "line-curve"){
          p.curveX=Math.max(0,Math.min(classifyOut.w-1,Math.round(ip.x)));
          p.curveY=Math.max(0,Math.min(classifyOut.h-1,Math.round(ip.y)));
        } else if (drag.kind === "texture-vertex" && String(p.shape||"")==="texture"){
          const vertices=getTexturePolygonVertices(p);
          if (vertices[drag.vertexIndex]){
            vertices[drag.vertexIndex]={x:ip.x,y:ip.y};
            p.vertices=vertices;
            syncTexturePolygonCenter(p);
          }
        } else if (drag.kind === "resize"){
          const shp=String(p.shape||"circle");
          const dx=Math.abs(ip.x-Number(p.x||0)), dy=Math.abs(ip.y-Number(p.y||0));
          p.size=Math.max(10,Math.min(75,Math.round(Math.max(dx,dy)*2-20)));
        } else if (String(p.shape||"") === "line"){
          moveLineFromPointer(p,ip.x,ip.y,drag.grabOffsetX,drag.grabOffsetY);
        } else if (String(p.shape||"") === "texture"){
          const target=getPointerDragTarget(ip.x,ip.y,drag.grabOffsetX,drag.grabOffsetY);
          const dx=target.x-Number(p.x||0),dy=target.y-Number(p.y||0);
          p.vertices=getTexturePolygonVertices(p).map(vertex=>({x:vertex.x+dx,y:vertex.y+dy}));
          syncTexturePolygonCenter(p);
        } else {
          const target=getPointerDragTarget(ip.x,ip.y,drag.grabOffsetX,drag.grabOffsetY);
          p.x = Math.max(0, Math.min(classifyOut.w - 1, Math.round(target.x)));
          p.y = Math.max(0, Math.min(classifyOut.h - 1, Math.round(target.y)));
        }
        if (typeof cb === "function") cb(clonePointSymbols(pts));
      }
      refreshClassifyWindowView({ title: classifyWin.el.querySelector("#classifyTitleMain")?.textContent || getCartoTitle(), rows: winObj.__pointRows || getCartoLegendRows(), classes: classCfg, points: pts, texts: txts, north: northObj, scale: scaleObj }, { enablePointDrag:true, onPointSymbolsChange: cb, onCartoTextsChange: cbTexts, onNorthChange: cbNorth, onScaleChange: cbScale });
      e.preventDefault(); e.stopPropagation();
    }, true);
    function endDrag(e,cancelled=false){
      if (!drag || drag.pointerId !== e.pointerId) return;
      const ended=drag; drag=null;
      if (!cancelled && ended.kind === "point" && ended.wasSelected && !ended.moved) clearCartoPointSelection(false);
      if (cancelled){
        lastTextureVertexTap=null;
        lastLineCurveTap=null;
        lastTextRotateTap=null;
        refreshCartoSelectionFlash();
        e.preventDefault();e.stopPropagation();
        return;
      }
      if (ended.kind === "text-rotate" && !ended.moved){
        const texts=cloneCartoTexts(winObj.__cartoTexts||[]);
        const txt=texts[ended.index];
        if (txt){
          const key=String(txt.id||ended.index),now=Date.now();
          if (lastTextRotateTap && lastTextRotateTap.key===key && now-lastTextRotateTap.time<=450){
            txt.angle=0;
            lastTextRotateTap=null;
            const cbTexts=winObj.__onCartoTextsChange;
            if (typeof cbTexts==="function") cbTexts(cloneCartoTexts(texts));
            refreshFromCurrentState(winObj.__pointSymbols||[],texts,winObj.__northObj,winObj.__scaleObj);
          } else lastTextRotateTap={key,time:now};
        } else lastTextRotateTap=null;
      } else if (ended.kind !== "text-rotate") lastTextRotateTap=null;
      if (ended.kind === "line-curve" && !ended.moved){
        const points=clonePointSymbols(winObj.__pointSymbols || []);
        const point=points[ended.index];
        if (point && String(point.shape || "") === "line"){
          const key=String(point.id || ended.index);
          const now=Date.now();
          if (lastLineCurveTap && lastLineCurveTap.key === key && now-lastLineCurveTap.time <= 450){
            resetLineCurve(point);
            lastLineCurveTap=null;
            const cb=winObj.__onPointSymbolsChange;
            if (typeof cb === "function") cb(clonePointSymbols(points));
            refreshFromCurrentState(points,winObj.__cartoTexts || [],winObj.__northObj,winObj.__scaleObj);
          } else lastLineCurveTap={key,time:now};
        } else lastLineCurveTap=null;
      } else if (ended.kind !== "line-curve") lastLineCurveTap=null;
      if (!cancelled && ended.kind === "texture-vertex" && !ended.moved){
        const points=clonePointSymbols(winObj.__pointSymbols||[]);
        const point=points[ended.index];
        if (point&&String(point.shape||"")==="texture"){
          const key=String(point.id||ended.index),now=Date.now();
          if (lastTextureVertexTap&&lastTextureVertexTap.key===key&&lastTextureVertexTap.index===ended.vertexIndex&&now-lastTextureVertexTap.time<=450){
            const vertices=getTexturePolygonVertices(point);
            if (vertices.length>3){
              vertices.splice(ended.vertexIndex,1);
              point.vertices=vertices;
              syncTexturePolygonCenter(point);
              const cb=winObj.__onPointSymbolsChange;
              if (typeof cb==="function") cb(clonePointSymbols(points));
              refreshFromCurrentState(points,winObj.__cartoTexts||[],winObj.__northObj,winObj.__scaleObj);
            } else toast("Un polygone doit conserver au moins trois sommets.");
            lastTextureVertexTap=null;
          } else lastTextureVertexTap={key,index:ended.vertexIndex,time:now};
        } else lastTextureVertexTap=null;
      } else if (ended.kind!=="texture-vertex" || cancelled || ended.moved) lastTextureVertexTap=null;
      refreshCartoSelectionFlash();
      e.preventDefault(); e.stopPropagation();
    }
    canvas.addEventListener("pointerup", e=>endDrag(e,false), true);
    canvas.addEventListener("pointercancel", e=>endDrag(e,true), true);
    canvas.addEventListener("edupix-carto-session-reset", ()=>{
      drag = null;
      lastTextureVertexTap = null;
      lastLineCurveTap = null;
      lastTextRotateTap = null;
    }, true);
    winObj.__pointDragInstalled = true;
  }

  function openCartoPointDialog(onAdd){
    const ww = createWindow({ title: "Ajouter un figuré ponctuel", x: 180, y: 100, w: 390, h: 500 });
    const editSessionId = Number(window.__cartoEditingSessionId || 0);
    ww.el.dataset.cartoEditSession = String(editSessionId);
    const host = setWindowHtml(ww, `
      <div style="padding:12px; display:flex; flex-direction:column; gap:11px; font-size:13px; background:#fff; min-height:100%; box-sizing:border-box;">
        <div class="carto-intro" style="padding:10px 12px;">
          <strong>Place un repère sur le croquis</strong>
          Choisis une forme simple, donne-lui un nom, puis déplace-la directement sur la carte.
        </div>
        <div>
          <div style="font-weight:700; margin-bottom:7px;">1. Choisir la forme</div>
          <input id="ptShape" type="hidden" value="circle">
          <div class="carto-shape-grid">
            <button class="carto-shape-btn active" type="button" data-shape="circle"><span class="carto-shape-icon">●</span><span class="carto-shape-label">Point</span></button>
            <button class="carto-shape-btn" type="button" data-shape="square"><span class="carto-shape-icon">■</span><span class="carto-shape-label">Carré</span></button>
            <button class="carto-shape-btn" type="button" data-shape="triangle"><span class="carto-shape-icon">▲</span><span class="carto-shape-label">Triangle</span></button>
            <button class="carto-shape-btn" type="button" data-shape="diamond"><span class="carto-shape-icon">◆</span><span class="carto-shape-label">Losange</span></button>
          </div>
        </div>
        <div>
          <div style="font-weight:700; margin-bottom:6px;">2. Nom dans la légende</div>
          <input id="ptLabel" type="text" data-i18n-default-fr="Lieu important" value="${escapeHtml((typeof tLegacy === 'function') ? tLegacy('Lieu important') : 'Lieu important')}" placeholder="Ex. Ville, port, lieu important…" style="width:100%; box-sizing:border-box;">
        </div>
        <div class="carto-form-grid">
          <div>
            <div style="font-weight:700; margin-bottom:6px;">3. Couleur</div>
            <input id="ptColor" class="carto-color-input" type="color" value="#ff3b30" aria-label="Couleur du figuré">
            <input id="ptSize" type="hidden" value="21">
            <input id="ptSizeNumber" type="hidden" value="21">
          </div>
          <div class="carto-help" style="margin:0; align-self:end;">Après l’ajout, fais glisser le figuré pour le déplacer et sa poignée ronde pour changer sa taille.</div>
        </div>
        <div class="carto-dialog-preview" id="ptPreview" aria-label="Aperçu du figuré"></div>
        <div class="carto-dialog-actions">
          <button id="ptCancel" type="button">Annuler</button>
          <button id="ptAdd" type="button" class="carto-primary">Ajouter au croquis</button>
        </div>
      </div>
    `, { padding:"0", background:"#fff", overflow:"auto" });
    const ptSizeRange = host.querySelector("#ptSize");
    const ptSizeNumber = host.querySelector("#ptSizeNumber");
    const shapeInput = host.querySelector("#ptShape");
    const colorInput = host.querySelector("#ptColor");
    const preview = host.querySelector("#ptPreview");
    const syncPointSize = (val)=>{
      const n = Math.max(10, Math.min(80, Number(val) || 21));
      ptSizeRange.value = String(n);
      ptSizeNumber.value = String(n);
      return n;
    };
    function updatePreview(){
      const shape = shapeInput.value;
      const size = syncPointSize(ptSizeRange.value);
      const color = colorInput.value;
      const chars = { circle:"●", square:"■", triangle:"▲", diamond:"◆" };
      preview.innerHTML = `<span style="font-size:${Math.max(24,size+8)}px;color:${escapeHtml(color)};line-height:1;text-shadow:0 1px 1px rgba(0,0,0,.2);">${chars[shape] || "●"}</span>`;
    }
    host.querySelectorAll("[data-shape]").forEach(btn=>btn.addEventListener("click", ()=>{
      shapeInput.value = btn.getAttribute("data-shape") || "circle";
      host.querySelectorAll("[data-shape]").forEach(b=>b.classList.toggle("active", b===btn));
      syncPointSize(21);
      updatePreview();
    }));
    colorInput.addEventListener("input", updatePreview);
    colorInput.addEventListener("click", (e)=>e.stopPropagation());
    colorInput.addEventListener("pointerdown", (e)=>e.stopPropagation());
    host.querySelector("#ptCancel").addEventListener("click", ()=>{ try{ ww.el.querySelector(".btns .close").click(); }catch(e){ ww.el.remove(); } });
    host.querySelector("#ptAdd").addEventListener("click", ()=>{
      const sym = {
        id: "pt_" + Date.now().toString(36) + Math.random().toString(36).slice(2,6),
        shape: shapeInput.value,
        size: Number(ptSizeRange.value) || 21,
        color: colorInput.value,
        label: host.querySelector("#ptLabel").value.trim(),
        groupId: "",
        angle: 0,
        x: Math.round(classifyOut.w / 2),
        y: Math.round(classifyOut.h / 2)
      };
      sym.groupId = sym.id;
      if (Number(window.__cartoEditingSessionId || 0) === editSessionId && typeof onAdd === "function") onAdd(sym);
      try{ ww.el.querySelector(".btns .close").click(); }catch(e){ ww.el.remove(); }
    });
    updatePreview();
  }

  function openCartoLineDialog(onAdd){
    const ww=createWindow({title:"Ajouter un figuré linéaire",x:190,y:110,w:410,h:440});
    const editSessionId = Number(window.__cartoEditingSessionId || 0);
    ww.el.dataset.cartoEditSession = String(editSessionId);
    const host=setWindowHtml(ww,`
      <div style="padding:12px;display:flex;flex-direction:column;gap:12px;font-size:13px;background:#fff;min-height:100%;box-sizing:border-box;">
        <div class="carto-intro"><strong>Ajoute un figuré linéaire</strong>Choisis une ligne, une flèche ou une double flèche. Déplace ensuite le tracé sur la carte : les poignées rondes règlent ses extrémités et le losange central permet de le courber.</div>
        <div><div style="font-weight:700;margin-bottom:7px;">1. Type de figuré</div><input id="lnKind" type="hidden" value="line"><div class="carto-shape-grid" style="grid-template-columns:repeat(3,minmax(0,1fr));"><button class="carto-shape-btn active" type="button" data-line-kind="line"><span class="carto-shape-icon">━</span><span class="carto-shape-label">Ligne</span></button><button class="carto-shape-btn" type="button" data-line-kind="arrow"><span class="carto-shape-icon">➜</span><span class="carto-shape-label">Flèche</span></button><button class="carto-shape-btn" type="button" data-line-kind="doubleArrow"><span class="carto-shape-icon">↔</span><span class="carto-shape-label">Double flèche</span></button></div></div>
        <div><div style="font-weight:700;margin-bottom:6px;">2. Nom dans la légende</div><input id="lnLabel" type="text" data-i18n-default-fr="Axe important" value="${escapeHtml((typeof tLegacy === 'function') ? tLegacy('Axe important') : 'Axe important')}" style="width:100%;box-sizing:border-box;"></div>
        <div class="carto-form-grid">
          <div><div style="font-weight:700;margin-bottom:6px;">3. Épaisseur</div><input id="lnWidth" type="range" min="1" max="16" step="1" value="4" style="width:100%;"><div id="lnWidthValue" class="muted">4 px</div></div>
          <div class="carto-color-wrap"><div class="carto-form-label">Couleur</div><input id="lnColor" class="carto-color-input" type="color" value="#e53935"></div>
        </div>
        <label style="display:flex;align-items:center;gap:7px;font-weight:700;"><input id="lnDashed" type="checkbox">Pointillé</label>
        <div id="lnPreview" class="carto-dialog-preview"></div>
        <div class="carto-dialog-actions"><button id="lnCancel" type="button">Annuler</button><button id="lnAdd" type="button" class="carto-primary">Ajouter au croquis</button></div>
      </div>`,{padding:"0",background:"#fff",overflow:"auto"});
    const kind=host.querySelector('#lnKind'), width=host.querySelector('#lnWidth'), color=host.querySelector('#lnColor'), dashedInput=host.querySelector('#lnDashed'), preview=host.querySelector('#lnPreview');
    function update(){
      host.querySelector('#lnWidthValue').textContent=width.value+' px';
      const previewWidth = Number(width.value) || 4;
      const isArrow = kind.value === 'arrow' || kind.value === 'doubleArrow';
      const isDoubleArrow = kind.value === 'doubleArrow';
      const arrowLength = Math.max(13, Math.min(34, 11 + previewWidth * 1.45));
      const arrowHalfWidth = Math.max(7, Math.min(20, 5.5 + previewWidth * 0.72));
      const xStart = 18, xTip = 160;
      const bodyStart = xStart + (isDoubleArrow ? arrowLength : 0);
      const shaftLen = (isArrow ? xTip - arrowLength : xTip) - bodyStart;
      const dashed = !!dashedInput.checked;
      const outlineW = Math.max(1.5, previewWidth * 0.3);
      const halfOuter = previewWidth/2 + outlineW;
      const halfInner = previewWidth/2;
      // Segments du corps : rectangles horizontaux, comme dans l'aperçu de la
      // liste et sur la carte — jamais de capsule arrondie ni de tiret non
      // encapsulé, et la pointe garde son propre contour, sans chevauchement.
      let segs = shaftLen > 0 ? [[0, shaftLen]] : [];
      if (dashed && shaftLen > 0){
        segs = getLegendDashSegments(shaftLen, previewWidth);
      }
      const rectsOuter = segs.map(([a,b]) => {
        const ax = a - outlineW, bx = b + outlineW;
        return `<rect x="${(bodyStart+ax).toFixed(1)}" y="${(28-halfOuter).toFixed(1)}" width="${Math.max(0,bx-ax).toFixed(1)}" height="${(halfOuter*2).toFixed(1)}" fill="#111"/>`;
      }).join("");
      const rectsInner = segs.map(([a,b]) =>
        `<rect x="${(bodyStart+a).toFixed(1)}" y="${(28-halfInner).toFixed(1)}" width="${(b-a).toFixed(1)}" height="${(halfInner*2).toFixed(1)}" fill="${escapeHtml(color.value)}"/>`
      ).join("");
      const headInset = Math.max(1.4, outlineW * 0.9);
      const endHead = isArrow ? `<path d="M ${xTip} 28 L ${xTip-arrowLength} ${28-arrowHalfWidth-outlineW} L ${xTip-arrowLength} ${28+arrowHalfWidth+outlineW} Z" fill="#111"/><rect x="${xTip-arrowLength-outlineW}" y="${28-halfInner}" width="${outlineW*3}" height="${halfInner*2}" fill="${escapeHtml(color.value)}"/><path d="M ${xTip-headInset} 28 L ${xTip-arrowLength+headInset} ${28-arrowHalfWidth+headInset} L ${xTip-arrowLength+headInset} ${28+arrowHalfWidth-headInset} Z" fill="${escapeHtml(color.value)}"/>` : '';
      const startHead = isDoubleArrow ? `<path d="M ${xStart} 28 L ${xStart+arrowLength} ${28-arrowHalfWidth-outlineW} L ${xStart+arrowLength} ${28+arrowHalfWidth+outlineW} Z" fill="#111"/><rect x="${xStart+arrowLength-outlineW*2}" y="${28-halfInner}" width="${outlineW*3}" height="${halfInner*2}" fill="${escapeHtml(color.value)}"/><path d="M ${xStart+headInset} 28 L ${xStart+arrowLength-headInset} ${28-arrowHalfWidth+headInset} L ${xStart+arrowLength-headInset} ${28+arrowHalfWidth-headInset} Z" fill="${escapeHtml(color.value)}"/>` : '';
      preview.innerHTML=`<svg width="180" height="56" viewBox="0 0 180 56">${rectsOuter}${rectsInner}${startHead}${endHead}</svg>`;
    }
    host.querySelectorAll('[data-line-kind]').forEach(btn=>btn.addEventListener('click',()=>{
      kind.value=btn.getAttribute('data-line-kind')||'line';
      host.querySelectorAll('[data-line-kind]').forEach(b=>b.classList.toggle('active',b===btn));
      { const v = kind.value==='line'?'Axe important':'Flux important'; host.querySelector('#lnLabel').value=(typeof tLegacy === 'function')?tLegacy(v):v; } update();
    }));
    [width,color,dashedInput].forEach(el=>el.addEventListener('input',update));
    host.querySelector('#lnCancel').addEventListener('click',()=>{try{ww.el.querySelector('.btns .close').click();}catch(e){ww.el.remove();}});
    host.querySelector('#lnAdd').addEventListener('click',()=>{
      const cx=Math.round(classifyOut.w/2), cy=Math.round(classifyOut.h/2), half=Math.max(45,Math.round(classifyOut.w*.12));
      const linearType=['line','arrow','doubleArrow'].includes(kind.value)?kind.value:'line';
      const sym={id:'ln_'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),shape:'line',linearType,label:host.querySelector('#lnLabel').value.trim(),color:color.value,lineWidth:Number(width.value)||4,lineStyle:dashedInput.checked?'dashed':'solid',x1:cx-half,y1:cy,x2:cx+half,y2:cy,x:cx,y:cy,groupId:''}; sym.groupId=sym.id;
      if(Number(window.__cartoEditingSessionId || 0)===editSessionId && typeof onAdd==='function')onAdd(sym); try{ww.el.querySelector('.btns .close').click();}catch(e){ww.el.remove();}
    }); update();
  }

  function openCartoTextureDialog(onAdd){
    const ww = createWindow({ title: "Figuré de surface", x: 190, y: 110, w: 390, h: 390 });
    const editSessionId = Number(window.__cartoEditingSessionId || 0);
    ww.el.dataset.cartoEditSession = String(editSessionId);
    const host = setWindowHtml(ww, `
      <div style="padding:10px; display:flex; flex-direction:column; gap:10px; font-size:13px; background:#fff; min-height:100%; box-sizing:border-box;">
        <div>
          <div style="font-weight:700; margin-bottom:6px;">Nom</div>
          <input id="txLabel" type="text" data-i18n-default-fr="Zone texturée" value="${escapeHtml((typeof tLegacy === 'function') ? tLegacy('Zone texturée') : 'Zone texturée')}" style="width:100%; box-sizing:border-box;">
        </div>
        <div class="carto-texture-grid">
          <div>
            <div style="font-weight:700; margin-bottom:6px;">Couleur</div>
            <input id="txColor" class="carto-color-input" type="color" value="#cc0000" aria-label="Couleur du remplissage">
          </div>
          <div>
            <label class="carto-pattern-toggle" style="margin-bottom:6px;"><input id="txPatternEnabled" type="checkbox"><span>Motif</span></label>
            <div style="display:flex;align-items:center;gap:6px;">
              <span id="txPatternPreview" class="carto-pattern-preview" aria-hidden="true"></span>
              <select id="txPatternKind" class="carto-pattern-kind" style="flex:1;">
              <option value="hatch" selected>Diagonal</option>
              <option value="cross">Croisé</option>
              <option value="dots">Points</option>
              </select>
            </div>
          </div>
        </div>
        <div>
          <div style="font-weight:700; margin-bottom:6px;">Transparence</div>
          <input id="txOpacity" type="range" min="0.1" max="1" step="0.05" value="0.85" style="width:100%;">
        </div>
        <div>
          <label style="display:flex; align-items:center; gap:8px; font-weight:700;">
            <input id="txStroke" type="checkbox" checked>
            Contour visible
          </label>
          <div style="font-size:12px; color:#555; margin-top:4px;">Après avoir choisi le style, dessine la zone directement sur le croquis et referme-la sur son premier sommet.</div>
        </div>
        <div style="display:flex; justify-content:flex-end; gap:8px; margin-top:4px;">
          <button id="txCancel" type="button">Annuler</button>
          <button id="txAdd" type="button">Dessiner</button>
        </div>
      </div>
    `, { padding:"0", background:"#fff", overflow:"auto" });
    const txColor=host.querySelector('#txColor');
    const txPatternEnabled=host.querySelector('#txPatternEnabled');
    const txPatternKind=host.querySelector('#txPatternKind');
    const txPatternPreview=host.querySelector('#txPatternPreview');
    const refreshTexturePatternControl=()=>{
      txPatternKind.disabled=!txPatternEnabled.checked;
      const previewSym={color:txColor.value,fillMode:txPatternEnabled.checked?'hatch':'solid',pattern:txPatternKind.value,opacity:1};
      txPatternPreview.innerHTML=makeTextureSwatchSvg(previewSym,44,28);
    };
    txColor.addEventListener('input',refreshTexturePatternControl);
    txColor.addEventListener('change',refreshTexturePatternControl);
    txPatternEnabled.addEventListener('change',refreshTexturePatternControl);
    txPatternKind.addEventListener('change',refreshTexturePatternControl);
    refreshTexturePatternControl();
    host.querySelector('#txCancel').addEventListener('click', ()=>{ try{ ww.el.querySelector('.btns .close').click(); }catch(e){ ww.el.remove(); } });
    host.querySelector('#txAdd').addEventListener('click', ()=>{
      const sym = {
        id: 'tx_' + Date.now().toString(36) + Math.random().toString(36).slice(2,6),
        groupId: '',
        shape: 'texture',
        label: host.querySelector('#txLabel').value.trim(),
        color: txColor.value,
        fillMode: 'hatch',
        pattern: txPatternKind.value,
        opacity: Math.max(0.1, Math.min(1, Number(host.querySelector('#txOpacity').value) || 0.85)),
        withStroke: !!host.querySelector('#txStroke').checked,
        vertices:[]
      };
      setTextureDisplayPattern(sym,txPatternEnabled.checked ? txPatternKind.value : 'solid');
      sym.groupId = sym.id;
      if (Number(window.__cartoEditingSessionId || 0) === editSessionId && typeof onAdd === 'function') onAdd(sym);
      try{ ww.el.querySelector('.btns .close').click(); }catch(e){ ww.el.remove(); }
    });
  }
