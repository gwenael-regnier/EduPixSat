
  // Le clic doit être écouté avant l'initialisation du reste de l'application.
  (function(){
    const splash = document.getElementById('splash');
    function hideSplash(){
      if (splash && splash.isConnected) splash.remove();
      document.body.classList.remove('hasSplash');
    }
    if (!splash) { hideSplash(); return; }
    splash.addEventListener('click', hideSplash, { once:true });
    window.setTimeout(hideSplash, 3000);
  })();
