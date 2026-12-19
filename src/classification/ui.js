  // =======================
  //  UI : OUVRIR / FERMER LA FENÊTRE DE CLASSIFICATION (interrupteur)
  // =======================
  let classifyCtrlWin = null; // {winEl, contentEl, onClose}

  function setClassifyButtonState(){
    const b = $("btnOpenClassify");
    if (!b) return;
    const isOpen = !!(classifyCtrlWin && classifyCtrlWin.winEl && classifyCtrlWin.winEl.isConnected);
    b.textContent = isOpen ? "Classification guidée ouverte" : "Démarrer une classification";
  }

  function ensureClassificationWindow(){
    if (autoClassifyCtrlWin && autoClassifyCtrlWin.el && autoClassifyCtrlWin.el.isConnected){
      try{ autoClassifyCtrlWin.el.remove(); }catch(e){}
      autoClassifyCtrlWin = null;
    }
    // En mode classification : la signature spectrale reste disponible (grande zone de travail)
    if (classifyCtrlWin) return classifyCtrlWin;

    // Nouvelle classification = paramètres et module cartographique propres.
    resetClassificationOptionsToDefault({ clearClassCfg:true });
    resetCartoClassificationState();

    const w = createWindow({
      title: "Classification guidée",
      x: 80,
      y: 70,
      w: 520,
      h: 540
    });

    const host = setWindowHtml(w, `
      <div style="display:flex; flex-direction:column; gap:10px; padding-bottom:18px;">
        <div style="font-weight:700;">1) Nommer la classification</div>
        <div class="row" style="gap:8px;">
          <input id="clsName" type="text" placeholder="Ex : Eau / végétation / sols" style="flex:1; min-width:0;">
        </div>

        <div style="font-weight:700; margin-top:6px;">2) Choisir le nombre de classes</div>
        <div class="row" style="gap:8px; align-items:center;">
          <input id="clsK" type="number" min="2" max="8" value="4" style="width:90px;">
          <button id="btnInitClasses" style="flex:1;">OK</button>
        </div>

        <div class="row" style="gap:8px; align-items:center; margin-top:2px; flex-wrap:wrap;">
  <label style="display:flex; align-items:center; gap:8px; font-size:13px;">
    <input id="optimize" type="checkbox">
    <span><b>Optimisation</b> (avancé)</span>
  </label>
  <span class="muted" style="font-size:12px; opacity:.75;">Bande d’appui :</span>
  <select id="supportBand" style="padding:6px 8px; font-size:12.5px;"></select>
</div>
        <div class="muted" style="font-size:12px; line-height:1.35; margin-top:-4px;">
          Aide à mieux distinguer certaines surfaces (ex : eau vs bâti) en ajoutant une information de “texture”.
        </div>

        <div style="font-weight:700; margin-top:8px;">3) Méthode d’entraînement</div>
        <div class="row" style="gap:8px; align-items:center; margin-top:2px;">
          <label style="font-size:13px; display:flex; align-items:center; gap:8px; width:100%;">
            <span>Méthode :</span>
            <select id="trainingMode" style="flex:1; min-width:0;">
              <option value="single" selected>1 pixel de référence</option>
              <option value="multi">Plusieurs pixels (moyenne)</option>
            </select>
          </label>
        </div>
        <div class="muted" style="font-size:12px; line-height:1.35; margin-top:-4px;">
          Le mode plusieurs pixels calcule une moyenne des pixels sélectionnés pour une classe.
        </div>

        <div style="font-weight:700; margin-top:6px;">4) Définir chaque classe</div>
        <div class="muted" style="font-size:12px; line-height:1.35;">
          Pour chaque classe : choisis une <b>couleur</b>, un <b>nom</b>, puis une référence dans l’image RVB.
        </div>

        <div id="classList" style="margin-top:6px; display:flex; flex-direction:column; gap:8px;"></div>

        <div class="row" style="margin-top:8px;">
          <button id="btnRunClassify" style="width:100%;" disabled>Lancer la classification</button>
        </div>

        <div class="muted" style="margin-top:8px; font-size:12px; line-height:1.35;">
          <b>Principe :</b><br>
          Une image satellite contient plusieurs bandes. Chaque bande mesure l’intensité de lumière réfléchie par la surface du globe dans une partie du spectre lumineux (bande spectrale).<br>
          Chaque pixel contient donc des informations qui dépendent du paysage observé et de la bande choisie : on parle de signature spectrale.<br>
          Selon le satellite et la bande, ces informations peuvent aider à suggérer le type de milieu (eau, végétation, sols, etc.).
        </div>
      </div>
    `, { padding: "10px 10px 22px 10px" });


    // Tailles adaptées (bornées)
    try{
      const desiredH = Math.max(580, Math.min(820, 580 + Math.max(0, bandCount-3)*16));
      w.el.style.width = "540px";
      w.el.style.height = desiredH + "px";
    }catch(e){}

    // Définir classes (OK)
    $("btnInitClasses").addEventListener("click", () => {
      const k = Math.max(2, Math.min(8, parseInt($("clsK").value, 10) || 4));
      $("clsK").value = String(k);
      const pal = defaultPalette(k);
      classCfg = Array.from({length:k}, (_,i)=>({
        label: (typeof tLegacy === "function") ? tLegacy(`Classe ${i+1}`) : `Classe ${i+1}`,
        visible: true,
        mapVisible: true,
        fillPattern: "solid",
        color: pal[i],
        refVec: null,
        refTex: 0,
        refN: 0,
        refInfo: "",
        refSamples: []
      }));
      pickClassIndex = null;
      renderClassList();
    });

    
    
    // Optimisation : checkbox (recommandé)
    const optBox = $("optimize");
    if (optBox){
      optimizeOn = !!optBox.checked;
      optBox.addEventListener("change", () => { optimizeOn = !!optBox.checked; });
    }

    // Bande d’appui (menu déroulant)
    const sb = $("supportBand");
    if (sb){
      sb.innerHTML = "";
      for (let i=0;i<bandCount;i++){
        const opt = document.createElement("option");
        opt.value = String(i);
        opt.textContent = `B${i+1}`;
        sb.appendChild(opt);
      }
      supportBandIndex = Math.max(0, Math.min(bandCount-1, supportBandIndex|0));
      sb.value = String(supportBandIndex);
      sb.disabled = !optimizeOn;
      sb.addEventListener("change", ()=>{ supportBandIndex = parseInt(sb.value,10) || 0; });
      // si on désactive l’optimisation, on grise la liste
      if (optBox){
        optBox.addEventListener("change", ()=>{ sb.disabled = !optBox.checked; });
      }
    }


    // Méthode d’entraînement : 1 pixel ou plusieurs pixels (moyenne)
    const tm = $("trainingMode");
    if (tm){
      tm.value = trainingMode;
      tm.addEventListener("change", ()=>{
        setTrainingMode(tm.value);
      });
    }


// Nom de classification : met à jour le titre en direct (sans bouton OK)
    const nameInput = $("clsName");
    if (nameInput){
      nameInput.addEventListener("input", () => {
        const name = (nameInput.value || "").trim();
        const titleEl = w.el.querySelector(".titleText");
        if (titleEl) titleEl.textContent = name ? `Classification supervisée — ${name}` : "Classification supervisée";
      });
    }

    // Lancer la classification (bouton présent dans cette fenêtre)
    const runBtn = $("btnRunClassify");
    if (runBtn){
      runBtn.addEventListener("click", async () => {
        try{
          const clsTitle = ((document.getElementById("clsName")?.value || "").trim());
          // Nouvelle classification = nouveau croquis : on efface l'ancien habillage
          // avant de mémoriser le nouveau titre.
          resetCartoClassificationState();
          window.__lastClsTitle = clsTitle;
          await runGuidedClassification();
          // Les options avancées repartent ensuite par défaut pour la prochaine classification.
          resetClassificationOptionsToDefault({ clearClassCfg:false });
          // Une fois lancé (et la fenêtre résultat ouverte), on ferme la fenêtre de paramètres
          closeClassificationWindow();
        }catch(err){
          showError(err);
        }
      });
    }

    // Init par défaut
    $("btnInitClasses").click();

    // OnClose : reset bouton
    // (on ne monkey-patche pas remove; on intercepte le bouton close via l'event déjà dans createWindow)
    // => on écoute la suppression DOM
    const obs = new MutationObserver(() => {
      if (!document.body.contains(w.el)){
        classifyCtrlWin = null;
        setSpectralUIBlocked(false);
        setClassifyButtonState();
        obs.disconnect();
      }
    });
    obs.observe(document.body, {childList:true, subtree:true});

    classifyCtrlWin = { winEl: w.el, contentEl: host, winObj: w };
    setClassifyButtonState();
    bringToFront(w.el);
    return classifyCtrlWin;
  }

  function closeClassificationWindow(){
    if (!classifyCtrlWin) return;
    try{ classifyCtrlWin.winEl.remove(); }catch(e){}
    classifyCtrlWin = null;
    setSpectralUIBlocked(false);
    setClassifyButtonState();
  }

  $("btnOpenClassify").addEventListener("click", () => {
    if (classifyCtrlWin && classifyCtrlWin.winEl && classifyCtrlWin.winEl.isConnected) return;
    classifyCtrlWin = null;
    ensureClassificationWindow();
  });
  setClassifyButtonState();

  // live language switch for an already-open guided
  // classification window. Re-render only labels/defaults; keep training state.
  window.addEventListener("edupixsat:languagechange", function(){
    setClassifyButtonState();
    if (!classifyCtrlWin || !classifyCtrlWin.winEl || !classifyCtrlWin.winEl.isConnected) return;
    try{
      if (window.EDUPIXSAT_I18N){
        classCfg.forEach((c, i)=>{
          if (!c) return;
          c.label = window.EDUPIXSAT_I18N.translateGeneratedDefault(c.label, `Classe ${i+1}`);
        });
        window.EDUPIXSAT_I18N.apply(classifyCtrlWin.winEl);
      }
      renderClassList();
      const nameInput = classifyCtrlWin.winEl.querySelector("#clsName");
      const titleEl = classifyCtrlWin.winEl.querySelector(".titleText");
      const name = nameInput ? String(nameInput.value || "").trim() : "";
      if (titleEl && name){
        const base = (typeof tLegacy === "function") ? tLegacy("Classification supervisée") : "Classification supervisée";
        titleEl.textContent = `${base} — ${name}`;
      }
    }catch(e){}
  });

