  // =======================
  //  Overlay satellite d'aide à la carto (affichage uniquement)
  // =======================
  let cartoOverlayEnabled = false;
  let cartoOverlayAlpha = 0.30;
  let edupixActiveRgbCanvas = null;
  // Sélection d'une instance de figuré sur le croquis (indépendante des clones)
  let edupixSelectedCartoPointId = null;
  let edupixSelectedCartoTextId = null;
  let edupixSelectionFlashUntil = 0;

  function hasActiveRgbOverlaySource(){
    return !!(isCurrentImageCompatibleWithCarto() && edupixActiveRgbCanvas && edupixActiveRgbCanvas.width && edupixActiveRgbCanvas.height);
  }

  function buildClassifyBaseCanvas(classes){
    const out = document.createElement("canvas");
    out.width = classifyOut.w;
    out.height = classifyOut.h;
    const octx = out.getContext("2d");
    const rgba = getClassificationRgba(classes);
    const imgData = new ImageData(rgba, classifyOut.w, classifyOut.h);
    octx.putImageData(imgData, 0, 0);
    return out;
  }

  function buildClassifyDecorationCanvas(pointSymbols, northObj, cartoTexts, scaleObj=getCartoScale()){
    const out = document.createElement("canvas");
    out.width = classifyOut.w;
    out.height = classifyOut.h;
    const octx = out.getContext("2d");
    const orderedSymbols = clonePointSymbols(pointSymbols);
    orderedSymbols.filter(sym => getCartoSymbolLayerPriority(sym) === 0).forEach(sym => drawPointSymbol(octx, sym, Number(sym.x || 0), Number(sym.y || 0)));
    orderedSymbols.filter(sym => getCartoSymbolLayerPriority(sym) === 1).forEach(sym => drawPointSymbol(octx, sym, Number(sym.x || 0), Number(sym.y || 0)));
    orderedSymbols.filter(sym => getCartoSymbolLayerPriority(sym) === 2).forEach(sym => drawPointSymbol(octx, sym, Number(sym.x || 0), Number(sym.y || 0)));
    cloneCartoTexts(cartoTexts).forEach(txt => drawCartoText(octx, txt, Number(txt.x || 0), Number(txt.y || 0)));
    if (northObj) drawNorthSymbol(octx, northObj, Number(northObj.x || 26), Number(northObj.y || 34));
    if (scaleObj) drawScaleBar(octx, scaleObj);

    // Repère visuel de l'instance sélectionnée (affichage uniquement, jamais exporté).
    const selectedId = String(edupixSelectedCartoPointId || "");
    if (selectedId){
      const selectedSym = orderedSymbols.find(sym => String((sym && sym.id) || "") === selectedId);
      if (selectedSym) drawCartoSelectedPointMarker(octx, selectedSym);
    }
    const selectedTextId=String(edupixSelectedCartoTextId || "");
    if (selectedTextId){
      const selectedText=cloneCartoTexts(cartoTexts).find(txt=>String((txt && txt.id) || "")===selectedTextId);
      if (selectedText) drawCartoSelectedTextMarker(octx,selectedText);
    }

    return out;
  }

  function buildClassifyDisplayLayers(pointSymbols, northObj, cartoTexts, classes, scaleObj=getCartoScale()){
    const layers = [{ canvas:buildClassifyBaseCanvas(classes), alpha:1, smoothing:false }];

    // La source conserve sa résolution propre. Le gestionnaire de fenêtre la
    // projette directement dans les coordonnées du croquis : pas de copie à
    // 800 px, donc les détails restent disponibles lorsqu'on zoome.
    if (cartoOverlayEnabled && hasActiveRgbOverlaySource()){
      layers.push({
        canvas:edupixActiveRgbCanvas,
        alpha:Math.max(0, Math.min(1, Number(cartoOverlayAlpha || 0))),
        smoothing:true
      });
    }
    layers.push({ canvas:buildClassifyDecorationCanvas(pointSymbols, northObj, cartoTexts, scaleObj), alpha:1, smoothing:true });
    return { layers, width:classifyOut.w, height:classifyOut.h };
  }

  // Repli compatible pour les contextes qui attendraient encore un canvas unique.
  function buildClassifyDisplayCanvas(pointSymbols, northObj, cartoTexts, classes, scaleObj=getCartoScale()){
    const display = buildClassifyDisplayLayers(pointSymbols, northObj, cartoTexts, classes, scaleObj);
    const out = document.createElement("canvas");
    out.width = display.width;
    out.height = display.height;
    const octx = out.getContext("2d");
    display.layers.forEach(layer => {
      octx.save();
      octx.globalAlpha = layer.alpha;
      octx.imageSmoothingEnabled = !!layer.smoothing;
      octx.drawImage(layer.canvas, 0, 0, out.width, out.height);
      octx.restore();
    });
    return out;
  }

  function refreshCartoOverlayControls(){
    if (!classifyWin || !classifyWin.el || !classifyWin.el.isConnected) return;
    const box = classifyWin.el.querySelector("#cartoOverlayBox");
    const toggle = classifyWin.el.querySelector("#cartoOverlayToggle");
    const range = classifyWin.el.querySelector("#cartoOverlayAlpha");
    const available = hasActiveRgbOverlaySource();

    if (box) box.style.opacity = available ? "1" : "0.55";
    if (toggle) toggle.disabled = !available;
    if (range) range.disabled = !available || !cartoOverlayEnabled;
    if (!available && toggle){
      toggle.checked = false;
      cartoOverlayEnabled = false;
    }
    if (toggle) toggle.checked = !!cartoOverlayEnabled;
    if (range) range.value = String(cartoOverlayAlpha ?? 0.30);
  }

  function refreshOpenCartoOverlayIfNeeded(){
    try{ refreshCartoOverlayControls(); }catch(e){}
    if (!(classifyWin && classifyWin.el && classifyWin.el.isConnected)) return;
    refreshClassifyWindowView(null, {
      enablePointDrag:true,
      onPointSymbolsChange:(pts)=>{ window.__lastClsPointSymbols = clonePointSymbols(pts); },
      onCartoTextsChange:(txts)=>{ window.__lastClsCartoTexts = cloneCartoTexts(txts); },
      onNorthChange:(north)=>{ window.__lastClsNorth = north ? { ...north } : null; }
    });
  }
