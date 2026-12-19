  function installRgbMapOverlay(winObj, imgCanvas, exportBtn){
    const content = winObj && winObj.el ? winObj.el.querySelector(".content") : null;
    if (!content || !imgCanvas) return ()=>{};

    const controls = document.createElement("div");
    controls.className = "rgb-view-controls";
    const panel = document.createElement("div");
    panel.className = "rgb-map-panel";
    panel.innerHTML = `
      <label class="rgb-map-toggle"><input type="checkbox" class="rgbMapToggle"> Comparer l’image à la carte</label>
      <div class="rgb-map-range">
        <div class="rgb-map-range-labels"><span>Carte</span><span>Image satellite</span></div>
        <input class="rgbMapOpacity" type="range" min="0" max="1" step="0.05" value="0.70" aria-label="Part visible de l'image satellite">
      </div>
      <div class="rgb-map-message" aria-live="polite"></div>`;
    if (exportBtn) controls.appendChild(exportBtn);
    controls.appendChild(panel);
    content.appendChild(controls);

    const toggle = panel.querySelector(".rgbMapToggle");
    const range = panel.querySelector(".rgbMapOpacity");
    const message = panel.querySelector(".rgb-map-message");
    const epsg = getEPSG();
    const bbox = mainImage && mainImage.getBoundingBox ? mainImage.getBoundingBox() : null;
    const corners = bbox ? bboxToLatLonCorners(bbox, epsg) : null;
    let mapHost = null, map = null, imageLayer = null, resizeObserver = null, imageUrl = null, fitButton = null;
    let active = false, loading = false, destroyed = false;

    const handleFitButtonClick = ()=>{
      if (active) setTimeout(fitMap, 0);
    };

    const maskForPixelSelection = ()=>{
      if (!toggle.checked && !active && !loading) return;
      toggle.checked = false;
      deactivate();
    };
    document.addEventListener('edupixsat:mask-rgb-map-for-pixel', maskForPixelSelection);

    function setMessage(text){
      message.textContent = text || "";
      panel.classList.toggle("has-message", !!text);
    }
    function setExportState(disabled){
      if (!exportBtn) return;
      exportBtn.disabled = !!disabled;
      exportBtn.title = disabled
        ? tLegacy("Masquez la carte pour enregistrer l’image satellite.")
        : tLegacy("Enregistrer l’image satellite complète (pas seulement la vue à l’écran)");
    }
    function showCanvas(show){
      winObj.canvas.style.visibility = show ? "visible" : "hidden";
      if (mapHost) mapHost.style.display = show ? "none" : "block";
    }
    function fitMap(){
      if (!map || !corners) return;
      const lats=corners.map(c=>c.lat), lons=corners.map(c=>c.lon);
      map.fitBounds([[Math.min(...lats),Math.min(...lons)],[Math.max(...lats),Math.max(...lons)]], {padding:[18,18], animate:false});
    }
    async function ensureMap(){
      if (map && imageLayer) return;
      if (fitButton){
        fitButton.removeEventListener("click", handleFitButtonClick, true);
        fitButton = null;
      }
      if (map){
        try{ map.remove(); }catch(e){}
        map=null;
        imageLayer=null;
        if (mapHost) mapHost.remove();
        mapHost=null;
        if (imageUrl){ try{ URL.revokeObjectURL(imageUrl); }catch(e){} imageUrl=null; }
      }
      if (!corners) throw new Error("Carte indisponible pour cette image géoréférencée.");
      if (!(await hasInternet())) throw new Error("Connexion Internet nécessaire pour afficher la carte.");
      await loadLeaflet();
      if (!window.L) throw new Error("Le fond cartographique n’a pas pu être chargé.");
      if (destroyed) return;
      mapHost = document.createElement("div");
      mapHost.className = "rgb-leaflet-host";
      content.insertBefore(mapHost, controls);
      map = L.map(mapHost, {worldCopyJump:true, zoomControl:true});
      L.tileLayer("https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png@@EDUPIXSAT_CARTO_QUERY@@", {
        maxZoom:20,
        subdomains:"abcd",
        attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
      }).addTo(map);
      const lats=corners.map(c=>c.lat), lons=corners.map(c=>c.lon);
      const bounds=[[Math.min(...lats),Math.min(...lons)],[Math.max(...lats),Math.max(...lons)]];
      const blob = await canvasToPngBlob(imgCanvas);
      if (destroyed) return;
      imageUrl = URL.createObjectURL(blob);
      imageLayer = L.imageOverlay(imageUrl, bounds, {opacity:Number(range.value)||0, interactive:false}).addTo(map);
      fitMap();
      if (typeof ResizeObserver !== "undefined"){
        resizeObserver = new ResizeObserver(()=>{ if(map){ map.invalidateSize({animate:false}); if(active) fitMap(); } });
        resizeObserver.observe(content);
      }
      fitButton = winObj.el.querySelector(".titleLeft .iconBtn");
      if (fitButton) fitButton.addEventListener("click", handleFitButtonClick, true);
    }
    async function activate(){
      if (loading || active) return;
      loading=true; toggle.disabled=true; setMessage("Chargement de la carte…");
      try{
        await ensureMap();
        if (destroyed) return;
        if (!toggle.checked){ deactivate(); return; }
        active=true; panel.classList.add("is-active"); setMessage("");
        if (imageLayer) imageLayer.setOpacity(Number(range.value));
        showCanvas(false); setExportState(true);
        setTimeout(()=>{ if(map){ map.invalidateSize({animate:false}); fitMap(); } },0);
      }catch(err){
        toggle.checked=false; panel.classList.remove("is-active");
        setMessage(err && err.message ? err.message : "Carte indisponible pour cette image.");
        showCanvas(true); setExportState(false);
      }finally{ loading=false; if(!destroyed) toggle.disabled=!corners; }
    }
    function deactivate(){
      active=false; panel.classList.remove("is-active"); setMessage("");
      showCanvas(true); setExportState(false);
    }

    if (!corners){
      toggle.disabled=true;
      toggle.title=tLegacy("Carte indisponible : projection ou géoréférencement non pris en charge.");
      setMessage("Carte indisponible pour cette image.");
    }
    toggle.addEventListener("change", ()=>{ if(toggle.checked) activate(); else deactivate(); });
    range.addEventListener("input", ()=>{ if(imageLayer) imageLayer.setOpacity(Number(range.value)); });

    return ()=>{
      destroyed=true; active=false;
      document.removeEventListener('edupixsat:mask-rgb-map-for-pixel', maskForPixelSelection);
      if (fitButton){
        fitButton.removeEventListener("click", handleFitButtonClick, true);
        fitButton = null;
      }
      try{ if(resizeObserver) resizeObserver.disconnect(); }catch(e){}
      try{ if(map) map.remove(); }catch(e){}
      try{ if(imageUrl) URL.revokeObjectURL(imageUrl); }catch(e){}
    };
  }

  function installRgbWindowControls(entry){
    if (!entry || !entry.win || !entry.win.el || !entry.canvas) return;
    const win = entry.win;
    try{ if (typeof win.__rgbMapCleanup === "function") win.__rgbMapCleanup(); }catch(e){}
    const host = win.el.querySelector(".content");
    if (!host) return;
    host.querySelectorAll(".rgb-view-controls, .rgb-leaflet-host").forEach(el => el.remove());
    win.canvas.style.visibility = "visible";

    const btn = document.createElement("button");
    btn.textContent = "💾 Enregistrer (PNG)";
    btn.title = "Enregistrer l’image satellite complète (pas seulement la vue à l'écran)";
    btn.style.padding = "6px 10px";
    btn.style.fontSize = "12px";
    btn.style.borderRadius = "10px";
    btn.style.border = "1px solid rgba(0,0,0,.6)";
    btn.style.background = "rgba(255,255,255,.92)";
    btn.style.backdropFilter = "blur(4px)";
    btn.addEventListener("click", async (e) => {
      e.preventDefault();
      e.stopPropagation();
      const cfg = entry.config;
      const name = `EduPixSat_RVB_B${cfg.r+1}_V${cfg.g+1}_B${cfg.b+1}`;
      await downloadPngFromCanvas(entry.canvas, name);
    });

    win.__rgbMapCleanup = installRgbMapOverlay(win, entry.canvas, btn);
    win.el.__rgbMapCleanup = win.__rgbMapCleanup;
  }

  $("openRGB").addEventListener("click", async () => {
    try {
      if (!tiff || !mainImage) return;
      const requestedConfig = {
        r: +selR.value,
        g: +selG.value,
        b: +selB.value,
        stretchMode: $("stretch").value
      };
      if (rgbWindowEntry && rgbWindowEntry.win && rgbWindowEntry.win.el &&
          rgbWindowEntry.win.el.isConnected &&
          sameRgbRenderConfig(rgbWindowEntry.config, requestedConfig)) {
        activateRgbWindow(rgbWindowEntry);
        bringToFront(rgbWindowEntry.win.el);
        return;
      }
      if (rgbRenderInProgress) return;
      rgbRenderInProgress = true;
      const task = beginLongTask(
        "Visualisation en cours…",
        "",
        0
      );
      try{
        setLongTaskProgress(task, NaN, "Lecture et décodage des bandes", true);
        await prepareLongTaskUi(task);
        const { r, g, b, stretchMode } = requestedConfig;

        // Ne jamais décoder plusieurs fois la même bande. C'est essentiel pour les
        // GeoTIFF monobandes, où R, V et B désignent nécessairement le même échantillon.
        const selectedBands = [r, g, b];
        const uniqueBands = [...new Set(selectedBands)];
        const bandData = new Map();
        for (let i = 0; i < uniqueBands.length; i++){
          task.throwIfCancelled();
          const bandIndex = uniqueBands[i];
          setLongTaskProgress(
            task,
            NaN,
            uniqueBands.length === 1
              ? tLegacy("Lecture de la bande unique")
              : tLegacy(`Lecture de la bande ${i + 1} sur ${uniqueBands.length}`),
            true
          );
          bandData.set(bandIndex, await readBand(bandIndex));
          task.throwIfCancelled();
          // Rend la main au navigateur entre deux bandes distinctes afin que
          // l'annulation reste disponible lorsqu'un TIFF comporte plusieurs bandes.
          if (i + 1 < uniqueBands.length) await yieldAndCheck(task);
        }

        const R = bandData.get(r);
        const G = bandData.get(g);
        const B = bandData.get(b);
        if (!R || !G || !B || R.length !== width * height || G.length !== width * height || B.length !== width * height) {
          throw new Error("Bandes de tailles différentes. Standardise la résolution (QGIS) pour l’instant.");
        }

        const isSingleBandView = uniqueBands.length === 1;
        const imgCanvas = isSingleBandView
          ? await makeGrayImageCanvasProgressive(R, stretchMode, task)
          : await makeRGBImageCanvasProgressive(R, G, B, stretchMode, task);
        task.throwIfCancelled();

        const rgbRenderConfig = { r, g, b, stretchMode };

        const existingEntry = rgbWindowEntry && rgbWindowEntry.win &&
          rgbWindowEntry.win.el && rgbWindowEntry.win.el.isConnected
          ? rgbWindowEntry : null;

        if (existingEntry){
          existingEntry.canvas = imgCanvas;
          existingEntry.config = { ...rgbRenderConfig };
          existingEntry.win.setImageCanvas(imgCanvas);
          installRgbWindowControls(existingEntry);
          activateRgbWindow(existingEntry);
        } else {
          let win = null;
          let createdEntry = null;
          win = createWindow({
            title: "Visualiser l’image satellite",
            x: 40 + Math.floor(Math.random() * 80),
            y: 30 + Math.floor(Math.random() * 80),
            w: 660, h: 460,
            onClose: () => {
              try{ if (win && typeof win.__rgbMapCleanup === "function") win.__rgbMapCleanup(); }catch(e){}
              if (rgbWindowEntry === createdEntry) rgbWindowEntry = null;
              rgbWinCount = 0;
              refreshAnalyseMenuLock();
              if (createdEntry && forgetRgbWindow(createdEntry)) refreshOpenCartoOverlayIfNeeded();
            }
          });
          createdEntry = { win, canvas:imgCanvas, config:{ ...rgbRenderConfig } };
          rgbWindowEntry = createdEntry;
          win.el.__onFocus = () => {
            activateRgbWindow(createdEntry);
            refreshOpenCartoOverlayIfNeeded();
          };
          win.setImageCanvas(imgCanvas);
          installPixelPicker(win);
          installRgbWindowControls(createdEntry);
          rgbWinCount = 1;
          refreshAnalyseMenuLock();
          activateRgbWindow(createdEntry);
        }
        refreshOpenCartoOverlayIfNeeded();
      } finally {
        finishLongTask(task);
        rgbRenderInProgress = false;
      }
    } catch (err) {
      rgbRenderInProgress = false;
      if (!(err && err.name === "AbortError")) showError(err);
    }
  });

  async function openBandFixed(bandNumber1Based){
    if (!tiff || !mainImage) return;
    const idx = bandNumber1Based - 1;
    if (idx < 0 || idx >= bandCount) return;

    const existing = bandWindows.get(bandNumber1Based);
    if (existing && existing.el && existing.el.isConnected) {
      bringToFront(existing.el);
      return;
    }
    if (bandWindowOpening.has(bandNumber1Based)) return;
    bandWindows.delete(bandNumber1Based);
    bandWindowOpening.add(bandNumber1Based);

    try{
      const stretchMode = $("stretch").value;
      const A = await readBand(idx);
      if (A.length !== width * height) {
        throw new Error("Bandes de tailles différentes. Standardise la résolution (QGIS) pour l’instant.");
      }

      const imgCanvas = makeGrayImageCanvas(A, stretchMode);

      let win = null;
      const bandWindowTitleSource = `Bande ${bandNumber1Based} (N&B)`;
      win = createWindow({
        title: bandWindowTitleSource,
        x: 100 + Math.floor(Math.random() * 140),
        y: 80 + Math.floor(Math.random() * 140),
        w: 520, h: 380,
        onClose: () => {
          if (bandWindows.get(bandNumber1Based) === win) bandWindows.delete(bandNumber1Based);
        }
      });
      bandWindows.set(bandNumber1Based, win);
      // Keep the canonical French source so the title can be rerendered on
      // FR <-> EN switches without recreating the window.
      win.__bandWindowTitleSource = bandWindowTitleSource;
      win.setImageCanvas(imgCanvas);
    } finally {
      bandWindowOpening.delete(bandNumber1Based);
    }
  }

  $("openBand1").addEventListener("click", () => openBandFixed(1).catch(showError));
  $("openBand2").addEventListener("click", () => openBandFixed(2).catch(showError));
  $("openBand3").addEventListener("click", () => openBandFixed(3).catch(showError));

  // individual-band windows are persistent, so their titles
  // must follow a live language switch too. Only the label is rerendered;
  // canvas/window state is untouched.
  window.addEventListener("edupixsat:languagechange", () => {
    bandWindows.forEach((win, bandNumber1Based) => {
      if (!win || !win.el || !win.el.isConnected) return;
      const titleEl = win.el.querySelector(".titleText");
      if (!titleEl) return;
      const source = win.__bandWindowTitleSource || `Bande ${bandNumber1Based} (N&B)`;
      titleEl.textContent = (typeof tLegacy === "function") ? tLegacy(source) : source;
    });
  });
  
  

