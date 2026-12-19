  function fillBandSelects(n) {
    const make = (sel) => {
      sel.innerHTML = "";
      for (let i = 0; i < n; i++) {
        const opt = document.createElement("option");
        opt.value = i;
        opt.textContent = `B${i + 1}`;
        sel.appendChild(opt);
      }
      sel.disabled = (n === 0);
    };
    make(selR); make(selG); make(selB);

    if (n >= 4) { selR.value = 3; selG.value = 2; selB.value = 1; }
    else if (n >= 3) { selR.value = 0; selG.value = 1; selB.value = 2; }
    else if (n === 2) { selR.value = 0; selG.value = 1; selB.value = 1; }
    else if (n === 1) { selR.value = 0; selG.value = 0; selB.value = 0; }

    $("openBand1").disabled = (n < 1);
    $("openBand2").disabled = (n < 2);
    $("openBand3").disabled = (n < 3);
  }

  // Stretch
  function percentileApprox(arr, p, step = 80){
    const sample = [];
    for (let i = 0; i < arr.length; i += step) sample.push(arr[i]);
    sample.sort((a, b) => a - b);
    const idx = Math.max(0, Math.min(sample.length - 1, Math.floor(p * (sample.length - 1))));
    return sample[idx];
  }
  // Moyenne + écart-type (échantillonnés) — utile pour un stretch type QGIS : µ ± k·σ
  // On échantillonne (step) pour rester fluide sur de grandes images.
  function meanStdApprox(arr, step = 80){
    let n = 0;
    let mean = 0;
    let M2 = 0; // somme des carrés des écarts (Welford)
    for (let i = 0; i < arr.length; i += step){
      const x = arr[i];
      if (!Number.isFinite(x)) continue;
      n++;
      const d = x - mean;
      mean += d / n;
      const d2 = x - mean;
      M2 += d * d2;
    }
    if (n < 2) return { mean: (n===1 ? mean : 0), std: 0, n };
    const variance = M2 / (n - 1);
    const std = Math.sqrt(Math.max(0, variance));
    return { mean, std, n };
  }
    function computeStretch(arr, mode){
    // 1) Min/Max brut
    if (mode === "minmax"){
      let mn = Infinity, mx = -Infinity;
      for (let i = 0; i < arr.length; i++){
        const v = arr[i];
        if (!Number.isFinite(v)) continue;
        if (v < mn) mn = v;
        if (v > mx) mx = v;
      }
      if (!(mx > mn)) { mn = 0; mx = 1; }
      return { mn, mx };
    }

    // 2) Stretch "QGIS-like" : moyenne ± k·écart-type
    // mode attendu : "meanstd2", "meanstd3", "meanstd2.5", ...
    if (typeof mode === "string" && mode.startsWith("meanstd")){
      const m = mode.match(/^meanstd([0-9]+(?:\.[0-9]+)?)$/);
      const k = m ? parseFloat(m[1]) : 2;
      const st = meanStdApprox(arr, 80);
      let mn = st.mean - k * st.std;
      let mx = st.mean + k * st.std;
      if (!(mx > mn)) { mn = 0; mx = 1; }
      return { mn, mx };
    }

    // 3) "Optimisé" : percentiles 2% / 98% (approx)
    const mn = percentileApprox(arr, 0.02);
    const mx = percentileApprox(arr, 0.98);
    if (!(mx > mn)) return { mn: 0, mx: 1 };
    return { mn, mx };
  }

  // Alias kept for step3 pixel module
  function computeStretchStats(arr, mode){
    return computeStretch(arr, mode);
  }

    function scaleToByte(v, mn, mx){
    const t = (v - mn) / (mx - mn);
    const c = Math.max(0, Math.min(1, t));
    return (c * 255) | 0;
  }

  async function loadGeoTIFF(file){
    // Chargement d'une nouvelle image = retour à un état propre, comme au lancement.
    // Cela évite de réutiliser par erreur les anciennes bandes, l'ancien stretch,
    // les anciennes références de classification ou les anciennes fenêtres RVB.
    // La confirmation "vous avez déjà une image en mémoire" est déjà gérée par
    // confirmNewImage() à chaque point d'entrée (menu, glisser-déposer, liste
    // serveur, URL) — on ne la refait pas ici, sinon elle apparaît en double.
    const keepCroquis = !!((classifyWin && classifyWin.el && classifyWin.el.isConnected) ||
                            (cartoHabillageWin && cartoHabillageWin.el && cartoHabillageWin.el.isConnected));
    try{ resetEduPixSatForNewImage({ keepCroquis }); }catch(e){ debugWarn(e); }
    resetImageInfoState();
    if (typeof GeoTIFF === "undefined") throw new Error("GeoTIFF undefined (lib non chargée).");

    updateImageInfoState({
      fileName: file.name,
      sizeMb: Math.round(file.size / (1024 * 1024)),
      loaded: false
    });

    const ab = await file.arrayBuffer();
    tiff = await GeoTIFF.fromArrayBuffer(ab);

    imageCount = await tiff.getImageCount();
    mainImage = await tiff.getImage(0);

    width = mainImage.getWidth();
    height = mainImage.getHeight();
    samplesPerPixel = mainImage.getSamplesPerPixel();

    if (samplesPerPixel && samplesPerPixel > 1){
      bandMode = "samples";
      bandCount = samplesPerPixel;
    } else if (imageCount && imageCount > 1){
      bandMode = "pages";
      bandCount = imageCount;
    } else {
      bandMode = "samples";
      bandCount = 1;
    }

    // L'ArrayBuffer est déjà en mémoire pour GeoTIFF.js : l'empreinte ne relit
    // pas le fichier et n'entraîne aucun décodage raster supplémentaire.
    currentImageReference = await buildCurrentImageReference(ab, mainImage, {
      width, height, bandCount, samplesPerPixel, imageCount
    });

    fillBandSelects(bandCount);

    // Valeurs par défaut à chaque nouvelle image.
    // Ce bloc effaçait classifyOut/classCfg sans condition, indépendamment du
    // premier nettoyage (resetEduPixSatForNewImage) — c'est ce qui annulait la
    // préservation du croquis juste après : le croquis restait affiché
    // (dernier bitmap dessiné), mais ses données réelles disparaissaient, donc
    // plus rien ne pouvait se redessiner (superposition comprise).
    try{
      const stretchSel = $("stretch");
      if (stretchSel) stretchSel.value = "minmax";
      resetClassificationOptionsToDefault({ clearClassCfg: !keepCroquis });
      if (!keepCroquis) resetCartoClassificationState();
      bandStatsCache.clear();
      bandLabelCache.clear();
    }catch(e){ debugWarn(e); }

    updateImageInfoState({
      loaded: true,
      width,
      height,
      bandMode,
      bandCount
    });
    refreshImageMenusLock();
    refreshCartoImageDependentControls();
  }

  @@EDUPIXSAT_EXAMPLE_LISTS@@

  function inferFileNameFromUrl(url){
    try{
      const u = new URL(url, window.location.href);
      const raw = (u.pathname.split("/").pop() || "image-web.tif").trim();
      return raw || "image-web.tif";
    }catch(e){
      return "image-web.tif";
    }
  }

  async function loadGeoTIFFfromUrl(url, friendlyName, options = {}){
    const raw = String(url || "").trim();
    if (!raw) throw new Error("Veuillez saisir un lien vers une image GeoTIFF.");

    const absoluteUrl = new URL(raw, window.location.href).href;
    // Les liens saisis par l'utilisateur conservent le comportement historique.
    // Seules les images de la liste intégrée peuvent autoriser le cache HTTP.
    const cacheMode = options.cacheMode === "default" ? "default" : "no-store";
    const response = await fetch(absoluteUrl, { mode: "cors", cache: cacheMode, signal: options.signal });
    if (!response.ok){
      throw new Error(`Téléchargement impossible (${response.status} ${response.statusText}).`);
    }

    const totalHeader = Number(response.headers.get("content-length"));
    const total = Number.isFinite(totalHeader) && totalHeader > 0 ? totalHeader : 0;
    let blob;

    if (response.body && typeof response.body.getReader === "function"){
      const reader = response.body.getReader();
      const chunks = [];
      let loaded = 0;
      try{
        // La barre n’apparaît qu’à la réception du premier bloc :
        // pas de faux départ indéterminé ni de retour visuel à 0 %.
        while (true){
          const { done, value } = await reader.read();
          if (done) break;
          if (value && value.byteLength){
            chunks.push(value);
            loaded += value.byteLength;
            if (typeof options.onProgress === "function") options.onProgress(loaded, total);
          }
        }
      }finally{
        try{ reader.releaseLock(); }catch(e){}
      }
      blob = new Blob(chunks, { type: response.headers.get("content-type") || "image/tiff" });
    }else{
      if (typeof options.onProgress === "function") options.onProgress(0, total);
      blob = await response.blob();
      if (typeof options.onProgress === "function") options.onProgress(blob.size, total || blob.size);
    }

    const type = (blob.type || "").toLowerCase();
    const fileName = friendlyName || inferFileNameFromUrl(absoluteUrl);
    const extOk = /\.(tif|tiff)$/i.test(fileName);
    const mimeOk = type.includes("tif");
    if (!extOk && type && !mimeOk){
      throw new Error("Le lien ne semble pas pointer vers un fichier GeoTIFF (.tif ou .tiff).");
    }

    const file = new File([blob], fileName, { type: blob.type || "image/tiff" });
    await loadGeoTIFF(file);
    return absoluteUrl;
  }

  async function guardedLoadFromUrl(url, friendlyName){
    if (tiff !== null){
      const ok = await confirmNewImage();
      if (!ok) return false;
    }
    await loadGeoTIFFfromUrl(url, friendlyName);
    return true;
  }

  async function readBand(bandIndex){
    if (bandMode === "samples"){
      const rasters = await mainImage.readRasters({ samples: [bandIndex], interleave: false });
      return rasters[0];
    } else {
      const img = await tiff.getImage(bandIndex);
      const rasters = await img.readRasters({ interleave: false });
      return rasters[0];
    }
  }
