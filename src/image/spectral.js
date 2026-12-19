  // =======================
  //  ETAPE 3 — Signature spectrale (clic pixel si option cochée)
  // =======================
  const bandStatsCache = new Map(); // key: `${bandIndex}|${stretchMode}` -> {mn,mx}
  const bandLabelCache = new Map(); // key: bandIndex -> label

  let spectralEnabled = false;
let spectralWin = null; // { winEl, contentEl }

function setSpectralUIBlocked(blocked){
  const btn = $("btnSpectral");
  if (!btn) return;
  btn.disabled = !!blocked;
  btn.style.opacity = blocked ? "0.55" : "1";
  btn.style.cursor = blocked ? "not-allowed" : "pointer";
}

function isSpectralEnabled(){ return spectralEnabled; }

function setSpectralButtonState(){
  const btn = $("btnSpectral");
  if (!btn) return;
  btn.textContent = spectralEnabled ? "Signature spectrale ouverte" : "Activer — Signature spectrale";
}

function ensureSpectralWindow(){
  if (spectralWin && spectralWin.winEl && spectralWin.winEl.isConnected){
    try{ bringToFront(spectralWin.winEl); }catch(e){}
    return spectralWin;
  }

  // Taille adaptée (bornée)
  const baseH = 320;
  const h = Math.max(360, Math.min(580, baseH + bandCount * 22));

  const win = createWindow({
    title: "Signature spectrale",
    x: 110,
    y: 70,
    w: 620,
    h,
    onClose: () => {
      spectralWin = null;
      spectralEnabled = false;
      setSpectralButtonState();
    }
  });

  const host = setWindowHtml(win, `
    <div style="font-size:13px; line-height:1.4;">
      <b>Mode activé.</b> Clique sur un pixel dans l’image RVB pour afficher sa signature.
    </div>
    <div style="margin-top:10px; font-size:12px; color:#333; line-height:1.4; border:1px solid #eee; border-radius:10px; padding:10px; background:#fafafa;">
      Une image satellite contient plusieurs bandes. Chaque bande mesure l’intensité de lumière réfléchie par la surface du globe dans une partie du spectre lumineux (bande spectrale).<br>
      Chaque pixel contient donc des informations qui dépendent du paysage observé et de la bande choisie : on parle de <b>signature spectrale</b>.<br>
      Selon le satellite et la bande, ces informations peuvent aider à suggérer le type de milieu (eau, végétation, sols, etc.).
    </div>
  `, { padding: "12px" });

  spectralWin = { winEl: win.el, contentEl: host, winObj: win };
  return spectralWin;
}

function enableSpectral(){
  // Signature mode needs direct access to image pixels. If the optional map
  // comparison is active, hide it exactly as we already do when guided
  // classification starts a pixel pick.
  try{ document.dispatchEvent(new CustomEvent('edupixsat:mask-rgb-map-for-pixel')); }catch(e){}
  spectralEnabled = true;
  ensureSpectralWindow();
  setSpectralButtonState();
}

