@@EDUPIXSAT_IMAGE_RENDER@@  function showError(err){
    if (err && err.name === "AbortError") return;
    console.error(err);
    const msg = (err?.message || String(err) || "").toLowerCase();
    appendInfo("\n❌ " + (err?.message || String(err)));
    // Heuristique: erreurs typiques GeoTIFF / rendu => message d'image incompatible
    if (msg.includes("tiff") || msg.includes("geotiff") || msg.includes("unsupported") || msg.includes("invalid") || msg.includes("not supported") || msg.includes("cannot")){
      try{ showCompatHint(); }catch(e){}
    }
  }

  // Fenêtre d'aide : image incompatible
  let lastCompatHintAt = 0;
  function showCompatHint(){
    const now = Date.now();
    if (now - lastCompatHintAt < 2500) return; // anti-spam
    lastCompatHintAt = now;

    // Fenêtre compacte, centrée sur la zone de travail
    const w = 460;
    const h = 150;
    const dockH = (typeof dock !== "undefined" && dock) ? dock.offsetHeight : 0;
    const x = Math.max(10, Math.floor((workspace.clientWidth - w) / 2));
    const y = Math.max(10, Math.floor(((workspace.clientHeight - dockH) - h) / 2));

    const win = createWindow({
      title: "Image incompatible",
      x, y, w, h
    });

    // Message simple (sans boutons) — l'utilisateur peut fermer via la croix.
    setWindowHtml(win, `
      <div style="font-size:13px; line-height:1.4;">
        <b>Image incompatible avec EduPixSat.</b><br>
        Si le problème persiste, ouvrez l'image dans QGIS et exportez-la en suivant la procédure suivante : "Enregistrez sous..." --> "Mode de sortie : données brutes"; "Format : GeoTIFF".
      </div>
    `, { padding: "14px" });
    // S'assure que la fenêtre reste visible
    try{ clampWinToWorkspace(win.el); }catch(e){}
}

  // Message réservé à l'import d'un croquis : une erreur .pix ne doit pas
  // déclencher l'aide GeoTIFF destinée aux images satellite.
  let lastPixCompatHintAt = 0;
  function showPixCompatHint(){
    const now = Date.now();
    if (now - lastPixCompatHintAt < 1000) return;
    lastPixCompatHintAt = now;

    const w = 430;
    const h = 130;
    const dockH = (typeof dock !== "undefined" && dock) ? dock.offsetHeight : 0;
    const x = Math.max(10, Math.floor((workspace.clientWidth - w) / 2));
    const y = Math.max(10, Math.floor(((workspace.clientHeight - dockH) - h) / 2));
    const win = createWindow({ title:"Fichier incompatible", x, y, w, h });
    setWindowHtml(win, `
      <div style="font-size:13px; line-height:1.5;">
        <b>Ce fichier n'est pas un croquis au format EduPixSat.</b><br>
        Sélectionnez un fichier <code>.pix</code> créé ou enregistré avec EduPixSat.
      </div>
    `, { padding:"14px" });
    try{ clampWinToWorkspace(win.el); }catch(e){}
  }



@@EDUPIXSAT_EXPORT_COMMON@@@@EDUPIXSAT_IMAGE_SPECTRAL@@@@EDUPIXSAT_IMAGE_WEB_LOADER@@  let serverCartoLoadInProgress = false;
  let serverCartoLoadSequence = 0;

  function setServerCartoButtonsDisabled(disabled){
    document.querySelectorAll("#serverCartoList button").forEach(button => {
      button.disabled = !!disabled;
    });
  }

  async function loadServerCartoOption(item){
    if (serverCartoLoadInProgress){
      if (typeof toast === "function") toast("Un croquis est déjà en cours de chargement.");
      return false;
    }

    const cartoOpen = !!(classifyWin && classifyWin.el && classifyWin.el.isConnected);
    if (cartoOpen){
      const ok = await confirmNewCarto();
      if (!ok) return false;
    }

    serverCartoLoadInProgress = true;
    const loadId = ++serverCartoLoadSequence;
    const controller = new AbortController();
    setServerCartoButtonsDisabled(true);
    showBusyOverlay("Chargement du croquis en cours...");
    await nextUiFrame();

    const timeoutId = setTimeout(() => controller.abort(), 45000);
    try{
      const response = await fetch(new URL(item.url, window.location.href).href, {
        cache: "default",
        signal: controller.signal
      });
      if (!response.ok) throw new Error(`Chargement impossible (${response.status} ${response.statusText}).`);
      const data = await response.json();
      if (loadId !== serverCartoLoadSequence) return false;

      if (cartoOpen){
        try{ if (cartoHabillageWin && cartoHabillageWin.el && cartoHabillageWin.el.isConnected) cartoHabillageWin.el.remove(); }catch(e){}
        cartoHabillageWin = null;
        try{ if (classifyWin && classifyWin.el && classifyWin.el.isConnected) classifyWin.el.remove(); }catch(e){}
        classifyWin = null;
      }

      await applyCartoPixObject(data);
      if (loadId !== serverCartoLoadSequence) return false;
      return true;
    }catch(err){
      if (err && err.name === "AbortError"){
        throw new Error("Le serveur met trop de temps à répondre. Le chargement du croquis a été interrompu ; vous pouvez réessayer.");
      }
      throw err;
    }finally{
      clearTimeout(timeoutId);
      if (loadId === serverCartoLoadSequence){
        serverCartoLoadInProgress = false;
        setServerCartoButtonsDisabled(false);
        hideBusyOverlay();
      }
    }
  }

