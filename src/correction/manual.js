// === correction manuelle de classification ===
window.EduPixSatCorrection = {
  mode: "pixel", // pixel | grappe | nettoyage
  sessionActive: false,
  originalMap: null,
  changedPixels: new Set(),
  closeUi: null
};

function installClassificationCorrection(winObj, legend){
  if (!winObj || !winObj.canvas || !legend || !classifyOut || !(classifyOut.classMap instanceof Uint16Array)) return;
  const state = window.EduPixSatCorrection;
  const openBtn = legend.querySelector("#btnCorrectClassification");
  const panel = legend.querySelector("#classificationCorrectionPanel");
  const targetRow = legend.querySelector("#classificationCorrectionTargetRow");
  const target = legend.querySelector("#classificationCorrectionTarget");
  const help = legend.querySelector("#classificationCorrectionHelp");
  const count = legend.querySelector("#classificationCorrectionCount");
  const validate = legend.querySelector("#classificationCorrectionValidate");
  const cancel = legend.querySelector("#classificationCorrectionCancel");
  const modeButtons = [...legend.querySelectorAll("[data-correction-mode]")];
  if (!openBtn || !panel || !target) return;

  const panelHomeParent = panel.parentNode;
  const panelHomeNext = panel.nextSibling;
  let correctionWin = null;
  let cleanupDraft = null;
  let cleanupAppliedCount = 0;
  let sessionLayoutIsMobile = false;
  let layoutChangeWarned = false;

  if (correctionResizeHandler) window.removeEventListener("resize", correctionResizeHandler);
  correctionResizeHandler = ()=>{
    if (!state.sessionActive || layoutChangeWarned) return;
    if (isMobileCartoLayout() !== sessionLayoutIsMobile){
      layoutChangeWarned = true;
      toast("La taille de l'écran a changé : termine cette correction (Valider/Annuler) puis rouvre-la si besoin.");
    }
  };
  window.addEventListener("resize", correctionResizeHandler);

  function openCorrectionFloatingWindow(){
    if (!isMobileCartoLayout()) return;
    if (correctionWin && correctionWin.el && correctionWin.el.isConnected){
      bringToFront(correctionWin.el);
      return;
    }
    correctionWin = createWindow({
      title: "Corriger la classification",
      x: 10,
      y: Math.max(56, (workspace.clientHeight || 600) - 360),
      w: Math.min(320, (workspace.clientWidth || 360) - 20),
      h: Math.min(360, (workspace.clientHeight || 600) - 90),
      onClose: ()=>{
        correctionWin = null;
        if (state.sessionActive) performCancel();
      }
    });
    const host = setWindowHtml(correctionWin, `<div id="classificationCorrectionMount"></div>`);
    host.querySelector("#classificationCorrectionMount").appendChild(panel);
    panel.style.margin = "0";
  }

  function closeCorrectionFloatingWindow(){
    if (panelHomeParent) panelHomeParent.insertBefore(panel, panelHomeNext);
    panel.style.margin = "0";
    if (correctionWin && correctionWin.el){
      const floating = correctionWin;
      correctionWin = null;
      try{ floating.el.remove(); }catch(error){}
    }
  }

  function refreshCorrectionTargetOptions(){
    const previousIndex = Number(target.value);
    target.innerHTML = classCfg.map((c, i)=>`<option value="${i}">${escapeHtml(c.label || ("Classe " + (i+1)))}</option>`).join("");
    if (Number.isInteger(previousIndex) && previousIndex >= 0 && previousIndex < classCfg.length) target.value = String(previousIndex);
    else if (classCfg.length) target.value = "0";
  }
  refreshCorrectionTargetOptions();

  function cleanupVertices(){
    return cleanupDraft ? cleanupDraft.getVertices() : [];
  }

  function cleanupClosed(){
    return !!(cleanupDraft && cleanupDraft.isClosed());
  }

  function updateUi(){
    const pointCount = cleanupVertices().length;
    const labels = {
      pixel:"Clique sur un pixel isolé à remplacer.",
      grappe:"Clique sur une grappe : tous les pixels connectés de même classe seront remplacés.",
      nettoyage: cleanupClosed()
        ? "Application de la zone…"
        : pointCount >= 3
          ? "Touchez le premier point pour fermer la zone."
          : pointCount === 0 && cleanupAppliedCount > 0
            ? "Zone corrigée — tracez une autre zone ou validez la session."
          : "Posez au moins trois points, puis touchez le premier point pour fermer la zone."
    };
    help.textContent = (typeof tLegacy === "function") ? tLegacy(labels[state.mode]) : labels[state.mode];
    targetRow.style.display = "block";
    modeButtons.forEach(button=>{
      const active = button.dataset.correctionMode === state.mode;
      button.style.background = active ? "#111" : "#fff";
      button.style.color = active ? "#fff" : "#111";
    });
    if (state.originalMap){
      state.changedPixels = new Set();
      for (let i=0; i<classifyOut.classMap.length; i++) if (classifyOut.classMap[i] !== state.originalMap[i]) state.changedPixels.add(i);
    }
    const n = state.changedPixels.size;
    count.textContent = (typeof tLegacy === "function") ? tLegacy(`${n} pixel${n > 1 ? "s" : ""} modifié${n > 1 ? "s" : ""}`) : `${n} pixel${n > 1 ? "s" : ""} modifié${n > 1 ? "s" : ""}`;
    validate.disabled = false;
  }

  function refreshMap(){
    classifyOut.rgba = renderClassificationRgbaFromMap(classifyOut.classMap, classCfg);
    refreshClassifyWindowView(null, {
      enablePointDrag:true,
      onPointSymbolsChange:(pts)=>{ window.__lastClsPointSymbols = clonePointSymbols(pts); },
      onCartoTextsChange:(txts)=>{ window.__lastClsCartoTexts = cloneCartoTexts(txts); },
      onNorthChange:(north)=>{ window.__lastClsNorth = north ? { ...north } : null; }
    });
  }

  function setPixel(index, newClass){
    if (index < 0 || index >= classifyOut.classMap.length || classifyOut.classMap[index] === newClass) return;
    classifyOut.classMap[index] = newClass;
    state.changedPixels.add(index);
  }

  function correctPixel(x, y){
    setPixel(y * classifyOut.w + x, Number(target.value));
  }

  function correctCluster(x, y){
    const w = classifyOut.w, h = classifyOut.h, map = classifyOut.classMap;
    const start = y*w+x, source = map[start], dest = Number(target.value);
    if (source === dest) return;
    const seen = new Uint8Array(map.length), stack = [start];
    seen[start] = 1;
    while (stack.length){
      const idx = stack.pop(), px = idx % w, py = (idx / w) | 0;
      setPixel(idx, dest);
      for (let dy=-1; dy<=1; dy++) for (let dx=-1; dx<=1; dx++){
        if (!dx && !dy) continue;
        const nx=px+dx, ny=py+dy;
        if (nx<0 || ny<0 || nx>=w || ny>=h) continue;
        const ni=ny*w+nx;
        if (!seen[ni] && map[ni] === source){ seen[ni]=1; stack.push(ni); }
      }
    }
  }

  function correctCleanupPolygon(points){
    const w = classifyOut.w, h = classifyOut.h, dest = Number(target.value);
    const bounds = cartoPolygonBounds(points, w, h);
    if (!bounds) return;
    // La boîte est élargie d'un pixel afin d'inclure les cellules seulement
    // touchées par un segment posé exactement sur leur bord.
    const minX=Math.max(0,bounds.minX-1),maxX=Math.min(w-1,bounds.maxX+1);
    const minY=Math.max(0,bounds.minY-1),maxY=Math.min(h-1,bounds.maxY+1);
    for (let py = minY; py <= maxY; py++){
      for (let px = minX; px <= maxX; px++){
        if (cartoPolygonTouchesPixel(px, py, points)) setPixel(py * w + px, dest);
      }
    }
  }

  function toImagePoint(event){
    const rect=winObj.canvas.getBoundingClientRect(), dpr=window.devicePixelRatio||1;
    const cx=(event.clientX-rect.left)*dpr, cy=(event.clientY-rect.top)*dpr;
    return {x:Math.floor((cx-winObj.state.tx)/winObj.state.scale), y:Math.floor((cy-winObj.state.ty)/winObj.state.scale)};
  }

  function clearCleanupPolygon(){
    if (!cleanupDraft) return;
    const draft = cleanupDraft;
    cleanupDraft = null;
    draft.destroy();
  }

  function startCleanupPolygon(){
    clearCleanupPolygon();
    if (!state.sessionActive || state.mode !== "nettoyage") return;
    const color = (classCfg[Number(target.value)] && classCfg[Number(target.value)].color) || "#777777";
    cleanupDraft = startCartoPolygonDraft(winObj, {
      color,
      fillOpacity:0.18,
      onChange:()=>updateUi(),
      onComplete:(vertices, controller)=>{
        controller.destroy();
        if (cleanupDraft === controller) cleanupDraft = null;
        if (!state.sessionActive || state.mode !== "nettoyage") return;
        correctCleanupPolygon(vertices);
        cleanupAppliedCount++;
        refreshMap();
        // Le polygone a rempli son rôle local : on le retire et on prépare
        // immédiatement une nouvelle zone, tandis que Valider/Annuler reste
        // le choix global pour toute la session de correction.
        startCleanupPolygon();
      },
      onCancel:()=>{
        cleanupDraft = null;
        if (state.sessionActive && state.mode === "nettoyage") updateUi();
      }
    });
    updateUi();
  }

  // Pixel et Grappe conservent la distinction tap/glissé afin de laisser le
  // pan et le pincement fonctionner. Nettoyage est entièrement pris en charge
  // par le moteur polygonal commun.
  let pendingTap = null;
  const TAP_TOLERANCE_MOUSE = 6;
  const TAP_TOLERANCE_TOUCH = 14;

  function onCorrectionPointerDown(event){
    if (!state.sessionActive || state.mode === "nettoyage" || event.button !== 0){ pendingTap = null; return; }
    if (pendingTap){ pendingTap = null; return; }
    pendingTap = {id:event.pointerId, x:event.clientX, y:event.clientY, touch:!!(event.pointerType && event.pointerType !== "mouse")};
  }

  function onCorrectionPointerUp(event){
    if (!state.sessionActive || state.mode === "nettoyage" || !pendingTap || pendingTap.id !== event.pointerId){ pendingTap = null; return; }
    const tap = pendingTap;
    pendingTap = null;
    const tolerance = tap.touch ? TAP_TOLERANCE_TOUCH : TAP_TOLERANCE_MOUSE;
    if (Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > tolerance) return;
    const point=toImagePoint(event);
    if(point.x<0||point.y<0||point.x>=classifyOut.w||point.y>=classifyOut.h) return;
    if(state.mode==="pixel") correctPixel(point.x,point.y);
    else correctCluster(point.x,point.y);
    refreshMap();
    updateUi();
  }

  winObj.canvas.addEventListener("pointerdown", onCorrectionPointerDown);
  winObj.canvas.addEventListener("pointerup", onCorrectionPointerUp);
  winObj.canvas.addEventListener("pointercancel", ()=>{ pendingTap=null; });
  target.addEventListener("change", ()=>{
    if (cleanupDraft){
      const color = (classCfg[Number(target.value)] && classCfg[Number(target.value)].color) || "#777777";
      cleanupDraft.setColor(color);
    }
  });

  openBtn.addEventListener("click", async ()=>{
    if (state.sessionActive) return;
    const ok = await guardClassifyEditSession("correction");
    if (!ok) return;
    refreshCorrectionTargetOptions();
    state.sessionActive=true;
    state.originalMap=new Uint16Array(classifyOut.classMap);
    state.changedPixels=new Set();
    cleanupAppliedCount=0;
    sessionLayoutIsMobile = isMobileCartoLayout();
    layoutChangeWarned = false;
    if (typeof winObj.__setCartoLegendOpen === "function") winObj.__setCartoLegendOpen(false);
    panel.style.display="block";
    openBtn.textContent=(typeof tLegacy === "function") ? tLegacy("Correction en cours…") : "Correction en cours…";
    openBtn.disabled=true;
    openCorrectionFloatingWindow();
    if (state.mode === "nettoyage") startCleanupPolygon();
    else updateUi();
  });

  modeButtons.forEach(button=>button.addEventListener("click",()=>{
    const nextMode=button.dataset.correctionMode;
    if (state.mode === nextMode) return;
    clearCleanupPolygon();
    pendingTap=null;
    state.mode=nextMode;
    if (state.sessionActive && state.mode === "nettoyage") startCleanupPolygon();
    else updateUi();
  }));

  validate.addEventListener("click",()=>{
    // En Nettoyage, chaque polygone fermé a déjà été appliqué à la carte de
    // travail. Valider conserve l'ensemble de la session, abandonne un tracé
    // incomplet et ferme le panneau comme dans les modes Pixel et Grappe.
    clearCleanupPolygon();
    pendingTap=null;
    state.sessionActive=false;
    state.originalMap=null;
    state.changedPixels=new Set();
    cleanupAppliedCount=0;
    panel.style.display="none";
    openBtn.textContent=(typeof tLegacy === "function") ? tLegacy("Corriger la classification") : "Corriger la classification";
    openBtn.disabled=false;
    closeCorrectionFloatingWindow();
    if (surfaceEstimateWin && surfaceEstimateWin.el && surfaceEstimateWin.el.isConnected) openSurfaceEstimateWindow();
    toast((typeof tLegacy === "function") ? tLegacy("Corrections validées.") : "Corrections validées.");
  });

  function performCancel(){
    clearCleanupPolygon();
    pendingTap=null;
    if(state.originalMap) classifyOut.classMap=new Uint16Array(state.originalMap);
    state.sessionActive=false;
    state.originalMap=null;
    state.changedPixels=new Set();
    cleanupAppliedCount=0;
    panel.style.display="none";
    openBtn.textContent=(typeof tLegacy === "function") ? tLegacy("Corriger la classification") : "Corriger la classification";
    openBtn.disabled=false;
    closeCorrectionFloatingWindow();
    refreshMap();
    toast((typeof tLegacy === "function") ? tLegacy("Corrections annulées.") : "Corrections annulées.");
  }

  state.closeUi = ()=>{
    clearCleanupPolygon();
    pendingTap=null;
    cleanupAppliedCount=0;
    panel.style.display="none";
    openBtn.textContent=(typeof tLegacy === "function") ? tLegacy("Corriger la classification") : "Corriger la classification";
    openBtn.disabled=false;
    closeCorrectionFloatingWindow();
  };
  cancel.addEventListener("click", performCancel);

  const onCorrectionLanguageChange = ()=>{
    if (!winObj.canvas || !winObj.canvas.isConnected){
      window.removeEventListener("edupixsat:languagechange", onCorrectionLanguageChange);
      return;
    }
    try{
      refreshCorrectionTargetOptions();
      if (window.EDUPIXSAT_I18N) window.EDUPIXSAT_I18N.apply(panel);
      updateUi();
      openBtn.textContent = state.sessionActive
        ? ((typeof tLegacy === "function") ? tLegacy("Correction en cours…") : "Correction en cours…")
        : ((typeof tLegacy === "function") ? tLegacy("Corriger la classification") : "Corriger la classification");
    }catch(error){}
  };
  window.addEventListener("edupixsat:languagechange", onCorrectionLanguageChange);
}
