  //  Croquis diachronique — module autonome .pix -> .pix
  // =======================
  let diachronieWin = null;

  function parsePixCartoObject(data, sourceName){
    if (!data || data.format !== "EduPixSatCarto") throw new Error("Fichier .pix non reconnu.");
    if (!data.image || !data.image.width || !data.image.height) throw new Error("Le fichier .pix ne contient pas de dimensions de carte.");
    if (!data.classMap || data.classMap.encoding !== "uint16-base64" || !data.classMap.data){
      throw new Error("Ce fichier .pix ne contient pas de carte de classes modifiable. Réexporte-le avec EduPixSat v1.0 ou supérieur.");
    }

    const w = Number(data.classMap.width || data.image.width || 0);
    const h = Number(data.classMap.height || data.image.height || 0);
    if (!w || !h) throw new Error("Dimensions du .pix invalides.");

    const classes = Array.isArray(data.classes) && data.classes.length
      ? data.classes.map(c=>({
          label:String(c && c.label != null ? c.label : ""),
          color:window.edupixSafeColor(c && c.color, "#777777"),
          visible:!c || c.visible !== false,
          mapVisible:!c || !Object.prototype.hasOwnProperty.call(c, "mapVisible") || c.mapVisible !== false,
          fillPattern:normalizeClassFillPattern(c && c.fillPattern)
        }))
      : [];

    const map = base64ToUint16Array(data.classMap.data, w * h);
    return {
      sourceName: sourceName || "croquis.pix",
      title: String(data.title || sourceName || "Croquis"),
      width: w,
      height: h,
      classes,
      classMap: map,
      legendRows: Array.isArray(data.legendRows) ? data.legendRows.map(r=>({ ...r })) : classes.map((c,i)=>({ type:"class", classIndex:i })),
      pointSymbols: Array.isArray(data.pointSymbols) ? data.pointSymbols.map(p=>({ ...p })) : [],
      cartoTexts: Array.isArray(data.cartoTexts) ? data.cartoTexts.map(t=>({ ...t })) : [],
      north: data.north && typeof data.north === "object" ? { ...data.north } : null,
      scale: data.scale && typeof data.scale === "object" ? { ...data.scale } : null,
      geoReference: normalizeCartoGeoReference(data.geoReference),
      imageFingerprint: normalizeImageFingerprint(data.imageFingerprint)
    };
  }

  async function readPixCartoFileForDiachronie(file){
    if (!file) return null;
    const raw = await file.text();
    let data;
    try{ data = JSON.parse(raw); }catch(err){ throw new Error("Le fichier .pix est invalide."); }
    return parsePixCartoObject(data, file.name);
  }

  function drawPixClassMapCanvas(pix, opts){
    opts = opts || {};
    const c = document.createElement("canvas");
    c.width = pix.width;
    c.height = pix.height;
    const ctx = c.getContext("2d");
    const img = ctx.createImageData(pix.width, pix.height);
    const out = img.data;
    const rendered = renderClassificationRgbaFromMap(pix.classMap, pix.classes, pix.width);
    if (rendered) out.set(rendered);
    const overlayMask = opts.overlayMask || null;
    const overlayRgb = hexToRgb(opts.overlayColor || "#ff2d55");
    const overlayAlpha = Math.max(0, Math.min(1, Number(opts.overlayAlpha != null ? opts.overlayAlpha : 0.55)));

    for (let i=0, p=0; i<pix.classMap.length; i++, p+=4){
      if (overlayMask && overlayMask[i]){
        out[p] = Math.round(out[p] * (1-overlayAlpha) + overlayRgb.r * overlayAlpha);
        out[p+1] = Math.round(out[p+1] * (1-overlayAlpha) + overlayRgb.g * overlayAlpha);
        out[p+2] = Math.round(out[p+2] * (1-overlayAlpha) + overlayRgb.b * overlayAlpha);
        out[p+3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }

  function normalizeDiachronieClassLabel(label){
    return String(label || "")
      .toLowerCase()
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/\b(19|20)\d{2}\b/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function findDiachronieEvoClassIndex(refPix, evoPix, refClassIndex){
    if (!refPix || !evoPix) return -1;
    const refLabel = refPix.classes && refPix.classes[refClassIndex] ? refPix.classes[refClassIndex].label : "";
    const refNorm = normalizeDiachronieClassLabel(refLabel);
    if (refNorm){
      const exact = (evoPix.classes || []).findIndex(c => normalizeDiachronieClassLabel(c && c.label) === refNorm);
      if (exact >= 0) return exact;
    }
    if (refClassIndex >= 0 && refClassIndex < (evoPix.classes || []).length) return refClassIndex;
    return -1;
  }

  function buildDiachronieMask(refPix, evoPix, refClassIndex, evoClassIndex){
    if (!refPix || !evoPix) throw new Error("Deux croquis .pix sont nécessaires.");
    if (refPix.width !== evoPix.width || refPix.height !== evoPix.height){
      throw new Error("Les deux croquis n'ont pas les mêmes dimensions. Comparaison impossible.");
    }
    if (!Number.isInteger(refClassIndex) || refClassIndex < 0) throw new Error("Choisissez une classe à analyser.");
    if (!Number.isInteger(evoClassIndex) || evoClassIndex < 0) throw new Error("Classe équivalente introuvable dans le croquis à comparer.");

    const n = refPix.width * refPix.height;
    const mask = new Uint8Array(n);
    let count = 0;
    for (let i=0; i<n; i++){
      const was = refPix.classMap[i] === refClassIndex;
      const isNow = evoPix.classMap[i] === evoClassIndex;
      if (was !== isNow){
        mask[i] = 1;
        count++;
      }
    }
    return { mask, count };
  }

  function openDiachronieWindow(){
    if (diachronieWin && diachronieWin.el && diachronieWin.el.isConnected){
      bringToFront(diachronieWin.el);
      return;
    }

    const w = createWindow({
      title: "Croquis diachronique",
      x: 110,
      y: 70,
      w: 860,
      h: 640,
      onClose: ()=>{ diachronieWin = null; }
    });
    diachronieWin = w;

    const host = setWindowHtml(w, `
      <div style="min-height:100%; background:#f8fafc; font-size:13px;">
        <div style="padding:12px; border-bottom:1px solid #d9dee5; background:#fff; position:sticky; top:0; z-index:2;">
          <div style="font-weight:800; font-size:15px;">Croquis diachronique</div>
          <div class="muted" style="font-size:12px; line-height:1.35; margin-top:4px;">
            Ouvrez un croquis de référence ancien, puis un croquis à comparer. Choisissez la classe à analyser dans le croquis de référence pour créer un nouveau croquis diachronique.
          </div>
        </div>

        <div style="padding:12px; display:grid; grid-template-columns:1fr 1fr; gap:12px;">
          <div style="border:1px solid #d9dee5; border-radius:12px; background:#fff; padding:12px;">
            <div style="font-weight:700; margin-bottom:8px;">1) Croquis de référence</div>
            <button id="diaOpenRef" type="button" style="width:100%;">Ouvrir le croquis de référence (situation la plus ancienne)</button>
            <div id="diaRefMeta" class="muted" style="font-size:12px; margin-top:8px;">Aucun croquis ouvert.</div>
          </div>
          <div style="border:1px solid #d9dee5; border-radius:12px; background:#fff; padding:12px;">
            <div style="font-weight:700; margin-bottom:8px;">2) Croquis à comparer</div>
            <button id="diaOpenEvo" type="button" style="width:100%;">Ouvrir le croquis à comparer</button>
            <div id="diaEvoMeta" class="muted" style="font-size:12px; margin-top:8px;">Aucun croquis ouvert.</div>
          </div>
        </div>

        <div style="padding:0 12px 12px 12px; display:grid; grid-template-columns:1.15fr 1fr; gap:12px; align-items:end;">
          <label style="border:1px solid #d9dee5; border-radius:12px; background:#fff; padding:12px; display:flex; flex-direction:column; gap:8px;">
            <b>Classe à analyser</b>
            <select id="diaRefClass"></select>
            <span id="diaAutoClassInfo" class="muted" style="font-size:12px; line-height:1.35;">La classe équivalente du croquis à comparer sera détectée automatiquement.</span>
          </label>
          <div style="border:1px solid #d9dee5; border-radius:12px; background:#fff; padding:12px; display:flex; flex-direction:column; gap:8px;">
            <label style="display:flex; flex-direction:column; gap:6px;"><b>Nom de la nouvelle classe</b><input id="diaNewLabel" type="text" data-i18n-default-fr="Évolution de la classe observée" value="${escapeHtml((typeof tLegacy === 'function') ? tLegacy('Évolution de la classe observée') : 'Évolution de la classe observée')}"></label>
            <label style="display:flex; align-items:center; gap:8px;"><span>Couleur</span><input id="diaNewColor" type="color" value="#ff2d55"></label>
          </div>
        </div>

        <div id="diaStatus" style="margin:0 12px 10px 12px; padding:8px 10px; border:1px solid #d9dee5; border-radius:10px; background:#fff; color:#555; font-size:12px;">
          Ouvrez deux croquis .pix pour lancer la comparaison.
        </div>

        <div style="padding:0 12px 12px 12px;">
          <div id="diaPreviewBox" style="height:360px; min-height:260px; border:1px solid #111; border-radius:12px; background:#fff; overflow:hidden; position:relative;">
            <canvas id="diaPreview" style="width:100%; height:100%; display:block; background:#fff;"></canvas>
            <div id="diaPreviewEmpty" style="position:absolute; inset:0; display:flex; align-items:center; justify-content:center; color:#666; padding:20px; text-align:center;">Aperçu du croquis à comparer avec les différences en surbrillance.</div>
          </div>
        </div>

        <div style="padding:10px 12px; border-top:1px solid #d9dee5; background:#fff; display:flex; justify-content:flex-end; gap:8px; position:sticky; bottom:0; z-index:2;">
          <button id="diaRefresh" type="button">Actualiser l’aperçu</button>
          <button id="diaFusion" type="button" disabled>Créer le nouveau croquis</button>
        </div>

        <input id="diaRefFile" type="file" accept=".pix,application/json" style="display:none;">
        <input id="diaEvoFile" type="file" accept=".pix,application/json" style="display:none;">
      </div>
    `, { padding:"0", background:"#f8fafc", overflow:"auto" });

    let refPix = null;
    let evoPix = null;
    let currentMask = null;
    let currentCount = 0;
    let currentEvoClassIndex = -1;

    const refFile = host.querySelector("#diaRefFile");
    const evoFile = host.querySelector("#diaEvoFile");
    const refMeta = host.querySelector("#diaRefMeta");
    const evoMeta = host.querySelector("#diaEvoMeta");
    const refSel = host.querySelector("#diaRefClass");
    const autoClassInfo = host.querySelector("#diaAutoClassInfo");
    const status = host.querySelector("#diaStatus");
    const preview = host.querySelector("#diaPreview");
    const previewEmpty = host.querySelector("#diaPreviewEmpty");
    const fusionBtn = host.querySelector("#diaFusion");
    const colorInput = host.querySelector("#diaNewColor");
    const labelInput = host.querySelector("#diaNewLabel");

    function setStatus(msg, isError){
      status.textContent = msg || "";
      status.style.color = isError ? "#b42318" : "#555";
      status.style.borderColor = isError ? "#f3b5ad" : "#d9dee5";
    }

    function fillClassSelect(sel, pix){
      sel.innerHTML = "";
      if (!pix){
        const opt = document.createElement("option");
        opt.value = "";
        opt.textContent = "Ouvrir un croquis";
        sel.appendChild(opt);
        sel.disabled = true;
        return;
      }
      pix.classes.forEach((c, i)=>{
        const opt = document.createElement("option");
        opt.value = String(i);
        opt.textContent = c.label || ("Classe " + (i+1));
        sel.appendChild(opt);
      });
      sel.disabled = !pix.classes.length;
    }

    function updateAutoClassInfo(refIdx){
      currentEvoClassIndex = -1;
      if (!refPix || !evoPix){
        autoClassInfo.textContent = "La classe équivalente du croquis à comparer sera détectée automatiquement.";
        autoClassInfo.style.color = "#555";
        return;
      }
      currentEvoClassIndex = findDiachronieEvoClassIndex(refPix, evoPix, refIdx);
      if (currentEvoClassIndex >= 0){
        const evoLabel = evoPix.classes[currentEvoClassIndex]?.label || ("Classe " + (currentEvoClassIndex + 1));
        autoClassInfo.textContent = `Classe correspondante dans le croquis à comparer : ${evoLabel}.`;
        autoClassInfo.style.color = "#555";
      } else {
        autoClassInfo.textContent = "Classe équivalente introuvable dans le croquis à comparer.";
        autoClassInfo.style.color = "#b42318";
      }
    }

    function drawPreview(){
      try{
        fusionBtn.disabled = true;
        currentMask = null;
        currentCount = 0;
        if (!refPix || !evoPix){
          previewEmpty.style.display = "flex";
          const ctx = preview.getContext("2d");
          ctx.clearRect(0,0,preview.width,preview.height);
          updateAutoClassInfo(-1);
          setStatus("Ouvrez deux croquis .pix pour lancer la comparaison.", false);
          return;
        }
        if (refPix.width !== evoPix.width || refPix.height !== evoPix.height){
          previewEmpty.style.display = "flex";
          updateAutoClassInfo(-1);
          setStatus("Les deux croquis n'ont pas les mêmes dimensions. Comparaison impossible.", true);
          return;
        }
        const refIdx = Number(refSel.value);
        if (!Number.isInteger(refIdx)){
          previewEmpty.style.display = "flex";
          updateAutoClassInfo(-1);
          setStatus("Choisissez une classe à analyser.", true);
          return;
        }

        updateAutoClassInfo(refIdx);
        const built = buildDiachronieMask(refPix, evoPix, refIdx, currentEvoClassIndex);
        currentMask = built.mask;
        currentCount = built.count;

        const rendered = drawPixClassMapCanvas(evoPix, { overlayMask:currentMask, overlayColor: colorInput.value || "#ff2d55", overlayAlpha:0.60 });
        const box = host.querySelector("#diaPreviewBox");
        const rect = box.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        preview.width = Math.max(1, Math.floor(rect.width * dpr));
        preview.height = Math.max(1, Math.floor(rect.height * dpr));
        const ctx = preview.getContext("2d");
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, preview.width, preview.height);
        ctx.imageSmoothingEnabled = false;
        const scale = Math.min(preview.width / rendered.width, preview.height / rendered.height);
        const dw = rendered.width * scale;
        const dh = rendered.height * scale;
        ctx.drawImage(rendered, (preview.width - dw)/2, (preview.height - dh)/2, dw, dh);

        previewEmpty.style.display = "none";
        fusionBtn.disabled = false;
        setStatus(currentCount
          ? `${currentCount} pixel(s) différent(s) détecté(s). Le nouveau croquis ajoutera une classe modifiable dans la légende.`
          : "Aucune différence détectée pour cette classe. La création reste possible mais n'ajoutera aucun pixel visible.",
          false
        );
      }catch(err){
        previewEmpty.style.display = "flex";
        fusionBtn.disabled = true;
        setStatus(err && err.message ? err.message : String(err), true);
      }
    }

    host.querySelector("#diaOpenRef").addEventListener("click", ()=>{ try{ refFile.value = ""; }catch(e){} refFile.click(); });
    host.querySelector("#diaOpenEvo").addEventListener("click", ()=>{ try{ evoFile.value = ""; }catch(e){} evoFile.click(); });
    host.querySelector("#diaRefresh").addEventListener("click", drawPreview);
    [refSel, colorInput].forEach(el => el.addEventListener("input", drawPreview));

    refFile.addEventListener("change", async ()=>{
      try{
        const file = refFile.files && refFile.files[0];
        if (!file) return;
        refPix = await readPixCartoFileForDiachronie(file);
        refMeta.textContent = `${refPix.title} — ${refPix.width} × ${refPix.height} — ${refPix.classes.length} classe(s)`;
        fillClassSelect(refSel, refPix);
        const refLabel = refPix.classes[Number(refSel.value || 0)]?.label || "classe observée";
        labelInput.value = `Évolution : ${refLabel}`;
        drawPreview();
      }catch(err){ setStatus(err.message || String(err), true); }
      finally{ try{ refFile.value = ""; }catch(e){} }
    });

    evoFile.addEventListener("change", async ()=>{
      try{
        const file = evoFile.files && evoFile.files[0];
        if (!file) return;
        evoPix = await readPixCartoFileForDiachronie(file);
        evoMeta.textContent = `${evoPix.title} — ${evoPix.width} × ${evoPix.height} — ${evoPix.classes.length} classe(s)`;
        drawPreview();
      }catch(err){ setStatus(err.message || String(err), true); }
      finally{ try{ evoFile.value = ""; }catch(e){} }
    });

    fusionBtn.addEventListener("click", ()=>{
      try{
        if (!refPix || !evoPix) throw new Error("Deux croquis .pix sont nécessaires.");
        drawPreview();
        if (!currentMask) throw new Error("Aucune comparaison prête à fusionner.");

        const newClasses = evoPix.classes.map(c=>({ ...c }));

        // La classe conservée dans le croquis final doit reprendre le libellé
        // du croquis de référence ancien : ex. "Espace déboisé en 2017".
        const refIdxForLabel = Number(refSel.value);
        if (Number.isInteger(refIdxForLabel) && refIdxForLabel >= 0 && refPix.classes[refIdxForLabel] && currentEvoClassIndex >= 0 && newClasses[currentEvoClassIndex]){
          newClasses[currentEvoClassIndex].label = refPix.classes[refIdxForLabel].label || newClasses[currentEvoClassIndex].label;
        }

        const newClassIndex = newClasses.length;
        const newLabel = String(labelInput.value || "Évolution observée").trim() || "Évolution observée";
        const newColor = String(colorInput.value || "#ff2d55");
        newClasses.push({ label:newLabel, color:newColor, visible:true, mapVisible:true, fillPattern:"solid" });

        const newMap = new Uint16Array(evoPix.classMap);
        for (let i=0; i<newMap.length; i++){
          if (currentMask[i]) newMap[i] = newClassIndex;
        }

        classCfg = newClasses;
        classifyOut = {
          w: evoPix.width,
          h: evoPix.height,
          classMap: newMap,
          rgba: renderClassificationRgbaFromMap(newMap, newClasses)
        };

        window.__lastClsTitle = `Croquis diachronique — ${evoPix.title || "comparaison"}`;
        const rows = Array.isArray(evoPix.legendRows) && evoPix.legendRows.length ? evoPix.legendRows.map(r=>({ ...r })) : newClasses.slice(0, -1).map((c,i)=>({ type:"class", classIndex:i }));
        rows.push({ type:"class", classIndex:newClassIndex });
        window.__lastClsLegendRows = rows;
        window.__lastClsPointSymbols = clonePointSymbols(evoPix.pointSymbols || []);
        window.__lastClsCartoTexts = cloneCartoTexts(evoPix.cartoTexts || []);
        window.__lastClsNorth = evoPix.north ? { ...evoPix.north } : null;
        window.__lastClsGeoReference = evoPix.geoReference ? { ...evoPix.geoReference, bbox:[...evoPix.geoReference.bbox] } : null;
        cartoImageFingerprint = normalizeImageFingerprint(evoPix.imageFingerprint);
        window.__lastClsScale = window.__lastClsGeoReference && evoPix.scale ? { ...evoPix.scale } : null;

        invalidateCartoEditingSession();
        try{ if (classifyWin && classifyWin.el && classifyWin.el.isConnected) classifyWin.el.remove(); }catch(e){}
        classifyWin = null;

        openClassifyWindow();
        setStatus("Nouveau croquis créé : la classe diachronique est modifiable dans la légende.", false);
        try{ toast("Croquis diachronique créé."); }catch(e){}
      }catch(err){
        setStatus(err.message || String(err), true);
      }
    });

    fillClassSelect(refSel, null);
    drawPreview();
  }