@@EDUPIXSAT_IMAGE_WEB_UI@@@@EDUPIXSAT_CLASSIFICATION_UI@@@@EDUPIXSAT_CLASSIFICATION_KMEANS@@@@EDUPIXSAT_CLASSIFICATION_GUIDED@@@@EDUPIXSAT_CARTO_STATE@@  function resetClassificationOptionsToDefault(opts = {}){
    const clearClassCfg = !!opts.clearClassCfg;
    optimizeOn = false;
    supportBandIndex = 0;
    trainingMode = "single";
    pickClassIndex = null;

    if (clearClassCfg){
      classCfg = [];
      classifyOut = null;
    } else if (Array.isArray(classCfg)){
      classCfg.forEach(c => {
        if (c) c.refSamples = [];
      });
    }

    const optBox = $("optimize");
    if (optBox) optBox.checked = false;

    const sb = $("supportBand");
    if (sb){
      sb.value = "0";
      sb.disabled = true;
    }

    const tm = $("trainingMode");
    if (tm) tm.value = "single";

    try{ setRunClassifyEnabled(); }catch(e){}
  }

  function resetEduPixSatForNewImage(opts = {}){
    // Ferme toutes les fenêtres de travail : une nouvelle image repart d'un bureau propre.
    // Deux exceptions ciblées, jamais la règle générale :
    // - la fenêtre "Géolocalisation" est autonome une fois ouverte (coordonnées déjà
    //   calculées, ne relit jamais tiff/mainImage en direct) ;
    // - le croquis (classifyWin / cartoHabillageWin) peut être conservé à la demande
    //   (opts.keepCroquis) pour permettre de charger l'image satellite à superposer
    //   SANS perdre le travail de croquis en cours. Dans ce cas, on préserve aussi
    //   les données dont ces fenêtres dépendent (classifyOut, classCfg, légende),
    //   pas seulement les éléments visuels — sinon la fenêtre resterait affichée
    //   mais orpheline de ses données.
    const keepCroquis = !!opts.keepCroquis;
    try{
      document.querySelectorAll(".win").forEach(el => {
        if (geolocationWin && geolocationWin.el === el) return;
        if (keepCroquis && classifyWin && classifyWin.el === el) return;
        if (keepCroquis && cartoHabillageWin && cartoHabillageWin.el === el) return;
        try{ if (typeof el.__rgbMapCleanup === "function") el.__rgbMapCleanup(); }catch(e){}
        el.remove();
      });
      if (dock) dock.innerHTML = "";
    }catch(e){ debugWarn(e); }

    // États d'image et fenêtres.
    tiff = null;
    mainImage = null;
    currentImageReference = null;
    width = 0; height = 0;
    bandCount = 0; imageCount = 0; samplesPerPixel = 0;
    rgbWinCount = 0;
    rgbWindowEntry = null;
    rgbRenderInProgress = false;
    rgbWindowStack.length = 0;
    bandWindows.clear();
    bandWindowOpening.clear();
    edupixActiveRgbCanvas = null;
    activeRgbRenderConfig = null;
    spectralEnabled = false;
    spectralWin = null;
    classifyCtrlWin = null;
    if (!keepCroquis){
      classifyWin = null;
      cartoHabillageWin = null;
      surfaceEstimateWin = null;
    }

    // États de classification / cartographie.
    resetClassificationOptionsToDefault({ clearClassCfg: !keepCroquis });
    if (!keepCroquis) resetCartoClassificationState();
    // La superposition satellite dépend d'une image RVB visualisée pour
    // l'ancienne image : elle n'a plus de sens pour la nouvelle, même quand
    // le croquis lui-même est conservé. On la décoche systématiquement.
    cartoOverlayEnabled = false;
    try{ refreshCartoOverlayControls(); }catch(e){}

    // Caches liés à l'image précédente.
    try{ bandStatsCache.clear(); }catch(e){}
    try{ bandLabelCache.clear(); }catch(e){}

    // États UI.
    try{
      const stretchSel = $("stretch");
      if (stretchSel) stretchSel.value = "minmax";
      setSpectralButtonState();
      setSpectralUIBlocked(false);
      setClassifyButtonState();
      refreshImageMenusLock();
      refreshAnalyseMenuLock();
    }catch(e){ debugWarn(e); }
  }

@@EDUPIXSAT_CARTO_CORE@@@@EDUPIXSAT_PIX@@
@@EDUPIXSAT_EXPORT_CARTO@@@@EDUPIXSAT_CARTO_EDITOR@@@@EDUPIXSAT_IMAGE_VIEWER@@@@EDUPIXSAT_GEOLOCATION@@