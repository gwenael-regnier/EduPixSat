  // Une seule "session d'édition" du croquis à la fois (correction OU édition
  // de la légende/titre), pour éviter de se perdre entre deux états non
  // conclus. Le blocage se résout toujours en validant (jamais en annulant :
  // aucune perte de données possible depuis ce garde-fou) — si l'utilisateur
  // veut vraiment annuler, il le fait lui-même dans la fenêtre restée ouverte.
  function openClassifyEditSessionType(){
    if (window.EduPixSatCorrection && window.EduPixSatCorrection.sessionActive) return "correction";
    if (cartoHabillageWin && cartoHabillageWin.el && cartoHabillageWin.el.isConnected) return "habillage";
    return null;
  }

  async function guardClassifyEditSession(excludeType){
    const open = openClassifyEditSessionType();
    if (!open || open === excludeType) return true;
    const label = open === "correction" ? "une correction de classification" : "une édition du croquis (légende, titre…)";
    const ok = await confirmDialogChoice(
      "⚠️ Session en cours",
      `Vous avez ${label} non validée. Il faut la valider ou l'annuler avant de continuer.`,
      "Valider maintenant et continuer",
      "Retour à l'édition"
    );
    if (!ok) return false;
    if (open === "correction"){
      const btn = document.getElementById("classificationCorrectionValidate");
      if (btn) btn.click();
    } else if (open === "habillage" && cartoHabillageWin && cartoHabillageWin.el){
      const btn = cartoHabillageWin.el.querySelector("#cartoValidateBtn");
      if (btn) btn.click();
    }
    return true;
  }

  function confirmNewCarto(){
    return new Promise((resolve)=>{
      const backdrop = document.createElement("div");
      backdrop.style.position = "absolute";
      backdrop.style.inset = "0";
      backdrop.style.background = "rgba(0,0,0,0.25)";
      backdrop.style.display = "flex";
      backdrop.style.alignItems = "center";
      backdrop.style.justifyContent = "center";
      backdrop.style.zIndex = "10000010";

      const box = document.createElement("div");
      box.style.background = "#fff";
      box.style.border = "1px solid #111";
      box.style.borderRadius = "12px";
      box.style.padding = "18px";
      box.style.width = "min(520px, calc(100% - 28px))";
      box.style.boxShadow = "0 20px 60px rgba(0,0,0,.25)";
      box.style.fontSize = "14px";
      box.setAttribute("role","dialog");
      box.setAttribute("aria-modal","true");

      box.innerHTML = `
        <div style="font-weight:800; margin-bottom:10px;">⚠️ Attention</div>
        <div style="line-height:1.35; margin-bottom:14px;">
          Le croquis actuel sera remplacé et les modifications non enregistrées seront perdues.<br>
          Voulez-vous continuer ?
        </div>
        <div style="display:flex; justify-content:flex-end; gap:10px;">
          <button type="button" data-confirm="no" style="border:1px solid #111; border-radius:10px; background:#fff; padding:8px 12px;">Non</button>
          <button type="button" data-confirm="yes" style="border:1px solid #111; border-radius:10px; background:#111; color:#fff; padding:8px 12px;">Oui</button>
        </div>
      `;

      let done = false;
      const finish = (v)=>{
        if (done) return;
        done = true;
        try{ window.removeEventListener("keydown", onKey); }catch(e){}
        try{ backdrop.remove(); }catch(e){}
        resolve(v);
      };

      backdrop.addEventListener("mousedown", (ev)=>{
        if (ev.target === backdrop) finish(false);
      });

      box.querySelector('[data-confirm="yes"]').addEventListener("click", ()=>finish(true));
      box.querySelector('[data-confirm="no"]').addEventListener("click", ()=>finish(false));

      const onKey = (ev)=>{
        if (ev.key === "Escape"){ ev.preventDefault(); finish(false); }
        if (ev.key === "Enter"){ ev.preventDefault(); finish(true); }
      };
      window.addEventListener("keydown", onKey);

      workspace.appendChild(backdrop);
      backdrop.appendChild(box);
      try{ box.querySelector('[data-confirm="no"]').focus(); }catch(e){}
    });
  }


  function hasOpenCarto(){
    return !!(classifyWin && classifyWin.el && classifyWin.el.isConnected);
  }

  function closeCartoHabillageWindow(expectedWin){
    const target = expectedWin || cartoHabillageWin;
    if (!target) {
      if (!expectedWin) cartoHabillageWin = null;
      return;
    }
    if (cartoHabillageWin === target) cartoHabillageWin = null;
    try{ if (target.el) removeFromDock(target.el); }catch(e){}
    try{ if (target.el && target.el.isConnected) target.el.remove(); }catch(e){}
  }

  function discardOpenCarto(){
    closeCartoHabillageWindow();

    try{
      if (classifyWin && classifyWin.el && classifyWin.el.isConnected){
        try{ removeFromDock(classifyWin.el); }catch(e){}
        classifyWin.el.remove();
      }
    }catch(e){}
    classifyWin = null;
    resetCartoClassificationState();
  }

  async function confirmAndDiscardOpenCarto(){
    if (!hasOpenCarto()) return true;
    const ok = await confirmNewCarto();
    if (!ok) return false;
    discardOpenCarto();
    return true;
  }



