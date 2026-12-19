  let autoClassifyCtrlWin = null;

  function openAutoClassificationWindow(){
    if (!tiff || !mainImage) throw new Error("Aucune image chargée.");
    if (classifyCtrlWin) closeClassificationWindow();
    if (autoClassifyCtrlWin && autoClassifyCtrlWin.el && autoClassifyCtrlWin.el.isConnected){
      bringToFront(autoClassifyCtrlWin.el);
      return;
    }

    const w = createWindow({
      title: "Classification automatique - K-means",
      x: 105,
      y: 75,
      w: 500,
      h: 560
    });
    autoClassifyCtrlWin = w;

    const bandChecks = Array.from({length:bandCount}, (_,i)=>`
      <label style="display:flex; align-items:center; gap:7px; padding:6px 8px; border:1px solid #d7dfeb; border-radius:9px; background:#fff;">
        <input type="checkbox" data-auto-band="${i}" checked>
        <span>Bande ${i+1}</span>
      </label>`).join("");

    const host = setWindowHtml(w, `
      <div style="display:flex; flex-direction:column; gap:13px; padding:12px; font-size:13px; box-sizing:border-box; min-height:100%;">
        <div class="carto-intro">
          <strong>Regroupement automatique des pixels</strong>
          K-means rassemble les pixels aux signatures spectrales proches. Les groupes devront ensuite être interprétés et renommés dans le croquis.
        </div>

        <div class="carto-card">
          <div class="carto-card-title"><div><h3>1. Nombre de classes</h3><p>Quatre classes par défaut, de 1 à 8.</p></div></div>
          <input id="autoK" type="number" min="1" max="8" value="4" style="width:90px;">
        </div>

        <div class="carto-card">
          <div class="carto-card-title"><div><h3>2. Bandes utilisées</h3><p>Toutes les bandes sont sélectionnées par défaut.</p></div></div>
          <label style="display:flex; align-items:center; gap:8px; margin-bottom:9px; font-weight:700;">
            <input id="autoAllBands" type="checkbox" checked> Toutes les bandes
          </label>
          <div id="autoBandList" style="display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:7px;">${bandChecks}</div>
        </div>


        <div class="carto-footer" style="position:static; margin-top:auto;">
          <div class="carto-footer-actions">
            <button id="autoRun" type="button" class="carto-primary" style="width:100%;">Lancer la classification</button>
          </div>
        </div>
      </div>
    `, { padding:"0", background:"#f3f6fa", overflow:"auto" });

    const allBox = host.querySelector("#autoAllBands");
    const checks = ()=>Array.from(host.querySelectorAll("input[data-auto-band]"));
    function syncAllBox(){
      const list = checks();
      allBox.checked = list.length > 0 && list.every(c=>c.checked);
      allBox.indeterminate = list.some(c=>c.checked) && !allBox.checked;
    }
    allBox.addEventListener("change", ()=>checks().forEach(c=>{ c.checked = allBox.checked; }));
    checks().forEach(c=>c.addEventListener("change", syncAllBox));

    host.querySelector("#autoRun").addEventListener("click", async ()=>{
      const runBtn = host.querySelector("#autoRun");
      const kInput = host.querySelector("#autoK");
      const k = Math.max(1, Math.min(8, parseInt(kInput.value, 10) || 4));
      kInput.value = String(k);
      const selectedBands = checks().filter(c=>c.checked).map(c=>Number(c.getAttribute("data-auto-band")));
      if (!selectedBands.length){
        showError(new Error("Sélectionne au moins une bande."));
        return;
      }
      runBtn.disabled = true;
      try{
        await runKMeansClassification(k, selectedBands);
        try{ w.el.remove(); }catch(e){}
      }catch(err){
        showError(err);
        runBtn.disabled = false;
      }
    });

    const obs = new MutationObserver(()=>{
      if (!document.body.contains(w.el)){
        autoClassifyCtrlWin = null;
        obs.disconnect();
      }
    });
    obs.observe(document.body, {childList:true, subtree:true});
  }

  async function runKMeansClassification(k, selectedBands){
    const task = beginLongTask(
      "Classification automatique en cours…",
      "Analyse progressive des pixels par K-means.",
      0
    );
    try{
      setLongTaskProgress(task, 2, "Préparation", false);
      await prepareLongTaskUi(task);
      resetCartoClassificationState();
      const out = suggestOutSize();
      const outW = out.w, outH = out.h;
      const pixelCount = outW * outH;
      const normalizedBands = [];

      for (let bandPos=0; bandPos<selectedBands.length; bandPos++){
        task.throwIfCancelled();
        const bi = selectedBands[bandPos];
        setLongTaskStage(task, "Classification automatique en cours…", "Lecture et normalisation des bandes sélectionnées.");
        setLongTaskProgress(task, 5 + (bandPos/selectedBands.length)*25, `Bande ${bandPos+1}/${selectedBands.length}`, false);
        const st = await getBandStretchStatsSampled(bi, "minmax");
        const raw = await readBandResampled(bi, outW, outH);
        task.throwIfCancelled();
        const norm = new Uint8Array(pixelCount);
        for (let i=0;i<pixelCount;i++) norm[i] = scaleToByte(raw[i], st.mn, st.mx);
        normalizedBands.push(norm);
        await yieldAndCheck(task);
      }

      const sampleCount = Math.min(25000, pixelCount);
      const sampleIdx = new Uint32Array(sampleCount);
      const stride = pixelCount / sampleCount;
      for (let i=0;i<sampleCount;i++) sampleIdx[i] = Math.min(pixelCount-1, Math.floor((i + 0.5) * stride));

      const maxIterations = 20;
      const centers = [];
      const first = sampleIdx[Math.floor(sampleCount / 2)];
        centers.push(normalizedBands.map(b=>b[first]));
        while (centers.length < k){
          let bestIdx = sampleIdx[0], bestDist = -1;
          for (let si=0;si<sampleCount;si++){
            const idx = sampleIdx[si];
            let nearest = Infinity;
            for (const center of centers){
              let d = 0;
              for (let b=0;b<normalizedBands.length;b++){
                const dv = normalizedBands[b][idx] - center[b];
                d += dv * dv;
              }
              if (d < nearest) nearest = d;
            }
            if (nearest > bestDist){ bestDist = nearest; bestIdx = idx; }
          }
          centers.push(normalizedBands.map(b=>b[bestIdx]));
        }

        const labels = new Uint16Array(sampleCount);
        setLongTaskStage(task, "Classification automatique en cours…", "Recherche des groupes de pixels.");
        for (let iter=0;iter<maxIterations;iter++){
          task.throwIfCancelled();
          setLongTaskProgress(task, 35 + (iter/maxIterations)*35, `Itération K-means ${iter+1}/${maxIterations}`, false);
          const sums = Array.from({length:k}, ()=>new Float64Array(normalizedBands.length));
          const counts = new Uint32Array(k);
          let changed = 0;
          for (let si=0;si<sampleCount;si++){
            const idx = sampleIdx[si];
            let bestK = 0, bestD = Infinity;
            for (let ci=0;ci<k;ci++){
              let d = 0;
              for (let b=0;b<normalizedBands.length;b++){
                const dv = normalizedBands[b][idx] - centers[ci][b];
                d += dv * dv;
              }
              if (d < bestD){ bestD = d; bestK = ci; }
            }
            if (iter === 0 || labels[si] !== bestK) changed++;
            labels[si] = bestK;
            counts[bestK]++;
            for (let b=0;b<normalizedBands.length;b++) sums[bestK][b] += normalizedBands[b][idx];
          }
          let centerShift = 0;
          for (let ci=0;ci<k;ci++){
            if (!counts[ci]) continue;
            for (let b=0;b<normalizedBands.length;b++){
              const next = sums[ci][b] / counts[ci];
              const delta = next - centers[ci][b];
              centerShift += delta * delta;
              centers[ci][b] = next;
            }
          }
          if (changed === 0 || centerShift < 0.1) break;
          await yieldAndCheck(task);
        }

      const order = Array.from({length:k}, (_,i)=>i).sort((a,b)=>{
        const ma = centers[a].reduce((x,y)=>x+y,0) / centers[a].length;
        const mb = centers[b].reduce((x,y)=>x+y,0) / centers[b].length;
        return ma - mb;
      });
      const remap = new Uint16Array(k);
      order.forEach((oldIdx,newIdx)=>{ remap[oldIdx] = newIdx; });
      const sortedCenters = order.map(i=>centers[i]);

      const classMap = new Uint16Array(pixelCount);
      setLongTaskStage(task, "Classification automatique en cours…", "Application des groupes à l'ensemble de l'image.");
      for (let idx=0;idx<pixelCount;idx++){
        if (idx % 5000 === 0){
          task.throwIfCancelled();
          setLongTaskProgress(task, 72 + (idx/pixelCount)*25, (typeof tLegacy === "function") ? tLegacy(`Pixels classés : ${Math.round((idx/pixelCount)*100)} %`) : `Pixels classés : ${Math.round((idx/pixelCount)*100)} %`, false);
          await yieldAndCheck(task);
        }
        let bestOld = 0, bestD = Infinity;
        for (let ci=0;ci<k;ci++){
          let d = 0;
          for (let b=0;b<normalizedBands.length;b++){
            const dv = normalizedBands[b][idx] - centers[ci][b];
            d += dv * dv;
          }
          if (d < bestD){ bestD = d; bestOld = ci; }
        }
        classMap[idx] = remap[bestOld];
      }

      const pal = defaultPalette(k);
      classCfg = Array.from({length:k}, (_,i)=>({
        label:(typeof tLegacy === "function") ? tLegacy(`Classe ${i+1}`) : `Classe ${i+1}`,
        visible:true,
        mapVisible:true,
        fillPattern:"solid",
        color:pal[i],
        refVec:null,
        refTex:0,
        refN:0,
        refInfo:"K-means",
        refSamples:[],
        autoCenter:sortedCenters[i]
      }));
      classifyOut = { w:outW, h:outH, rgba:null, classMap, method:"kmeans", bands:selectedBands.slice() };
      classifyOut.rgba = renderClassificationRgbaFromMap(classMap, classCfg);
      captureCartoGeoReferenceFromMainImage();
      task.throwIfCancelled();
      setLongTaskProgress(task, 99, "Ouverture du croquis", false);
      window.__lastClsTitle = tLegacy("Classification automatique");
      openClassifyWindow();
    } finally {
      finishLongTask(task);
    }
  }
