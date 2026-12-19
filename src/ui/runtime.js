@@EDUPIXSAT_CARTO_OVERLAY@@@@EDUPIXSAT_COMPARE@@  const $ = (id) => document.getElementById(id);
  const fileInput = $("file");
  const selR = $("selR"), selG = $("selG"), selB = $("selB");
  const info = $("info");
  const workspace = $("workspace");
  const dock = $("dock");
  try{ updateDockVisibility(); }catch(e){}

@@EDUPIXSAT_IMAGE_STATE@@  // =======================
  //  Confirmation avant de charger une nouvelle image (préserve le travail en cours)
  // =======================
  function confirmNewImage(){
    return new Promise((resolve)=>{
      // Backdrop centré sur la zone de travail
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
          Vous avez déjà une image en mémoire. Elle sera remplacée par la nouvelle image.<br>
          Voulez-vous continuer ?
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

      // Click outside => Non (retour tranquille)
      backdrop.addEventListener("mousedown", (ev)=>{
        if (ev.target === backdrop) finish(false);
      });

      box.querySelector('[data-confirm="yes"]').addEventListener("click", ()=>finish(true));
      box.querySelector('[data-confirm="no"]').addEventListener("click", ()=>finish(false));

      // Raccourcis clavier : Échap = Non, Entrée = Oui
      const onKey = (ev)=>{
        if (ev.key === "Escape"){ ev.preventDefault(); finish(false); }
        if (ev.key === "Enter"){ ev.preventDefault(); finish(true); }
      };
      window.addEventListener("keydown", onKey);

      workspace.appendChild(backdrop);
      backdrop.appendChild(box);

      // Focus sur "Non" par défaut (sécurité)
      try{ box.querySelector('[data-confirm="no"]').focus(); }catch(e){}
    });
  }

  function confirmDialogChoice(title, message, yesLabel, noLabel){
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
        <div style="font-weight:800; margin-bottom:10px;">${escapeHtml(title)}</div>
        <div style="line-height:1.35; margin-bottom:14px;">${escapeHtml(message)}</div>
        <div style="display:flex; justify-content:flex-end; gap:10px;">
          <button type="button" data-confirm="no" style="border:1px solid #111; border-radius:10px; background:#fff; padding:8px 12px;">${escapeHtml(noLabel)}</button>
          <button type="button" data-confirm="yes" style="border:1px solid #111; border-radius:10px; background:#111; color:#fff; padding:8px 12px;">${escapeHtml(yesLabel)}</button>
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

@@EDUPIXSAT_CARTO_SESSION@@  // Z-index manager
  let topZ = 10;
  function bringToFront(winEl){
    topZ += 1;
    winEl.style.zIndex = String(topZ);
    document.querySelectorAll(".win").forEach(w => w.classList.remove("active"));
    winEl.classList.add("active");
  }

  // Les informations de l'image sont conservées sous forme de données, puis
  // reconstruites intégralement dans la langue active. On évite ainsi les
  // remplacements fragmentaires FR/EN (ex. « Nb bandes » + « Number of bands »).
  let imageInfoState = null;
  let imageInfoExtraLines = [];
  function currentUiLanguage(){
    try{ return window.EDUPIXSAT_I18N && window.EDUPIXSAT_I18N.getLanguage() || "fr"; }catch(_){ return "fr"; }
  }
  function localizeImageInfoLine(value){
    const source = String(value == null ? "" : value);
    if (typeof tLegacy !== "function") return source;
    const direct = tLegacy(source);
    if (direct !== source) return direct;
    const prefixed = source.match(/^([❌⚠️]\s+)(.*)$/);
    return prefixed ? prefixed[1] + tLegacy(prefixed[2]) : source;
  }
  function renderImageInfo(){
    if (!info) return;
    const lang = currentUiLanguage();
    const lines = [];
    if (!imageInfoState){
      lines.push(lang === "en" ? "No image loaded." : "Aucune image chargée.");
    } else {
      if (imageInfoState.fileName != null) lines.push((lang === "en" ? "File: " : "Fichier: ") + imageInfoState.fileName);
      if (imageInfoState.sizeMb != null) lines.push((lang === "en" ? "Size: " : "Taille: ") + imageInfoState.sizeMb + " MB");
      if (imageInfoState.loaded) lines.push(lang === "en" ? "✅ Loaded successfully" : "✅ Chargement OK");
      if (imageInfoState.width != null && imageInfoState.height != null) lines.push("Dimensions: " + imageInfoState.width + " × " + imageInfoState.height);
      if (imageInfoState.bandMode != null && imageInfoState.bandCount != null){
        lines.push((lang === "en" ? "Band mode: " : "Mode bandes: ") + imageInfoState.bandMode +
          " | " + (lang === "en" ? "Number of bands: " : "Nb bandes: ") + imageInfoState.bandCount);
      }
    }
    imageInfoExtraLines.forEach(function(entry){
      String(entry == null ? "" : entry).split("\n").forEach(function(line){
        lines.push(localizeImageInfoLine(line));
      });
    });
    info.textContent = lines.join("\n");
  }
  function resetImageInfoState(){
    imageInfoState = null;
    imageInfoExtraLines = [];
    renderImageInfo();
  }
  function updateImageInfoState(patch){
    if (!imageInfoState) imageInfoState = {};
    Object.assign(imageInfoState, patch || {});
    renderImageInfo();
  }
  // Compatibilité avec les appels historiques (notamment les erreurs).
  function setInfo(text){
    const value = String(text == null ? "" : text);
    if (!value){ imageInfoExtraLines = []; renderImageInfo(); return; }
    imageInfoExtraLines = [value];
    renderImageInfo();
  }
  function appendInfo(text){
    imageInfoExtraLines.push(String(text == null ? "" : text).replace(/^\n+/, ""));
    renderImageInfo();
  }
  window.addEventListener("edupixsat:languagechange", renderImageInfo);

@@EDUPIXSAT_IMAGE_LOADING@@  // Dock manager
  function updateDockVisibility(){
    if (!dock) return;
    dock.classList.toggle("hasItems", dock.children.length > 0);
    // Si le dock apparaît/disparaît pendant qu'une fenêtre est agrandie, on recalcule les limites.
    try{ window.dispatchEvent(new Event("resize")); }catch(e){}
  }

  function addToDock(win, title, onRestore){
    const item = document.createElement("div");
    item.className = "dockItem";
    item.textContent = title;
    item.title = "Cliquer pour restaurer";
    item.addEventListener("click", onRestore);
    dock.appendChild(item);
    win.__dockItem = item;
    updateDockVisibility();
  }
  function removeFromDock(win){
    if (win.__dockItem){
      win.__dockItem.remove();
      win.__dockItem = null;
    }
    updateDockVisibility();
  }

  // Keep window inside workspace (and above dock)
  function clampWinToWorkspace(win, titlebarPx = 38){
  const wsW = Math.max(0, workspace.clientWidth);
  const wsH = Math.max(0, workspace.clientHeight);
  const dockH = (typeof dock !== "undefined" && dock) ? dock.offsetHeight : 0;
  const usableH = Math.max(0, wsH - dockH);
  const minW = Math.max(240, titlebarPx * 4);
  const minH = 180;

  let w = win.offsetWidth;
  let h = win.offsetHeight;

  if (w > wsW) w = Math.max(minW, wsW);
  if (h > usableH) h = Math.max(minH, usableH);

  if (w !== win.offsetWidth) win.style.width = w + "px";
  if (h !== win.offsetHeight) win.style.height = h + "px";

  let left = win.offsetLeft;
  let top  = win.offsetTop;

  left = Math.max(0, Math.min(left, Math.max(0, wsW - w)));
  top  = Math.max(0, Math.min(top, Math.max(0, usableH - h)));

  win.style.left = left + "px";
  win.style.top  = top + "px";
}

  
  // =======================
  //  Window manager (resize global)
  //  Objectif: éviter un addEventListener global par fenêtre (glitches + fuites)
  // =======================
  const __WM = {
    resizing: null, // { win, dir, start:{mx,my,left,top,w,h}, draw }
    drawFramePending: false
  };

  function __wmRequestDraw(drawFn){
    if (typeof drawFn !== "function" || __WM.drawFramePending) return;
    __WM.drawFramePending = true;
    requestAnimationFrame(() => {
      __WM.drawFramePending = false;
      try{ drawFn(); }catch(err){ debugWarn("Redessin fenêtre impossible", err); }
    });
  }

  function __wmStartResize(win, dir, e, drawFn){
    if (!win || !dir) return;
    __WM.resizing = {
      win,
      dir,
      draw: (typeof drawFn === "function") ? drawFn : null,
      start: {
        mx: e.clientX, my: e.clientY,
        left: win.offsetLeft, top: win.offsetTop,
        w: win.offsetWidth, h: win.offsetHeight
      }
    };
    try{ (e.target && e.target.setPointerCapture) ? e.target.setPointerCapture(e.pointerId) : null; }catch(err){}
    e.preventDefault();
    e.stopPropagation();
  }

  function __wmEndResize(){
    __WM.resizing = null;
  }

  window.addEventListener("pointermove", (e) => {
    const R = __WM.resizing;
    if (!R || !R.win || !R.start) return;

    const dx = e.clientX - R.start.mx;
    const dy = e.clientY - R.start.my;

    let newLeft = R.start.left;
    let newTop  = R.start.top;
    let newW    = R.start.w;
    let newH    = R.start.h;

    const minW = 240, minH = 180;

    // Horizontal
    if (R.dir.includes("e")) newW = Math.max(minW, R.start.w + dx);
    if (R.dir.includes("w")){
      newW = Math.max(minW, R.start.w - dx);
      newLeft = R.start.left + (R.start.w - newW);
    }

    // Vertical
    if (R.dir.includes("s")) newH = Math.max(minH, R.start.h + dy);
    if (R.dir.includes("n")){
      newH = Math.max(minH, R.start.h - dy);
      newTop = R.start.top + (R.start.h - newH);
    }

    R.win.style.left = newLeft + "px";
    R.win.style.top  = newTop + "px";
    R.win.style.width = newW + "px";
    R.win.style.height = newH + "px";

    clampWinToWorkspace(R.win);
    if (R.draw) __wmRequestDraw(R.draw);
    e.preventDefault();
  }, { passive:false });

  window.addEventListener("pointerup", __wmEndResize, { passive:true });
  window.addEventListener("pointercancel", __wmEndResize, { passive:true });


// Create window
  // Détection d'une mise en page "mobile" (petit écran). Utilisée pour adapter
  // certains modules (notamment Carto) sans rien changer au comportement desktop.
  function isMobileCartoLayout(){
    try{
      const w = (typeof workspace !== "undefined" && workspace && workspace.clientWidth) || window.innerWidth || 0;
      return w > 0 && w <= 820;
    }catch(e){ return false; }
  }

  // L'alternance entre les réglages et le croquis est réservée aux vrais
  // petits écrans. Une tablette conserve ainsi les fenêtres habituelles.
  function isPhoneCartoLayout(){
    try{
      const w = (typeof workspace !== "undefined" && workspace && workspace.clientWidth) || window.innerWidth || 0;
      return w > 0 && w <= 720;
    }catch(e){ return false; }
  }

  function createWindow({ title, x = 40, y = 40, w = 520, h = 360, onClose = null, canvasPanHoldMs = 0, fitMarginRatio = 0, imageFrame = false }){
    
    const win = document.createElement("div");
    win.className = "win";

    // Mobile/tablette : tailles initiales adaptatives (marges pour pouvoir redimensionner)
    const hasCoarsePointer = !!(window.matchMedia && (
      window.matchMedia("(pointer: coarse)").matches ||
      window.matchMedia("(any-pointer: coarse)").matches
    ));
    const vw0 = workspace.clientWidth || window.innerWidth;
    const vh0 = workspace.clientHeight || window.innerHeight;
    const useMobileWindowLayout = hasCoarsePointer || vw0 <= 820;
    if (useMobileWindowLayout){
      const dockH0 = (typeof dock !== "undefined" && dock) ? dock.offsetHeight : 0;

      // Marges “respirantes” (haut/bas/côtés) pour éviter l’effet fenêtre collée
      const padX = 14, padTop = 14, padBottom = 14;

      const maxW = Math.max(260, vw0 - 2 * padX);
      const maxH = Math.max(220, (vh0 - dockH0) - (padTop + padBottom));

      // Si la fenêtre est trop grande, on la réduit pour tenir dans l’écran (avec marges)
      w = Math.min(w, maxW);
      h = Math.min(h, maxH);

      // Position par défaut : centrée, en respectant les marges
      x = Math.max(padX, Math.floor((vw0 - w) / 2));
      y = Math.max(padTop, Math.floor(((vh0 - dockH0) - h) / 2));
    }

        win.style.left = x + "px";
    win.style.top = y + "px";
    win.style.width = w + "px";
    win.style.height = h + "px";
    win.style.zIndex = String(++topZ);

    const titlebar = document.createElement("div");
    titlebar.className = "titlebar";

    const left = document.createElement("div");
    left.className = "titleLeft";

    // Fit icon (à gauche)
    const bFit = document.createElement("button");
    bFit.className = "iconBtn";
    bFit.textContent = "⤢";
    bFit.title = (typeof tLegacy === "function" ? tLegacy("Recentrer et adapter l’image") : "Recentrer et adapter l’image");

    const t = document.createElement("div");
    t.className = "titleText";
    t.textContent = (typeof tLegacy === "function" ? tLegacy(title) : title);

    left.appendChild(bFit);
    left.appendChild(t);

    const btns = document.createElement("div");
    btns.className = "btns";

    const bMin = document.createElement("button"); bMin.textContent = "–"; bMin.className = "min"; bMin.title=(typeof tLegacy === "function" ? tLegacy("Réduire") : "Réduire");
    const bMax = document.createElement("button"); bMax.textContent = "□"; bMax.className = "max"; bMax.title=(typeof tLegacy === "function" ? tLegacy("Agrandir") : "Agrandir");
    const bClose = document.createElement("button"); bClose.textContent = "✕"; bClose.className = "close"; bClose.title=(typeof tLegacy === "function" ? tLegacy("Fermer") : "Fermer");

    btns.appendChild(bMin);
    btns.appendChild(bMax);
    btns.appendChild(bClose);

    titlebar.appendChild(left);
    titlebar.appendChild(btns);

    const content = document.createElement("div");
    content.className = "content";

    const canvas = document.createElement("canvas");
    content.appendChild(canvas);

    // 8 resize handles
    const handles = [
      ["h-n", "n"], ["h-s", "s"], ["h-e", "e"], ["h-w", "w"],
      ["h-ne","ne"], ["h-nw","nw"], ["h-se","se"], ["h-sw","sw"]
    ];
    for (const [cls, dir] of handles){
      const h = document.createElement("div");
      h.className = "handle " + cls;
      h.dataset.dir = dir;
      content.appendChild(h);
    }

    win.appendChild(titlebar);
    win.appendChild(content);
    workspace.appendChild(win);
    bringToFront(win);
    clampWinToWorkspace(win);

    // Stop dragging when clicking buttons
    btns.addEventListener("mousedown", (e) => e.stopPropagation());
    btns.addEventListener("pointerdown", (e) => e.stopPropagation());
    bFit.addEventListener("mousedown", (e) => e.stopPropagation());
    bFit.addEventListener("pointerdown", (e) => e.stopPropagation());
    bFit.addEventListener("click", () => fitAfterLayout());

    // Viewport state per window
    const ctx = canvas.getContext("2d");
    const state = {
      scale: 1, tx: 0, ty: 0,
      isPanning: false,
      panStart: { x: 0, y: 0, tx: 0, ty: 0 },
      imgCanvas: null,
      imageLayers: null,
      logicalWidth: 0,
      logicalHeight: 0,
    };

    function resizeCanvasToBox(){
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const W = Math.max(1, Math.floor(rect.width * dpr));
      const H = Math.max(1, Math.floor((rect.height) * dpr));
      if (canvas.width !== W || canvas.height !== H){
        canvas.width = W;
        canvas.height = H;
      }
    }

    function draw(){
      resizeCanvasToBox();
      ctx.setTransform(1,0,0,1,0,0);
      ctx.clearRect(0,0,canvas.width,canvas.height);
      if (!state.imgCanvas && !(state.imageLayers && state.imageLayers.length)) return;
      ctx.setTransform(state.scale,0,0,state.scale,state.tx,state.ty);
      if (state.imageLayers && state.imageLayers.length){
        const logicalW = state.logicalWidth || 1;
        const logicalH = state.logicalHeight || 1;
        state.imageLayers.forEach(layer => {
          if (!layer || !layer.canvas) return;
          ctx.save();
          ctx.globalAlpha = Math.max(0, Math.min(1, Number(layer.alpha == null ? 1 : layer.alpha)));
          ctx.imageSmoothingEnabled = !!layer.smoothing;
          ctx.drawImage(layer.canvas, 0, 0, logicalW, logicalH);
          ctx.restore();
        });
      } else {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(state.imgCanvas,0,0);
      }
      ctx.setTransform(1,0,0,1,0,0);
      if (imageFrame){
        const imageW=state.logicalWidth||(state.imgCanvas&&state.imgCanvas.width)||0;
        const imageH=state.logicalHeight||(state.imgCanvas&&state.imgCanvas.height)||0;
        if (imageW>0&&imageH>0){
          // Repère de travail uniquement : le trait est placé entièrement à
          // l'extérieur du croquis. Il suit son pan et son zoom, sans entrer
          // dans l'image ni dans les rendus/exportations cartographiques.
          const dpr=window.devicePixelRatio||1;
          const frameWidth=Math.max(1,dpr);
          ctx.save();
          ctx.strokeStyle="rgba(51,65,85,0.92)";
          ctx.lineWidth=frameWidth;
          ctx.setLineDash([]);
          ctx.strokeRect(
            state.tx-frameWidth/2,
            state.ty-frameWidth/2,
            imageW*state.scale+frameWidth,
            imageH*state.scale+frameWidth
          );
          ctx.restore();
        }
      }
    }

    // Limite les redessins pendant les gestes tactiles à une fois par image écran.
    // Les appels directs à draw() sont conservés ailleurs pour ne pas modifier la logique existante.
    let drawFramePending = false;
    function requestDraw(){
      if (drawFramePending) return;
      drawFramePending = true;
      requestAnimationFrame(() => {
        drawFramePending = false;
        draw();
      });
    }

    function fit(){
      if (!state.imgCanvas && !(state.imageLayers && state.imageLayers.length)) return;
      resizeCanvasToBox();
      const vw = canvas.width, vh = canvas.height;
      const imageW = state.logicalWidth || (state.imgCanvas && state.imgCanvas.width) || 1;
      const imageH = state.logicalHeight || (state.imgCanvas && state.imgCanvas.height) || 1;
      const safeMargin = Math.max(0, Math.min(0.1, Number(fitMarginRatio) || 0));
      const s = Math.min(vw / imageW, vh / imageH) * (1 - safeMargin * 2);
      state.scale = s;
      state.tx = (vw - imageW * s) / 2;
      state.ty = (vh - imageH * s) / 2;
      draw();
    }

    let fitLayoutFrame = null;
    function fitAfterLayout(){
      if (fitLayoutFrame != null) cancelAnimationFrame(fitLayoutFrame);
      fitLayoutFrame = requestAnimationFrame(()=>{
        fitLayoutFrame = requestAnimationFrame(()=>{
          fitLayoutFrame = null;
          fit();
        });
      });
    }

    function zoomAt(factor, cx, cy){
      const newScale = Math.max(0.05, Math.min(40, state.scale * factor));
      const k = newScale / state.scale;
      state.tx = cx - (cx - state.tx) * k;
      state.ty = cy - (cy - state.ty) * k;
      state.scale = newScale;
      draw();
    }

    // Max/min
    let isMax = false;
    let isMin = false;
    let prev = null;

    function setMaxIcon(){
      // Windows-like: when maximized -> show "restore" (two squares)
      bMax.textContent = isMax ? "❐" : "□";
      bMax.title = isMax ? "Restaurer" : "Agrandir";
    }

    function applyMaximizedBounds(){
      const pad = 8;
      const dockH = (dock && dock.classList.contains("hasItems")) ? dock.offsetHeight : 0;
      const maxW = Math.max(260, workspace.clientWidth - pad * 2);
      const maxH = Math.max(220, workspace.clientHeight - dockH - pad * 2);
      win.style.left = pad + "px";
      win.style.top = pad + "px";
      win.style.width = maxW + "px";
      win.style.height = maxH + "px";
    }

    function maximize(){
      if (isMax) return;
      isMax = true;
      isMin = false;

      prev = {
        left: win.offsetLeft, top: win.offsetTop,
        width: win.offsetWidth, height: win.offsetHeight
      };

      win.classList.add("maximized");
      applyMaximizedBounds();

      setMaxIcon();
      if (fitMarginRatio > 0) fitAfterLayout(); else draw();
    }

    function restore(){
      if (!prev) return;
      isMax = false;
      win.classList.remove("maximized");

      win.style.left = prev.left + "px";
      win.style.top = prev.top + "px";
      win.style.width = prev.width + "px";
      win.style.height = prev.height + "px";

      clampWinToWorkspace(win);
      setMaxIcon();
      if (fitMarginRatio > 0) fitAfterLayout(); else draw();
    }

    function minimize(){
      if (isMin) return;
      isMin = true;
      isMax = false;
      win.classList.remove("maximized");

      prev = {
        left: win.offsetLeft, top: win.offsetTop,
        width: win.offsetWidth, height: win.offsetHeight
      };

      win.style.display = "none";
      setMaxIcon();

      addToDock(win, title, () => unminimize());
    }

    function unminimize(){
      if (!isMin) return;
      isMin = false;

      win.style.display = "block";
      removeFromDock(win);

      if (prev){
        win.style.left = prev.left + "px";
        win.style.top = prev.top + "px";
        win.style.width = prev.width + "px";
        win.style.height = prev.height + "px";
      }
      clampWinToWorkspace(win);
      bringToFront(win);
      draw();
    }

    // Bring to front
    win.addEventListener("mousedown", () => bringToFront(win));
    win.addEventListener("pointerdown", () => bringToFront(win));

    // Drag window (souris + tactile) + pinch resize (2 doigts) sur la barre de titre
const tbPointers = new Map(); // pointerId -> {x,y}
let tbMode = null;            // "drag" | "pinch" | null
let tbDrag0 = null;           // {mx,my,wx,wy}
let tbPinch0 = null;          // {dist,w,h,left,top,cx,cy}

function _dist(a,b){
  const dx = a.x - b.x, dy = a.y - b.y;
  return Math.hypot(dx, dy);
}
function _mid(a,b){ return { x:(a.x+b.x)/2, y:(a.y+b.y)/2 }; }

titlebar.addEventListener("pointerdown", (e) => {
  bringToFront(win);
  if (isMax) return;

  titlebar.setPointerCapture(e.pointerId);
  tbPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (tbPointers.size === 1){
    tbMode = "drag";
    tbDrag0 = { mx: e.clientX, my: e.clientY, wx: win.offsetLeft, wy: win.offsetTop };
    tbPinch0 = null;
  } else if (tbPointers.size === 2){
    tbMode = "pinch";
    const pts = [...tbPointers.values()];
    const m = _mid(pts[0], pts[1]);
    tbPinch0 = {
      dist: _dist(pts[0], pts[1]),
      w: win.offsetWidth,
      h: win.offsetHeight,
      left: win.offsetLeft,
      top: win.offsetTop,
      cx: m.x,
      cy: m.y
    };
    tbDrag0 = null;
  }
  e.preventDefault();
});

titlebar.addEventListener("pointermove", (e) => {
  if (!tbPointers.has(e.pointerId)) return;
  tbPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (isMax) return;

  if (tbMode === "drag" && tbPointers.size === 1 && tbDrag0){
    const dx = e.clientX - tbDrag0.mx;
    const dy = e.clientY - tbDrag0.my;
    win.style.left = (tbDrag0.wx + dx) + "px";
    win.style.top  = (tbDrag0.wy + dy) + "px";
    clampWinToWorkspace(win);
  }

  if (tbMode === "pinch" && tbPointers.size === 2 && tbPinch0){
    const pts = [...tbPointers.values()];
    const d = _dist(pts[0], pts[1]);
    const m = _mid(pts[0], pts[1]);

    const scale = Math.max(0.2, Math.min(5, d / (tbPinch0.dist || 1)));
    const minW = 240, minH = 180;

    const newW = Math.max(minW, Math.round(tbPinch0.w * scale));
    const newH = Math.max(minH, Math.round(tbPinch0.h * scale));

    // Resize autour du milieu des 2 doigts + déplacement si le milieu bouge
    const centerDx = m.x - tbPinch0.cx;
    const centerDy = m.y - tbPinch0.cy;

    const newLeft = Math.round(tbPinch0.left + centerDx - (newW - tbPinch0.w)/2);
    const newTop  = Math.round(tbPinch0.top  + centerDy - (newH - tbPinch0.h)/2);

    win.style.width  = newW + "px";
    win.style.height = newH + "px";
    win.style.left   = newLeft + "px";
    win.style.top    = newTop + "px";

    clampWinToWorkspace(win);
    requestDraw();
  }

  e.preventDefault();
});

function _tbEnd(e){
  if (tbPointers.has(e.pointerId)) tbPointers.delete(e.pointerId);

  if (tbPointers.size === 0){
    tbMode = null; tbDrag0 = null; tbPinch0 = null;
  } else if (tbPointers.size === 1){
    // Si on passe de 2 doigts à 1 doigt, on repart en drag propre
    const only = [...tbPointers.values()][0];
    tbMode = "drag";
    tbDrag0 = { mx: only.x, my: only.y, wx: win.offsetLeft, wy: win.offsetTop };
    tbPinch0 = null;
  }
  e.preventDefault();
}
titlebar.addEventListener("pointerup", _tbEnd);
titlebar.addEventListener("pointercancel", _tbEnd);
// Sécurité : si la capture est perdue, on réinitialise l'état (évite blocage déplacement)
titlebar.addEventListener("lostpointercapture", () => {
  try{ tbPointers.clear(); }catch(e){}
  tbMode = null; tbDrag0 = null; tbPinch0 = null;
});


// Sur fenêtres HTML (canvas masqué) : drag au doigt + pinch resize directement dans le contenu (utile mobile)
const bodyPointers = new Map();
let bodyMode = null;      // "drag" | "pinch"
let bodyDrag0 = null;
let bodyPinch0 = null;

function isHtmlWindow(){
  try{ return canvas && canvas.style.display === "none"; }catch(e){ return false; }
}

function _bodyEnd(e){
  if (bodyPointers.has(e.pointerId)) bodyPointers.delete(e.pointerId);
  if (bodyPointers.size === 0){
    bodyMode = null; bodyDrag0 = null; bodyPinch0 = null;
  } else if (bodyPointers.size === 1){
    const only = [...bodyPointers.values()][0];
    bodyMode = "drag";
    bodyDrag0 = { mx: only.x, my: only.y, wx: win.offsetLeft, wy: win.offsetTop };
    bodyPinch0 = null;
  }
  e.preventDefault();
}

content.addEventListener("pointerdown", (e) => {
  // Ne pas interférer avec les poignées de resize
  if (e.target && (e.target.classList?.contains("handle") || e.target.closest?.(".handle"))) return;
  // Les cartes intégrées gèrent elles-mêmes le pan et le pincement. Ne pas
  // reprendre leur capture tactile pour déplacer/redimensionner la fenêtre.
  if (e.target && e.target.closest?.("canvas, .leaflet-container")) return;
  // Ne pas interférer avec les fenêtres image (canvas actif => pan/pinch sur l'image)
  if (!isHtmlWindow()) return;
  // Souris : on garde le comportement "desktop" (drag via titlebar, resize via poignées).
  // Donc pas de drag/pinch fenêtre depuis le contenu avec la souris (sinon ça bloque les champs/menus).
  if (e.pointerType === "mouse") return;
  // Sur mobile : ne pas voler les interactions des contrôles (inputs, boutons, etc.)
  if (e.pointerType !== "mouse"){
    const inter = e.target && e.target.closest && e.target.closest("input,textarea,select,button,a,label");
    if (inter) return;
  }
  bringToFront(win);
  if (isMax) return;

  content.setPointerCapture(e.pointerId);
  bodyPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (bodyPointers.size === 1){
    bodyMode = "drag";
    bodyDrag0 = { mx: e.clientX, my: e.clientY, wx: win.offsetLeft, wy: win.offsetTop };
    bodyPinch0 = null;
  } else if (bodyPointers.size === 2){
    bodyMode = "pinch";
    const pts = [...bodyPointers.values()];
    const m = _mid(pts[0], pts[1]);
    bodyPinch0 = {
      dist: _dist(pts[0], pts[1]),
      w: win.offsetWidth,
      h: win.offsetHeight,
      left: win.offsetLeft,
      top: win.offsetTop,
      cx: m.x,
      cy: m.y
    };
    bodyDrag0 = null;
  }

  e.preventDefault();
}, { passive:false });

content.addEventListener("pointermove", (e) => {
  if (!bodyPointers.has(e.pointerId)) return;
  if (!isHtmlWindow()) return;
  if (isMax) return;

  bodyPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (bodyMode === "drag" && bodyPointers.size === 1 && bodyDrag0){
    const dx = e.clientX - bodyDrag0.mx;
    const dy = e.clientY - bodyDrag0.my;
    win.style.left = (bodyDrag0.wx + dx) + "px";
    win.style.top  = (bodyDrag0.wy + dy) + "px";
    clampWinToWorkspace(win);
  }

  if (bodyMode === "pinch" && bodyPointers.size === 2 && bodyPinch0){
    const pts = [...bodyPointers.values()];
    const d = _dist(pts[0], pts[1]);
    const m = _mid(pts[0], pts[1]);

    const scale = Math.max(0.2, Math.min(5, d / (bodyPinch0.dist || 1)));
    const minW = 240, minH = 180;

    const newW = Math.max(minW, Math.round(bodyPinch0.w * scale));
    const newH = Math.max(minH, Math.round(bodyPinch0.h * scale));

    const centerDx = m.x - bodyPinch0.cx;
    const centerDy = m.y - bodyPinch0.cy;

    const newLeft = Math.round(bodyPinch0.left + centerDx - (newW - bodyPinch0.w)/2);
    const newTop  = Math.round(bodyPinch0.top  + centerDy - (newH - bodyPinch0.h)/2);

    win.style.width  = newW + "px";
    win.style.height = newH + "px";
    win.style.left   = newLeft + "px";
    win.style.top    = newTop + "px";

    clampWinToWorkspace(win);
    requestDraw();
  }

  e.preventDefault();
}, { passive:false });

content.addEventListener("pointerup", _bodyEnd, { passive:false });
content.addEventListener("pointercancel", _bodyEnd, { passive:false });
// Sécurité : perte de capture => reset (évite fenêtre "bloquée" sur mobile)
content.addEventListener("lostpointercapture", () => {
  try{ bodyPointers.clear(); }catch(e){}
  bodyMode = null; bodyDrag0 = null; bodyPinch0 = null;
});


// Double click titlebar -> maximize/restore
    titlebar.addEventListener("dblclick", () => {
      bringToFront(win);
      if (isMax) restore();
      else maximize();
    });

    // Resize from any border/corner
    function startResize(dir, e){
      bringToFront(win);
      if (isMax) return;
      __wmStartResize(win, dir, e, fitMarginRatio > 0 ? fitAfterLayout : draw);
    }

    content.querySelectorAll(".handle").forEach(h => {
      h.addEventListener("pointerdown", (e) => {
        if (isMax) return;
        startResize(h.dataset.dir, e);
      });
      // Sécurité : si le navigateur perd la capture, on stoppe proprement
      h.addEventListener("lostpointercapture", () => {
        try{ __wmEndResize(); }catch(err){}
      });
    });

    // Pan/zoom inside image (souris + tactile)
// - 1 doigt / clic : pan
// - 2 doigts : pinch zoom (autour du centre des 2 doigts)
    const cvPointers = new Map(); // pointerId -> {x,y} en pixels canvas (dpr)
    let pinch0 = null; // {dist, scale, tx, ty, midx, midy}
    let panActivationTimer = null;
    let singlePanPointerType = "mouse";

    function clearPanActivation(){
      if (panActivationTimer != null) clearTimeout(panActivationTimer);
      panActivationTimer = null;
      state.isPanning = false;
      win.classList.remove("canvas-pan-active");
    }

    function armSinglePointerPan(pointerType){
      const p = [...cvPointers.values()][0];
      if (!p) return;
      clearPanActivation();
      singlePanPointerType = String(pointerType || "mouse");
      state.panStart = { x:p.x, y:p.y, tx:state.tx, ty:state.ty };
      if (singlePanPointerType !== "mouse" && Number(canvasPanHoldMs) > 0){
        panActivationTimer = setTimeout(()=>{
          panActivationTimer = null;
          if (cvPointers.size !== 1) return;
          const current = [...cvPointers.values()][0];
          state.panStart = { x:current.x, y:current.y, tx:state.tx, ty:state.ty };
          state.isPanning = true;
          win.classList.add("canvas-pan-active");
        }, Number(canvasPanHoldMs));
      }
    }

    function _cvPoint(e){
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      return {
        x: (e.clientX - rect.left) * dpr,
        y: (e.clientY - rect.top) * dpr
      };
    }
    function _cvDist(a,b){
      const dx = a.x - b.x, dy = a.y - b.y;
      return Math.hypot(dx, dy);
    }
    function _cvMid(a,b){ return { x:(a.x+b.x)/2, y:(a.y+b.y)/2 }; }

    canvas.addEventListener("pointerdown", (e) => {
      bringToFront(win);
      canvas.setPointerCapture(e.pointerId);

      const p = _cvPoint(e);
      cvPointers.set(e.pointerId, p);

      if (cvPointers.size === 1){
        armSinglePointerPan(e.pointerType);
        pinch0 = null;
      } else if (cvPointers.size === 2){
        clearPanActivation();
        // init pinch
        const pts = [...cvPointers.values()];
        const m = _cvMid(pts[0], pts[1]);
        pinch0 = {
          dist: _cvDist(pts[0], pts[1]),
          scale: state.scale,
          tx: state.tx,
          ty: state.ty,
          midx: m.x,
          midy: m.y
        };
      }

      e.preventDefault();
    });

    canvas.addEventListener("pointermove", (e) => {
      if (!cvPointers.has(e.pointerId)) return;
      cvPointers.set(e.pointerId, _cvPoint(e));

      if (cvPointers.size === 1 && !state.isPanning && singlePanPointerType === "mouse"){
        const p = [...cvPointers.values()][0];
        const dpr = window.devicePixelRatio || 1;
        if (Math.hypot(p.x-state.panStart.x,p.y-state.panStart.y) >= 4*dpr){
          state.panStart = {x:p.x,y:p.y,tx:state.tx,ty:state.ty};
          state.isPanning = true;
          win.classList.add("canvas-pan-active");
        }
      } else if (cvPointers.size === 1 && state.isPanning){
        const p = [...cvPointers.values()][0];
        state.tx = state.panStart.tx + (p.x - state.panStart.x);
        state.ty = state.panStart.ty + (p.y - state.panStart.y);
        draw();
      } else if (cvPointers.size === 2 && pinch0){
        const pts = [...cvPointers.values()];
        const m = _cvMid(pts[0], pts[1]);
        const d = _cvDist(pts[0], pts[1]);

        // 1) translation si le centre bouge
        state.tx = pinch0.tx + (m.x - pinch0.midx);
        state.ty = pinch0.ty + (m.y - pinch0.midy);
        state.scale = pinch0.scale;

        // 2) zoom autour du centre
        const desiredScale = Math.max(0.05, Math.min(40, pinch0.scale * (d / (pinch0.dist || 1))));
        const factor = desiredScale / (pinch0.scale || 1);
        zoomAt(factor, m.x, m.y);
      }

      e.preventDefault();
    });

    function _cvEnd(e){
      if (cvPointers.has(e.pointerId)) cvPointers.delete(e.pointerId);

      if (cvPointers.size === 0){
        clearPanActivation();
        pinch0 = null;
      } else if (cvPointers.size === 1){
        // Après un pincement, le doigt restant doit lui aussi être maintenu
        // avant de pouvoir déplacer globalement le croquis.
        armSinglePointerPan(e.pointerType);
        pinch0 = null;
      }
      e.preventDefault();
    }
    canvas.addEventListener("pointerup", _cvEnd);
    canvas.addEventListener("pointercancel", _cvEnd);
// Sécurité : si la capture est perdue (iOS / changement d'onglet), reset pan/pinch
canvas.addEventListener("lostpointercapture", () => {
  try{ cvPointers.clear(); }catch(e){}
  clearPanActivation();
  pinch0 = null;
});
canvas.addEventListener("edupix-carto-session-reset", () => {
  try{ cvPointers.clear(); }catch(e){}
  clearPanActivation();
  pinch0 = null;
});


// Zoom wheel
    canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      bringToFront(win);

      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const cx = (e.clientX - rect.left) * dpr;
      const cy = (e.clientY - rect.top) * dpr;
      const factor = (e.deltaY < 0) ? 1.15 : (1 / 1.15);
      zoomAt(factor, cx, cy);
    }, { passive:false });

    // Buttons
    bClose.addEventListener("click", () => {
      try{ if (typeof onClose === "function") onClose(); }catch(e){}
      // Si un resize global est en cours sur cette fenêtre, on le stoppe.
      try{ if (typeof __WM !== "undefined" && __WM.resizing && __WM.resizing.win === win) __wmEndResize(); }catch(e){}
      removeFromDock(win);
      win.remove();
    });

    bMax.addEventListener("click", () => {
      bringToFront(win);
      if (isMax) restore();
      else maximize();
    });

    bMin.addEventListener("click", () => minimize());

    // Keep inside on resize
    window.addEventListener("resize", () => {
      if (isMax && !isMin){
        applyMaximizedBounds();
        if (fitMarginRatio > 0) fitAfterLayout(); else draw();
      } else if (!isMin){
        clampWinToWorkspace(win);
        if (fitMarginRatio > 0) fitAfterLayout();
      }
    });

    setMaxIcon();

    return {
      el: win,
      canvas,
      state,
      setImageCanvas(imgCanvas){
        state.imgCanvas = imgCanvas;
        state.imageLayers = null;
        state.logicalWidth = imgCanvas ? imgCanvas.width : 0;
        state.logicalHeight = imgCanvas ? imgCanvas.height : 0;
        fitAfterLayout();
      },
      updateImageCanvas(imgCanvas){
        state.imgCanvas = imgCanvas;
        state.imageLayers = null;
        state.logicalWidth = imgCanvas ? imgCanvas.width : 0;
        state.logicalHeight = imgCanvas ? imgCanvas.height : 0;
        draw();
      },
      setImageLayers(layers, logicalWidth, logicalHeight){
        state.imgCanvas = null;
        state.imageLayers = Array.isArray(layers) ? layers : null;
        state.logicalWidth = Math.max(1, Number(logicalWidth) || 1);
        state.logicalHeight = Math.max(1, Number(logicalHeight) || 1);
        fitAfterLayout();
      },
      updateImageLayers(layers, logicalWidth, logicalHeight){
        state.imgCanvas = null;
        state.imageLayers = Array.isArray(layers) ? layers : null;
        state.logicalWidth = Math.max(1, Number(logicalWidth) || state.logicalWidth || 1);
        state.logicalHeight = Math.max(1, Number(logicalHeight) || state.logicalHeight || 1);
        draw();
      },
      setFitButtonVisible(visible){
        bFit.classList.toggle("hiddenFit", !visible);
        bFit.setAttribute("aria-hidden", visible ? "false" : "true");
        bFit.tabIndex = visible ? 0 : -1;
      },
      redraw(){
        draw();
      },
      fitToContent(){
        fitAfterLayout();
      },
      maximize(){
        maximize();
      },
      minimize(){
        minimize();
      },
      isMaximized(){
        return isMax;
      }
    };
  }

  // --- Helpers: contenu HTML dans une fenêtre sans casser les handles de resize ---
  function getContentHost(winEl){
    const content = winEl.querySelector(".content");
    if (!content) return null;

    let host = content.querySelector(".contentHost");
    if (!host){
      host = document.createElement("div");
      host.className = "contentHost";
      host.style.position = "absolute";
      host.style.inset = "0";
      host.style.zIndex = "2";
      host.style.overflow = "auto";
      host.style.pointerEvents = "auto";
      content.appendChild(host);
    }
    return host;
  }

  function setWindowHtml(winObj, html, opts){
    opts = opts || {};
    const pad = (opts.padding != null) ? opts.padding : "12px";
    const bg  = (opts.background != null) ? opts.background : "#fff";
    const ov  = (opts.overflow != null) ? opts.overflow : "auto";

    const content = winObj.el.querySelector(".content");
    if (content) content.style.padding = "0"; // padding sur le host (sinon ça gêne les handles)

    const host = getContentHost(winObj.el);
    if (winObj.canvas) winObj.canvas.style.display = "none";

    // Fenêtres HTML (cartes, panneaux, comparaison, localisation) :
    // le bouton d'ajustement d'image n'a pas de sens et pouvait être confondu avec
    // une réinitialisation. On le masque sans modifier les fenêtres image/canvas.
    const fitBtn = winObj.el ? winObj.el.querySelector(".titleLeft .iconBtn") : null;
    if (fitBtn){
      fitBtn.classList.add("hiddenFit");
      fitBtn.setAttribute("aria-hidden", "true");
      fitBtn.tabIndex = -1;
    }

    if (host){
      host.style.background = bg;
      host.style.padding = pad;
      host.style.overflow = ov;
      host.innerHTML = html;
      try{ if (typeof applyEduPixSatI18n === "function") applyEduPixSatI18n(host); }catch(e){}
    }
    return host;
  }


// Language selector
(function(){
  "use strict";
  function syncLanguageButtons(){
    const api = window.EDUPIXSAT_I18N;
    if (!api) return;
    const current = api.getLanguage();
    document.querySelectorAll("[data-lang]").forEach(function(btn){
      btn.setAttribute("aria-pressed", btn.getAttribute("data-lang") === current ? "true" : "false");
    });
  }
  function initLanguageSwitch(){
    const api = window.EDUPIXSAT_I18N;
    if (!api) return;
    document.querySelectorAll("[data-lang]").forEach(function(btn){
      btn.addEventListener("click", function(){
        api.setLanguage(btn.getAttribute("data-lang"));
        syncLanguageButtons();
      });
    });
    syncLanguageButtons();
    window.addEventListener("edupixsat:languagechange", syncLanguageButtons);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initLanguageSwitch, {once:true});
  else initLanguageSwitch();
})();
