
/* EduPixSat Menu v1.0.1 — organisation visuelle (sans changer les modules) */
(function(){
  const q = (s)=>document.querySelector(s);
  const qa = (s)=>Array.from(document.querySelectorAll(s));

  const backdrop = q("#modalBackdrop");
  const panel = q("#modalPanel");
  const body = q("#modalBody");
  const title = q("#modalTitle");
  const btnClose = q("#modalClose");
  const panelsHome = q("#panels");

  let currentSection = null;
  let currentModalTitleKey = null;

  const modalTitleKeys = {
    "#panel-file":"menu.file.info",
    "#panel-serverlist":"modal.select_server_image",
    "#panel-cartolist":"modal.select_carto_example",
    "#panel-image":"modal.rgb_settings",
    "#panel-about":"modal.about"
  };

  function renderModalTitle(){
    if (!title) return;
    if (currentModalTitleKey && typeof t === "function") title.textContent = t(currentModalTitleKey);
  }

  function closeAllMenus(){
    qa(".menuWrap.open").forEach(m=>m.classList.remove("open"));
  }

  function openModal(sectionId, modalTitle){
    const sec = q(sectionId);
    if (!sec) return;
    if (panel) panel.classList.toggle("modal-rvb", sectionId === "#panel-image");

    // Restore any previously moved section
    if (currentSection && panelsHome){
      panelsHome.appendChild(currentSection);
      currentSection = null;
    }

    currentModalTitleKey = modalTitleKeys[sectionId] || null;
    title.textContent = currentModalTitleKey && typeof t === "function"
      ? t(currentModalTitleKey)
      : (modalTitle || (typeof t === "function" ? t("common.panel", null, "Panneau") : "Panneau"));
    body.innerHTML = "";
    body.appendChild(sec);
    currentSection = sec;

    backdrop.classList.remove("hidden");
    panel.classList.remove("hidden");
    backdrop.setAttribute("aria-hidden","false");
  }

  function closeModal(){
    if (currentSection && panelsHome){
      panelsHome.appendChild(currentSection);
      currentSection = null;
    }
    backdrop.classList.add("hidden");
    panel.classList.add("hidden");
    currentModalTitleKey = null;
    backdrop.setAttribute("aria-hidden","true");
  }


  window.addEventListener("edupixsat:languagechange", function(){
    if (currentSection) renderModalTitle();
    try{ if (typeof window.refreshEduPixSatServerLabels === "function") window.refreshEduPixSatServerLabels(); }catch(_){ }
  });

  // Expose (global) pour les autres modules (ex : fenêtre "Image incompatible")
  window.openModal = openModal;
  window.closeModal = closeModal;

  // Click outside / close
  backdrop.addEventListener("click", closeModal);
  btnClose.addEventListener("click", closeModal);
  window.addEventListener("keydown", (e)=>{
    if (e.key === "Escape"){
      closeAllMenus();
      closeModal();
    }
  });

  // Toggle menus (click)
  qa(".menuWrap > .mBtn").forEach(btn=>{
    btn.addEventListener("click", (e)=>{
      const wrap = btn.parentElement;
      const menu = wrap && wrap.getAttribute("data-menu");

      // Analyse : verrouillé tant qu'aucune image RVB n'est ouverte
      if (menu === "analyse" && wrap && wrap.classList.contains("locked")){
        try{ if (typeof toast === "function") toast("Ouvre d’abord l’image (menu Image → Visualiser l’image satellite) pour activer Analyse."); }catch(err){}
        e.stopPropagation();
        return;
      }

      // Localisation : nécessite qu’une image soit chargée.
      if (menu === "localisation"){
        if (!tiff || !mainImage){
          try{ if (typeof toast === "function") toast("Aucune image n’est chargée."); }catch(err){}
          e.stopPropagation();
          return;
        }
        closeAllMenus();
        document.body.classList.remove("menuOpen");
        const hbLocal = document.getElementById("hamburger");
        if (hbLocal) hbLocal.setAttribute("aria-expanded","false");
        try{
          if (typeof openGeolocationHybrid === "function"){
            openGeolocationHybrid().catch((err)=>{ try{ if (typeof showError==="function") showError(err); else console.error(err); }catch(e){ console.error(err); } });
          } else {
            debugWarn("openGeolocationHybrid introuvable");
          }
        }catch(err){ console.error(err); }
        e.stopPropagation();
        return;
      }

      // À propos : ouverture directe (pas de sous-menu)
      if (menu === "about"){
        closeAllMenus();
        document.body.classList.remove("menuOpen");
        const hb = document.getElementById("hamburger");
        if (hb) hb.setAttribute("aria-expanded","false");
        openModal("#panel-about", "À propos");
        e.stopPropagation();
        return;
      }

      const wasOpen = wrap.classList.contains("open");
      closeAllMenus();
      if (!wasOpen) wrap.classList.add("open");
      e.stopPropagation();
    });
    // keyboard
    btn.addEventListener("keydown", (e)=>{
      if (e.key === "Enter" || e.key === " "){
        e.preventDefault();
        btn.click();
      }
    });
  });

  // Close menus on document click
  document.addEventListener("click", ()=>{ closeAllMenus(); document.body.classList.remove("menuOpen"); const hb=document.getElementById("hamburger"); if(hb) hb.setAttribute("aria-expanded","false"); });

  /* Mobile hamburger */
  const hb = document.getElementById("hamburger");
  function isMobileMenu(){ return window.matchMedia("(max-width: 720px)").matches; }
  function toggleMobileMenu(){
    if (!isMobileMenu()) return;
    const next = !document.body.classList.contains("menuOpen");
    document.body.classList.toggle("menuOpen", next);
    if (hb) hb.setAttribute("aria-expanded", next ? "true":"false");
  }
  if (hb){ hb.addEventListener("click", (e)=>{ e.stopPropagation(); toggleMobileMenu(); }); }
  window.addEventListener("resize", ()=>{ if(!isMobileMenu()){ document.body.classList.remove("menuOpen"); if(hb) hb.setAttribute("aria-expanded","false"); } closeAllMenus(); });



