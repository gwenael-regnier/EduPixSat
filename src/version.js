
  function applyEduPixSatVersion(){
    const cfg = window.EDUPIXSAT_CONFIG || { version: "", year: "" };
    const version = String(cfg.version || "");
    const year = String(cfg.year || "");
    const meta = document.querySelector('meta[name="version"]');
    if (meta) meta.setAttribute("content", version);
    document.querySelectorAll('[data-edupixsat-text]').forEach(el => {
      switch (el.dataset.edupixsatText){
        case "credit": el.textContent = t("version.credit", {version, year}, `EduPixSat v${version} - Crédit : Gwenaël Régnier - ${year}`); break;
        case "credit-short": el.textContent = t("version.credit_short", {version}, `EduPixSat v${version} - Crédit : Gwenaël Régnier`); break;
        case "version-year": el.textContent = t("version.version_year", {version, year}, `EduPixSat v${version} - ${year}`); break;
        case "about-version": el.textContent = t("version.about", {version, year}, `Version ${version} - ${year}`); break;
      }
    });
  }
  applyEduPixSatVersion();
