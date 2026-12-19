  function getActiveRgbRenderConfig(){
    if (!activeRgbRenderConfig) return null;
    return { ...activeRgbRenderConfig };
  }

  function stretchLabel(mode){
    return ({
      minmax:"Min/Max",
      p2p98:"Optimisé",
      meanstd2:"Moyenne ± 2σ",
      meanstd3:"Moyenne ± 3σ"
    })[mode] || mode || "Min/Max";
  }

  async function parseGeoTIFFFile(file){
    if (!file) throw new Error("Aucun fichier sélectionné.");
    if (typeof GeoTIFF === "undefined") throw new Error("GeoTIFF undefined (lib non chargée).");

    const ab = await file.arrayBuffer();
    const localTiff = await GeoTIFF.fromArrayBuffer(ab);
    const localImageCount = await localTiff.getImageCount();
    const localMainImage = await localTiff.getImage(0);
    const localWidth = localMainImage.getWidth();
    const localHeight = localMainImage.getHeight();
    const spp = localMainImage.getSamplesPerPixel();

    let localBandMode = "samples";
    let localBandCount = 1;
    if (spp && spp > 1){
      localBandMode = "samples";
      localBandCount = spp;
    } else if (localImageCount && localImageCount > 1){
      localBandMode = "pages";
      localBandCount = localImageCount;
    }

    async function readBandLocal(bandIndex){
      if (localBandMode === "samples"){
        const rasters = await localMainImage.readRasters({ samples:[bandIndex], interleave:false });
        return rasters[0];
      }
      const img = await localTiff.getImage(bandIndex);
      const rasters = await img.readRasters({ interleave:false });
      return rasters[0];
    }

    return {
      file,
      tiff: localTiff,
      mainImage: localMainImage,
      width: localWidth,
      height: localHeight,
      imageCount: localImageCount,
      bandMode: localBandMode,
      bandCount: localBandCount,
      samplesPerPixel: spp || 1,
      defaultBands: (function(){
        if (localBandCount >= 4) return { r:3, g:2, b:1 };
        if (localBandCount >= 3) return { r:0, g:1, b:2 };
        if (localBandCount === 2) return { r:0, g:1, b:1 };
        return { r:0, g:0, b:0 };
      })(),
      async makePreviewCanvas(renderConfig){
        const requested = renderConfig &&
          [renderConfig.r, renderConfig.g, renderConfig.b].every(index => Number.isInteger(index) && index >= 0 && index < localBandCount)
            ? { r:renderConfig.r, g:renderConfig.g, b:renderConfig.b }
            : null;
        const bands = requested || this.defaultBands;
        const stretchMode = (renderConfig && renderConfig.stretchMode) || "minmax";
        const bandData = new Map();
        const uniqueBands = [...new Set([bands.r, bands.g, bands.b])];
        await Promise.all(uniqueBands.map(async index => {
          bandData.set(index, await readBandLocal(index));
        }));
        const R = bandData.get(bands.r);
        const G = bandData.get(bands.g);
        const B = bandData.get(bands.b);
        if (R.length !== localWidth * localHeight || G.length !== localWidth * localHeight || B.length !== localWidth * localHeight){
          throw new Error("Bandes de tailles différentes. Standardise la résolution (QGIS) pour l’instant.");
        }
        const sR = computeStretch(R, stretchMode);
        const sG = computeStretch(G, stretchMode);
        const sB = computeStretch(B, stretchMode);
        const c = document.createElement("canvas");
        c.width = localWidth;
        c.height = localHeight;
        const ctx = c.getContext("2d");
        const img = ctx.createImageData(localWidth, localHeight);
        const out = img.data;
        for (let i = 0, p = 0; i < R.length; i++, p += 4){
          out[p]     = scaleToByte(R[i], sR.mn, sR.mx);
          out[p + 1] = scaleToByte(G[i], sG.mn, sG.mx);
          out[p + 2] = scaleToByte(B[i], sB.mn, sB.mx);
          out[p + 3] = 255;
        }
        ctx.putImageData(img, 0, 0);
        this.previewConfig = { ...bands, stretchMode, usedActiveConfig:!!requested };
        return c;
      }
    };
  }

  let compareWindow = null;

  function openCompareImagesWindow(){
    if (compareWindow && compareWindow.isConnected){
      if (compareWindow.__dockItem){
        try{ compareWindow.__dockItem.click(); }catch(e){}
      }
      bringToFront(compareWindow);
      return;
    }

    // La composition est figée à l'ouverture afin que les deux images soient
    // rendues avec exactement les mêmes réglages, même si le panneau principal
    // est modifié pendant la comparaison.
    const compareRenderConfig = getActiveRgbRenderConfig();
    const dockH = (typeof dock !== "undefined" && dock) ? dock.offsetHeight : 0;
    const win = createWindow({
      title: "Comparer deux images satellite",
      x: Math.max(16, Math.floor((workspace.clientWidth - 980) / 2)),
      y: Math.max(16, Math.floor(((workspace.clientHeight - dockH) - 620) / 2)),
      w: 980,
      h: 620,
      onClose: () => {
        if (compareWindow === win.el) compareWindow = null;
      }
    });
    compareWindow = win.el;

    setWindowHtml(win, `
      <div style="display:flex; flex-direction:column; height:100%; min-height:0; background:#f8fafc;">
        <div style="padding:10px 12px; border-bottom:1px solid #d9dee5; background:#fff; display:flex; gap:10px; align-items:center; justify-content:space-between; flex-wrap:wrap;">
          <div style="font-weight:800; font-size:14px;">Comparer deux images satellite</div>
        </div>
        <div id="cmpStatus" style="padding:8px 12px; font-size:12px; color:#555; border-bottom:1px solid #e6e9ee; background:#fff;">Chargez deux images pour lancer la comparaison.</div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px; padding:12px; min-height:0; flex:1;">
          <section style="display:flex; flex-direction:column; min-height:0; border:1px solid #cfd6df; border-radius:12px; overflow:hidden; background:#fff;">
            <div style="padding:10px; border-bottom:1px solid #e6e9ee; display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
              <div>
                <div style="font-weight:700;">Image 1</div>
                <div id="cmpMeta1" style="font-size:12px; color:#666;">Aucune image chargée.</div>
              </div>
              <div style="display:flex; gap:8px; align-items:center;">
                <button type="button" id="cmpOpen1">Ouvrir l'image 1</button>
                <input type="file" id="cmpFile1" accept=".tif,.tiff" style="display:none;">
              </div>
            </div>
            <div id="cmpPane1" style="position:relative; min-height:220px; flex:1; background:#0b1220; overflow:hidden; touch-action:none;">
              <canvas id="cmpCanvas1" style="width:100%; height:100%; display:block; background:#000;"></canvas>
              <div id="cmpEmpty1" style="position:absolute; inset:0; display:flex; align-items:center; justify-content:center; color:rgba(255,255,255,.78); font-size:13px; text-align:center; padding:20px;">Image 1 non chargée</div>
            </div>
          </section>
          <section style="display:flex; flex-direction:column; min-height:0; border:1px solid #cfd6df; border-radius:12px; overflow:hidden; background:#fff;">
            <div style="padding:10px; border-bottom:1px solid #e6e9ee; display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
              <div>
                <div style="font-weight:700;">Image 2</div>
                <div id="cmpMeta2" style="font-size:12px; color:#666;">Aucune image chargée.</div>
              </div>
              <div style="display:flex; gap:8px; align-items:center;">
                <button type="button" id="cmpOpen2">Ouvrir l'image 2</button>
                <input type="file" id="cmpFile2" accept=".tif,.tiff" style="display:none;">
              </div>
            </div>
            <div id="cmpPane2" style="position:relative; min-height:220px; flex:1; background:#0b1220; overflow:hidden; touch-action:none;">
              <canvas id="cmpCanvas2" style="width:100%; height:100%; display:block; background:#000;"></canvas>
              <div id="cmpEmpty2" style="position:absolute; inset:0; display:flex; align-items:center; justify-content:center; color:rgba(255,255,255,.78); font-size:13px; text-align:center; padding:20px;">Image 2 non chargée</div>
            </div>
          </section>
        </div>
        <div style="padding:10px 12px; border-top:1px solid #d9dee5; background:#fff; display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
          <button type="button" id="cmpGeo">Localiser</button>
          <button type="button" id="cmpSpectral">Signature spectrale</button>
          <button type="button" id="cmpZoomIn">Zoom +</button>
          <button type="button" id="cmpZoomOut">Zoom −</button>
        </div>
      </div>
    `, { padding:"0", background:"#f8fafc", overflow:"hidden" });

    const host = getContentHost(win.el);
    if (!host) return;
    const statusEl = host.querySelector("#cmpStatus");
    const meta1 = host.querySelector("#cmpMeta1");
    const meta2 = host.querySelector("#cmpMeta2");
    const empty1 = host.querySelector("#cmpEmpty1");
    const empty2 = host.querySelector("#cmpEmpty2");
    const pane1 = host.querySelector("#cmpPane1");
    const pane2 = host.querySelector("#cmpPane2");
    const canvas1 = host.querySelector("#cmpCanvas1");
    const canvas2 = host.querySelector("#cmpCanvas2");
    const file1 = host.querySelector("#cmpFile1");
    const file2 = host.querySelector("#cmpFile2");
    const btn1 = host.querySelector("#cmpOpen1");
    const btn2 = host.querySelector("#cmpOpen2");
    const btnGeo = host.querySelector("#cmpGeo");
    const btnSpectral = host.querySelector("#cmpSpectral");
    const btnZoomIn = host.querySelector("#cmpZoomIn");
    const btnZoomOut = host.querySelector("#cmpZoomOut");

    const ctx1 = canvas1.getContext("2d");
    const ctx2 = canvas2.getContext("2d");
    const cmp = {
      left: null,
      right: null,
      scale: 1,
      tx: 0,
      ty: 0,
      pointers: new Map(),
      pointerStates: new Map(),
      isPanning: false,
      panStart: null,
      pinch0: null,
      leftLabel: "",
      rightLabel: "",
      spectralMode: false,
      spectralWin: null,
      spectralSamples: { 1:null, 2:null }
    };

    const setStatus = (msg, isError=false) => {
      if (!statusEl) return;
      statusEl.textContent = msg || "";
      statusEl.style.color = isError ? "#b42318" : "#555";
    };

    function updateToolButtons(){
      if (btnSpectral){
        btnSpectral.style.background = cmp.spectralMode ? "#111" : "#fff";
        btnSpectral.style.color = cmp.spectralMode ? "#fff" : "#111";
      }
    }

    function updateMeta(slot, data){
      const meta = slot === 1 ? meta1 : meta2;
      const empty = slot === 1 ? empty1 : empty2;
      if (!meta || !empty) return;
      if (!data){
        meta.textContent = "Aucune image chargée.";
        empty.style.display = "flex";
        return;
      }
      const prefix = (slot === 1 ? cmp.leftLabel : cmp.rightLabel) || "";
      const cfg = data.previewConfig;
      const composition = cfg
        ? ` — R:B${cfg.r + 1} V:B${cfg.g + 1} B:B${cfg.b + 1} — ${stretchLabel(cfg.stretchMode)}${compareRenderConfig && !cfg.usedActiveConfig ? " (repli compatible)" : ""}`
        : "";
      meta.textContent = `${prefix ? prefix + ' — ' : ''}${data.file.name} — ${data.width} × ${data.height} — ${data.bandCount} bande(s) — ${prettySize(data.file.size)}${composition}`;
      empty.style.display = "none";
    }

    function resizeCanvasToPane(canvas, pane){
      const rect = pane.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const W = Math.max(1, Math.floor(rect.width * dpr));
      const H = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== W || canvas.height !== H){
        canvas.width = W;
        canvas.height = H;
      }
    }

    function drawOne(ctx, canvas, data){
      ctx.setTransform(1,0,0,1,0,0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (!data || !data.previewCanvas) return;
      ctx.imageSmoothingEnabled = false;
      ctx.setTransform(cmp.scale, 0, 0, cmp.scale, cmp.tx, cmp.ty);
      ctx.drawImage(data.previewCanvas, 0, 0);
      ctx.setTransform(1,0,0,1,0,0);
    }

    function redraw(){
      resizeCanvasToPane(canvas1, pane1);
      resizeCanvasToPane(canvas2, pane2);
      drawOne(ctx1, canvas1, cmp.left);
      drawOne(ctx2, canvas2, cmp.right);
    }

    function referenceData(){
      return cmp.left || cmp.right || null;
    }

    function fitCompare(){
      const ref = referenceData();
      if (!ref || !ref.previewCanvas) return;
      resizeCanvasToPane(canvas1, pane1);
      const vw = canvas1.width;
      const vh = canvas1.height;
      const s = Math.min(vw / ref.previewCanvas.width, vh / ref.previewCanvas.height);
      cmp.scale = s;
      cmp.tx = (vw - ref.previewCanvas.width * s) / 2;
      cmp.ty = (vh - ref.previewCanvas.height * s) / 2;
      redraw();
    }

    function zoomAt(factor, cx, cy){
      const newScale = Math.max(0.05, Math.min(40, cmp.scale * factor));
      const k = newScale / cmp.scale;
      cmp.tx = cx - (cx - cmp.tx) * k;
      cmp.ty = cy - (cy - cmp.ty) * k;
      cmp.scale = newScale;
      redraw();
    }

    function syncMessage(){
      if (cmp.left && cmp.right){
        if (cmp.left.width === cmp.right.width && cmp.left.height === cmp.right.height){
          setStatus("✅ Les deux images sont chargées. Comparaison synchronisée active.");
        } else {
          setStatus("✅ Les deux images sont chargées. Zoom et déplacement synchronisés, mais dimensions différentes.");
        }
      } else if (cmp.left || cmp.right){
        setStatus("✅ Une image est chargée. Ajoutez la seconde pour comparer.");
      } else {
        setStatus("Chargez deux images pour lancer la comparaison.");
      }
    }

    function safeLabel(slot, data){
      const prefix = (slot === 1 ? cmp.leftLabel : cmp.rightLabel) || "";
      return prefix || (data && data.file ? data.file.name : `Image ${slot}`);
    }

    function getEPSGFor(data){
      const geoKeys = data?.mainImage?.getGeoKeys ? data.mainImage.getGeoKeys() : null;
      if (!geoKeys) return null;
      return geoKeys.ProjectedCSTypeGeoKey || geoKeys.GeographicTypeGeoKey || null;
    }

    function getGeoEntry(slot, data){
      if (!data || !data.mainImage?.getBoundingBox) return null;
      const bbox = data.mainImage.getBoundingBox();
      if (!bbox) return null;
      const epsg = getEPSGFor(data);
      const corners = (typeof bboxToLatLonCorners === "function") ? bboxToLatLonCorners(bbox, epsg) : null;
      return {
        slot,
        data,
        label: safeLabel(slot, data),
        epsg,
        bbox,
        corners
      };
    }

    function renderOfflineCompareMap(canvas, entries){
      const ctx = canvas.getContext("2d");
      const state = { scale:1, tx:0, ty:0, panning:false, start:null };
      const maxScale = 80;
      const pointers = new Map();
      let pinchStart = null;

      function resize(){
        const rect = canvas.parentElement.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        canvas.width = Math.max(1, Math.floor(rect.width * dpr));
        canvas.height = Math.max(1, Math.floor(rect.height * dpr));
        fit();
      }

      function lonLatToXY(lon, lat){
        return {
          x: (lon + 180) / 360 * canvas.width,
          y: (90 - lat) / 180 * canvas.height
        };
      }

      function drawBase(){
        drawEmbeddedWorldMapBase(ctx, canvas);
      }

      function drawEntries(){
        const colors = ["#d92d20", "#175cd3"];
        entries.forEach((entry, idx)=>{
          if (!entry?.corners) return;
          const pts = entry.corners.map(c => lonLatToXY(c.lon, c.lat));
          ctx.strokeStyle = colors[idx % colors.length];
          ctx.lineWidth = 2 / Math.max(1, state.scale);
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          for (let i=1;i<pts.length;i++) ctx.lineTo(pts[i].x, pts[i].y);
          ctx.closePath();
          ctx.stroke();
          ctx.fillStyle = colors[idx % colors.length];
          ctx.font = `${Math.max(11, Math.floor(canvas.width/75)) / Math.max(1, state.scale)}px system-ui`;
          ctx.fillText(entry.label, pts[0].x + 6/state.scale, pts[0].y - 6/state.scale);
        });
      }

      function draw(){
        ctx.setTransform(1,0,0,1,0,0);
        ctx.clearRect(0,0,canvas.width,canvas.height);
        ctx.setTransform(state.scale,0,0,state.scale,state.tx,state.ty);
        drawBase();
        drawEntries();
        ctx.setTransform(1,0,0,1,0,0);
      }

      function fit(){
        const pts = [];
        entries.forEach(entry=>{
          if (entry?.corners) entry.corners.forEach(c => pts.push(lonLatToXY(c.lon, c.lat)));
        });
        if (!pts.length){
          state.scale = 1; state.tx = 0; state.ty = 0; draw(); return;
        }
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        pts.forEach(p=>{ minX = Math.min(minX, p.x); minY = Math.min(minY, p.y); maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y); });
        const pad = 44 * (window.devicePixelRatio || 1);
        const w = Math.max(1, maxX - minX);
        const h = Math.max(1, maxY - minY);
        const s = Math.min((canvas.width - 2*pad) / w, (canvas.height - 2*pad) / h, 40);
        state.scale = Number.isFinite(s) && s > 0 ? s : 1;
        state.tx = (canvas.width - (minX + maxX) * state.scale) / 2;
        state.ty = (canvas.height - (minY + maxY) * state.scale) / 2;
        draw();
      }

      function world(){
        state.scale = 1;
        state.tx = 0;
        state.ty = 0;
        draw();
      }

      canvas.style.touchAction = "none";
      function pointerPoint(e){
        const rect = canvas.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        return {
          x:(e.clientX - rect.left) * dpr,
          y:(e.clientY - rect.top) * dpr
        };
      }

      function midpoint(a, b){
        return { x:(a.x + b.x) / 2, y:(a.y + b.y) / 2 };
      }

      canvas.addEventListener("pointerdown", (e)=>{
        if (e.pointerType === "mouse" && e.button !== 0) return;
        if (!pointers.has(e.pointerId) && pointers.size >= 2) return;
        try{ canvas.setPointerCapture(e.pointerId); }catch(err){}
        const p = pointerPoint(e);
        pointers.set(e.pointerId, p);
        if (pointers.size === 1){
          state.panning = true;
          state.start = { x:p.x, y:p.y, tx:state.tx, ty:state.ty };
          pinchStart = null;
        } else if (pointers.size === 2){
          const pts = [...pointers.values()];
          const mid = midpoint(pts[0], pts[1]);
          pinchStart = {
            distance:Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y),
            scale:state.scale,
            tx:state.tx,
            ty:state.ty,
            midpoint:mid
          };
          state.panning = false;
          state.start = null;
        }
        e.preventDefault();
      }, { passive:false });
      canvas.addEventListener("pointermove", (e)=>{
        if (!pointers.has(e.pointerId)) return;
        pointers.set(e.pointerId, pointerPoint(e));
        if (pointers.size === 1 && state.panning && state.start){
          const p = [...pointers.values()][0];
          state.tx = state.start.tx + (p.x - state.start.x);
          state.ty = state.start.ty + (p.y - state.start.y);
          draw();
        } else if (pointers.size === 2 && pinchStart){
          const pts = [...pointers.values()];
          const mid = midpoint(pts[0], pts[1]);
          const distance = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
          const newScale = Math.max(0.5, Math.min(maxScale,
            pinchStart.scale * distance / (pinchStart.distance || 1)
          ));
          const worldX = (pinchStart.midpoint.x - pinchStart.tx) / pinchStart.scale;
          const worldY = (pinchStart.midpoint.y - pinchStart.ty) / pinchStart.scale;
          state.scale = newScale;
          state.tx = mid.x - worldX * newScale;
          state.ty = mid.y - worldY * newScale;
          draw();
        }
        e.preventDefault();
      }, { passive:false });
      const stop = (e)=>{
        pointers.delete(e.pointerId);
        if (pointers.size === 1){
          const p = [...pointers.values()][0];
          state.panning = true;
          state.start = { x:p.x, y:p.y, tx:state.tx, ty:state.ty };
        } else {
          state.panning = false;
          state.start = null;
        }
        pinchStart = null;
        e.preventDefault();
      };
      canvas.addEventListener("pointerup", stop, { passive:false });
      canvas.addEventListener("pointercancel", stop, { passive:false });
      canvas.addEventListener("lostpointercapture", stop, { passive:false });
      canvas.addEventListener("wheel", (e)=>{
        e.preventDefault();
        const rect = canvas.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        const cx = (e.clientX - rect.left) * dpr;
        const cy = (e.clientY - rect.top) * dpr;
        const factor = e.deltaY < 0 ? 1.15 : (1/1.15);
        const newScale = Math.max(0.5, Math.min(maxScale, state.scale * factor));
        const k = newScale / state.scale;
        state.tx = cx - (cx - state.tx) * k;
        state.ty = cy - (cy - state.ty) * k;
        state.scale = newScale;
        draw();
      }, { passive:false });

      resize();
      const toolbar = installOfflineMapControls(canvas, { world, fit });
      window.addEventListener("resize", resize);
      return {
        resize, fit, world,
        destroy(){
          try{ window.removeEventListener("resize", resize); }catch(e){}
          try{ if (toolbar && toolbar.isConnected) toolbar.remove(); }catch(e){}
        }
      };
    }

    async function openCompareGeolocation(){
      const entries = [getGeoEntry(1, cmp.left), getGeoEntry(2, cmp.right)].filter(Boolean);
      if (!entries.length){
        setStatus("Chargez au moins une image avant la localisation.", true);
        return;
      }

      const geoWin = createWindow({
        title: "Localisation des images comparées",
        x: 90,
        y: 70,
        w: 780,
        h: 540
      });
      const content = geoWin.el.querySelector(".content");
      setWindowHtml(geoWin, `
        <div style="display:grid; grid-template-columns: clamp(210px, 34vw, 290px) 1fr; height:100%;">
          <div style="padding:10px; border-right:1px solid #111; overflow:auto; font-size:12px; background:#fff;">
            <b>Infos géographiques</b>
            <div id="cmpGeoText" style="margin-top:8px;"></div>
            <div id="cmpGeoMsg" style="margin-top:10px; padding:10px; border:1px solid #111; border-radius:10px; background:#fff;">Test connexion…</div>
          </div>
          <div style="position:relative; height:100%;">
            <div id="cmpMapHost" style="position:absolute; inset:0;"></div>
          </div>
        </div>
      `);

      const textHost = content.querySelector("#cmpGeoText");
      const msgHost = content.querySelector("#cmpGeoMsg");
      const mapHost = content.querySelector("#cmpMapHost");
      const fmt = (n) => Number.isFinite(n) ? (Math.round(n * 1000) / 1000).toString() : "?";
      textHost.innerHTML = entries.map((entry, idx)=>{
        const color = idx === 0 ? "#d92d20" : "#175cd3";
        const bboxTxt = entry.bbox ? `[${entry.bbox.map(fmt).join(", ")}]` : "indisponible";
        return `
          <div style="border:1px solid #e5e7eb; border-radius:10px; padding:10px; margin-bottom:10px; background:#fafafa;">
            <div style="font-weight:700; display:flex; align-items:center; gap:8px;">
              <span style="width:12px; height:12px; border-radius:999px; background:${color}; display:inline-block;"></span>
              ${escapeHtml(entry.label)}
            </div>
            <div style="margin-top:6px; color:#444; line-height:1.35;">EPSG : ${escapeHtml(entry.epsg ?? "inconnu")}<br>BBox : ${escapeHtml(bboxTxt)}<br>${entry.corners ? "Coins calculés : oui" : "Coins calculés : non"}</div>
          </div>
        `;
      }).join("");

      const online = await (typeof hasInternet === "function" ? hasInternet() : Promise.resolve(false));
      const entriesWithCorners = entries.filter(e => e.corners);

      if (online && entriesWithCorners.length && typeof loadLeaflet === "function"){
        try{
          await loadLeaflet();
          if (!window.L) throw new Error("Leaflet non chargé.");
          msgHost.textContent = "Connexion Internet : OK ✅ (carte interactive)";
          mapHost.innerHTML = `<div id="cmpLeafletMap" style="position:absolute; inset:0;"></div>`;
          const mapDiv = mapHost.querySelector("#cmpLeafletMap");
          const map = L.map(mapDiv, { worldCopyJump:true });
          L.tileLayer(
            "https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png@@EDUPIXSAT_CARTO_QUERY@@",
            {
              maxZoom: 20,
              subdomains: "abcd",
              attribution: "© OpenStreetMap © CARTO"
            }
          ).addTo(map);
          const colors = ["#d92d20", "#175cd3"];
          const bounds = [];
          entriesWithCorners.forEach((entry, idx)=>{
            const latlngs = entry.corners.map(c => [c.lat, c.lon]);
            const poly = L.polygon(latlngs, { weight:2, color:colors[idx % colors.length], fill:false }).addTo(map);
            bounds.push(poly.getBounds());
          });
          if (bounds.length === 1) map.fitBounds(bounds[0], { padding:[20,20] });
          else {
            const group = L.featureGroup(bounds.map(b => L.rectangle(b, { opacity:0, fillOpacity:0 })));
            group.addTo(map);
            map.fitBounds(group.getBounds(), { padding:[20,20] });
          }
          geoWin.el.__compareGeoCleanup = ()=>{ try{ map.remove(); }catch(e){}; };
        } catch(err){
          debugWarn(err);
          msgHost.textContent = "Carte interactive indisponible → mode hors ligne pour cette session.";
          mapHost.innerHTML = `<canvas id="cmpOfflineMap" style="width:100%; height:100%; display:block; background:#fff;"></canvas>`;
          const offline = renderOfflineCompareMap(mapHost.querySelector("#cmpOfflineMap"), entriesWithCorners);
          geoWin.el.__compareGeoCleanup = ()=>{ try{ offline.destroy(); }catch(e){}; };
        }
      } else {
        msgHost.textContent = online
          ? "Conversion d’emprise impossible → mode hors ligne."
          : "Carte interactive indisponible → mode hors ligne.";
        mapHost.innerHTML = `<canvas id="cmpOfflineMap" style="width:100%; height:100%; display:block; background:#fff;"></canvas>`;
        const offline = renderOfflineCompareMap(mapHost.querySelector("#cmpOfflineMap"), entriesWithCorners);
        geoWin.el.__compareGeoCleanup = ()=>{ try{ offline.destroy(); }catch(e){}; };
      }

      const closeBtn = geoWin.el.querySelector(".btns .close");
      if (closeBtn){
        closeBtn.addEventListener("click", ()=>{ try{ geoWin.el.__compareGeoCleanup && geoWin.el.__compareGeoCleanup(); }catch(e){}; }, { once:true });
      }
    }

    function pointInCanvas(e, canvas){
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      return {
        x: (e.clientX - rect.left) * dpr,
        y: (e.clientY - rect.top) * dpr
      };
    }

    function comparePointToImagePixel(clientX, clientY, canvas, data){
      if (!data) return null;
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const cx = (clientX - rect.left) * dpr;
      const cy = (clientY - rect.top) * dpr;
      const ix = Math.floor((cx - cmp.tx) / cmp.scale);
      const iy = Math.floor((cy - cmp.ty) / cmp.scale);
      if (ix < 0 || iy < 0 || ix >= data.width || iy >= data.height) return null;
      return { x: ix, y: iy };
    }

    async function readPixelAllBandsFor(data, x, y){
      const winPx = [x, y, x+1, y+1];
      if (data.bandMode === "samples"){
        const samples = Array.from({ length:data.bandCount }, (_, i)=> i);
        const rasters = await data.mainImage.readRasters({ window: winPx, samples, interleave:false });
        return rasters.map(r => r[0]);
      }
      const out = new Array(data.bandCount);
      for (let i=0;i<data.bandCount;i++){
        const img = await data.tiff.getImage(i);
        const rasters = await img.readRasters({ window: winPx, interleave:false });
        out[i] = rasters[0][0];
      }
      return out;
    }

    function ensureCompareSpectralWindow(){
      if (cmp.spectralWin && cmp.spectralWin.winEl && cmp.spectralWin.winEl.isConnected){
        try{ bringToFront(cmp.spectralWin.winEl); }catch(e){}
        return cmp.spectralWin;
      }
      const sw = createWindow({
        title: "Signature spectrale - comparaison",
        x: 120,
        y: 80,
        w: 700,
        h: 520,
        onClose: ()=>{
          cmp.spectralWin = null;
          cmp.spectralMode = false;
          updateToolButtons();
        }
      });
      const hostSw = setWindowHtml(sw, `<div style="padding:12px; font-size:13px; line-height:1.4;"><b>Mode activé.</b> Clique sur l’une des deux images pour afficher sa signature spectrale.</div>`, { padding:"0", background:"#fff", overflow:"auto" });
      cmp.spectralWin = { winEl: sw.el, contentEl: hostSw, winObj: sw };
      return cmp.spectralWin;
    }

    function renderCompareSpectralWindow(){
      const sw = ensureCompareSpectralWindow();
      const content = sw.contentEl;
      const s1 = cmp.spectralSamples[1];
      const s2 = cmp.spectralSamples[2];
      const samples = [s1, s2].filter(Boolean);
      if (!samples.length){
        content.innerHTML = `<div style="padding:12px; font-size:13px; line-height:1.4;"><b>Mode activé.</b> Clique sur l’une des deux images pour afficher sa signature spectrale.</div>`;
        return;
      }

      const maxBands = samples.reduce((m, s)=> Math.max(m, s.values.length), 0);
      const plotId = "cmpSpecPlot_" + Math.random().toString(16).slice(2);
      const globalValues = samples.flatMap(s => s.values).filter(v => Number.isFinite(v));
      let vMin = Math.min(...globalValues), vMax = Math.max(...globalValues);
      if (!(vMax > vMin)){ vMin = 0; vMax = 1; }

      function cardHtml(sample, color){
        const rows = sample.values.map((v, idx)=> `
          <tr>
            <td style="padding:6px 8px; border-bottom:1px solid #f2f2f2;">B${idx+1}</td>
            <td style="padding:6px 8px; border-bottom:1px solid #f2f2f2; text-align:right;">${Number.isFinite(v) ? v : "?"}</td>
          </tr>
        `).join("");
        return `
          <div style="border:1px solid #e5e7eb; border-radius:12px; overflow:hidden; background:#fff; min-width:0;">
            <div style="padding:10px 12px; border-bottom:1px solid #e5e7eb; background:#fafafa; display:flex; align-items:center; gap:8px;">
              <span style="width:12px; height:12px; border-radius:999px; display:inline-block; background:${color};"></span>
              <div>
                <div style="font-weight:700;">${escapeHtml(sample.label)}</div>
                <div style="font-size:12px; color:#555;">Pixel : x=${sample.x} ; y=${sample.y}</div>
              </div>
            </div>
            <div data-i18n-no-legacy style="padding:10px 12px; font-size:12px; color:#333;">${escapeHtml(sample.fileName)}</div>
            <div style="padding:0 12px 12px 12px; overflow:auto;">
              <table style="border-collapse:collapse; width:100%; font-size:12px;">
                <tr>
                  <th style="text-align:left; padding:6px 8px; border-bottom:1px solid #eee;">Bande</th>
                  <th style="text-align:right; padding:6px 8px; border-bottom:1px solid #eee;">Valeur brute</th>
                </tr>
                ${rows}
              </table>
            </div>
          </div>
        `;
      }

      content.style.padding = "12px";
      content.style.overflow = "auto";
      content.innerHTML = `
        <div style="font-size:13px; line-height:1.4; margin-bottom:10px;">
          <b>Mode activé.</b> Clique sur une image pour mettre à jour sa signature. Les deux courbes peuvent être affichées ensemble.
        </div>
        <div style="border:1px solid #111; border-radius:12px; background:#fff; padding:10px 12px;">
          <div style="font-size:12px; margin-bottom:8px;"><b>Graphique comparatif</b> (valeurs brutes normalisées à l’échelle du graphique)</div>
          <canvas id="${plotId}" style="width:100%; height:180px; display:block; background:#fff;"></canvas>
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px; margin-top:12px; align-items:start;">
          ${s1 ? cardHtml(s1, "#d92d20") : `<div style="border:1px dashed #d0d5dd; border-radius:12px; padding:14px; color:#667085; background:#fcfcfd;">Clique sur l’image 1 pour afficher sa signature.</div>`}
          ${s2 ? cardHtml(s2, "#175cd3") : `<div style="border:1px dashed #d0d5dd; border-radius:12px; padding:14px; color:#667085; background:#fcfcfd;">Clique sur l’image 2 pour afficher sa signature.</div>`}
        </div>
      `;

      const plot = content.querySelector("#" + plotId);
      const ctx = plot.getContext("2d");
      function drawPlot(){
        const rect = plot.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        plot.width = Math.max(1, Math.floor(rect.width * dpr));
        plot.height = Math.max(1, Math.floor(rect.height * dpr));
        ctx.setTransform(1,0,0,1,0,0);
        ctx.clearRect(0,0,plot.width,plot.height);
        const padL = 40*dpr, padR = 12*dpr, padT = 10*dpr, padB = 28*dpr;
        const plotW = Math.max(1, plot.width - padL - padR);
        const plotH = Math.max(1, plot.height - padT - padB);
        ctx.strokeStyle = "#111";
        ctx.lineWidth = 1*dpr;
        ctx.beginPath();
        ctx.moveTo(padL, padT);
        ctx.lineTo(padL, padT + plotH);
        ctx.lineTo(padL + plotW, padT + plotH);
        ctx.stroke();
        const ticks = [vMin, (vMin + vMax) / 2, vMax];
        ctx.fillStyle = "#111";
        ctx.font = `${Math.max(10, 11*dpr)}px system-ui`;
        ticks.forEach((v)=>{
          const yy = padT + (1 - ((v - vMin) / (vMax - vMin || 1))) * plotH;
          ctx.strokeStyle = "#eee";
          ctx.beginPath(); ctx.moveTo(padL, yy); ctx.lineTo(padL + plotW, yy); ctx.stroke();
          ctx.fillStyle = "#111";
          ctx.fillText(String(Math.round(v * 1000) / 1000), 4*dpr, yy + 4*dpr);
        });
        const xAt = (i)=> padL + (i / Math.max(1, maxBands - 1)) * plotW;
        const yAt = (v)=> padT + (1 - ((v - vMin) / (vMax - vMin || 1))) * plotH;
        [{ sample:s1, color:"#d92d20" }, { sample:s2, color:"#175cd3" }].forEach(item=>{
          if (!item.sample) return;
          ctx.strokeStyle = item.color;
          ctx.lineWidth = 2*dpr;
          ctx.beginPath();
          item.sample.values.forEach((v, i)=>{
            const xx = xAt(i), yy = yAt(v);
            if (i === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
          });
          ctx.stroke();
          ctx.fillStyle = item.color;
          item.sample.values.forEach((v, i)=>{
            const xx = xAt(i), yy = yAt(v);
            ctx.beginPath(); ctx.arc(xx, yy, 3.2*dpr, 0, Math.PI * 2); ctx.fill();
          });
        });
        ctx.fillStyle = "#111";
        for (let i=0;i<maxBands;i++){
          const xx = xAt(i);
          ctx.fillText(`B${i+1}`, xx - 10*dpr, padT + plotH + 18*dpr);
        }
      }
      drawPlot();
    }

    async function handleSpectralPick(slot, canvas, data, clientX, clientY){
      if (!cmp.spectralMode || !data) return;
      const px = comparePointToImagePixel(clientX, clientY, canvas, data);
      if (!px) return;
      try{
        const values = await readPixelAllBandsFor(data, px.x, px.y);
        cmp.spectralSamples[slot] = {
          slot,
          label: safeLabel(slot, data),
          fileName: data.file?.name || `Image ${slot}`,
          x: px.x,
          y: px.y,
          values
        };
        renderCompareSpectralWindow();
        setStatus(`✅ Signature spectrale mise à jour pour l'image ${slot}.`);
      } catch(err){
        try{ showError(err); }catch(e){ console.error(err); }
        setStatus(err?.message || String(err), true);
      }
    }

    async function loadSlot(slot, file, label){
      if (!file) return;
      if (slot === 1) cmp.leftLabel = label || ""; else cmp.rightLabel = label || "";
      setStatus(`Chargement de l'image ${slot}…`);
      try{
        const data = await parseGeoTIFFFile(file);
        data.previewCanvas = await data.makePreviewCanvas(compareRenderConfig);
        if (slot === 1) cmp.left = data; else cmp.right = data;
        cmp.spectralSamples[slot] = null;
        updateMeta(slot, data);
        syncMessage();
        if ((cmp.left && !cmp.right) || (!cmp.left && cmp.right)) fitCompare();
        else redraw();
        if (cmp.spectralWin) renderCompareSpectralWindow();
      }catch(err){
        updateMeta(slot, null);
        cmp.spectralSamples[slot] = null;
        if (slot === 1){ cmp.left = null; cmp.leftLabel = ""; }
        else { cmp.right = null; cmp.rightLabel = ""; }
        syncMessage();
        try{ showError(err); }catch(e){ console.error(err); }
        setStatus(err?.message || String(err), true);
      } finally {
        try{ if (slot === 1) file1.value = ""; else file2.value = ""; }catch(e){}
      }
    }

    btn1.addEventListener("click", ()=> file1 && file1.click());
    btn2.addEventListener("click", ()=> file2 && file2.click());
    if (btnGeo) btnGeo.addEventListener("click", ()=> openCompareGeolocation().catch(err=>{ try{ showError(err); }catch(e){ console.error(err); } }));
    if (btnSpectral) btnSpectral.addEventListener("click", ()=>{
      cmp.spectralMode = !cmp.spectralMode;
      updateToolButtons();
      if (cmp.spectralMode){
        renderCompareSpectralWindow();
        setStatus("Mode signature spectrale activé. Clique sur une des images.");
      } else {
        if (cmp.spectralWin && cmp.spectralWin.winEl && cmp.spectralWin.winEl.isConnected){
          cmp.spectralWin.winEl.remove();
        }
        cmp.spectralWin = null;
        syncMessage();
      }
    });
    file1.addEventListener("change", (e)=> {
      loadSlot(1, e.target.files?.[0] || null);
    });
    file2.addEventListener("change", (e)=> {
      loadSlot(2, e.target.files?.[0] || null);
    });

    btnZoomIn.addEventListener("click", ()=> {
      const rect = canvas1.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      zoomAt(1.15, (rect.width * dpr) / 2, (rect.height * dpr) / 2);
    });
    btnZoomOut.addEventListener("click", ()=> {
      const rect = canvas1.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      zoomAt(1 / 1.15, (rect.width * dpr) / 2, (rect.height * dpr) / 2);
    });
    function dist(a,b){
      const dx = a.x - b.x, dy = a.y - b.y;
      return Math.hypot(dx, dy);
    }
    function mid(a,b){
      return { x:(a.x+b.x)/2, y:(a.y+b.y)/2 };
    }

    function onPointerDown(e, canvas){
      canvas.setPointerCapture(e.pointerId);
      const pt = pointInCanvas(e, canvas);
      cmp.pointers.set(e.pointerId, pt);
      cmp.pointerStates.set(e.pointerId, { start: pt, moved:false, canvas });
      if (cmp.pointers.size === 1){
        const p = [...cmp.pointers.values()][0];
        cmp.isPanning = true;
        cmp.panStart = { x:p.x, y:p.y, tx:cmp.tx, ty:cmp.ty };
        cmp.pinch0 = null;
      } else if (cmp.pointers.size === 2){
        const pts = [...cmp.pointers.values()];
        const m = mid(pts[0], pts[1]);
        cmp.pinch0 = { dist: dist(pts[0], pts[1]), scale: cmp.scale, tx: cmp.tx, ty: cmp.ty, midx: m.x, midy: m.y };
        cmp.isPanning = false;
      }
      e.preventDefault();
    }

    function onPointerMove(e, canvas){
      if (!cmp.pointers.has(e.pointerId)) return;
      const pt = pointInCanvas(e, canvas);
      cmp.pointers.set(e.pointerId, pt);
      const st = cmp.pointerStates.get(e.pointerId);
      if (st && !st.moved){
        if (Math.abs(pt.x - st.start.x) > 8 || Math.abs(pt.y - st.start.y) > 8) st.moved = true;
      }
      if (cmp.pointers.size === 1 && cmp.isPanning && cmp.panStart){
        const p = [...cmp.pointers.values()][0];
        cmp.tx = cmp.panStart.tx + (p.x - cmp.panStart.x);
        cmp.ty = cmp.panStart.ty + (p.y - cmp.panStart.y);
        redraw();
      } else if (cmp.pointers.size === 2 && cmp.pinch0){
        const pts = [...cmp.pointers.values()];
        const m = mid(pts[0], pts[1]);
        const d = dist(pts[0], pts[1]);
        cmp.tx = cmp.pinch0.tx + (m.x - cmp.pinch0.midx);
        cmp.ty = cmp.pinch0.ty + (m.y - cmp.pinch0.midy);
        cmp.scale = cmp.pinch0.scale;
        const desiredScale = Math.max(0.05, Math.min(40, cmp.pinch0.scale * (d / (cmp.pinch0.dist || 1))));
        const factor = desiredScale / (cmp.pinch0.scale || 1);
        zoomAt(factor, m.x, m.y);
      }
      e.preventDefault();
    }

    function onPointerEnd(e, slot, canvas){
      const st = cmp.pointerStates.get(e.pointerId);
      const wasTap = !!(st && !st.moved && cmp.pointers.size === 1);
      if (cmp.pointers.has(e.pointerId)) cmp.pointers.delete(e.pointerId);
      cmp.pointerStates.delete(e.pointerId);
      if (cmp.pointers.size === 0){
        cmp.isPanning = false;
        cmp.panStart = null;
        cmp.pinch0 = null;
      } else if (cmp.pointers.size === 1){
        const p = [...cmp.pointers.values()][0];
        cmp.isPanning = true;
        cmp.panStart = { x:p.x, y:p.y, tx:cmp.tx, ty:cmp.ty };
        cmp.pinch0 = null;
      }
      if (wasTap){
        const data = slot === 1 ? cmp.left : cmp.right;
        handleSpectralPick(slot, canvas, data, e.clientX, e.clientY);
      }
      e.preventDefault();
    }

    [[canvas1,1],[canvas2,2]].forEach(([cv, slot])=>{
      cv.addEventListener("pointerdown", (e)=> onPointerDown(e, cv), { passive:false });
      cv.addEventListener("pointermove", (e)=> onPointerMove(e, cv), { passive:false });
      cv.addEventListener("pointerup", (e)=> onPointerEnd(e, slot, cv), { passive:false });
      cv.addEventListener("pointercancel", (e)=> onPointerEnd(e, slot, cv), { passive:false });
      cv.addEventListener("lostpointercapture", ()=>{
        try{ cmp.pointers.clear(); cmp.pointerStates.clear(); }catch(err){}
        cmp.isPanning = false;
        cmp.panStart = null;
        cmp.pinch0 = null;
      });
      cv.addEventListener("wheel", (e)=>{
        e.preventDefault();
        const p = pointInCanvas(e, cv);
        zoomAt((e.deltaY < 0) ? 1.15 : (1 / 1.15), p.x, p.y);
      }, { passive:false });
    });

    const ro = new ResizeObserver(()=> redraw());
    try{ ro.observe(pane1); ro.observe(pane2); }catch(e){}
    if (win && win.el){
      win.el.__compareCleanup = ()=>{
        try{ ro.disconnect(); }catch(e){}
        try{
          if (cmp.spectralWin && cmp.spectralWin.winEl && cmp.spectralWin.winEl.isConnected) cmp.spectralWin.winEl.remove();
        }catch(e){}
      };
      const closeBtn = win.el.querySelector(".btns .close");
      if (closeBtn){
        closeBtn.addEventListener("click", ()=>{ try{ if (win.el.__compareCleanup) win.el.__compareCleanup(); }catch(e){}; }, { once:true });
      }
    }

    updateMeta(1, null);
    updateMeta(2, null);
    updateToolButtons();
    redraw();
  }
