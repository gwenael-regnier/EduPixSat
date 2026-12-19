  let tiff = null, mainImage = null;
  let width = 0, height = 0;
  let bandMode = "samples", bandCount = 0, imageCount = 0, samplesPerPixel = 0;
  // Référence interne de l'image chargée. Elle ne dépend d'aucune fenêtre et
  // reste donc disponible après fermeture d'une visualisation RVB.
  let currentImageReference = null; // { fingerprint, geoReference }
  let cartoImageFingerprint = null; // empreinte attendue par le croquis courant
  // Dernière composition effectivement validée et affichée. Elle reste locale
  // à l'application : aucun helper DOM n'est exposé sur window.
  let activeRgbRenderConfig = null;
  // La visualisation satellite est une fenêtre unique. Une nouvelle combinaison
  // remplace son contenu afin que l'analyse utilise toujours le rendu visible.
  let rgbWindowEntry = null;
  let rgbRenderInProgress = false;
  const rgbWindowStack = [];

  function sameRgbRenderConfig(a, b){
    return !!a && !!b &&
      a.r === b.r && a.g === b.g && a.b === b.b &&
      a.stretchMode === b.stretchMode;
  }

  function activateRgbWindow(entry){
    const index = rgbWindowStack.indexOf(entry);
    if (index >= 0) rgbWindowStack.splice(index, 1);
    rgbWindowStack.push(entry);
    edupixActiveRgbCanvas = entry.canvas;
    activeRgbRenderConfig = { ...entry.config };
  }

  function forgetRgbWindow(entry){
    const wasActive = edupixActiveRgbCanvas === entry.canvas;
    const index = rgbWindowStack.indexOf(entry);
    if (index >= 0) rgbWindowStack.splice(index, 1);
    if (!wasActive) return false;

    const previous = [...rgbWindowStack].reverse().find(item =>
      item && item.win && item.win.el && item.win.el.isConnected
    );
    if (previous){
      edupixActiveRgbCanvas = previous.canvas;
      activeRgbRenderConfig = { ...previous.config };
    }else{
      edupixActiveRgbCanvas = null;
      activeRgbRenderConfig = null;
    }
    return true;
  }

  // =======================
  //  Disponibilité contextuelle des menus
  // =======================
  let rgbWinCount = 0;
  const bandWindows = new Map();
  const bandWindowOpening = new Set();

  function markMenuButtonAvailable(button, available){
    if (!button) return;
    button.disabled = false;
    button.classList.toggle("is-unavailable", !available);
    button.setAttribute("aria-disabled", available ? "false" : "true");
  }

  function setImageMenusEnabled(enabled){
    const imageWrap = document.querySelector('.menuWrap[data-menu="image"]');
    if (imageWrap){
      imageWrap.querySelectorAll('.drop button[data-action="panelImage"], .drop button[data-action="openRGB"], .drop button[data-action^="openBand"]').forEach(btn=>markMenuButtonAvailable(btn, enabled));
      markMenuButtonAvailable(imageWrap.querySelector('.drop button[data-action="compareImages"]'), true);
    }
    const localisationWrap = document.querySelector('.menuWrap[data-menu="localisation"]');
    if (localisationWrap){
      localisationWrap.classList.toggle("is-unavailable", !enabled);
      const trigger = localisationWrap.querySelector(':scope > .mBtn');
      if (trigger) trigger.setAttribute("aria-disabled", enabled ? "false" : "true");
    }
  }

  function refreshImageMenusLock(){
    setImageMenusEnabled(!!tiff && !!mainImage);
  }

  function setAnalyseMenuEnabled(enabled){
    const wrap = document.querySelector('.menuWrap[data-menu="analyse"]');
    if (!wrap) return;
    wrap.classList.remove("locked");
    const spectralBtn = wrap.querySelector('.drop button[data-action="toggleSpectral"]');
    const classifyBtn = wrap.querySelector('.drop button[data-action="toggleClassify"]');
    const autoClassifyBtn = wrap.querySelector('.drop button[data-action="openAutoClassify"]');
    [spectralBtn, classifyBtn, autoClassifyBtn].forEach(btn=>markMenuButtonAvailable(btn, enabled));
    markMenuButtonAvailable(wrap.querySelector('.drop button[data-action="openDiachronie"]'), true);
  }

  function refreshAnalyseMenuLock(){
    setAnalyseMenuEnabled(rgbWinCount > 0);
  }

  refreshImageMenusLock();
  refreshAnalyseMenuLock();


