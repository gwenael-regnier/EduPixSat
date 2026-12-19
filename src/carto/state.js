  function getCartoTitle(){
    return String(window.__lastClsTitle || "").trim();
  }

  function normalizeCartoSource(value){
    return String(value == null ? "" : value).replace(/\r\n?/g, "\n").trim();
  }

  function getCartoSource(){
    return normalizeCartoSource(window.__lastClsSource);
  }

  function getCartoLegendRows(){
    const rows = Array.isArray(window.__lastClsLegendRows) ? window.__lastClsLegendRows : [];
    if (rows.length) return rows;
    return classCfg.map((c, i) => ({ type:"class", classIndex:i }));
  }

  function resetClassificationCorrectionSessionState(){
    const correctionState = window.EduPixSatCorrection;
    if (correctionState){
      try{ if (typeof correctionState.closeUi === "function") correctionState.closeUi(); }catch(e){}
      correctionState.closeUi = null;
      correctionState.sessionActive = false;
      correctionState.originalMap = null;
      correctionState.changedPixels = new Set();
    }
  }

  function invalidateCartoEditingSession(){
    window.__cartoEditingSessionId = Number(window.__cartoEditingSessionId || 0) + 1;
    resetClassificationCorrectionSessionState();
    try{
      if (classifyWin && classifyWin.canvas && typeof classifyWin.canvas.dispatchEvent === "function"){
        classifyWin.canvas.dispatchEvent(new Event("edupix-carto-session-reset"));
      }
    }catch(e){}
    try{
      if (typeof document !== "undefined" && typeof document.querySelectorAll === "function"){
        document.querySelectorAll('.win[data-carto-edit-session]').forEach(el=>{
          try{ removeFromDock(el); }catch(e){}
          try{ el.remove(); }catch(e){}
        });
      }
    }catch(e){}
    cartoHabillageWin = null;
    edupixSelectedCartoPointId = null;
    edupixSelectedCartoTextId = null;
    edupixSelectionFlashUntil = 0;
  }

  function resetCartoClassificationState(){
    invalidateCartoEditingSession();
    if (surfaceEstimateWin && surfaceEstimateWin.el){ try{ surfaceEstimateWin.el.remove(); }catch(e){} }
    surfaceEstimateWin = null;
    window.__lastClsTitle = "";
    window.__lastClsSubtitles = [];
    window.__lastClsLegendRows = [];
    window.__lastClsPointSymbols = [];
    window.__lastClsCartoTexts = [];
    window.__lastClsNorth = null;
    window.__lastClsScale = null;
    window.__lastClsGeoReference = null;
    cartoImageFingerprint = null;
    window.__lastClsSource = "";
    edupixSelectedCartoPointId = null;
    edupixSelectedCartoTextId = null;
    edupixSelectionFlashUntil = 0;
    cartoOverlayEnabled = false;
    cartoOverlayAlpha = 0.30;
  }
