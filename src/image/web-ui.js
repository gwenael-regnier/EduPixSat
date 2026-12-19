  function initWebImageUi(){
    const urlInput = $("webImageUrl");
    const btn = $("btnLoadWebImage");
    const status = $("webImageStatus");
    const listHost = $("serverImageList");
    const cartoListHost = $("serverCartoList");
    if (!urlInput || !btn || !status || !listHost || !cartoListHost) return;
    if (initWebImageUi.done) return;
    initWebImageUi.done = true;

    const currentLang = ()=>{
      try{ return window.EDUPIXSAT_I18N && window.EDUPIXSAT_I18N.getLanguage() || "fr"; }catch(_){ return "fr"; }
    };
    const itemLabel = (item)=> currentLang() === "en" ? (item.labelEn || item.label) : item.label;
    const refreshServerLabels = ()=>{
      // Rendu complet à partir des tableaux sources : ne dépend ni de l'état
      // disabled des boutons, ni du texte actuellement affiché.
      listHost.querySelectorAll("button[data-server-index]").forEach((b)=>{
        const item = SERVER_IMAGE_OPTIONS[Number(b.dataset.serverIndex)];
        if (item) b.textContent = itemLabel(item);
      });
      cartoListHost.querySelectorAll("button[data-server-index]").forEach((b)=>{
        const item = SERVER_CARTO_OPTIONS[Number(b.dataset.serverIndex)];
        if (item) b.textContent = itemLabel(item);
      });
      try{ if (typeof applyEduPixSatI18n === "function") applyEduPixSatI18n(document); }catch(_){ }
    };
    window.refreshEduPixSatServerLabels = refreshServerLabels;

    const setStatus = (msg, isError=false)=>{
      status.textContent = msg || "";
      status.style.color = isError ? "#b42318" : "#555";
    };

    btn.addEventListener("click", async ()=>{
      const rawUrl = (urlInput.value || "").trim();
      if (!rawUrl){
        setStatus("Veuillez coller un lien vers une image GeoTIFF.", true);
        try{ urlInput.focus(); }catch(e){}
        return;
      }
      btn.disabled = true;
      setStatus("Chargement en cours…");
      try{
        const loaded = await guardedLoadFromUrl(rawUrl);
        if (!loaded){
          setStatus("Chargement annulé.");
          return;
        }
        setStatus("✅ Image chargée depuis le web.");
        if (typeof closeModal === "function") closeModal();
      }catch(err){
        setStatus(err?.message || String(err), true);
      }finally{
        btn.disabled = false;
      }
    });

    urlInput.addEventListener("keydown", (e)=>{
      if (e.key === "Enter"){
        e.preventDefault();
        btn.click();
      }
    });

    SERVER_IMAGE_OPTIONS.forEach((item, index)=>{
      const b = document.createElement("button");
      b.type = "button";
      b.dataset.serverOption = "image";
      b.dataset.serverIndex = String(index);
      b.__edupixItem = item;
      b.textContent = itemLabel(item);
      b.style.textAlign = "left";
      b.style.padding = "10px 12px";
      b.style.border = "1px solid #111";
      b.style.borderRadius = "10px";
      b.style.background = "#fff";
      b.addEventListener("click", async ()=>{
        b.textContent = (typeof tLegacy === "function") ? tLegacy("Chargement…") : "Chargement…";
        try{
          const loaded = await loadServerImageOption(item);
          if (loaded && typeof closeModal === "function") closeModal();
        }catch(err){
          try{ showError(err); }catch(e){ console.error(err); }
        }finally{
          b.textContent = itemLabel(item);
        }
      });
      listHost.appendChild(b);
    });

    SERVER_CARTO_OPTIONS.forEach((item, index)=>{
      const b = document.createElement("button");
      b.type = "button";
      b.dataset.serverOption = "carto";
      b.dataset.serverIndex = String(index);
      b.__edupixItem = item;
      b.textContent = itemLabel(item);
      b.style.textAlign = "left";
      b.style.padding = "10px 12px";
      b.style.border = "1px solid #111";
      b.style.borderRadius = "10px";
      b.style.background = "#fff";
      b.addEventListener("click", async ()=>{
        b.textContent = (typeof tLegacy === "function") ? tLegacy("Chargement…") : "Chargement…";
        try{
          const loaded = await loadServerCartoOption(item);
          if (loaded && typeof closeModal === "function") closeModal();
        }catch(err){
          try{ showError(err); }catch(e){ console.error(err); }
        }finally{
          b.textContent = itemLabel(item);
        }
      });
      cartoListHost.appendChild(b);
    });

    window.addEventListener("edupixsat:languagechange", refreshServerLabels);
    refreshServerLabels();
  }

  // UI events
  window.loadGeoTIFF = loadGeoTIFF;

  fileInput.addEventListener("change", async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      if (tiff !== null){
        const ok = await confirmNewImage();
        if (!ok){
          try{ fileInput.value = ""; }catch(_e){}
          return;
        }
      }
      await loadGeoTIFF(f);
    }
    catch (err) { showError(err); }
    finally { try{ fileInput.value = ""; }catch(_e){} }
  });

  // Bouton interrupteur “Signature spectrale”
  $("btnSpectral").addEventListener("click", () => {
    if (!spectralEnabled) enableSpectral();
  });
  setSpectralButtonState();


  
  
