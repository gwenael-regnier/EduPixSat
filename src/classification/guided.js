  // =======================
  //  ETAPE 4 : CLASSIFICATION GUIDÉE (1 pixel ou plusieurs pixels de référence par classe)
  // =======================
  // `visible` pilote la légende ; `mapVisible` pilote le rendu du croquis.
  let classCfg = []; // [{label,color,visible,mapVisible,fillPattern,refVec:Uint8Array|null, refTex?:number, refSamples?:Array}]
let optimizeOn = false;
let geolocationWin = null; // fenêtre "Géolocalisation" : autonome une fois ouverte, peut survivre au chargement d'une nouvelle image
@@EDUPIXSAT_CORRECTION_STATE@@  let supportBandIndex = 0; // bande d’appui pour l’optimisation
  let trainingMode = "single"; // "single" = comportement actuel ; "multi" = moyenne de plusieurs pixels
  let pickClassIndex = null;
  let classifyWin = null; // window showing classified map
  let classifyOut = null; // {w,h,rgba,legend}
  // Mémo du titre de la dernière classification (utile après fermeture de la fenêtre de paramétrage)
  window.__lastClsTitle = window.__lastClsTitle || "";
  window.__lastClsSubtitles = Array.isArray(window.__lastClsSubtitles) ? window.__lastClsSubtitles : [];
  window.__lastClsLegendRows = Array.isArray(window.__lastClsLegendRows) ? window.__lastClsLegendRows : [];
  window.__lastClsPointSymbols = Array.isArray(window.__lastClsPointSymbols) ? window.__lastClsPointSymbols : [];
  window.__lastClsCartoTexts = Array.isArray(window.__lastClsCartoTexts) ? window.__lastClsCartoTexts : [];
  window.__lastClsNorth = window.__lastClsNorth && typeof window.__lastClsNorth === "object" ? window.__lastClsNorth : null;
  window.__lastClsScale = window.__lastClsScale && typeof window.__lastClsScale === "object" ? window.__lastClsScale : null;
  window.__lastClsGeoReference = window.__lastClsGeoReference && typeof window.__lastClsGeoReference === "object" ? window.__lastClsGeoReference : null;
  window.__lastClsSource = typeof window.__lastClsSource === "string" ? window.__lastClsSource : "";
  let cartoHabillageWin = null;
  let surfaceEstimateWin = null;

  function defaultPalette(k){
    // Palette simple, lisible (sans dépendance). 8 couleurs max.
    const pal = ["#007aff","#34c759","#ff9500","#ff3b30","#af52de","#5ac8fa","#ffcc00","#8e8e93"];
    return Array.from({length:k}, (_,i)=> pal[i%pal.length]);
  }

  function defaultClassLabel(i){
    const fr = `Classe ${i+1}`;
    return (typeof tLegacy === "function") ? tLegacy(fr) : fr;
  }

  function displayClassLabel(c, i){
    const label = c && c.label ? String(c.label) : "";
    // Only translate untouched generated defaults; user-entered labels stay verbatim.
    if (/^(Classe|Class)\s+\d+$/.test(label)) return defaultClassLabel(i);
    return label || defaultClassLabel(i);
  }

  function averageTrainingSamples(samples){
    if (!Array.isArray(samples) || !samples.length) return null;
    const acc = new Float64Array(bandCount);
    let texAcc = 0;
    for (const s of samples){
      const v = s && s.vec;
      if (!v || v.length < bandCount) continue;
      for (let b=0;b<bandCount;b++) acc[b] += Number(v[b] || 0);
      texAcc += Number((s && s.tex) || 0);
    }
    const n = samples.length;
    const vec = new Uint8Array(bandCount);
    for (let b=0;b<bandCount;b++) vec[b] = Math.max(0, Math.min(255, Math.round(acc[b] / n)));
    const tex = Math.max(0, Math.min(255, Math.round(texAcc / n)));
    return { vec, tex, n };
  }

  function finalizeTrainingClass(idx, silent=false){
    if (idx === null || idx === undefined || !classCfg[idx]) return false;
    const samples = Array.isArray(classCfg[idx].refSamples) ? classCfg[idx].refSamples : [];
    if (!samples.length) return false;
    const avg = averageTrainingSamples(samples);
    if (!avg) return false;
    classCfg[idx].refVec = avg.vec;
    classCfg[idx].refTex = avg.tex;
    classCfg[idx].refN = avg.n;
    classCfg[idx].refInfo = (typeof tLegacy === "function" ? tLegacy(`${avg.n} pixel(s) — moyenne`) : `${avg.n} pixel(s) — moyenne`);
    classCfg[idx].refSamples = [];
    if (!silent) toast(`Moyenne validée pour : ${displayClassLabel(classCfg[idx], idx)} (${avg.n} pixel(s))`);
    return true;
  }

  function setTrainingMode(mode){
    if (pickClassIndex !== null && trainingMode === "multi"){
      finalizeTrainingClass(pickClassIndex, true);
    }
    trainingMode = (mode === "multi") ? "multi" : "single";
    pickClassIndex = null;
    renderClassList();
    setRunClassifyEnabled();
  }

  function setRunClassifyEnabled(){
    const ok = classCfg.length>=2 && classCfg.every(c => c.refVec && c.label && c.color);
    const btn=$("btnRunClassify"); if (btn) btn.disabled = !ok;
  }

  function maskRgbMapsForPixelSelection(){
    const visibleMapToggles = [...document.querySelectorAll('.rgb-map-panel input.rgbMapToggle')]
      .filter(toggle => toggle.checked);
    if (!visibleMapToggles.length) return false;

    document.dispatchEvent(new CustomEvent('edupixsat:mask-rgb-map-for-pixel'));
    toast((typeof tLegacy === "function") ? tLegacy("Carte masquée pour sélectionner un pixel sur l’image satellite.") : "Carte masquée pour sélectionner un pixel sur l’image satellite.");
    return true;
  }

  function renderClassList(){
    const host = $("classList"); if (!host) return;
    host.innerHTML = "";
    if (!classCfg.length){
      host.innerHTML = `<div class="muted" style="font-size:12px;">Définis d’abord le nombre de classes.</div>`;
      return;
    }

    classCfg.forEach((c, i) => {
      const row = document.createElement("div");
      row.className = "row";
      row.style.gap = "8px";
      row.style.alignItems = "center";

      const isActive = pickClassIndex === i;
      const waiting = Array.isArray(c.refSamples) && c.refSamples.length;
      const btnLabelFr = trainingMode === "multi"
        ? (isActive ? `Valider (${waiting || 0})` : (c.refVec ? `Moyenne ✓ (${c.refN || 0})` : (waiting ? `Reprendre (${waiting})` : "Ajouter pixels")))
        : (c.refVec ? ("Prototype ✓ (" + (c.refN||0) + ")") : "Choisir pixel");
      const btnLabel = (typeof tLegacy === "function") ? tLegacy(btnLabelFr) : btnLabelFr;
      const infoFr = c.refVec ? (c.refInfo || "") : (waiting ? `${waiting} pixel(s) sélectionné(s)` : "");
      const info = (typeof tLegacy === "function") ? tLegacy(infoFr) : infoFr;
      const shownLabel = displayClassLabel(c, i);
      const activeStyle = isActive
        ? "background:#111;color:#fff;border:2px solid #111;font-weight:700;"
        : "";

      row.innerHTML = `
        <button data-pick="${i}" style="min-width:130px; ${activeStyle}">
          ${btnLabel}
        </button>
        <span style="font-size:12px; color:#555; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; max-width:170px;">${escapeHtml(info)}</span>
        <input data-label="${i}" type="text" value="${escapeHtml(shownLabel)}" placeholder="${escapeHtml((typeof tLegacy === "function") ? tLegacy("Légende (ex : Eau)") : "Légende (ex : Eau)")}" style="flex:1; min-width:0;">
        <input data-color="${i}" type="color" value="${escapeHtml(c.color)}" style="width:44px; height:32px; padding:0; border:1px solid #333; background:#fff;">
      `;

      host.appendChild(row);
    });

    // events
    host.querySelectorAll("button[data-pick]").forEach(btn => {
      btn.addEventListener("click", () => {
        const idx = +btn.getAttribute("data-pick");

        if (trainingMode === "multi"){
          // Deuxième appui sur la classe active : validation de la moyenne.
          if (pickClassIndex === idx){
            if (finalizeTrainingClass(idx)){
              pickClassIndex = null;
              renderClassList();
              setRunClassifyEnabled();
            } else {
              toast(`Ajoute au moins un pixel pour : ${displayClassLabel(classCfg[idx], idx)}`);
            }
            return;
          }

          // Changement de classe : on valide automatiquement la précédente si des pixels sont en attente.
          if (pickClassIndex !== null){
            finalizeTrainingClass(pickClassIndex, true);
          }

          // Démarre/recommence l'entraînement de cette classe.
          const mapWasMasked = maskRgbMapsForPixelSelection();
          pickClassIndex = idx;
          classCfg[idx].refSamples = [];
          classCfg[idx].refVec = null;
          classCfg[idx].refTex = 0;
          classCfg[idx].refN = 0;
          classCfg[idx].refInfo = "";
          renderClassList();
          if (!mapWasMasked) toast(`Ajoute des pixels pour : ${displayClassLabel(classCfg[idx], idx)} — reclique sur le bouton pour valider`);
          setRunClassifyEnabled();
          return;
        }

        const mapWasMasked = maskRgbMapsForPixelSelection();
        pickClassIndex = idx;
        if (!mapWasMasked) toast(`Choisir un pixel pour : ${displayClassLabel(classCfg[idx], idx)} — clique dans l’image RVB`);
      });
    });

    host.querySelectorAll("input[data-label]").forEach(inp => {
      inp.addEventListener("input", () => {
        const idx = +inp.getAttribute("data-label");
        classCfg[idx].label = inp.value.trim();
        setRunClassifyEnabled();
      });
    });

    host.querySelectorAll("input[data-color]").forEach(inp => {
      inp.addEventListener("input", () => {
        const idx = +inp.getAttribute("data-color");
        classCfg[idx].color = inp.value;
        setRunClassifyEnabled();
      });
    });

    setRunClassifyEnabled();
  }

  function escapeHtml(s){
    return String(s ?? "").replace(/[&<>"']/g, (m)=>({ "&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;" }[m]));
  }

  function toast(msg){
    // petit feedback non bloquant
    const el = document.createElement("div");
    el.textContent = msg;
    el.style.position="fixed";
    el.style.left="12px";
    el.style.bottom="12px";
    el.style.padding="8px 10px";
    el.style.background="#111";
    el.style.color="#fff";
    el.style.fontSize="12px";
    el.style.borderRadius="10px";
    el.style.opacity="0.95";
    el.style.zIndex="9999";
    document.body.appendChild(el);
    setTimeout(()=>{ el.style.transition="opacity .25s"; el.style.opacity="0"; }, 1400);
    setTimeout(()=>el.remove(), 1800);
  }

  
  async function readBandResampled(bandIndex, outW, outH){
    if (!tiff || !mainImage) throw new Error("Aucune image chargée.");
    if (bandMode === "samples"){
      const ras = await mainImage.readRasters({ samples:[bandIndex], width: outW, height: outH, interleave: false });
      return ras[0]; // typed array length outW*outH
    } else {
      const img = await tiff.getImage(bandIndex);
      const ras = await img.readRasters({ width: outW, height: outH, interleave: false });
      return ras[0];
    }
  }

  function hexToRgb(hex){
    const h = hex.replace("#","").trim();
    const v = parseInt(h.length===3 ? h.split("").map(ch=>ch+ch).join("") : h, 16);
    return { r:(v>>16)&255, g:(v>>8)&255, b:v&255 };
  }

  // Support de lisibilité réservé aux miniatures de texture dans la légende.
  // Seules les teintes réellement proches du blanc reçoivent un gris clair ;
  // toutes les autres restent sur fond blanc. Le figuré de carte est inchangé.
  function getContrastPreviewBg(hex){
    const { r, g, b } = hexToRgb(String(hex || "#000000"));
    const distanceToWhite = Math.hypot(255-r, 255-g, 255-b);
    return distanceToWhite <= 42 ? "#dbe2ea" : "#ffffff";
  }

  function suggestOutSize(){
    // downsample pour performance
    const maxW = 800;
    const maxH = 800;
    const s = Math.min(maxW/width, maxH/height, 1);
    return { w: Math.max(1, Math.round(width*s)), h: Math.max(1, Math.round(height*s)) };
  }

  async function runGuidedClassification(){
    if (!tiff || !mainImage) throw new Error("Aucune image chargée.");
    if (trainingMode === "multi" && pickClassIndex !== null){
      finalizeTrainingClass(pickClassIndex, true);
      pickClassIndex = null;
      renderClassList();
    }
    if (!classCfg.length || classCfg.some(c=>!c.refVec)) throw new Error("Choisis une référence pour chaque classe.");

    const task = beginLongTask(
      "Classification en cours…",
      "Le traitement est généralement rapide ; il peut durer davantage selon l'encodage du GeoTIFF.",
      0
    );
    try{
      setLongTaskProgress(task, 3, "Préparation", false);
      await prepareLongTaskUi(task);

    const stretchMode = "minmax";

    // stats par bande pour normaliser en 0-255 (cohérent avec l’affichage)
    // Classification forcée en Min/Max, indépendamment du rendu visuel choisi
    const stats = [];
    for (let i=0;i<bandCount;i++){
      task.throwIfCancelled();
      setLongTaskStage(task, "Classification en cours…", "Analyse des contrastes par bande.");
      setLongTaskProgress(task, 5 + ((i+1)/bandCount)*15, `Statistiques : bande ${i+1}/${bandCount}`, false);
      stats.push(await getBandStretchStatsSampled(i, stretchMode));
      await yieldAndCheck(task);
    }

    const out = suggestOutSize();
    const outW = out.w, outH = out.h;

    // charge toutes les bandes downsamplées (une fois)
    const bands = [];
    for (let i=0;i<bandCount;i++){
      task.throwIfCancelled();
      setLongTaskStage(task, "Classification en cours…", "Lecture des bandes à la résolution de travail.");
      setLongTaskProgress(task, 20 + ((i+1)/bandCount)*25, `Lecture : bande ${i+1}/${bandCount}`, false);
      bands.push(await readBandResampled(i, outW, outH));
      await yieldAndCheck(task);
    }

    const rgba = new Uint8ClampedArray(outW*outH*4);
    const colors = classCfg.map(c=>hexToRgb(c.color));
    const refs = classCfg.map(c=>c.refVec); // Uint8Array (0-255) length bandCount

    
    // Texture (optimisation) calculée sur la bande d’appui choisie et normalisée (0–255)
    let texMap = null;
    if (optimizeOn){
      const bi = Math.max(0, Math.min(bandCount-1, supportBandIndex|0));
      const b0 = bands[bi];
      const st = stats[bi];
      const b0s = new Uint8Array(outW*outH);
      for (let idx=0; idx<outW*outH; idx++){
        b0s[idx] = scaleToByte(b0[idx], st.mn, st.mx);
      }
      texMap = new Uint8Array(outW*outH);
      for (let y=0; y<outH; y++){
        task.throwIfCancelled();
        for (let x=0; x<outW; x++){
          const i = y*outW + x;
          const v = b0s[i];
          let sum = 0, cnt = 0;
          if (x > 0) { sum += Math.abs(v - b0s[i-1]); cnt++; }
          if (x+1 < outW) { sum += Math.abs(v - b0s[i+1]); cnt++; }
          if (y > 0) { sum += Math.abs(v - b0s[i-outW]); cnt++; }
          if (y+1 < outH) { sum += Math.abs(v - b0s[i+outW]); cnt++; }
          texMap[i] = cnt ? Math.round(sum / cnt) : 0;
        }
        if (y % 24 === 0){
          setLongTaskProgress(task, 45 + (y/outH)*10, (typeof tLegacy === "function") ? tLegacy(`Analyse de texture : ${Math.round((y/outH)*100)} %`) : `Analyse de texture : ${Math.round((y/outH)*100)} %`, false);
          await yieldAndCheck(task);
        }
      }
    }

// classification par plus proche référence (distance euclidienne sur 0-255)
    const classMap = new Uint16Array(outW * outH);
    const guidedPixelCount = outW*outH;
    setLongTaskStage(task,
      (typeof tLegacy === "function") ? tLegacy("Classification en cours…") : "Classification en cours…",
      (typeof tLegacy === "function") ? tLegacy("Attribution des pixels aux classes de référence.") : "Attribution des pixels aux classes de référence."
    );
    for (let idx=0; idx<guidedPixelCount; idx++){
      if (idx % 5000 === 0){
        task.throwIfCancelled();
        setLongTaskProgress(task, 55 + (idx/guidedPixelCount)*42, (typeof tLegacy === "function") ? tLegacy(`Pixels classés : ${Math.round((idx/guidedPixelCount)*100)} %`) : `Pixels classés : ${Math.round((idx/guidedPixelCount)*100)} %`, false);
        await yieldAndCheck(task);
      }
      // construit vecteur pixel normalisé
      let bestK = 0;
      let bestD = Infinity;

      for (let k=0;k<refs.length;k++){
        let d = 0;
        const ref = refs[k];
        for (let b=0;b<bandCount;b++){
          const v = scaleToByte(bands[b][idx], stats[b].mn, stats[b].mx);
          const dv = v - ref[b];
          d += dv*dv;
          if (d >= bestD) break;
        }
        if (optimizeOn && texMap){
          const dt = (texMap[idx] || 0) - (classCfg[k].refTex || 0);
          d += (bandCount * 2) * dt*dt;
        }
        if (d < bestD){
          bestD = d;
          bestK = k;
        }
      }

      classMap[idx] = bestK;
      const c = colors[bestK];
      const o = idx*4;
      rgba[o] = c.r;
      rgba[o+1] = c.g;
      rgba[o+2] = c.b;
      rgba[o+3] = 255;
    }

    task.throwIfCancelled();
    setLongTaskProgress(task, 99, "Ouverture du croquis", false);
    classifyOut = { w: outW, h: outH, rgba, classMap };
    captureCartoGeoReferenceFromMainImage();
    openClassifyWindow();
    } finally {
      finishLongTask(task);
    }
  }