function safeGet(obj, fnName){
    try{
      const fn = obj && obj[fnName];
      if (typeof fn === "function") return fn.call(obj);
    }catch(e){}
    return null;
  }

  async function getBandLabel(bandIndex){
    if (bandLabelCache.has(bandIndex)) return bandLabelCache.get(bandIndex);

    let label = null;

    // Best case: "pages" => une image par bande
    if (bandMode === "pages" && tiff){
      try{
        const img = await tiff.getImage(bandIndex);
        const desc = safeGet(img, "getDescription");
        if (desc && String(desc).trim()) label = String(desc).trim();

        if (!label){
          const md = safeGet(img, "getGDALMetadata");
          if (md){
            // quelques clés fréquentes
            label = md.BAND_NAME || md.NAME || md.long_name || md.Description || md.DESCRIPTION || null;
            if (!label && md.WAVELENGTH) label = `λ=${md.WAVELENGTH}`;
          }
        }
      }catch(e){}
    }

    // Fallback : B1..Bn
    if (!label) label = `B${bandIndex + 1}`;
    bandLabelCache.set(bandIndex, label);
    return label;
  }

  // (x,y) en coordonnées image depuis un point (clientX,clientY) sur le canvas d'une fenêtre
  function canvasPointToImagePixel(win, clientX, clientY){
    const canvas = win.canvas;
    const state = win.state;

    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;

    const cx = (clientX - rect.left) * dpr;
    const cy = (clientY - rect.top) * dpr;

    const ix = Math.floor((cx - state.tx) / state.scale);
    const iy = Math.floor((cy - state.ty) / state.scale);

    if (ix < 0 || iy < 0 || ix >= width || iy >= height) return null;
    return { x: ix, y: iy };
  }

  // Lecture ultra légère : 1 pixel (x,y) sur toutes les bandes
  async function readPixelAllBands(x, y){
    const win = [x, y, x+1, y+1];

    if (bandMode === "samples"){
      const samples = Array.from({length: bandCount}, (_, i) => i);
      const rasters = await mainImage.readRasters({ window: win, samples, interleave: false });
      return rasters.map(r => r[0]);
    } else {
      const out = new Array(bandCount);
      for (let i=0;i<bandCount;i++){
        const img = await tiff.getImage(i);
        const ras = await img.readRasters({ window: win, interleave: false });
        out[i] = ras[0][0];
      }
      return out;
    }
  }

  // Stats mn/mx cohérentes avec le stretch (sans charger la bande complète)
  async function getBandStretchStatsSampled(bandIndex, stretchMode){
    const key = `${bandIndex}|${stretchMode}`;
    if (bandStatsCache.has(key)) return bandStatsCache.get(key);

    // On échantillonne 3x3 fenêtres (coins + centre), avec décimation
    const sampleVals = [];

    const w = Math.min(256, width);
    const h = Math.min(256, height);
    const xs = [0, Math.max(0, Math.floor(width/2 - w/2)), Math.max(0, width - w)];
    const ys = [0, Math.max(0, Math.floor(height/2 - h/2)), Math.max(0, height - h)];
    const windows = [];
    for (const X of xs){
      for (const Y of ys){
        windows.push([X, Y, X+w, Y+h]);
      }
    }

    for (const win of windows){
      let arr;
      if (bandMode === "samples"){
        const ras = await mainImage.readRasters({ window: win, samples: [bandIndex], interleave: false });
        arr = ras[0];
      } else {
        const img = await tiff.getImage(bandIndex);
        const ras = await img.readRasters({ window: win, interleave: false });
        arr = ras[0];
      }

      const step = Math.max(1, Math.floor(Math.sqrt(arr.length / 8000))); // ~8k points max par fenêtre
      for (let i=0;i<arr.length;i+=step){
        const v = arr[i];
        if (Number.isFinite(v)) sampleVals.push(v);
      }
    }

    // Fallback si échantillon vide
    if (!sampleVals.length){
      const fallback = { mn: 0, mx: 1 };
      bandStatsCache.set(key, fallback);
      return fallback;
    }

    const a = Float64Array.from(sampleVals);
    const stats = computeStretchStats(a, stretchMode);
    bandStatsCache.set(key, stats);
    return stats;
  }

  // -----------------------
  //  Prototype de référence (amélioration guidée)
  //  Au lieu d'un seul pixel, on calcule un "prototype" à partir d'un petit voisinage :
  //  on prend les pixels les plus proches (spectralement) dans une fenêtre autour du clic,
  //  puis on moyenne leur signature (0–255). Ça rend la classe plus stable (ex : eau vs bâti).
  // -----------------------
  const REF_WIN_HALF = 12;      // fenêtre (2*12+1)=25 px autour du clic
  const REF_KEEP_MAX = 220;     // nombre max de pixels conservés pour le prototype

  async function readWindowAllBands(x, y, half){
    const x0 = Math.max(0, x - half);
    const y0 = Math.max(0, y - half);
    const x1 = Math.min(width, x + half + 1);
    const y1 = Math.min(height, y + half + 1);
    const win = [x0, y0, x1, y1];
    const winW = x1 - x0;
    const winH = y1 - y0;

    if (bandMode === "samples"){
      const samples = Array.from({length: bandCount}, (_, i) => i);
      const rasters = await mainImage.readRasters({ window: win, samples, interleave: false });
      return { rasters, w: winW, h: winH, cx: x - x0, cy: y - y0 };
    } else {
      const rasters = new Array(bandCount);
      for (let i=0;i<bandCount;i++){
        const img = await tiff.getImage(i);
        const r = await img.readRasters({ window: win, interleave: false });
        rasters[i] = r[0];
      }
      return { rasters, w: winW, h: winH, cx: x - x0, cy: y - y0 };
    }
  }

  
  function computePrototypeFromNeighborhood(centerScaled, winData, statsByBand){
    const { rasters, w, h } = winData;
    const nPix = w*h;

    // pré-calcul bande d’appui (scaled) pour optimisation (texture)
    let band0Scaled = null;
    let tex = null;
    let centerTex = 0;

    if (optimizeOn){
      band0Scaled = new Uint8Array(nPix);
      const bi = Math.max(0, Math.min(bandCount-1, supportBandIndex|0));
      for (let idx=0; idx<nPix; idx++){
        band0Scaled[idx] = scaleToByte(rasters[bi][idx], statsByBand[bi].mn, statsByBand[bi].mx);
      }
      // texture = moyenne des écarts absolus aux voisins (4-voisins) => 0..255
      tex = new Uint8Array(nPix);
      for (let yy=0; yy<h; yy++){
        for (let xx=0; xx<w; xx++){
          const i = yy*w + xx;
          const v = band0Scaled[i];
          let sum = 0, cnt = 0;
          if (xx > 0) { sum += Math.abs(v - band0Scaled[i-1]); cnt++; }
          if (xx+1 < w) { sum += Math.abs(v - band0Scaled[i+1]); cnt++; }
          if (yy > 0) { sum += Math.abs(v - band0Scaled[i-w]); cnt++; }
          if (yy+1 < h) { sum += Math.abs(v - band0Scaled[i+w]); cnt++; }
          tex[i] = cnt ? Math.round(sum / cnt) : 0;
        }
      }
      // texture du centre
      const cIdx = (winData.cy|0)*w + (winData.cx|0);
      centerTex = tex[cIdx] || 0;
    }

    const distIdx = new Array(nPix);

    const TEX_W = optimizeOn ? (bandCount * 2) : 0; // poids texture

    // calcule la distance euclidienne (0–255) à la signature centrale (+ texture si activée)
    for (let idx=0; idx<nPix; idx++){
      let d = 0;
      for (let b=0;b<bandCount;b++){
        const v = scaleToByte(rasters[b][idx], statsByBand[b].mn, statsByBand[b].mx);
        const dv = v - centerScaled[b];
        d += dv*dv;
      }
      if (optimizeOn){
        const dt = (tex[idx] || 0) - centerTex;
        d += TEX_W * dt*dt;
      }
      distIdx[idx] = [d, idx];
    }

    distIdx.sort((a,b)=>a[0]-b[0]);
    const keep = Math.min(REF_KEEP_MAX, distIdx.length);

    const acc = new Float64Array(bandCount);
    let accTex = 0;

    for (let i=0;i<keep;i++){
      const idx = distIdx[i][1];
      for (let b=0;b<bandCount;b++){
        acc[b] += scaleToByte(rasters[b][idx], statsByBand[b].mn, statsByBand[b].mx);
      }
      if (optimizeOn) accTex += (tex[idx] || 0);
    }

    const proto = new Uint8Array(bandCount);
    for (let b=0;b<bandCount;b++){
      proto[b] = Math.max(0, Math.min(255, Math.round(acc[b] / keep)));
    }
    const protoTex = optimizeOn ? Math.max(0, Math.min(255, Math.round(accTex / keep))) : 0;

    return { proto, protoTex, kept: keep, winW: w, winH: h };
  }

  async function openPixelInfoWindow(x, y, rawValues){
    // Signature spectrale et classification partagent le même clic pixel.
    // v1.4 : en classification, on n'ouvre plus automatiquement la fenêtre “Signature spectrale”.
    // Elle s'ouvre uniquement si l'utilisateur a explicitement activé le mode signature spectrale.
    if (!spectralEnabled && pickClassIndex === null) return;

    const stretchMode = $("stretch").value;
    const shouldShowSpectralWindow = !!spectralEnabled;
    let sw = null;
    let content = null;

    if (shouldShowSpectralWindow){
      sw = ensureSpectralWindow();
      content = sw.contentEl;
    }

    // Labels + valeurs 0–255 (calculés seulement si l'affichage de la signature est demandé)
    let labels = [];
    let scaled = [];
    if (shouldShowSpectralWindow){
      for (let i=0;i<bandCount;i++){
        labels.push(await getBandLabel(i));
        const st = await getBandStretchStatsSampled(i, stretchMode);
        scaled.push(scaleToByte(rawValues[i], st.mn, st.mx));
      }
    }

    // Si on est en mode "choix pixel de référence" pour la classification, on enregistre ici.
    // Important : la classification est forcée en Min/Max dans runGuidedClassification().
    // Les références doivent donc être calculées avec les mêmes stats Min/Max,
    // même si l'image affichée est en "Optimisé" pour le confort visuel.
    if (pickClassIndex !== null){
      const idx = pickClassIndex;

      const classStatsByBand = [];
      const classScaled = [];
      for (let i=0;i<bandCount;i++){
        const st = await getBandStretchStatsSampled(i, "minmax");
        classStatsByBand.push(st);
        classScaled.push(scaleToByte(rawValues[i], st.mn, st.mx));
      }

      // Mode avancé : plusieurs pixels de référence.
      // Chaque clic ajoute un échantillon ; le bouton de classe valide ensuite la moyenne.
      if (trainingMode === "multi"){
        const vec = Uint8Array.from(classScaled);
        const sample = {
          vec,
          tex: 0,
          info: `x=${x}, y=${y}`
        };

        // Si l’optimisation d’appui est activée, on conserve une valeur texture cohérente
        // avec le calcul de classification.
        if (optimizeOn){
          const winData = await readWindowAllBands(x, y, 1);
          const protoRes = computePrototypeFromNeighborhood(vec, winData, classStatsByBand);
          sample.tex = protoRes.protoTex || 0;
        }

        if (!Array.isArray(classCfg[idx].refSamples)) classCfg[idx].refSamples = [];
        classCfg[idx].refSamples.push(sample);
        classCfg[idx].refVec = null;
        classCfg[idx].refTex = 0;
        classCfg[idx].refN = classCfg[idx].refSamples.length;
        classCfg[idx].refInfo = `${classCfg[idx].refSamples.length} pixel(s) en attente`;

        renderClassList();
        toast(`Pixel ajouté pour : ${classCfg[idx].label || ("Classe " + (idx+1))} (${classCfg[idx].refSamples.length})`);
        setRunClassifyEnabled();
      } else {
        // Mode 1 pixel : comportement actuel conservé.
        // Calcule un prototype moyen à partir d'un voisinage (pixels proches du pixel cliqué).
        const winData = await readWindowAllBands(x, y, REF_WIN_HALF);
        const protoRes = computePrototypeFromNeighborhood(Uint8Array.from(classScaled), winData, classStatsByBand);

        classCfg[idx].refVec = protoRes.proto;
        classCfg[idx].refTex = protoRes.protoTex || 0;
        classCfg[idx].refN = protoRes.kept;
        classCfg[idx].refSamples = [];
        classCfg[idx].refInfo = `x=${x}, y=${y} — proto: ${protoRes.kept} px (fenêtre ${protoRes.winW}×${protoRes.winH})`;

        pickClassIndex = null;
        renderClassList();
        toast(`Prototype enregistré pour : ${classCfg[idx].label || ("Classe " + (idx+1))} (${classCfg[idx].refInfo})`);
        setRunClassifyEnabled();
      }
    }

    // Si l'utilisateur n'a pas demandé la signature spectrale, on s'arrête ici :
    // la classification est faite, mais aucune fenêtre parasite n'est ouverte.
    if (!shouldShowSpectralWindow || !sw || !content) return;

    // Ajuste (légèrement) la taille de la fenêtre au contenu
    try{
      const baseH = 320;
      const desiredH = Math.max(360, Math.min(580, baseH + bandCount * 22));
      sw.winEl.style.width = "620px";
      sw.winEl.style.height = desiredH + "px";
    }catch(e){}

    function intensityLabel(v255){
      const label = v255 < 85 ? "Faible" : (v255 < 170 ? "Moyenne" : "Forte");
      return (typeof tLegacy === "function") ? tLegacy(label) : label;
    }

    const plotId = "specPlot_" + Math.random().toString(16).slice(2);

    const rows = [];
    rows.push(`<tr>
      <th style="text-align:left;padding:6px 8px;border-bottom:1px solid #eee;">Bande</th>
      <th style="text-align:left;padding:6px 8px;border-bottom:1px solid #eee;">Label</th>
      <th style="text-align:right;padding:6px 8px;border-bottom:1px solid #eee;">Valeur (brute)</th>
      <th style="text-align:right;padding:6px 8px;border-bottom:1px solid #eee;">Affichage (0–255)</th>
      <th style="text-align:left;padding:6px 8px;border-bottom:1px solid #eee;">Intensité</th>
    </tr>`);
    for (let i=0;i<bandCount;i++){
      rows.push(`<tr>
        <td style="padding:6px 8px;border-bottom:1px solid #f2f2f2;">B${i+1}</td>
        <td style="padding:6px 8px;border-bottom:1px solid #f2f2f2;">${escapeHtml(labels[i] || `B${i+1}`)}</td>
        <td style="padding:6px 8px;border-bottom:1px solid #f2f2f2;text-align:right;">${rawValues[i]}</td>
        <td style="padding:6px 8px;border-bottom:1px solid #f2f2f2;text-align:right;">${scaled[i]}</td>
        <td style="padding:6px 8px;border-bottom:1px solid #f2f2f2;">${intensityLabel(scaled[i])}</td>
      </tr>`);
    }

    content.style.padding = "10px 12px";
    content.style.overflow = "auto";
    content.innerHTML = `
      <div style="font-size:13px; line-height:1.35;">
        <b>Pixel</b> : x=${x} ; y=${y}<br/>
        <span style="color:#555;">${(typeof tLegacy === "function") ? tLegacy(`Stretch affiché : ${stretchMode === "minmax" ? "Min/Max" : "Optimisé"} (stats échantillonnées)`) : `Stretch affiché : ${stretchMode === "minmax" ? "Min/Max" : "Optimisé"} (stats échantillonnées)`}</span>
      </div>

      <div style="margin-top:10px; overflow:auto; border:1px solid #eee; border-radius:10px;">
        <table style="border-collapse:collapse; width:100%; font-size:12px;">
          ${rows.join("")}
        </table>
      </div>

      <div style="margin-top:12px; border:1px solid #111; border-radius:10px; background:#fff; padding:8px 10px;">
        <div style="font-size:12px; margin-bottom:6px;"><b>Mini signature spectrale</b> ${(typeof tLegacy === "function") ? tLegacy("(valeurs d'affichage 0–255)") : "(valeurs d'affichage 0–255)"}</div>
        <canvas id="${plotId}" style="width:100%; height:140px; display:block; background:#fff;"></canvas>
      </div>

      <div style="margin-top:10px; font-size:12px; color:#333; line-height:1.4; border:1px solid #eee; border-radius:10px; padding:10px; background:#fafafa;">
        Une image satellite contient plusieurs bandes. Chaque bande mesure l’intensité de lumière réfléchie par la surface du globe dans une partie du spectre lumineux (bande spectrale).<br>
        Chaque pixel contient donc des informations qui dépendent du paysage observé et de la bande choisie : on parle de <b>signature spectrale</b>.<br>
        Selon le satellite et la bande, ces informations peuvent aider à suggérer le type de milieu (eau, végétation, sols, etc.).
      </div>
    `;

    const plot = content.querySelector("#" + plotId);
    const ctx = plot.getContext("2d");

    function drawPlot(){
      const rect = plot.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      plot.width = Math.max(1, Math.floor(rect.width * dpr));
      plot.height = Math.max(1, Math.floor(rect.height * dpr));

      ctx.setTransform(1,0,0,1,0,0);
      ctx.clearRect(0,0,plot.width,plot.height);

      const padL = 36*dpr, padR = 12*dpr, padT = 10*dpr, padB = 26*dpr;
      const W = plot.width, H = plot.height;
      const plotW = Math.max(1, W - padL - padR);
      const plotH = Math.max(1, H - padT - padB);

      ctx.strokeStyle = "#111";
      ctx.lineWidth = 1*dpr;
      ctx.beginPath();
      ctx.moveTo(padL, padT);
      ctx.lineTo(padL, padT + plotH);
      ctx.lineTo(padL + plotW, padT + plotH);
      ctx.stroke();

      ctx.fillStyle = "#111";
      ctx.font = `${Math.max(10, 11*dpr)}px system-ui`;
      for (const v of [0,128,255]){
        const yy = padT + (1 - v/255) * plotH;
        ctx.strokeStyle = "#eee";
        ctx.beginPath(); ctx.moveTo(padL, yy); ctx.lineTo(padL+plotW, yy); ctx.stroke();
        ctx.fillStyle = "#111";
        ctx.fillText(String(v), 4*dpr, yy + 4*dpr);
      }

      const xAt = (i)=> padL + (i/(Math.max(1, scaled.length-1))) * plotW;
      const yAt = (v)=> padT + (1 - v/255) * plotH;

      ctx.strokeStyle = "#007aff";
      ctx.lineWidth = 2*dpr;
      ctx.beginPath();
      scaled.forEach((v,i)=>{
        const xx = xAt(i);
        const yy = yAt(v);
        if (i===0) ctx.moveTo(xx,yy); else ctx.lineTo(xx,yy);
      });
      ctx.stroke();

      ctx.fillStyle = "#ff3b30";
      scaled.forEach((v,i)=>{
        const xx = xAt(i);
        const yy = yAt(v);
        ctx.beginPath(); ctx.arc(xx,yy,3.2*dpr,0,Math.PI*2); ctx.fill();
      });

      ctx.fillStyle = "#111";
      const step = scaled.length > 16 ? 2 : 1;
      for (let i=0;i<scaled.length;i+=step){
        const xx = xAt(i);
        ctx.fillText(`B${i+1}`, xx-10*dpr, padT+plotH+18*dpr);
      }
    }

    drawPlot();
  }

