  function openCartoHabillageWindow(){
    if (!classifyOut){
      toast("Lance d’abord une classification.");
      return;
    }
    if (cartoHabillageWin && cartoHabillageWin.el && cartoHabillageWin.el.isConnected){
      bringToFront(cartoHabillageWin.el);
      return;
    }

    // Sur mobile, l'éditeur s'ouvre comme une vraie fenêtre indépendante,
    // comme la correction. Le croquis reste derrière et son tiroir de légende
    // est refermé pour libérer toute la surface lorsque l'on y revient.
    if (classifyWin && typeof classifyWin.__setCartoLegendOpen === "function"){
      classifyWin.__setCartoLegendOpen(false);
    }

    let pendingSurfaceDraft = null;
    const mobileEditor = isMobileCartoLayout();
    const phoneEditor = isPhoneCartoLayout();
    const w = createWindow({
      title: phoneEditor ? "Modifier le croquis" : "Compléter le croquis",
      x: mobileEditor ? 8 : 110,
      y: mobileEditor ? 8 : 70,
      w: mobileEditor ? Math.max(300, workspace.clientWidth - 16) : 590,
      h: mobileEditor ? Math.max(420, workspace.clientHeight - 16) : Math.min(760, Math.max(620, workspace.clientHeight - 70)),
      onClose: ()=>{
        if (pendingSurfaceDraft && typeof pendingSurfaceDraft.cancel === "function") pendingSurfaceDraft.cancel("editor-close");
        pendingSurfaceDraft = null;
        cartoHabillageWin = null;
      }
    });
    cartoHabillageWin = w;
    const cartoEditSessionId = Number(window.__cartoEditingSessionId || 0);
    w.el.dataset.cartoEditSession = String(cartoEditSessionId);
    const isCurrentCartoEditSession = ()=> Number(window.__cartoEditingSessionId || 0) === cartoEditSessionId;
    const host = setWindowHtml(w, `
      <div class="carto-guide">
        <div class="carto-intro">
          <strong>Transforme la classification en croquis</strong>
          Le fond coloré est déjà construit. Il reste seulement à organiser la légende et à ajouter quelques informations utiles.
        </div>
        <div class="carto-steps" aria-label="Étapes du croquis">
          <div class="carto-step"><span>1</span>Compléter et organiser la légende</div>
          <div class="carto-step"><span>2</span>Ajouter des informations</div>
          <div class="carto-step"><span>3</span>Ajouter un titre</div>
          <div class="carto-step"><span>4</span>Source ou crédit</div>
          <div class="carto-step"><span>5</span>Valider</div>
        </div>

        <section class="carto-card">
          <div class="carto-card-title"><div><h3>1. Légende</h3><p>Pour chaque classe, choisis la couleur et, si nécessaire, active des hachures diagonales ou croisées. Sans motif, la classe reste en aplat. Tu peux ensuite la renommer, la regrouper et la réordonner. Décoche une classe pour la masquer ; l’œil permet exceptionnellement de la conserver seulement sur le croquis.</p></div></div>
          <div class="carto-tools">
            <button id="cartoAddPoint" class="carto-tool" type="button"><b>+ Figuré ponctuel</b><small>Localiser une ville, un port ou un lieu important</small></button>
            <button id="cartoAddLine" class="carto-tool" type="button"><b>+ Figuré linéaire</b><small>Ligne, flèche ou double flèche : axe, limite, itinéraire ou flux</small></button>
            <button id="cartoAddTexture" class="carto-tool" type="button"><b>+ Figuré de surface</b><small>Hachures ou aplat pour mettre en valeur un espace</small></button>
            <button id="cartoAddSubtitle" class="carto-tool" type="button"><b>+ Ajouter un sous-titre</b><small>Regrouper plusieurs informations</small></button>
          </div>
          <div id="cartoLegendList" style="display:flex; flex-direction:column; gap:8px;"></div>
          <div class="carto-help">Astuce : un clic sélectionne le figuré ; un second clic sans déplacement le désélectionne. Une surface se modifie directement par ses sommets et se déplace en faisant glisser son intérieur. Les extrémités règlent la longueur d’un figuré linéaire et son losange central permet de le courber.</div>
        </section>

        <section class="carto-card">
          <div class="carto-card-title"><div><h3>2. Informations sur la carte</h3><p>Ajoute l'orientation et les noms ou indications nécessaires à la lecture.</p></div></div>
          <div class="carto-tools">
            <button id="cartoAddText" class="carto-tool" type="button"><b>+ Ajouter un texte</b><small>Nom de lieu, indication libre…</small></button>
            <button id="cartoAddNorth" class="carto-tool" type="button"><b>+ Indiquer le Nord</b><small>Ajouter ou modifier l’orientation</small></button>
            <button id="cartoAddScale" class="carto-tool" type="button"><b>+ Échelle</b><small>Ajouter une échelle graphique calculée</small></button>
          </div>
          <div id="cartoNorthBox" style="margin-top:2px;"></div>
          <div id="cartoScaleBox" style="margin-top:8px;"></div>
          <div id="cartoTextList" style="display:flex; flex-direction:column; gap:8px; margin-top:8px;"></div>
          <div class="carto-help">Les textes peuvent être déplacés directement sur le croquis. Ils apparaîtront dans l’image exportée, mais pas dans la légende.</div>
        </section>

        <section class="carto-card">
          <div class="carto-card-title"><div><h3>3. Titre du croquis</h3><p>Une phrase courte qui résume ce que la légende et les informations viennent de montrer.</p></div></div>
          <input id="cartoTitleInput" type="text" placeholder="Ex. L’occupation du sol à Cayenne" style="width:100%; box-sizing:border-box;" value="${escapeHtml(getCartoTitle())}">
        </section>

        <section class="carto-card">
          <div class="carto-card-title"><div><h3>4. Source ou crédit</h3><p>Facultatif. Si ce champ reste vide, aucune mention n’apparaîtra sous le croquis exporté.</p></div></div>
          <textarea id="cartoSourceInput" rows="3" style="width:100%; box-sizing:border-box; resize:vertical;">${escapeHtml(getCartoSource())}</textarea>
        </section>

        <div class="carto-footer">
          <div class="carto-footer-actions">
            <button id="cartoPreviewBtn" type="button" style="${phoneEditor ? "" : "display:none;"}">Voir le croquis</button>
            <button id="cartoCancelBtn" type="button">Annuler</button>
            <button id="cartoValidateBtn" type="button" class="carto-primary">Valider</button>
          </div>
          <div id="cartoStatus" style="font-size:12px; color:#64748b; margin-top:8px;">Les modifications sont visibles immédiatement sur le croquis.</div>
        </div>
      </div>
    `, { padding:"0", background:"#f3f6fa", overflow:"auto" });

    const titleInput = host.querySelector("#cartoTitleInput");
    const sourceInput = host.querySelector("#cartoSourceInput");
    const legendListEl = host.querySelector("#cartoLegendList");
    const addSubtitleBtn = host.querySelector("#cartoAddSubtitle");
    const addPointBtn = host.querySelector("#cartoAddPoint");
    const addLineBtn = host.querySelector("#cartoAddLine");
    const addTextureBtn = host.querySelector("#cartoAddTexture");
    const addNorthBtn = host.querySelector("#cartoAddNorth");
    const addScaleBtn = host.querySelector("#cartoAddScale");
    const addTextBtn = host.querySelector("#cartoAddText");
    const northBoxEl = host.querySelector("#cartoNorthBox");
    const scaleBoxEl = host.querySelector("#cartoScaleBox");
    const textListEl = host.querySelector("#cartoTextList");
    const validateBtn = host.querySelector("#cartoValidateBtn");
    const cancelBtn = host.querySelector("#cartoCancelBtn");
    const previewBtn = host.querySelector("#cartoPreviewBtn");
    const statusEl = host.querySelector("#cartoStatus");

    const isScaleAvailable = ()=> !!buildNiceScaleValues(cartoGroundWidthMeters(getCartoGeoReference()));
    const refreshScaleAvailability = ()=>{
      if (!addScaleBtn) return;
      const available = isScaleAvailable();
      addScaleBtn.disabled = !available;
      addScaleBtn.title = available ? "Ajouter une échelle graphique" : "Échelle indisponible : métadonnées géographiques insuffisantes";
    };
    w.__refreshImageDependentControls = refreshScaleAvailability;
    refreshScaleAvailability();

    if (phoneEditor && previewBtn){
      previewBtn.addEventListener("click", ()=>{
        if (classifyWin && typeof classifyWin.__setCartoLegendOpen === "function"){
          classifyWin.__setCartoLegendOpen(false);
        }
        // La réduction place « Modifier le croquis » dans la barre inférieure :
        // un toucher suffit ensuite pour revenir à l'éditeur.
        if (typeof w.minimize === "function") w.minimize();
        if (classifyWin && classifyWin.el && classifyWin.el.isConnected) bringToFront(classifyWin.el);
      });
    }

    let localClasses = classCfg.map(c => ({ ...c }));
    // Mémoire d'interface uniquement : décocher « Motif » revient à l'aplat
    // sans oublier le dernier motif choisi pendant l'édition en cours.
    const classPatternMemory = localClasses.map(c => {
      const pattern=getClassFillPattern(c);
      return pattern === "solid" ? "hatch" : pattern;
    });
    let localPointSymbols = getCartoPointSymbols();
    let localTexts = getCartoTexts();
    let localNorth = getCartoNorth();
    let localScale = getCartoScale();
    const savedTitleValue = getCartoTitle();
    const savedSourceValue = getCartoSource();
    const savedRowsValue = (Array.isArray(window.__lastClsLegendRows) && window.__lastClsLegendRows.length)
      ? window.__lastClsLegendRows.map(r => ({ ...r }))
      : localClasses.map((c, i) => ({ type:"class", classIndex:i }));
    const savedPointSymbolsValue = clonePointSymbols(localPointSymbols);
    const savedTextsValue = cloneCartoTexts(localTexts);
    const savedNorthValue = localNorth ? { ...localNorth } : null;
    const savedScaleValue = localScale ? { ...localScale } : null;
    let localRows = savedRowsValue.map(r => ({ ...r }));
    let draggedLegendIndex = null;
    let dragArmed = false;
    let legendAutoScrollFrame = null;
    let legendAutoScrollSpeed = 0;

    function cancelPendingSurfaceDraft(reason="tool-change"){
      const draft=pendingSurfaceDraft;
      pendingSurfaceDraft=null;
      if (draft && typeof draft.cancel==="function") draft.cancel(reason);
    }

    const stopLegendAutoScroll = ()=>{
      legendAutoScrollSpeed = 0;
      if (legendAutoScrollFrame != null) cancelAnimationFrame(legendAutoScrollFrame);
      legendAutoScrollFrame = null;
    };
    const runLegendAutoScroll = ()=>{
      if (draggedLegendIndex == null || !legendAutoScrollSpeed){ stopLegendAutoScroll(); return; }
      host.scrollTop += legendAutoScrollSpeed;
      legendAutoScrollFrame = requestAnimationFrame(runLegendAutoScroll);
    };
    host.addEventListener("dragover", (e)=>{
      if (draggedLegendIndex == null) return;
      const rect=host.getBoundingClientRect();
      const threshold=Math.min(72,Math.max(42,rect.height*.12));
      const topDistance=e.clientY-rect.top;
      const bottomDistance=rect.bottom-e.clientY;
      let speed=0;
      if (topDistance < threshold) speed=-Math.max(2,Math.round((threshold-topDistance)/7));
      else if (bottomDistance < threshold) speed=Math.max(2,Math.round((threshold-bottomDistance)/7));
      legendAutoScrollSpeed=Math.max(-14,Math.min(14,speed));
      if (legendAutoScrollSpeed && legendAutoScrollFrame == null) legendAutoScrollFrame=requestAnimationFrame(runLegendAutoScroll);
      if (!legendAutoScrollSpeed) stopLegendAutoScroll();
    });
    host.addEventListener("wheel", (e)=>{
      if (draggedLegendIndex == null) return;
      host.scrollTop += e.deltaY;
      e.preventDefault();
    }, {passive:false});
    host.addEventListener("drop", stopLegendAutoScroll);
    host.addEventListener("dragend", stopLegendAutoScroll);

    function getSelectedPointId(){
      return String(edupixSelectedCartoPointId || "");
    }
    function findPointById(id){
      const sid = String(id || "");
      return localPointSymbols.find(s => String((s && s.id) || "") === sid) || null;
    }
    function getSelectedPointForGroup(groupId){
      const gid = String(groupId || "");
      const selected = findPointById(getSelectedPointId());
      if (selected && pointMatchesGroupReference(selected, gid)) return selected;
      return localPointSymbols.find(s => pointMatchesGroupReference(s, gid)) || null;
    }
    function selectLocalPoint(sym){
      if (!sym) return;
      selectCartoPointInstance(sym);
    }
    function clearSelectedPointIfNeeded(id){
      if (String(edupixSelectedCartoPointId || "") === String(id || "")){
        edupixSelectedCartoPointId = null;
        edupixSelectedCartoTextId = null;
        edupixSelectionFlashUntil = 0;
      }
    }

    function setStatus(msg, isErr){
      statusEl.textContent = msg || "";
      statusEl.style.color = isErr ? "#b42318" : "#666";
    }

    function normalizeRows(){
      const max = localClasses.length;
      localRows = localRows.filter(r => {
        if (!r || !r.type) return false;
        if (r.type === "subtitle") return true;
        if (r.type === "point") return localPointSymbols.some(p => pointMatchesGroupReference(p, r.pointId));
        return Number.isInteger(r.classIndex) && r.classIndex >= 0 && r.classIndex < max;
      });
    }

    function pushPreview(){
      if (!isCurrentCartoEditSession()) return;
      if (!classifyWin || !classifyWin.el || !classifyWin.el.isConnected) return;
      refreshClassifyWindowView({
        title: titleInput.value.trim(),
        rows: localRows,
        classes: localClasses,
        points: localPointSymbols,
        texts: localTexts,
        north: localNorth,
        scale: localScale
      }, {
        enablePointDrag:true,
        onPointSymbolsChange:(pts)=>{ localPointSymbols = clonePointSymbols(pts); },
        onCartoTextsChange:(txts)=>{ localTexts = cloneCartoTexts(txts); renderTextRows(); },
        onNorthChange:(north)=>{ localNorth = north ? { ...north } : null; renderNorthBox(); },
        onScaleChange:(scale)=>{ localScale = scale ? { ...scale } : null; renderScaleBox(); }
      });
    }

    function renderNorthBox(){
      if (!northBoxEl) return;
      northBoxEl.innerHTML = "";
      if (!localNorth) return;
      const wrap = document.createElement("div");
      wrap.className = "row";
      wrap.style.gap = "8px";
      wrap.style.alignItems = "center";
      wrap.style.padding = "8px";
      wrap.style.border = "1px solid #e5e7eb";
      wrap.style.borderRadius = "10px";
      wrap.style.background = "#fff";
      wrap.innerHTML = `
        <div style="width:48px; display:flex; justify-content:center; align-items:center; flex:0 0 48px;" title="Symbole d’orientation du Nord"><svg width="44" height="42" viewBox="0 0 44 42" aria-hidden="true"><text x="22" y="10" text-anchor="middle" font-size="11" font-weight="800" fill="#111">N</text><path d="M 22 14 L 28.5 25 L 24.8 25 L 24.8 40 L 19.2 40 L 19.2 25 L 15.5 25 Z" fill="${escapeHtml(localNorth.color || "#ffffff")}" stroke="#111" stroke-width="1.35"/></svg></div>
        <div style="flex:1; min-width:0; font-size:13px;">Nord</div>
        <input type="color" id="cartoNorthColor" value="${escapeHtml(localNorth.color || "#ffffff")}" class="carto-color-input" title="Modifier la couleur de la flèche Nord" aria-label="Modifier la couleur de la flèche Nord">
        <button type="button" id="cartoNorthDel" title="Supprimer la flèche Nord" aria-label="Supprimer la flèche Nord">✕</button>
      `;
      northBoxEl.appendChild(wrap);
      const c = northBoxEl.querySelector('#cartoNorthColor');
      const d = northBoxEl.querySelector('#cartoNorthDel');
      if (c) c.addEventListener('change', ()=>{ localNorth.color = c.value; renderNorthBox(); pushPreview(); });
      if (d) d.addEventListener('click', ()=>{ localNorth = null; renderNorthBox(); pushPreview(); });
    }

    function renderScaleBox(){
      if (!scaleBoxEl) return;
      scaleBoxEl.innerHTML = "";
      if (!localScale) return;
      const resolved = resolveCartoScale(localScale);
      if (!resolved) return;
      const wrap = document.createElement("div");
      wrap.className = "row";
      wrap.style.gap = "8px";
      wrap.style.alignItems = "center";
      wrap.style.padding = "8px";
      wrap.style.border = "1px solid #e5e7eb";
      wrap.style.borderRadius = "10px";
      wrap.style.background = "#fff";
      const options = resolved.choices.options.map(value => `<option value="${value}" ${localScale.mode === "manual" && Number(localScale.valueMeters) === value ? "selected" : ""}>${escapeHtml(formatScaleDistance(value))}</option>`).join("");
      wrap.innerHTML = `
        <div style="width:48px;display:flex;justify-content:center;align-items:center;flex:0 0 48px;font-weight:800;">↔</div>
        <div style="flex:1;min-width:0;font-size:13px;">Échelle</div>
        <select id="cartoScaleValue" style="max-width:112px;">
          <option value="auto" ${localScale.mode !== "manual" ? "selected" : ""}>Auto</option>
          ${options}
        </select>
        <input type="color" id="cartoScaleColor" value="${escapeHtml(localScale.color || "#ffffff")}" class="carto-color-input" title="Modifier la couleur de l’échelle" aria-label="Modifier la couleur de l’échelle">
        <button type="button" id="cartoScaleDel" title="Supprimer l’échelle" aria-label="Supprimer l’échelle">✕</button>`;
      scaleBoxEl.appendChild(wrap);
      const valueSelect = scaleBoxEl.querySelector("#cartoScaleValue");
      const colorInput = scaleBoxEl.querySelector("#cartoScaleColor");
      const deleteBtn = scaleBoxEl.querySelector("#cartoScaleDel");
      if (valueSelect) valueSelect.addEventListener("change", ()=>{
        if (valueSelect.value === "auto"){
          localScale.mode = "auto";
          delete localScale.valueMeters;
        } else {
          localScale.mode = "manual";
          localScale.valueMeters = Number(valueSelect.value);
        }
        renderScaleBox(); pushPreview();
      });
      if (colorInput) colorInput.addEventListener("change", ()=>{ localScale.color = colorInput.value; renderScaleBox(); pushPreview(); });
      if (deleteBtn) deleteBtn.addEventListener("click", ()=>{ localScale = null; renderScaleBox(); pushPreview(); });
    }

    function renderLegendRows(){
      normalizeRows();
      legendListEl.innerHTML = "";
      localRows.forEach((row, i)=>{
        const wrap = document.createElement("div");
        wrap.className = "row";
        wrap.style.gap = "8px";
        wrap.style.alignItems = "center";
        wrap.style.padding = "8px";
        wrap.style.border = "1px solid #e5e7eb";
        wrap.style.borderRadius = "10px";
        wrap.style.background = "#fff";
        if (row.type === "subtitle"){
          wrap.innerHTML = `
            <div style="font-weight:700; min-width:74px;">Sous-titre</div>
            <input type="text" data-subtitle="${i}" title="Modifier le sous-titre" aria-label="Modifier le sous-titre" value="${escapeHtml(row.text || "")}" style="flex:1; min-width:0;">
            <button type="button" data-up="${i}" title="Monter dans la légende" aria-label="Monter dans la légende">↑</button>
            <button type="button" data-down="${i}" title="Descendre dans la légende" aria-label="Descendre dans la légende">↓</button>
            <button type="button" data-del="${i}" title="Retirer de la légende" aria-label="Retirer de la légende">✕</button>
          `;
        } else if (row.type === "point") {
          const p = getPointGroupFirst(localPointSymbols, row.pointId) || { id:"", groupId:String(row.pointId || ""), label:"Repère", color:"#ff3b30", shape:"circle", size:21, angle:0 };
          // Toujours piloter la ligne par l'identifiant du GROUPE. Dans les anciens .pix,
          // l'id de la première occurrence peut différer du groupId enregistré dans la légende.
          const pointGroupId = resolvePointGroupReference(localPointSymbols, row.pointId || getPointGroupId(p) || p.id || "");
          if (p.shape === "line") {
            const linearType = getLinearType(p);
            wrap.innerHTML = `
              <div style="width:48px;display:flex;justify-content:center;align-items:center;flex:0 0 48px;">${makePointRowPreviewHtml(p)}</div>
              <input type="text" data-point-label="${escapeHtml(pointGroupId)}" title="Modifier le libellé" aria-label="Modifier le libellé" value="${escapeHtml(String(p.label ?? ""))}" style="flex:1;min-width:100px;">
              <select data-linear-type="${escapeHtml(pointGroupId)}" style="width:116px;" title="Modifier la forme du figuré linéaire" aria-label="Modifier la forme du figuré linéaire"><option value="line" ${linearType==="line"?"selected":""}>Ligne</option><option value="arrow" ${linearType==="arrow"?"selected":""}>Flèche</option><option value="doubleArrow" ${linearType==="doubleArrow"?"selected":""}>Double flèche</option></select>
              <label style="display:flex;align-items:center;gap:5px;font-size:12px;white-space:nowrap;" title="Afficher le trait en pointillé"><input type="checkbox" data-line-dashed="${escapeHtml(pointGroupId)}" ${String(p.lineStyle||"")==="dashed"?"checked":""}>Pointillé</label>
              <label title="Modifier l’épaisseur" aria-label="Modifier l’épaisseur" style="display:flex;align-items:center;gap:5px;font-size:14px;color:#64748b;"><span aria-hidden="true">−</span><input type="range" data-line-width="${escapeHtml(pointGroupId)}" min="1" max="16" step="1" value="${escapeHtml(String(getLineWidth(p)))}" style="width:82px;" aria-label="Épaisseur du figuré linéaire"><span aria-hidden="true">+</span></label>
              <input type="color" data-point-color="${escapeHtml(pointGroupId)}" value="${escapeHtml(p.color || "#e53935")}" class="carto-color-input" title="Modifier la couleur" aria-label="Modifier la couleur">
              <button type="button" data-dup="${i}" title="Dupliquer le figuré sur le croquis" aria-label="Dupliquer le figuré sur le croquis">⧉</button><button type="button" data-up="${i}" title="Monter dans la légende" aria-label="Monter dans la légende">↑</button><button type="button" data-down="${i}" title="Descendre dans la légende" aria-label="Descendre dans la légende">↓</button><button type="button" data-del="${i}" title="Retirer de la légende" aria-label="Retirer de la légende">✕</button>`;
          } else if (p.shape === "texture"){
            const displayPattern = getTextureDisplayPattern(p);
            const patternEnabled = displayPattern !== "solid";
            const patternKind = patternEnabled ? displayPattern : normalizeTextureDisplayPattern(getTexturePatternKey(p));
            wrap.innerHTML = `
              <div style="width:48px; display:flex; justify-content:center; align-items:center; flex:0 0 48px;">${makePointRowPreviewHtml(p)}</div>
              <input type="text" data-point-label="${escapeHtml(pointGroupId)}" title="Modifier le libellé" aria-label="Modifier le libellé" value="${escapeHtml(String(p.label ?? ""))}" style="flex:1; min-width:120px;">
              <label class="carto-pattern-toggle" title="Activer ou désactiver le motif"><input type="checkbox" data-texture-pattern-enabled="${escapeHtml(pointGroupId)}" ${patternEnabled?"checked":""}><span>Motif</span></label>
              <span class="carto-pattern-preview" aria-hidden="true">${makeTextureSwatchSvg(p,44,28)}</span>
              <select class="carto-pattern-kind" data-texture-pattern-kind="${escapeHtml(pointGroupId)}" title="Choisir le motif" aria-label="Choisir le motif" ${patternEnabled?"":"disabled"}><option value="hatch" ${patternKind==="hatch"?"selected":""}>Diagonal</option><option value="cross" ${patternKind==="cross"?"selected":""}>Croisé</option><option value="dots" ${patternKind==="dots"?"selected":""}>Points</option></select>
              <input type="range" data-texture-opacity="${escapeHtml(pointGroupId)}" min="0.1" max="1" step="0.05" value="${escapeHtml(String(Math.max(0.1, Math.min(1, Number(p.opacity != null ? p.opacity : 0.85) || 0.85))))}" style="width:82px;" title="Transparence">
              <label style="display:flex; align-items:center; gap:4px; font-size:12px; white-space:nowrap;"><input type="checkbox" data-texture-stroke="${escapeHtml(pointGroupId)}" ${p.withStroke !== false ? 'checked' : ''}>Contour</label>
              <input type="color" data-point-color="${escapeHtml(pointGroupId)}" value="${escapeHtml(p.color || "#cc0000")}" class="carto-color-input" title="Modifier la couleur" aria-label="Modifier la couleur">
              <button type="button" data-dup="${i}" title="Dupliquer le figuré sur le croquis" aria-label="Dupliquer le figuré sur le croquis">⧉</button>
              <button type="button" data-up="${i}" title="Monter dans la légende" aria-label="Monter dans la légende">↑</button>
              <button type="button" data-down="${i}" title="Descendre dans la légende" aria-label="Descendre dans la légende">↓</button>
              <button type="button" data-del="${i}" title="Retirer de la légende" aria-label="Retirer de la légende">✕</button>
            `;
          } else {
            wrap.innerHTML = `
              <div style="width:48px; display:flex; justify-content:center; align-items:center; flex:0 0 48px;">${makePointRowPreviewHtml(p)}</div>
              <input type="text" data-point-label="${escapeHtml(pointGroupId)}" title="Modifier le libellé" aria-label="Modifier le libellé" value="${escapeHtml(String(p.label ?? ""))}" style="flex:1; min-width:120px;">
              <select data-point-shape="${escapeHtml(pointGroupId)}" title="Modifier la forme" aria-label="Modifier la forme"><option value="circle" ${p.shape==="circle"?"selected":""}>Rond</option><option value="square" ${p.shape==="square"?"selected":""}>Carré</option><option value="triangle" ${p.shape==="triangle"?"selected":""}>Triangle</option><option value="diamond" ${p.shape==="diamond"?"selected":""}>Losange</option>${p.shape==="arrow"?`<option value="arrow" selected>Flèche (ancien figuré)</option>`:""}</select>
              <label title="Modifier la taille" aria-label="Modifier la taille" style="display:flex;align-items:center;gap:5px;font-size:14px;color:#64748b;"><span aria-hidden="true">−</span><input type="range" data-point-size-range="${escapeHtml(pointGroupId)}" min="10" max="75" step="1" value="${escapeHtml(String(Math.min(75,getPointSizePx(p.size, p.shape))))}" style="width:82px;" aria-label="Taille du figuré ponctuel"><span aria-hidden="true">+</span></label>
              <input type="color" data-point-color="${escapeHtml(pointGroupId)}" value="${escapeHtml(p.color || "#ff3b30")}" class="carto-color-input" title="Modifier la couleur" aria-label="Modifier la couleur">
              <button type="button" data-dup="${i}" title="Dupliquer le figuré sur le croquis" aria-label="Dupliquer le figuré sur le croquis">⧉</button>
              ${p.shape === "arrow" ? `<button type="button" data-rot="${i}" title="Modifier l’orientation" aria-label="Modifier l’orientation">↻</button>` : `<span style="display:inline-block; width:30px;"></span>`}
              <button type="button" data-up="${i}" title="Monter dans la légende" aria-label="Monter dans la légende">↑</button>
              <button type="button" data-down="${i}" title="Descendre dans la légende" aria-label="Descendre dans la légende">↓</button>
              <button type="button" data-del="${i}" title="Retirer de la légende" aria-label="Retirer de la légende">✕</button>
            `;
          }
        } else {
          const c = localClasses[row.classIndex] || { label:"", color:"#777777" };
          const classVisible = c.visible !== false;
          const classMapVisible = c.mapVisible !== false;
          const classPattern = getClassFillPattern(c);
          const classPatternEnabled = classPattern !== "solid";
          const classPatternKind = classPatternEnabled ? classPattern : (classPatternMemory[row.classIndex] || "hatch");
          wrap.innerHTML = `
            <input type="checkbox" data-class-visible="${row.classIndex}" ${classVisible ? "checked" : ""} title="Afficher ou masquer cette classe" aria-label="Afficher ou masquer cette classe">
            <button type="button" data-class-map-visible="${row.classIndex}" title="${classMapVisible ? "Masquer aussi la classe sur le croquis" : "Conserver la classe seulement sur le croquis"}" aria-label="${classMapVisible ? "Classe visible seulement sur le croquis" : "Classe masquée du croquis"}" aria-pressed="${classMapVisible ? "true" : "false"}" style="${classVisible ? "display:none;" : "display:inline-flex;"}width:30px;height:30px;align-items:center;justify-content:center;padding:3px;opacity:${classMapVisible ? "1" : ".38"};" data-no-drag="true"><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="2.8" fill="currentColor"/></svg></button>
            <input type="color" data-color="${row.classIndex}" value="${escapeHtml(c.color || "#777777")}" class="carto-color-input" title="Modifier la couleur" aria-label="Modifier la couleur">
            <input type="text" data-label="${row.classIndex}" title="Modifier le libellé" aria-label="Modifier le libellé" value="${escapeHtml(String(c.label ?? ""))}" ${classVisible ? "" : "disabled"} style="flex:1; min-width:0;${classVisible ? "" : " color:#64748b; background:#f1f5f9;"}">
            <label class="carto-pattern-toggle" title="Activer ou désactiver le motif"><input type="checkbox" data-class-pattern-enabled="${row.classIndex}" ${classPatternEnabled?"checked":""}><span>Motif</span></label>
            <span class="carto-pattern-preview" data-class-pattern-preview="${row.classIndex}" aria-hidden="true">${makeClassSwatchSvg(c,44,28)}</span>
            <select class="carto-pattern-kind" data-class-pattern-kind="${row.classIndex}" title="Choisir le motif" aria-label="Choisir le motif de la classe" ${classPatternEnabled?"":"disabled"}><option value="hatch" ${classPatternKind==="hatch"?"selected":""}>Diagonal</option><option value="cross" ${classPatternKind==="cross"?"selected":""}>Croisé</option></select>
            <button type="button" data-up="${i}">↑</button>
            <button type="button" data-down="${i}">↓</button>
          `;
        }
        wrap.classList.add("carto-legend-row");
        wrap.dataset.rowIndex = String(i);
        wrap.draggable = true;
        const dragHandle = document.createElement("span");
        dragHandle.className = "carto-drag-handle";
        dragHandle.setAttribute("role", "button");
        dragHandle.setAttribute("tabindex", "0");
        dragHandle.setAttribute("aria-label", "Déplacer cette ligne de légende");
        dragHandle.setAttribute("title", "Faire glisser pour réorganiser");
        dragHandle.textContent = "⋮⋮";
        wrap.prepend(dragHandle);
        legendListEl.appendChild(wrap);
      });

      legendListEl.querySelectorAll(".carto-drag-handle").forEach(handle=>{
        handle.addEventListener("pointerdown", ()=>{ dragArmed = true; });
        handle.addEventListener("pointerup", ()=>{ dragArmed = false; });
        handle.addEventListener("keydown", (e)=>{
          const rowEl = handle.closest(".carto-legend-row");
          const i = Number(rowEl && rowEl.dataset.rowIndex);
          if (!Number.isInteger(i)) return;
          if (e.key === "ArrowUp" && i > 0){
            e.preventDefault();
            [localRows[i-1], localRows[i]] = [localRows[i], localRows[i-1]];
            renderLegendRows(); pushPreview();
            const handles = legendListEl.querySelectorAll(".carto-drag-handle");
            if (handles[i-1]) handles[i-1].focus();
          } else if (e.key === "ArrowDown" && i < localRows.length - 1){
            e.preventDefault();
            [localRows[i+1], localRows[i]] = [localRows[i], localRows[i+1]];
            renderLegendRows(); pushPreview();
            const handles = legendListEl.querySelectorAll(".carto-drag-handle");
            if (handles[i+1]) handles[i+1].focus();
          }
        });
      });
      legendListEl.querySelectorAll(".carto-legend-row").forEach(rowEl=>{
        rowEl.addEventListener("dragstart", (e)=>{
          if (!dragArmed){ e.preventDefault(); return; }
          draggedLegendIndex = Number(rowEl.dataset.rowIndex);
          rowEl.classList.add("is-dragging");
          if (e.dataTransfer){
            e.dataTransfer.effectAllowed = "move";
            e.dataTransfer.setData("text/plain", String(draggedLegendIndex));
          }
        });
        rowEl.addEventListener("dragover", (e)=>{
          if (draggedLegendIndex == null) return;
          e.preventDefault();
          rowEl.classList.add("drag-over");
          if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
        });
        rowEl.addEventListener("dragleave", ()=>rowEl.classList.remove("drag-over"));
        rowEl.addEventListener("drop", (e)=>{
          e.preventDefault();
          rowEl.classList.remove("drag-over");
          const targetIndex = Number(rowEl.dataset.rowIndex);
          if (!Number.isInteger(draggedLegendIndex) || !Number.isInteger(targetIndex) || draggedLegendIndex === targetIndex) return;
          const [moved] = localRows.splice(draggedLegendIndex, 1);
          localRows.splice(targetIndex, 0, moved);
          draggedLegendIndex = null;
          dragArmed = false;
          stopLegendAutoScroll();
          renderLegendRows();
          pushPreview();
          setStatus("Ordre de la légende mis à jour.");
        });
        rowEl.addEventListener("dragend", ()=>{
          draggedLegendIndex = null;
          dragArmed = false;
          stopLegendAutoScroll();
          legendListEl.querySelectorAll(".carto-legend-row").forEach(el=>el.classList.remove("is-dragging","drag-over"));
        });
      });

      legendListEl.querySelectorAll("input[data-subtitle]").forEach(inp=>{
        inp.addEventListener("input", ()=>{
          const i = +inp.getAttribute("data-subtitle");
          if (localRows[i]) localRows[i].text = inp.value;
          pushPreview();
        });
      });
      legendListEl.querySelectorAll("input[data-color]").forEach(inp=>{
        const applyColor = ()=>{
          const i = +inp.getAttribute("data-color");
          if (localClasses[i]) localClasses[i].color = inp.value;
          const preview=legendListEl.querySelector(`[data-class-pattern-preview="${i}"]`);
          if (preview && localClasses[i]) preview.innerHTML=makeClassSwatchSvg(localClasses[i],44,28);
          pushPreview();
        };
        // Chrome et les sélecteurs de couleur tactiles ne déclenchent pas tous
        // `change` au même moment. `input` garantit la recoloration immédiate,
        // y compris après réouverture d'un .pix.
        inp.addEventListener("input", applyColor);
        inp.addEventListener("change", applyColor);
        inp.addEventListener("click", (e)=>e.stopPropagation());
        inp.addEventListener("pointerdown", (e)=>e.stopPropagation());
      });
      legendListEl.querySelectorAll("input[data-class-pattern-enabled]").forEach(inp=>{
        inp.addEventListener("change", ()=>{
          const i=+inp.getAttribute("data-class-pattern-enabled");
          if (!localClasses[i]) return;
          const current=getClassFillPattern(localClasses[i]);
          if (inp.checked){
            localClasses[i].fillPattern=classPatternMemory[i] || "hatch";
          } else {
            if (current !== "solid") classPatternMemory[i]=current;
            localClasses[i].fillPattern="solid";
          }
          renderLegendRows();
          pushPreview();
        });
        inp.addEventListener("pointerdown", (e)=>e.stopPropagation());
      });
      legendListEl.querySelectorAll("select[data-class-pattern-kind]").forEach(sel=>{
        sel.addEventListener("change", ()=>{
          const i=+sel.getAttribute("data-class-pattern-kind");
          const pattern=normalizeClassFillPattern(sel.value);
          if (pattern === "solid" || !localClasses[i]) return;
          classPatternMemory[i]=pattern;
          localClasses[i].fillPattern=pattern;
          renderLegendRows();
          pushPreview();
        });
        sel.addEventListener("pointerdown", (e)=>e.stopPropagation());
      });
      legendListEl.querySelectorAll("input[data-class-visible]").forEach(inp=>{
        inp.addEventListener("change", ()=>{
          const i = +inp.getAttribute("data-class-visible");
          if (localClasses[i]){
            localClasses[i].visible = !!inp.checked;
            // Le geste principal est sans ambiguïté : cocher affiche partout,
            // décocher masque partout. L'œil gère ensuite le cas « carte seule ».
            localClasses[i].mapVisible = !!inp.checked;
          }
          renderLegendRows();
          pushPreview();
        });
      });
      legendListEl.querySelectorAll("button[data-class-map-visible]").forEach(btn=>{
        btn.addEventListener("click", ()=>{
          const i = +btn.getAttribute("data-class-map-visible");
          if (!localClasses[i] || localClasses[i].visible !== false) return;
          localClasses[i].mapVisible = localClasses[i].mapVisible === false;
          renderLegendRows();
          pushPreview();
        });
        btn.addEventListener("pointerdown", (e)=>e.stopPropagation());
      });
      legendListEl.querySelectorAll("input[data-label]").forEach(inp=>{
        inp.addEventListener("input", ()=>{
          const i = +inp.getAttribute("data-label");
          if (localClasses[i]) localClasses[i].label = inp.value;
          pushPreview();
        });
      });
      legendListEl.querySelectorAll("input[data-point-label]").forEach(inp=>{
        inp.addEventListener("input", ()=>{
          const id = String(inp.getAttribute("data-point-label") || "");
          const gid = id;
          updatePointGroup(localPointSymbols, gid, s => { s.label = inp.value; });
          pushPreview();
        });
      });
      legendListEl.querySelectorAll("select[data-point-shape]").forEach(sel=>{
        sel.addEventListener("change", ()=>{
          const id = String(sel.getAttribute("data-point-shape") || "");
          const gid = id;
          updatePointGroup(localPointSymbols, gid, s => { s.shape = sel.value; });
          renderLegendRows();
          pushPreview();
        });
      });
      legendListEl.querySelectorAll("select[data-linear-type]").forEach(sel=>{
        sel.addEventListener("change",()=>{ const id=String(sel.getAttribute("data-linear-type")||""); updatePointGroup(localPointSymbols,id,s=>{s.linearType=sel.value;}); renderLegendRows(); pushPreview(); });
      });
      legendListEl.querySelectorAll("input[data-line-dashed]").forEach(inp=>{
        inp.addEventListener("change",()=>{ const id=String(inp.getAttribute("data-line-dashed")||""); updatePointGroup(localPointSymbols,id,s=>{s.lineStyle=inp.checked?"dashed":"solid";}); renderLegendRows(); pushPreview(); });
        inp.addEventListener("pointerdown",e=>e.stopPropagation());
      });
      legendListEl.querySelectorAll("input[data-line-width]").forEach(inp=>{
        const apply=(redraw)=>{ const id=String(inp.getAttribute("data-line-width")||""); const v=Math.max(1,Math.min(16,Number(inp.value)||4)); updatePointGroup(localPointSymbols,id,s=>{s.lineWidth=v;}); if(redraw) renderLegendRows(); pushPreview(); };
        inp.addEventListener("input",()=>apply(false)); inp.addEventListener("change",()=>apply(true)); inp.addEventListener("pointerdown",e=>e.stopPropagation());
      });
      legendListEl.querySelectorAll("input[data-texture-pattern-enabled]").forEach(inp=>{
        inp.addEventListener("change", ()=>{
          const gid=String(inp.getAttribute("data-texture-pattern-enabled") || "");
          updatePointGroup(localPointSymbols,gid,s=>{
            const remembered=normalizeTextureDisplayPattern(getTexturePatternKey(s));
            setTextureDisplayPattern(s,inp.checked ? (remembered === "solid" ? "hatch" : remembered) : "solid");
          });
          renderLegendRows();
          pushPreview();
        });
        inp.addEventListener("pointerdown",e=>e.stopPropagation());
      });
      legendListEl.querySelectorAll("select[data-texture-pattern-kind]").forEach(sel=>{
        sel.addEventListener("change", ()=>{
          const id = String(sel.getAttribute("data-texture-pattern-kind") || "");
          const gid = id;
          updatePointGroup(localPointSymbols, gid, s => { setTextureDisplayPattern(s,sel.value); });
          renderLegendRows();
          pushPreview();
        });
      });
      legendListEl.querySelectorAll("input[data-texture-opacity]").forEach(inp=>{
        const applyOpacity = (redrawLegend)=>{
          const id = String(inp.getAttribute("data-texture-opacity") || "");
          const gid = id;
          const value = Math.max(0.1, Math.min(1, Number(inp.value) || 0.85));
          updatePointGroup(localPointSymbols, gid, s => { s.opacity = value; });
          // Ne pas reconstruire la légende pendant le glissement du curseur :
          // sinon le <input type=range> est remplacé et le drag s'interrompt.
          if (redrawLegend) renderLegendRows();
          pushPreview();
        };
        inp.addEventListener("input", ()=>applyOpacity(false));
        inp.addEventListener("change", ()=>applyOpacity(true));
        inp.addEventListener("click", (e)=>e.stopPropagation());
        inp.addEventListener("pointerdown", (e)=>e.stopPropagation());
      });
      legendListEl.querySelectorAll("input[data-texture-stroke]").forEach(inp=>{
        const applyStroke = ()=>{
          const id = String(inp.getAttribute("data-texture-stroke") || "");
          const gid = id;
          const value = !!inp.checked;
          updatePointGroup(localPointSymbols, gid, s => { s.withStroke = value; });
          renderLegendRows();
          pushPreview();
        };
        inp.addEventListener("change", applyStroke);
        inp.addEventListener("click", (e)=>e.stopPropagation());
        inp.addEventListener("pointerdown", (e)=>e.stopPropagation());
      });
      legendListEl.querySelectorAll('input[data-point-size-range]').forEach(inp=>{
        const apply=(redraw)=>{ const gid=String(inp.getAttribute('data-point-size-range')||''); const size=Math.max(10,Math.min(75,Number(inp.value)||21)); updatePointGroup(localPointSymbols,gid,s=>{s.size=size;}); if(redraw) renderLegendRows(); pushPreview(); };
        inp.addEventListener('input',()=>apply(false)); inp.addEventListener('change',()=>apply(true)); inp.addEventListener('pointerdown',e=>e.stopPropagation());
      });
      legendListEl.querySelectorAll("input[data-point-color]").forEach(inp=>{
        const applyPointColor = ()=>{
          const id = String(inp.getAttribute("data-point-color") || "");
          const gid = id;
          updatePointGroup(localPointSymbols, gid, s => { s.color = inp.value; });
          renderLegendRows();
          pushPreview();
        };
        inp.addEventListener("change", applyPointColor);
        inp.addEventListener("click", (e)=>e.stopPropagation());
        inp.addEventListener("pointerdown", (e)=>e.stopPropagation());
      });
      legendListEl.querySelectorAll("button[data-rot]").forEach(btn=>{
        btn.addEventListener("click", ()=>{
          const i = +btn.getAttribute("data-rot");
          if (!localRows[i] || localRows[i].type !== "point") return;
          const gid = String(localRows[i].pointId || "");
          const p = getSelectedPointForGroup(gid);
          if (!p || p.shape !== "arrow") return;
          p.angle = ((Number(p.angle || 0) + 45) % 360);
          selectLocalPoint(p);
          renderLegendRows();
          pushPreview();
        });
      });
      legendListEl.querySelectorAll("button[data-up]").forEach(btn=>{
        btn.addEventListener("click", ()=>{
          const i = +btn.getAttribute("data-up");
          if (i <= 0) return;
          [localRows[i-1], localRows[i]] = [localRows[i], localRows[i-1]];
          renderLegendRows();
          pushPreview();
        });
      });
      legendListEl.querySelectorAll("button[data-down]").forEach(btn=>{
        btn.addEventListener("click", ()=>{
          const i = +btn.getAttribute("data-down");
          if (i >= localRows.length - 1) return;
          [localRows[i+1], localRows[i]] = [localRows[i], localRows[i+1]];
          renderLegendRows();
          pushPreview();
        });
      });
      legendListEl.querySelectorAll("button[data-dup]").forEach(btn=>{
        btn.addEventListener("click", ()=>{
          const i = +btn.getAttribute("data-dup");
          if (!localRows[i] || localRows[i].type !== "point") return;
          const gid = String(localRows[i].pointId || "");
          const src = getSelectedPointForGroup(gid) || getPointGroupFirst(localPointSymbols, gid);
          if (!src) return;
          const clone = clonePointSymbols([src])[0];
          clone.id = "pt_" + Date.now().toString(36) + Math.random().toString(36).slice(2,6);
          clone.groupId = getPointGroupId(src);
          clone.x = Number(src.x || 0) + 24;
          clone.y = Number(src.y || 0) + 24;
          if (String(src.shape||"") === "line") { const le=getLineEnds(src); clone.x1=le.x1+24; clone.y1=le.y1+24; clone.x2=le.x2+24; clone.y2=le.y2+24; }
          else if (String(src.shape||"") === "texture") { clone.vertices=getTexturePolygonVertices(src).map(vertex=>({x:vertex.x+24,y:vertex.y+24})); syncTexturePolygonCenter(clone); }
          else { clone.x=Math.max(0,Math.min(classifyOut.w-1,clone.x)); clone.y=Math.max(0,Math.min(classifyOut.h-1,clone.y)); }
          localPointSymbols.push(clone);
          selectLocalPoint(clone);
          pushPreview();
          setStatus("Figuré dupliqué sur le croquis. Le clone est sélectionné.");
          setTimeout(()=>{ refreshCartoSelectionFlash(); }, 1050);
        });
      });
      legendListEl.querySelectorAll("button[data-del]").forEach(btn=>{
        btn.addEventListener("click", ()=>{
          const i = +btn.getAttribute("data-del");
          if (localRows[i] && localRows[i].type === "subtitle"){
            localRows.splice(i, 1);
            renderLegendRows();
            pushPreview();
          } else if (localRows[i] && localRows[i].type === "point") {
            const gid = String(localRows[i].pointId || "");
            const target = getSelectedPointForGroup(gid);
            if (!target) return;
            const targetId = String(target.id || "");
            localPointSymbols = localPointSymbols.filter(s => String((s && s.id) || "") !== targetId);
            clearSelectedPointIfNeeded(targetId);
            const groupStillExists = localPointSymbols.some(s => getPointGroupId(s) === gid);
            if (!groupStillExists) localRows.splice(i, 1);
            renderLegendRows();
            pushPreview();
            setStatus(groupStillExists ? "Instance sélectionnée supprimée du croquis." : "Dernière instance supprimée de la légende.");
          } else if (localRows[i] && localRows[i].type === "class") {
            localRows.splice(i, 1);
            renderLegendRows();
            pushPreview();
          }
        });
      });
    }

    function renderTextRows(){
      if (!textListEl) return;
      textListEl.innerHTML = "";
      localTexts.forEach((txt, i)=>{
        const wrap = document.createElement("div");
        wrap.className = "row";
        wrap.style.gap = "8px";
        wrap.style.alignItems = "center";
        wrap.style.padding = "8px";
        wrap.style.border = "1px solid #e5e7eb";
        wrap.style.borderRadius = "10px";
        wrap.style.background = "#fff";
        wrap.innerHTML = `
          <input type="text" data-text-value="${i}" value="${escapeHtml(txt.text || "Texte")}" style="flex:1; min-width:120px;">
          <select data-text-size="${i}" style="width:72px;">
            ${Array.from({length:27}, (_,k)=>k+10).map(v=>`<option value="${v}" ${Number(txt.size)===v?"selected":""}>${v}</option>`).join("")}
          </select>
          <input type="color" data-text-color="${i}" value="${escapeHtml(txt.color || "#0066cc")}" class="carto-color-input">
          <label style="display:flex; align-items:center; gap:4px; font-size:12px;"><input type="checkbox" data-text-outline-enabled="${i}" ${txt.outlineEnabled ? "checked" : ""}>Contour</label>
          <input type="color" data-text-outline-color="${i}" value="${escapeHtml(txt.outlineColor || "#ffffff")}" style="width:38px; height:30px; padding:0; border:1px solid #111; border-radius:6px; background:#fff; ${txt.outlineEnabled ? "" : "opacity:.45;"}">
          <label style="display:flex;align-items:center;gap:4px;font-size:12px;white-space:nowrap;">Rotation : <input type="number" data-text-angle="${i}" min="0" max="359" step="1" value="${normalizeTextAngle(txt.angle)}" style="width:62px;"> °</label>
          <button type="button" data-text-del="${i}">✕</button>
        `;
        textListEl.appendChild(wrap);
      });

      textListEl.querySelectorAll("input[data-text-value]").forEach(inp=>{
        inp.addEventListener("input", ()=>{
          const i = +inp.getAttribute("data-text-value");
          if (localTexts[i]) localTexts[i].text = inp.value;
          pushPreview();
        });
      });
      textListEl.querySelectorAll("select[data-text-size]").forEach(sel=>{
        sel.addEventListener("change", ()=>{
          const i = +sel.getAttribute("data-text-size");
          if (localTexts[i]) localTexts[i].size = Number(sel.value) || 18;
          pushPreview();
        });
      });
      textListEl.querySelectorAll("input[data-text-color]").forEach(inp=>{
        const applyTextColor = ()=>{
          const i = +inp.getAttribute("data-text-color");
          if (localTexts[i]) localTexts[i].color = inp.value;
          pushPreview();
        };
        inp.addEventListener("change", applyTextColor);
        inp.addEventListener("click", (e)=>e.stopPropagation());
        inp.addEventListener("pointerdown", (e)=>e.stopPropagation());
      });
      textListEl.querySelectorAll("input[data-text-outline-enabled]").forEach(inp=>{
        inp.addEventListener("change", ()=>{
          const i = +inp.getAttribute("data-text-outline-enabled");
          if (localTexts[i]) localTexts[i].outlineEnabled = !!inp.checked;
          renderTextRows();
          pushPreview();
        });
      });
      textListEl.querySelectorAll("input[data-text-outline-color]").forEach(inp=>{
        const applyTextOutlineColor = ()=>{
          const i = +inp.getAttribute("data-text-outline-color");
          if (localTexts[i]) localTexts[i].outlineColor = inp.value;
          pushPreview();
        };
        inp.addEventListener("change", applyTextOutlineColor);
        inp.addEventListener("click", (e)=>e.stopPropagation());
        inp.addEventListener("pointerdown", (e)=>e.stopPropagation());
      });
      textListEl.querySelectorAll("input[data-text-angle]").forEach(inp=>{
        const applyAngle=(normalizeField)=>{
          const i=+inp.getAttribute("data-text-angle");
          if (!localTexts[i] || inp.value === "") return;
          const raw=Number(inp.value);
          if (!Number.isFinite(raw)) return;
          const angle=normalizeField ? normalizeTextAngle(Math.max(0,Math.min(359,raw))) : Math.round(raw);
          if (angle<0 || angle>359) return;
          localTexts[i].angle=angle;
          if (normalizeField) inp.value=String(angle);
          pushPreview();
        };
        inp.addEventListener("input",()=>applyAngle(false));
        inp.addEventListener("change",()=>applyAngle(true));
        inp.addEventListener("keydown",e=>{if(e.key==="Enter")inp.blur();});
        inp.addEventListener("pointerdown",e=>e.stopPropagation());
      });
      textListEl.querySelectorAll("button[data-text-del]").forEach(btn=>{
        btn.addEventListener("click", ()=>{
          const i = +btn.getAttribute("data-text-del");
          if (i < 0 || i >= localTexts.length) return;
          if (String(edupixSelectedCartoTextId||"")===String(localTexts[i].id||"")) clearCartoTextSelection(false);
          localTexts.splice(i, 1);
          renderTextRows();
          pushPreview();
        });
      });
    }

    function applyLocalState(){
      if (!isCurrentCartoEditSession()) return false;
      window.__lastClsTitle = (titleInput.value || "").trim();
      window.__lastClsSource = normalizeCartoSource(sourceInput.value);
      window.__lastClsSubtitles = [];
      classCfg = localClasses.map(c => ({ ...c }));
      window.__lastClsPointSymbols = clonePointSymbols(localPointSymbols);
      window.__lastClsCartoTexts = cloneCartoTexts(localTexts);
      window.__lastClsNorth = localNorth ? { ...localNorth } : null;
      window.__lastClsScale = localScale ? { ...localScale } : null;
      window.__lastClsLegendRows = localRows.map(r => {
        if (r.type === "subtitle") return { type:"subtitle", text:String(r.text || "").trim() };
        if (r.type === "point") return { type:"point", pointId:String(r.pointId || "") };
        return { type:"class", classIndex:r.classIndex };
      }).filter(r => r.type === "subtitle" ? r.text : true);
      return true;
    }

    addSubtitleBtn.addEventListener("click", ()=>{
      localRows.push({ type:"subtitle", text:tLegacy("Nouvelle partie") });
      renderLegendRows();
      pushPreview();
    });

    [addPointBtn,addLineBtn,addTextureBtn,addSubtitleBtn,addTextBtn,addNorthBtn,addScaleBtn].filter(Boolean).forEach(btn=>btn.addEventListener("pointerdown",()=>{cancelPendingSurfaceDraft("tool-change");clearCartoPointSelection(false);clearCartoTextSelection(false);}));
    addPointBtn.addEventListener("click", ()=>{
      openCartoPointDialog((sym)=>{
        localPointSymbols.push(sym);
        localRows.push({ type:"point", pointId:sym.id });
        selectLocalPoint(sym);
        renderLegendRows();
        pushPreview();
      });
    });

    addLineBtn.addEventListener("click", ()=>{
      openCartoLineDialog((sym)=>{
        localPointSymbols.push(sym); localRows.push({type:"point",pointId:sym.id}); selectLocalPoint(sym); renderLegendRows(); pushPreview();
        setStatus("Figuré linéaire ajouté. Déplace le tracé, règle ses extrémités ou étire son losange central pour le courber.");
      });
    });

    addTextureBtn.addEventListener("click", ()=>{
      openCartoTextureDialog((surfaceStyle)=>{
        if (!isCurrentCartoEditSession() || !classifyWin || !classifyWin.canvas) return;
        refreshClassifyWindowView({
          title: (titleInput.value || "").trim(),
          rows: localRows,
          classes: localClasses,
          points: localPointSymbols,
          texts: localTexts,
          north: localNorth,
          scale: localScale
        }, {
          enablePointDrag:true,
          onPointSymbolsChange:(pts)=>{ localPointSymbols = clonePointSymbols(pts); },
          onCartoTextsChange:(txts)=>{ localTexts = cloneCartoTexts(txts); },
          onNorthChange:(n)=>{ localNorth = n ? { ...n } : null; },
          onScaleChange:(s)=>{ localScale = s ? { ...s } : null; }
        });
        pendingSurfaceDraft=startCartoPolygonDraft(classifyWin,{
          color:surfaceStyle.color,
          fillOpacity:0.14,
          onComplete:(vertices,controller)=>{
            controller.destroy();
            pendingSurfaceDraft=null;
            if (!isCurrentCartoEditSession()) return;
            const sym={...surfaceStyle,vertices:normalizeCartoPolygonVertices(vertices)};
            syncTexturePolygonCenter(sym);
            localPointSymbols.push(sym);
            localRows.push({type:"point",pointId:sym.id});
            selectLocalPoint(sym);
            renderLegendRows();
            pushPreview();
            setStatus("Figuré de surface créé. Déplace ses sommets ou fais glisser toute la surface pour l’ajuster.");
            if (w.el && w.el.isConnected) bringToFront(w.el);
          },
          onCancel:(reason,hadPoints)=>{
            pendingSurfaceDraft=null;
            if (hadPoints && isCurrentCartoEditSession()) setStatus("Polygone inachevé abandonné : aucun figuré n’a été ajouté.");
            if (reason==="escape" && w.el && w.el.isConnected) bringToFront(w.el);
          }
        });
        setStatus("Dessine la surface : pose au moins trois sommets, puis reclique le premier point pour fermer le polygone.");
        toast("Pose les sommets puis touche le premier point pour fermer la surface.");
        if (classifyWin.el && classifyWin.el.isConnected) bringToFront(classifyWin.el);
      });
    });

    addNorthBtn.addEventListener("click", ()=>{
      if (!localNorth) localNorth = { x: Math.round(classifyOut.w * 0.09), y: Math.round(classifyOut.h * 0.12), color: "#ffffff" };
      renderNorthBox();
      pushPreview();
    });

    if (addScaleBtn) addScaleBtn.addEventListener("click", ()=>{
      if (!isScaleAvailable()) return;
      if (!localScale) localScale = {
        x:Math.round(classifyOut.w * 0.78),
        y:Math.round(classifyOut.h * 0.88),
        color:"#ffffff",
        mode:"auto"
      };
      renderScaleBox();
      pushPreview();
      setStatus("Échelle ajoutée. Fais-la glisser sur le croquis pour la déplacer.");
    });

    addTextBtn.addEventListener("click", ()=>{
      const newText={
        id: "txt_" + Date.now().toString(36) + Math.random().toString(36).slice(2,6),
        text: "Texte",
        size: 18,
        color: "#0066cc",
        outlineEnabled: false,
        outlineColor: "#ffffff",
        angle: 0,
        x: Math.round(classifyOut.w / 2),
        y: Math.round(classifyOut.h / 2)
      };
      localTexts.push(newText);
      selectCartoTextInstance(newText);
      renderTextRows();
      pushPreview();
      setStatus("Texte ajouté au centre du croquis. Fais-le glisser jusqu’à l’emplacement souhaité.");
    });

    validateBtn.addEventListener("click", async ()=>{
      try{
        cancelPendingSurfaceDraft("validate");
        if (!applyLocalState()) return;
        setStatus("Mise à jour de la carte…");
        // Un changement de couleur/libellé/légende ne doit jamais relancer la
        // classification (ça écraserait toute correction manuelle en cours) :
        // on se contente de s'assurer que la fenêtre existe, puis on rafraîchit
        // l'affichage avec l'état déjà appliqué par applyLocalState().
        if (!classifyWin || !classifyWin.el || !classifyWin.el.isConnected){
          openClassifyWindow();
        }
        refreshClassifyWindowView(null, { enablePointDrag:true, onPointSymbolsChange:(pts)=>{ window.__lastClsPointSymbols = clonePointSymbols(pts); }, onCartoTextsChange:(txts)=>{ window.__lastClsCartoTexts = cloneCartoTexts(txts); }, onNorthChange:(north)=>{ window.__lastClsNorth = north ? { ...north } : null; } });
        if (surfaceEstimateWin && surfaceEstimateWin.el && surfaceEstimateWin.el.isConnected) openSurfaceEstimateWindow();
        closeCartoHabillageWindow(w);
      }catch(err){
        try{ showError(err); }catch(e){ console.error(err); }
        setStatus(err?.message || String(err), true);
      }
    });

    cancelBtn.addEventListener("click", ()=>{
      cancelPendingSurfaceDraft("cancel");
      window.__lastClsTitle = savedTitleValue;
      window.__lastClsSource = savedSourceValue;
      window.__lastClsLegendRows = savedRowsValue.map(r => ({ ...r }));
      window.__lastClsPointSymbols = clonePointSymbols(savedPointSymbolsValue);
      window.__lastClsCartoTexts = cloneCartoTexts(savedTextsValue);
      window.__lastClsNorth = savedNorthValue ? { ...savedNorthValue } : null;
      window.__lastClsScale = savedScaleValue ? { ...savedScaleValue } : null;
      refreshClassifyWindowView(null, { enablePointDrag:true, onPointSymbolsChange:(pts)=>{ window.__lastClsPointSymbols = clonePointSymbols(pts); }, onCartoTextsChange:(txts)=>{ window.__lastClsCartoTexts = cloneCartoTexts(txts); }, onNorthChange:(north)=>{ window.__lastClsNorth = north ? { ...north } : null; } });
      closeCartoHabillageWindow(w);
    });

    // live switch for generated/default cartographic content.
    // Only untouched known defaults are translated; user-entered labels remain verbatim.
    const translateGenerated = (value, fr)=>{
      try{
        const i18n = window.EDUPIXSAT_I18N;
        return i18n && typeof i18n.translateGeneratedDefault === "function"
          ? i18n.translateGeneratedDefault(value, fr)
          : value;
      }catch(e){ return value; }
    };
    const translateAnyGenerated = (value, frenchDefaults)=>{
      let out = value;
      for (const fr of frenchDefaults) out = translateGenerated(out, fr);
      return out;
    };
    const onCartoLanguageChange = ()=>{
      if (!w.el || !w.el.isConnected){
        window.removeEventListener("edupixsat:languagechange", onCartoLanguageChange);
        return;
      }
      try{
        localClasses.forEach((c, i)=>{ c.label = translateGenerated(c.label, `Classe ${i+1}`); });
        localRows.forEach(row=>{
          if (row.type === "subtitle") row.text = translateGenerated(row.text, "Nouvelle partie");
        });
        localPointSymbols.forEach(sym=>{
          if (!sym) return;
          sym.label = translateAnyGenerated(sym.label, ["Lieu important", "Repère", "Axe important", "Flux important", "Zone texturée"]);
        });
        localTexts.forEach(txt=>{ if (txt) txt.text = translateGenerated(txt.text, "Texte"); });
        titleInput.value = translateAnyGenerated(titleInput.value, ["Classification automatique", "Classification automatique - K-means"]);
        if (window.EDUPIXSAT_I18N) window.EDUPIXSAT_I18N.apply(host);
        renderLegendRows();
        renderTextRows();
        renderNorthBox();
        renderScaleBox();
        refreshScaleAvailability();
        pushPreview();
      }catch(e){}
    };
    window.addEventListener("edupixsat:languagechange", onCartoLanguageChange);

    renderLegendRows();
    renderTextRows();
    renderNorthBox();
    renderScaleBox();
    pushPreview();
  }

  function openClassifyWindow(){
    if (!classifyOut) return;

    if (classifyWin && classifyWin.el && classifyWin.el.parentNode){
      classifyWin.el.remove();
    }

    const mobileCartoLayout = isMobileCartoLayout();
    const legendW = mobileCartoLayout ? 0 : 280;
    const legendDrawerW = "min(86vw, 320px)";

    let w = Math.min(1100, Math.max(720, legendW + classifyOut.w + 60));
    try{
      const wsW = workspace.clientWidth;
      w = Math.max(240, Math.min(w, wsW - 20));
    }catch(e){}

    // La largeur ne dépend pas du titre, donc on la fixe d'abord, puis on
    // calcule la hauteur de la bande de titre en fonction du texte réel et de
    // cette largeur (un titre long passe à la ligne au lieu de déborder).
    const titleBlockH = computeClassifyTitleBlockHeight(getCartoTitle(), w);

    let h = Math.min(860, Math.max(420, classifyOut.h + titleBlockH + 46));
    try{
      const wsH = workspace.clientHeight - dock.offsetHeight;
      h = Math.max(180, Math.min(h, wsH - 20));
    }catch(e){}

    classifyWin = createWindow({
      title: "Croquis numérique",
      x: 170,
      y: 70,
      w,
      h,
      canvasPanHoldMs:250,
      fitMarginRatio:0.025,
      imageFrame:true
    });

    // Sur mobile, la fenêtre Carto s'ouvre directement en plein écran : pas de
    // fenêtre à déplacer/redimensionner, tout l'espace est dédié au dessin.
    if (mobileCartoLayout){
      try{ classifyWin.maximize(); }catch(e){}
    }

    (function installClassifyCloseGuard(){
      const guardedClassifyWin = classifyWin;
      const closeBtn = guardedClassifyWin && guardedClassifyWin.el ? guardedClassifyWin.el.querySelector(".btns .close") : null;
      if (!closeBtn) return;
      closeBtn.addEventListener("click", async (ev)=>{
        ev.preventDefault();
        ev.stopPropagation();
        if (typeof ev.stopImmediatePropagation === "function") ev.stopImmediatePropagation();
        const ok = await confirmCloseClassifyWindow();
        if (!ok) return;
        resetCartoClassificationState();
        closeCartoHabillageWindow();
        try{ removeFromDock(guardedClassifyWin.el); }catch(e){}
        try{ guardedClassifyWin.el.remove(); }catch(e){}
        if (classifyWin === guardedClassifyWin) classifyWin = null;
      }, true);
    })();

    try{ clampWinToWorkspace(classifyWin.el); }catch(e){}
    const content = classifyWin.el.querySelector(".content");
    content.style.background = "#fff";
    content.style.position = "relative";
    content.style.padding = "0";
    content.style.overflow = "hidden";
    content.style.boxSizing = "border-box";

    // Croquis : le canvas est placé exactement dans la zone utile (hors légende et titre).
    // Cela évite l'impression de cadre noir autour du croquis quand le ratio fenêtre/image diffère.
    if (classifyWin.canvas){
      classifyWin.canvas.style.position = "absolute";
      classifyWin.canvas.style.left = legendW + "px";
      classifyWin.canvas.style.top = titleBlockH + "px";
      // Un canvas ne doit jamais rester en taille CSS « auto » : sa taille
      // interne changerait alors sa taille d'affichage à chaque draw(), créant
      // une boucle de réduction et un zoom très lent. La zone utile est donc
      // fixée explicitement, une fois la légende incluse dans ses 280 px.
      classifyWin.canvas.style.right = "auto";
      classifyWin.canvas.style.bottom = "auto";
      classifyWin.canvas.style.width = `calc(100% - ${legendW}px)`;
      classifyWin.canvas.style.height = `calc(100% - ${titleBlockH}px)`;
      classifyWin.canvas.style.background = "#fff";
      classifyWin.canvas.style.boxSizing = "border-box";
    }

    const legend = document.createElement("div");
    legend.id = "classifyLegendPanel";
    legend.style.position = "absolute";
    legend.style.left = "0";
    legend.style.top = titleBlockH + "px";
    legend.style.bottom = "0";
    legend.style.padding = "10px";
    legend.style.overflow = "auto";
    legend.style.background = "#fff";
    // La largeur annoncée comprend le padding et la bordure : le canvas commence
    // ainsi exactement après la légende, sans chevauchement d'environ 20 px.
    legend.style.boxSizing = "border-box";
    if (mobileCartoLayout){
      // Tiroir : masqué par défaut, glisse depuis la gauche par-dessus le croquis
      // (sur petit écran, légende + croquis ne peuvent pas cohabiter côte à côte).
      legend.style.width = legendDrawerW;
      legend.style.maxWidth = "92vw";
      legend.style.borderRight = "1px solid #111";
      legend.style.boxShadow = "0 12px 32px rgba(0,0,0,.28)";
      legend.style.zIndex = "16";
      legend.style.transform = "translateX(-100%)";
      legend.style.transition = "transform .22s ease";
    } else {
      legend.style.width = legendW + "px";
      legend.style.borderRight = "1px solid #111";
    }
    legend.innerHTML = `
      <div style="font-weight:700; margin-bottom:8px;">Légende</div>
      <div id="legendItems" style="display:flex; flex-direction:column; margin-bottom:12px;"></div>
      <div id="cartoOverlayBox" style="border:1px solid #d9dee5; border-radius:10px; padding:8px; margin-bottom:12px; background:#fafafa; font-size:12px;">
        <label style="display:flex; align-items:center; gap:8px; margin-bottom:6px;">
          <input id="cartoOverlayToggle" type="checkbox">
          <span>Voir l'image satellite sur le croquis</span>
        </label>
        <div style="display:flex; justify-content:center; align-items:center;">
          <input id="cartoOverlayAlpha" type="range" min="0" max="1" step="0.05" value="0.30" style="width:92%; margin:0 auto; display:block;">
        </div>
      </div>
      <div class="carto-main-actions">
      <button type="button" id="btnCorrectClassification">Corriger la classification</button>
      <div id="classificationCorrectionPanel" style="display:none; border:1px solid #111; border-radius:10px; padding:9px; margin:0; background:#f8fafc; font-size:12px;">
        <div style="font-weight:800; margin-bottom:7px;">Correction temporaire</div>
        <div style="display:flex; gap:5px; margin-bottom:8px;">
          <button type="button" data-correction-mode="pixel" style="flex:1;">Pixel</button>
          <button type="button" data-correction-mode="grappe" style="flex:1;">Grappe</button>
          <button type="button" data-correction-mode="nettoyage" style="flex:1;">Nettoyage</button>
        </div>
        <label id="classificationCorrectionTargetRow" style="display:block; margin-bottom:7px;"><span data-i18n="correction.new_class">Nouvelle classe</span>
          <select id="classificationCorrectionTarget" style="width:100%; margin-top:3px;"></select>
        </label>
        <div id="classificationCorrectionHelp" style="line-height:1.3; margin-bottom:7px;"></div>
        <div id="classificationCorrectionCount" style="font-weight:700; margin-bottom:8px;">0 pixel modifié</div>
        <div style="display:flex; gap:6px;">
          <button type="button" id="classificationCorrectionCancel" style="flex:1;">Annuler</button>
          <button type="button" id="classificationCorrectionValidate" class="carto-primary" style="flex:1;">Valider</button>
        </div>
      </div>
      <button id="btnOpenCartoFromClassify">Éditer le croquis</button>
      <button id="btnEstimateSurfaces">Estimer les surfaces</button>
      <button id="btnExportCartoPix">Enregistrer le croquis (.pix)</button>
      <button id="btnSaveClassifyPng">Exporter le croquis (.png)</button>
      </div>
    `;
    content.appendChild(legend);

    if (mobileCartoLayout){
      const cartoLegendBackdrop = document.createElement("div");
      cartoLegendBackdrop.id = "classifyLegendBackdrop";
      cartoLegendBackdrop.style.position = "absolute";
      cartoLegendBackdrop.style.left = "0";
      cartoLegendBackdrop.style.right = "0";
      cartoLegendBackdrop.style.top = titleBlockH + "px";
      cartoLegendBackdrop.style.bottom = "0";
      cartoLegendBackdrop.style.background = "rgba(0,0,0,.28)";
      cartoLegendBackdrop.style.zIndex = "15";
      cartoLegendBackdrop.style.display = "none";
      content.appendChild(cartoLegendBackdrop);

      const btnToggleCartoLegend = document.createElement("button");
      btnToggleCartoLegend.type = "button";
      btnToggleCartoLegend.textContent = "☰ Légende";
      btnToggleCartoLegend.style.position = "absolute";
      btnToggleCartoLegend.style.left = "10px";
      btnToggleCartoLegend.style.top = (titleBlockH + 10) + "px";
      btnToggleCartoLegend.style.zIndex = "20";
      btnToggleCartoLegend.style.padding = "9px 14px";
      btnToggleCartoLegend.style.fontSize = "13px";
      btnToggleCartoLegend.style.border = "1px solid #111";
      btnToggleCartoLegend.style.borderRadius = "10px";
      btnToggleCartoLegend.style.background = "rgba(255,255,255,.96)";
      btnToggleCartoLegend.style.boxShadow = "0 6px 16px rgba(0,0,0,.18)";
      btnToggleCartoLegend.style.cursor = "pointer";
      content.appendChild(btnToggleCartoLegend);

      let cartoLegendOpen = false;
      const setCartoLegendOpen = (open) => {
        cartoLegendOpen = !!open;
        legend.style.transform = cartoLegendOpen ? "translateX(0)" : "translateX(-100%)";
        cartoLegendBackdrop.style.display = cartoLegendOpen ? "block" : "none";
        btnToggleCartoLegend.textContent = cartoLegendOpen ? "✕ Fermer" : "☰ Légende";
      };
      classifyWin.__setCartoLegendOpen = setCartoLegendOpen;
      btnToggleCartoLegend.addEventListener("click", (e) => {
        e.preventDefault(); e.stopPropagation();
        setCartoLegendOpen(!cartoLegendOpen);
      });
      btnToggleCartoLegend.addEventListener("pointerdown", (e) => e.stopPropagation());
      cartoLegendBackdrop.addEventListener("click", () => setCartoLegendOpen(false));
      cartoLegendBackdrop.addEventListener("pointerdown", (e) => e.stopPropagation());
    }

    const clsTitle = getCartoTitle();
    const legendRows = getCartoLegendRows();
    const titleBar = document.createElement("div");
    titleBar.id = "classifyTitleBar";
    titleBar.style.position = "absolute";
    titleBar.style.left = "0";
    titleBar.style.top = "0";
    titleBar.style.right = "0";
    titleBar.style.height = titleBlockH + "px";
    titleBar.style.display = titleBlockH > 0 ? "flex" : "none";
    titleBar.style.flexDirection = "column";
    titleBar.style.alignItems = "center";
    titleBar.style.justifyContent = "center";
    titleBar.style.fontWeight = "700";
    titleBar.style.background = "#fff";
    titleBar.style.borderBottom = "1px solid #111";
    titleBar.style.zIndex = "6";
    titleBar.innerHTML = `
      <div id="classifyTitleMain" data-i18n-no-legacy style="font-weight:700; font-size:16px; line-height:1.2; margin-top:6px; text-align:center; padding:0 12px; box-sizing:border-box;">${escapeHtml(clsTitle)}</div>
    `;
    content.appendChild(titleBar);

    const initialDisplay = buildClassifyDisplayLayers(getCartoPointSymbols(), getCartoNorth(), getCartoTexts(), classCfg);
    if (classifyWin.setImageLayers) classifyWin.setImageLayers(initialDisplay.layers, initialDisplay.width, initialDisplay.height);
    else classifyWin.setImageCanvas(buildClassifyDisplayCanvas(getCartoPointSymbols(), getCartoNorth(), getCartoTexts(), classCfg));
    populateClassifyLegend(legend.querySelector("#legendItems"), legendRows, classCfg, getCartoPointSymbols());
    installClassifyPointDrag(classifyWin);
    refreshClassifyWindowView(null, { enablePointDrag:true, onPointSymbolsChange:(pts)=>{ window.__lastClsPointSymbols = clonePointSymbols(pts); }, onCartoTextsChange:(txts)=>{ window.__lastClsCartoTexts = cloneCartoTexts(txts); }, onNorthChange:(north)=>{ window.__lastClsNorth = north ? { ...north } : null; } });

    const overlayToggleEl = legend.querySelector("#cartoOverlayToggle");
    const overlayAlphaEl = legend.querySelector("#cartoOverlayAlpha");
    refreshCartoOverlayControls();

    if (overlayToggleEl){
      overlayToggleEl.addEventListener("change", ()=>{
        if (!hasActiveRgbOverlaySource()){
          cartoOverlayEnabled = false;
          refreshCartoOverlayControls();
          return;
        }
        cartoOverlayEnabled = !!overlayToggleEl.checked;
        refreshCartoOverlayControls();
        refreshClassifyWindowView(null, {
          enablePointDrag:true,
          onPointSymbolsChange:(pts)=>{ window.__lastClsPointSymbols = clonePointSymbols(pts); },
          onCartoTextsChange:(txts)=>{ window.__lastClsCartoTexts = cloneCartoTexts(txts); },
          onNorthChange:(north)=>{ window.__lastClsNorth = north ? { ...north } : null; }
        });
      });
    }
    if (overlayAlphaEl){
      overlayAlphaEl.addEventListener("input", ()=>{
        cartoOverlayAlpha = Math.max(0, Math.min(1, Number(overlayAlphaEl.value || 0.30)));
        if (cartoOverlayEnabled){
          refreshClassifyWindowView(null, {
            enablePointDrag:true,
            onPointSymbolsChange:(pts)=>{ window.__lastClsPointSymbols = clonePointSymbols(pts); },
            onCartoTextsChange:(txts)=>{ window.__lastClsCartoTexts = cloneCartoTexts(txts); },
            onNorthChange:(north)=>{ window.__lastClsNorth = north ? { ...north } : null; }
          });
        }
      });
    }

    installClassificationCorrection(classifyWin, legend);

    legend.querySelector("#btnOpenCartoFromClassify").addEventListener("click", async ()=>{
      const ok = await guardClassifyEditSession("habillage");
      if (!ok) return;
      openCartoHabillageWindow();
    });
    const estimateSurfacesBtn = legend.querySelector("#btnEstimateSurfaces");
    if (estimateSurfacesBtn){
      const surfacesAvailable = canEstimateClassSurfaces();
      estimateSurfacesBtn.disabled = !surfacesAvailable;
      estimateSurfacesBtn.title = surfacesAvailable ? "Calculer la surface estimée de chaque classe" : "Surface indisponible : métadonnées géographiques insuffisantes";
      estimateSurfacesBtn.addEventListener("click", async ()=>{
        if (estimateSurfacesBtn.disabled) return;
        const ok = await guardClassifyEditSession();
        if (ok) openSurfaceEstimateWindow();
      });
    }
    legend.querySelector("#btnExportCartoPix").addEventListener("click", async () => {
      try{
        const ok = await guardClassifyEditSession();
        if (!ok) return;
        await exportCartoPix();
      }catch(e){
        showError(e);
      }
    });
    legend.querySelector("#btnSaveClassifyPng").addEventListener("click", async () => {
      try{
        const ok = await guardClassifyEditSession();
        if (!ok) return;
        await exportClassifyImagePng();
      }catch(e){
        showError(e);
      }
    });
  }
