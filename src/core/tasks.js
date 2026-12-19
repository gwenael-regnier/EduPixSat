


  function showBusyOverlay(message = "Chargement en cours...", subMessage = "Merci de patienter.", options = null){
    const el = document.getElementById("busyOverlay");
    const msg = document.getElementById("busyOverlayMsg");
    const sub = document.getElementById("busyOverlaySub");

    // Prépare l’intégralité de la boîte pendant qu’elle est encore masquée :
    // aucun état intermédiaire sans barre ne peut ainsi être peint à l’écran.
    if (el){
      el.classList.remove("show");
      el.setAttribute("aria-hidden", "true");
    }
    resetBusyProgress();
    resetBusyCancel();
    if (msg) msg.textContent = message;
    if (sub) sub.textContent = subMessage;

    if (options && options.progress){
      const p = options.progress;
      updateBusyTaskProgressDom(p.pct, p.text, p.indeterminate, options.startedAt);
    }
    if (options && typeof options.onCancel === "function"){
      showBusyCancel(options.onCancel);
    }

    if (el){
      el.classList.add("show");
      el.setAttribute("aria-hidden", "false");
    }
  }

  function resetBusyProgress(){
    const wrap = document.getElementById("busyOverlayProgressWrap");
    const track = document.getElementById("busyOverlayProgressTrack");
    const bar = document.getElementById("busyOverlayProgressBar");
    const text = document.getElementById("busyOverlayProgressText");
    if (wrap){
      wrap.style.display = "none";
      wrap.classList.remove("indeterminate");
      wrap.setAttribute("aria-hidden", "true");
    }
    if (track){
      track.removeAttribute("aria-valuenow");
      track.removeAttribute("aria-valuetext");
    }
    if (bar){
      bar.style.width = "0%";
      bar.style.transform = "";
    }
    if (text) text.textContent = "";
  }

  function resetBusyCancel(){
    const actions = document.getElementById("busyOverlayActions");
    const button = document.getElementById("busyOverlayCancel");
    if (actions) actions.style.display = "none";
    if (button){
      button.disabled = false;
      button.onpointerdown = null;
      button.onclick = null;
    }
  }

  function showBusyCancel(onCancel){
    const actions = document.getElementById("busyOverlayActions");
    const button = document.getElementById("busyOverlayCancel");
    if (!actions || !button || typeof onCancel !== "function") return;
    button.disabled = false;
    const cancelNow = (event)=>{
      if (event){
        event.preventDefault();
        event.stopPropagation();
      }
      if (button.disabled) return;
      button.disabled = true;
      onCancel();
    };
    button.onpointerdown = cancelNow;
    button.onclick = cancelNow;
    actions.style.display = "flex";
  }

  function updateBusyProgress(loaded, total){
    const wrap = document.getElementById("busyOverlayProgressWrap");
    const track = document.getElementById("busyOverlayProgressTrack");
    const bar = document.getElementById("busyOverlayProgressBar");
    const text = document.getElementById("busyOverlayProgressText");
    if (!wrap || !track || !bar || !text) return;

    wrap.style.display = "block";
    wrap.setAttribute("aria-hidden", "false");
    const knownTotal = Number.isFinite(total) && total > 0;
    if (knownTotal){
      const pct = Math.max(0, Math.min(100, Math.round((loaded / total) * 100)));
      wrap.classList.remove("indeterminate");
      bar.style.width = pct + "%";
      bar.style.transform = "";
      track.setAttribute("aria-valuenow", String(pct));
      track.setAttribute("aria-valuetext", `${pct} %, ${prettySize(loaded)} sur ${prettySize(total)}`);
      text.textContent = `${pct} % — ${prettySize(loaded)} / ${prettySize(total)}`;
    }else{
      wrap.classList.add("indeterminate");
      bar.style.width = "38%";
      track.removeAttribute("aria-valuenow");
      track.setAttribute("aria-valuetext", `${prettySize(loaded)} reçus`);
      text.textContent = loaded > 0 ? `${prettySize(loaded)} reçus` : "Connexion au serveur…";
    }
  }

  function hideBusyOverlay(){
    resetBusyCancel();
    const el = document.getElementById("busyOverlay");
    if (el){
      el.classList.remove("show");
      el.setAttribute("aria-hidden", "true");
    }
  }

  function nextUiFrame(){
    return new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
  }

  function prettySize(bytes){
    const b = Number(bytes) || 0;
    const english = (typeof currentUiLanguage === "function") && currentUiLanguage() === "en";
    if (b < 1024) return b + (english ? ' B' : ' o');
    if (b < 1024 * 1024) return (b / 1024).toFixed(1) + (english ? ' KB' : ' Ko');
    return (b / (1024 * 1024)).toFixed(1) + (english ? ' MB' : ' Mo');
  }


  // Affichage garanti avant les tâches longues, annulables sans recharger l'application.
  // La barre indéterminée est visible dès l'ouverture : aucune boîte textuelle intermédiaire.
  let activeLongTask = null;
  let longTaskSeq = 0;

  function localizeTaskText(value){
    const text = String(value == null ? "" : value);
    return (typeof tLegacy === "function") ? tLegacy(text) : text;
  }

  function beginLongTask(message, subMessage, delayMs = 320){
    message = localizeTaskText(message);
    subMessage = localizeTaskText(subMessage);
    const task = {
      id: ++longTaskSeq,
      cancelled: false,
      visible: false,
      startedAt: performance.now(),
      timer: null,
      elapsedTimer: null,
      message,
      subMessage: subMessage || "",
      progress: { pct: NaN, text: "Préparation", indeterminate: true },
      cancel(){
        if (this.cancelled) return;
        this.cancelled = true;
        clearTimeout(this.timer);
        clearInterval(this.elapsedTimer);
        if (activeLongTask === this) activeLongTask = null;
        hideBusyOverlay();
        try{ toast("Opération annulée."); }catch(e){}
      },
      throwIfCancelled(){
        if (this.cancelled){
          const err = new Error("Opération annulée");
          err.name = "AbortError";
          throw err;
        }
      }
    };
    activeLongTask = task;

    const reveal = ()=>{
      if (task.cancelled || activeLongTask !== task) return;
      task.visible = true;
      showBusyOverlay(task.message, task.subMessage, {
        progress: task.progress,
        startedAt: task.startedAt,
        onCancel: ()=>task.cancel()
      });
      task.elapsedTimer = setInterval(()=>{
        if (!task.visible || task.cancelled || activeLongTask !== task) return;
        const text = document.getElementById("busyOverlayProgressText");
        if (!text) return;
        const sec = Math.max(0, Math.floor((performance.now() - task.startedAt) / 1000));
        const base = task.progress && task.progress.text ? task.progress.text : "Traitement en cours";
        text.textContent = `${base} — ${sec} s`;
      }, 1000);
    };
    if (delayMs <= 0){
      // Affichage synchrone dans le DOM. Le traitement appelant doit ensuite
      // céder au navigateur avec await prepareLongTaskUi(task) avant tout calcul lourd.
      reveal();
    }else{
      task.timer = setTimeout(reveal, Math.max(0, delayMs));
    }
    return task;
  }

  async function prepareLongTaskUi(task){
    if (!task || task.cancelled) return;
    // Deux passages de rendu : le premier applique le DOM, le second garantit
    // que l'overlay et son animation sont peints avant le décodage GeoTIFF.
    await nextUiFrame();
    await nextUiFrame();
    task.throwIfCancelled();
  }

  function setLongTaskStage(task, message, subMessage){
    if (!task || task.cancelled || activeLongTask !== task) return;
    const localizedMessage = localizeTaskText(message);
    const localizedSubMessage = localizeTaskText(subMessage);
    task.message = localizedMessage || task.message;
    task.subMessage = localizedSubMessage || "";
    if (task.visible){
      const msg = document.getElementById("busyOverlayMsg");
      const sub = document.getElementById("busyOverlaySub");
      if (msg) msg.textContent = task.message;
      if (sub) sub.textContent = task.subMessage;
    }
  }

  function updateBusyTaskProgressDom(pct, text, indeterminate = false, startedAt = performance.now()){
    const wrap = document.getElementById("busyOverlayProgressWrap");
    const track = document.getElementById("busyOverlayProgressTrack");
    const bar = document.getElementById("busyOverlayProgressBar");
    const label = document.getElementById("busyOverlayProgressText");
    if (!wrap || !track || !bar || !label) return;
    wrap.style.display = "block";
    wrap.setAttribute("aria-hidden", "false");
    if (indeterminate || !Number.isFinite(pct)){
      wrap.classList.add("indeterminate");
      bar.style.width = "38%";
      track.removeAttribute("aria-valuenow");
      track.setAttribute("aria-valuetext", text || "Traitement en cours");
    }else{
      const value = Math.max(0, Math.min(100, Math.round(pct)));
      wrap.classList.remove("indeterminate");
      bar.style.transform = "";
      bar.style.width = value + "%";
      track.setAttribute("aria-valuenow", String(value));
      track.setAttribute("aria-valuetext", `${value} % — ${text || "Traitement en cours"}`);
    }
    const sec = Math.max(0, Math.floor((performance.now() - startedAt) / 1000));
    label.textContent = `${text || "Traitement en cours"} — ${sec} s`;
  }

  function setLongTaskProgress(task, pct, text, indeterminate = false){
    if (!task || task.cancelled || activeLongTask !== task) return;
    const localizedText = localizeTaskText(text);
    task.progress = { pct, text: localizedText || "", indeterminate: !!indeterminate };
    if (!task.visible) return;
    updateBusyTaskProgressDom(pct, localizedText, indeterminate, task.startedAt);
  }

  function finishLongTask(task){
    if (!task) return;
    clearTimeout(task.timer);
    clearInterval(task.elapsedTimer);
    if (activeLongTask === task){
      activeLongTask = null;
      hideBusyOverlay();
    }
  }

  async function yieldAndCheck(task){
    await nextUiFrame();
    task.throwIfCancelled();
  }

  // Journalisation discrète : désactivée par défaut en production.
  const EDUPIX_DEBUG = false;
  function debugWarn(...args){
    if (EDUPIX_DEBUG && window.console && console.warn) console.warn(...args);
  }
