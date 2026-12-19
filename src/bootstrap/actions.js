  // Menu actions
  document.addEventListener("click", async (e)=>{
    const a = e.target && e.target.getAttribute && e.target.getAttribute("data-action");
    if (!a) return;

    e.preventDefault();
    e.stopPropagation();

    if (a === "toggleSpectral" && spectralWin && spectralWin.winEl && spectralWin.winEl.isConnected){
      bringToFront(spectralWin.winEl);
      closeAllMenus();
      return;
    }
    if (a === "toggleClassify" && classifyCtrlWin && classifyCtrlWin.winEl && classifyCtrlWin.winEl.isConnected){
      bringToFront(classifyCtrlWin.winEl);
      closeAllMenus();
      return;
    }

    if ((a === "panelImage" || a === "openRGB" || a === "openBand1" || a === "openBand2" || a === "openBand3") && (!tiff || !mainImage)){
      try{ if (typeof toast === "function") toast(t("message.no_image", null, "Aucune image n’est chargée.")); }catch(err){}
      closeAllMenus();
      return;
    }

    if ((a === "toggleSpectral" || a === "toggleClassify" || a === "openAutoClassify" || a === "openCartoHabillage") && rgbWinCount <= 0){
      try{ if (typeof toast === "function") toast(t("message.visualize_first", null, "Visualisez d’abord l’image (menu Image → Visualiser l’image satellite) pour activer cette fonction.")); }catch(err){}
      closeAllMenus();
      return;
    }
    closeAllMenus();
    document.body.classList.remove("menuOpen");
    const hb2 = document.getElementById("hamburger");
    if (hb2) hb2.setAttribute("aria-expanded","false");

    if (a === "reloadApp"){
      // Reload with cache-bust when possible
      try{
        const u = new URL(window.location.href);
        u.searchParams.set("r", String(Date.now()));
        window.location.replace(u.toString());
      }catch(e){
        window.location.reload();
      }
      return;
    }

    if (a === "openFile"){
      const fi = document.getElementById("file");
      if (!fi) return;

      // La confirmation "image déjà en mémoire" se fait au moment du choix
      // réel du fichier (écouteur "change" de l'input), pas ici : sinon on
      // demande deux fois pour la même action, et pour rien si l'utilisateur
      // annule le sélecteur de fichier sans rien choisir.
      try{ fi.value = ""; }catch(e){}
      fi.click();
      return;
    }

    if (a === "showInfos"){
      openModal("#panel-file", t("menu.file.info", null, "Infos image"));
      return;
    }

    if (a === "openServerList"){
      openModal("#panel-serverlist", t("modal.select_server_image", null, "Sélectionner une image dans la liste"));
      initWebImageUi();
      return;
    }

    if (a === "openCartoList"){
      openModal("#panel-cartolist", t("modal.select_carto_example", null, "Voir un exemple de croquis"));
      initWebImageUi();
      return;
    }

    if (a === "importCartoPix"){
      const pfi = document.getElementById("pixFile");
      if (!pfi) return;

      const cartoOpen = !!(classifyWin && classifyWin.el && classifyWin.el.isConnected);
      if (cartoOpen){
        const ok = await confirmNewCarto();
        if (!ok) return;
        invalidateCartoEditingSession();
        try{ if (classifyWin && classifyWin.el && classifyWin.el.isConnected) classifyWin.el.remove(); }catch(e){}
        classifyWin = null;
      }

      try{ pfi.value = ""; }catch(err){}
      pfi.click();
      return;
    }

    if (a === "panelImage"){
      openModal("#panel-image", t("modal.rgb_settings", null, "Réglages RVB"));
      return;
    }

    if (a === "openVideoTutorials"){
      window.open("https://youtube.com/playlist?list=PLakOw2W4QsV8&si=_12TkeKNkKtCGO-F", "_blank", "noopener");
      return;
    }

    if (a === "openPixsatgo"){
      window.open("https://pixsatgo.grweb.fr/", "_blank", "noopener");
      return;
    }

    if (a === "openCopernicus"){
      window.open("https://browser.dataspace.copernicus.eu", "_blank", "noopener");
      return;
    }

    if (a === "openImgsat"){
      window.open("https://www.satellite.grweb.fr", "_blank", "noopener");
      return;
    }

    if (a === "openGeoimage"){
      window.open("https://cnes.fr/geoimage", "_blank", "noopener");
      return;
    }

    if (a === "panelAbout"){
      openModal("#panel-about", t("modal.about", null, "À propos"));
      return;
    }

    if (a === "applyRGB"){
      closeModal();
      return clickId("openRGB");
    }

    if (a === "openRGB") return clickId("openRGB");
    if (a === "compareImages") return openCompareImagesWindow();
    if (a === "openBand1") return clickId("openBand1");
    if (a === "openBand2") return clickId("openBand2");
    if (a === "openBand3") return clickId("openBand3");

    if (a === "toggleSpectral"){
      clickId("btnSpectral");
      return;
    }

    if (a === "toggleClassify"){
      if (!(await confirmAndDiscardOpenCarto())) return;
      clickId("btnOpenClassify");
      return;
    }

    if (a === "openAutoClassify"){
      if (!(await confirmAndDiscardOpenCarto())) return;
      openAutoClassificationWindow();
      return;
    }

    if (a === "openDiachronie"){
      openDiachronieWindow();
      return;
    }

    if (a === "openCartoHabillage"){
      openCartoHabillageWindow();
      return;
    }
  });
})();

@@EDUPIXSAT_CORRECTION_MANUAL@@
