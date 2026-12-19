  let serverImageLoadInProgress = false;
  let serverImageLoadSequence = 0;

  function setServerImageButtonsDisabled(disabled){
    document.querySelectorAll("#serverImageList button").forEach(button => {
      button.disabled = !!disabled;
    });
  }

  async function loadServerImageOption(item){
    if (serverImageLoadInProgress){
      if (typeof toast === "function") toast("Une image est déjà en cours de chargement.");
      return false;
    }

    if (tiff !== null){
      const ok = await confirmNewImage();
      if (!ok) return false;
    }

    serverImageLoadInProgress = true;
    const loadId = ++serverImageLoadSequence;
    const controller = new AbortController();
    let cancelledByUser = false;
    let cancelButtonTimerId = null;
    setServerImageButtonsDisabled(true);
    showBusyOverlay("Chargement de l’image depuis le serveur…", "");
    cancelButtonTimerId = setTimeout(()=>{
      if (loadId !== serverImageLoadSequence || controller.signal.aborted) return;
      showBusyCancel(()=>{
        cancelledByUser = true;
        controller.abort();
      });
    }, 10000);
    // Ne pas afficher la barre avant les premiers octets reçus.
    // Elle commencera directement au pourcentage réel si la taille est connue.
    await nextUiFrame();

    const inactivityDelay = 45000;
    let inactivityTimeoutId = null;
    const armInactivityTimeout = ()=>{
      clearTimeout(inactivityTimeoutId);
      inactivityTimeoutId = setTimeout(() => controller.abort(), inactivityDelay);
    };
    armInactivityTimeout();

    try{
      await loadGeoTIFFfromUrl(item.url, inferFileNameFromUrl(item.url), {
        signal: controller.signal,
        cacheMode: "default",
        onProgress: (loaded, total)=>{
          if (loadId !== serverImageLoadSequence) return;
          updateBusyProgress(loaded, total);
          armInactivityTimeout();
        }
      });
      if (loadId !== serverImageLoadSequence) return false;
      return true;
    }catch(err){
      if (err && err.name === "AbortError"){
        if (cancelledByUser) return false;
        throw new Error("Échec du chargement. Réessayez.");
      }
      throw err;
    }finally{
      clearTimeout(cancelButtonTimerId);
      clearTimeout(inactivityTimeoutId);
      if (loadId === serverImageLoadSequence){
        serverImageLoadInProgress = false;
        setServerImageButtonsDisabled(false);
        hideBusyOverlay();
      }
    }
  }