function installPixelPicker(win){
    // Pixel picking (signature spectrale + classification) compatible souris + tactile.
    //
    // Desktop / souris :
    //   - clic (sans déplacement notable) => pick pixel
    //
    // Mobile / tactile :
    //   - appui long (sans déplacement) => pick pixel
    //   - pan / pinch => pas de pick
    //
    // Ajuste ici le délai si besoin.
    const LONG_PRESS_MS = 550;  // 0.8s (2s est souvent perçu comme trop long)
    const MOVE_CANCEL_PX = 10;  // annule si le doigt bouge trop

    const canvas = win.canvas;

    let activeId = null;      // pointerId principal (pour éviter multi-touch)
    let down = null;          // {x,y}
    let moved = false;
    let multi = false;        // vrai si multi-touch détecté pendant le geste
    let lpTimer = null;       // timer long-press
    let lpFired = false;      // pour éviter double pick
    let downPointerType = null;

    const TH2 = 9; // ~3px pour distinguer un vrai "tap" souris

    function clearLP(){
      if (lpTimer){ clearTimeout(lpTimer); lpTimer = null; }
      lpFired = false;
    }

    async function doPickAt(clientX, clientY){
      if (!isSpectralEnabled() && pickClassIndex === null) return;
      const px = canvasPointToImagePixel(win, clientX, clientY);
      if (!px) return;

      try{
        const vals = await readPixelAllBands(px.x, px.y);
        await openPixelInfoWindow(px.x, px.y, vals);
      }catch(err){
        showError(err);
      }
    }

    canvas.addEventListener("pointerdown", (e) => {
      if (!isSpectralEnabled() && pickClassIndex === null) return;

      // souris : uniquement bouton gauche
      if (e.pointerType === "mouse" && e.button !== 0) return;

      // si un autre doigt est déjà posé => pinch/pan, pas de pick
      if (activeId !== null && activeId !== e.pointerId){
        multi = true;
        return;
      }

      activeId = e.pointerId;
      downPointerType = e.pointerType;
      down = { x: e.clientX, y: e.clientY };
      moved = false;
      multi = false;
      clearLP();

      // Tactile / pen : long-press => pick
      if (e.pointerType !== "mouse"){
        lpTimer = setTimeout(async () => {
          // si le geste est toujours valide (pas bougé, pas multi-touch)
          if (activeId === e.pointerId && down && !moved && !multi){
            lpFired = true;
            await doPickAt(down.x, down.y);
            // mini feedback haptique si dispo
            if (navigator.vibrate) navigator.vibrate(15);
          }
        }, LONG_PRESS_MS);
      }

      // Important pour iOS/Android (évite sélection/menus, etc.)
      e.preventDefault();
    }, { passive:false });

    canvas.addEventListener("pointermove", (e) => {
      if (activeId === null || e.pointerId !== activeId || !down) return;

      const dx = e.clientX - down.x;
      const dy = e.clientY - down.y;

      // seuil plus tolérant sur tactile (évite annulation par micro-tremblements)
      const movedTooMuch = (downPointerType === "mouse")
        ? ((dx*dx + dy*dy) > TH2)
        : (Math.hypot(dx, dy) > MOVE_CANCEL_PX);

      if (movedTooMuch){
        moved = true;
        clearLP();
      }

      e.preventDefault();
    }, { passive:false });

    canvas.addEventListener("pointerup", async (e) => {
      if (activeId === null || e.pointerId !== activeId) return;

      const wasMoved = moved;
      const wasMulti = multi;
      const wasLP = lpFired;
      const pType = downPointerType;

      activeId = null;
      down = null;
      moved = false;
      multi = false;
      downPointerType = null;
      clearLP();

      if (!isSpectralEnabled() && pickClassIndex === null) return;

      // Long-press tactile : déjà déclenché via timer
      if (pType !== "mouse") return;

      // Souris : clic (sans bouger / sans multi-touch)
      if (wasMoved || wasMulti || wasLP) return;

      await doPickAt(e.clientX, e.clientY);

      e.preventDefault();
    }, { passive:false });

    canvas.addEventListener("pointercancel", () => {
      activeId = null;
      down = null;
      moved = false;
      multi = false;
      downPointerType = null;
      clearLP();
    }, { passive:false });

    // Note : le pan/pinch du canvas est géré ailleurs (pointer events).
    // Ici on se contente d'ajouter un "pick" sûr (clic souris / appui long tactile).
  }


