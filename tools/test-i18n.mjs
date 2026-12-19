import fs from "node:fs";
import vm from "node:vm";

const core = fs.readFileSync(new URL("../src/i18n/core.js", import.meta.url), "utf8");
const fr = fs.readFileSync(new URL("../src/i18n/fr.js", import.meta.url), "utf8");
const en = fs.readFileSync(new URL("../src/i18n/en.js", import.meta.url), "utf8");
const tasks = fs.readFileSync(new URL("../src/core/tasks.js", import.meta.url), "utf8");
const kmeans = fs.readFileSync(new URL("../src/classification/kmeans.js", import.meta.url), "utf8");
const cartoPng = fs.readFileSync(new URL("../src/export/carto-png.js", import.meta.url), "utf8");
const cartoCore = fs.readFileSync(new URL("../src/carto/core.js", import.meta.url), "utf8");
const cartoEditor = fs.readFileSync(new URL("../src/carto/editor.js", import.meta.url), "utf8");
const imageLoading = fs.readFileSync(new URL("../src/image/example-lists.js", import.meta.url), "utf8");
const actions = fs.readFileSync(new URL("../src/bootstrap/actions.js", import.meta.url), "utf8");
const html = fs.readFileSync(new URL("../src/document.html", import.meta.url), "utf8");
const document = {
  readyState:"complete",
  nodeType:9,
  documentElement:{lang:"fr"},
  querySelectorAll(){ return []; },
  addEventListener(){}
};
const storage = new Map();
const sandbox = {
  window:{ dispatchEvent(){}, addEventListener(){} },
  document,
  localStorage:{ getItem:k=>storage.get(k)||null, setItem:(k,v)=>storage.set(k,String(v)) },
  CustomEvent:class CustomEvent { constructor(type, init){ this.type=type; this.detail=init?.detail; } },
  Object, Array, String, console
};
sandbox.window.window = sandbox.window;
vm.createContext(sandbox);
vm.runInContext(core + "\n" + fr + "\n" + en, sandbox, { filename:"i18n-bundle.js" });
const api = sandbox.window.EDUPIXSAT_I18N;
const registeredKeys = {fr:new Set(), en:new Set()};
for (const [language, source] of [["fr", fr], ["en", en]]){
  const capture = { document:{}, window:{ EDUPIXSAT_I18N:{
    register(lang, entries){ Object.keys(entries || {}).forEach(key=>registeredKeys[lang]?.add(key)); },
    registerLegacy(){}, registerLegacyPatterns(){}, apply(){}, restoreLanguage(){}
  } } };
  vm.createContext(capture);
  vm.runInContext(source, capture, { filename:`${language}-catalog.js` });
}
const usedKeyedIds = new Set([...html.matchAll(/data-i18n(?:-[a-z-]+)?="([^"]+)"/g)].map(match=>match[1]));
let taskLanguage = "fr";
const taskSandbox = { document:{getElementById(){return null;}}, window:{console}, console, performance:{now(){return 0;}},
  requestAnimationFrame(fn){fn();}, setTimeout, clearTimeout, setInterval, clearInterval };
vm.createContext(taskSandbox);
vm.runInContext(`function currentUiLanguage(){ return taskLanguage; }\n${tasks}\nthis.__prettySize = prettySize;`, Object.assign(taskSandbox, {taskLanguage}), {filename:"tasks.js"});
const checks = {
  apiPresent:!!api,
  defaultFrench:api.getLanguage() === "fr",
  frenchCatalog:api.t("common.cancel") === "Annuler",
  frenchLanguageLabel:api.t("language.label") === "Langue",
  englishAvailable:api.setLanguage("en", {persist:false}) === "en",
  englishCatalog:api.t("common.cancel") === "Cancel",
  legacyEnglish:api.legacy("Classification automatique") === "Automatic classification",
  legacyDynamicPattern:api.legacy("Bande 3") === "Band 3",
  individualBandTitlePattern:api.legacy("Bande 2 (N&B)") === "Band 2 (B&W)",
  imageInfoPattern:api.legacy("Mode bandes: samples | Nb bandes: 4") === "Band mode: samples | Number of bands: 4",
  editedPixelsPattern:api.legacy("3 pixels modifiés") === "3 pixels edited",
  comparisonLoadingPattern:api.legacy("Chargement de l'image 2…") === "Loading image 2…",
  spectralUpdatePattern:api.legacy("✅ Signature spectrale mise à jour pour l'image 1.") === "✅ Spectral signature updated for image 1.",
  renderingProgressPattern:api.legacy("Pixels composés : 42 %") === "Pixels composed: 42%",
  bandReadingPattern:api.legacy("Lecture de la bande 2 sur 4") === "Reading band 2 of 4",
  kmeansBandPattern:api.legacy("Bande 2/4") === "Band 2/4",
  kmeansDefaultClassLocalized:/label:\s*\(typeof tLegacy === "function"\) \? tLegacy\(`Classe \$\{i\+1\}`\)/.test(kmeans),
  downloadErrorPattern:api.legacy("Téléchargement impossible (404 Not Found).") === "Download failed (404 Not Found).",
  pendingPixelsPattern:api.legacy("6 pixel(s) en attente") === "6 pixel(s) pending",
  guidedMeanPattern:api.legacy("Moyenne validée pour : Eau (4 pixel(s))") === "Mean validated for: Eau (4 pixel(s))",
  guidedPixelPattern:api.legacy("Pixel ajouté pour : Eau (4)") === "Pixel added for: Eau (4)",
  prototypePattern:api.legacy("Prototype enregistré pour : Eau (220 px)") === "Prototype saved for: Eau (220 px)",
  detailedPrototypePattern:api.legacy("Prototype enregistré pour : Eau (x=4, y=7 — proto: 220 px (fenêtre 25×25))") === "Prototype saved for: Eau (x=4, y=7 — prototype: 220 px (window 25×25))",
  addTrainingPixelsPattern:api.legacy("Ajoute des pixels pour : Eau — reclique sur le bouton pour valider") === "Add pixels for: Eau — click the button again to apply",
  classificationProgressPattern:api.legacy("Pixels classés : 75 %") === "Pixels classified: 75%",
  meanCountPattern:api.legacy("4 pixels — moyenne") === "4 pixel(s) — mean",
  scaleTerminology:api.legacy("Ajouter une échelle graphique") === "Add a scale bar",
  landCoverTerminology:api.legacy("Ex. L’occupation du sol à Cayenne") === "E.g. Land cover in Cayenne",
  doubleArrowTranslation:api.legacy("Double flèche") === "Double arrow",
  doubleArrowHelpTranslation:api.legacy("Ligne, flèche ou double flèche : axe, limite, itinéraire ou flux") === "Line, arrow or double arrow: route, boundary, path or flow",
  doubleArrowDialogTranslation:api.legacy("Choisis une ligne, une flèche ou une double flèche. Déplace ensuite le tracé sur la carte : les poignées rondes règlent ses extrémités et le losange central permet de le courber.") === "Choose a line, an arrow or a double arrow. Then move it on the map: the round handles adjust its endpoints and the central diamond curves it.",
  textRotationTranslation:api.legacy("Rotation :") === "Rotation:",
  diagonalHatchTranslation:api.legacy("Hachures diagonales") === "Diagonal hatching",
  crossHatchTranslation:api.legacy("Hachures croisées") === "Crosshatching",
  fillPatternTranslation:api.legacy("Motif de remplissage") === "Fill pattern",
  newCartoStringsCovered:cartoCore.includes("Double flèche") && cartoEditor.includes('data-text-angle') && cartoEditor.includes('data-line-dashed'),
  istanbulImage2026:imageLoading.includes('Istanbul - 12.07.2026 (Sentinel 2/fausses couleurs)') && imageLoading.includes('./images/istanbul_2026.tif') && api.legacy("Istanbul - 12.07.2026 (Sentinel 2/fausses couleurs)") === "Istanbul - 12.07.2026 (Sentinel-2/false color)",
  istanbulMap2026:imageLoading.includes('Istanbul, une ville mondiale en expansion (2026)') && imageLoading.includes('./cartes/istanbul_2026.pix') && api.legacy("Istanbul, une ville mondiale en expansion (2026)") === "Istanbul, an expanding global city (2026)",
  videoTutorialsLocalized:api.t("menu.resources.video_tutorials") === "Video tutorials (Youtube)",
  pixsatgoLocalized:api.t("menu.resources.pixsatgo") === "PixSat Go (Satellite data)" && html.includes('data-action="openPixsatgo"') && actions.includes('"openPixsatgo"'),
  videoTutorialsFirstResource:html.indexOf('data-action="openVideoTutorials"') < html.indexOf('data-action="openCopernicus"'),
  videoTutorialsPlaylist:actions.includes('https://youtube.com/playlist?list=PLakOw2W4QsV8&si=_12TkeKNkKtCGO-F'),
  exportLegendHeadingRemoved:!cartoPng.includes('fillText("Légende"'),
  exportLegendGapRemoved:cartoPng.includes("let yTop = titleH + legendTopPadding;") && !cartoPng.includes("let yTop = titleH + 16 + itemGap;"),
  allUsedFrenchKeysPresent:[...usedKeyedIds].every(key=>registeredKeys.fr.has(key)),
  allUsedEnglishKeysPresent:[...usedKeyedIds].every(key=>registeredKeys.en.has(key)),
  generatedDefaultEnglish:api.translateGeneratedDefault("Classe 1", "Classe 1") === "Class 1",
  englishInterpolation:api.t("version.about", {version:"2.0", year:"2026"}) === "Version 2.0 - 2026",
  fallbackToFrenchForMissingEnglish:api.t("server.carto_help") === "Click an example to open the map and edit it.",
  unsupportedLanguageFallsBackToFrench:api.setLanguage("de", {persist:false}) === "fr",
  frenchLanguageLabelRestored:api.t("language.label") === "Langue",
  generatedDefaultRestoresFrench:api.translateGeneratedDefault("Class 1", "Classe 1") === "Classe 1",
  htmlLangSynced:document.documentElement.lang === "fr",
  missingFallsBackToKey:api.t("missing.key") === "missing.key",
  explicitFallback:api.t("missing.key", null, "Texte de secours") === "Texte de secours"
};
taskSandbox.taskLanguage = "fr";
checks.frenchFileUnits = taskSandbox.__prettySize(2048) === "2.0 Ko";
taskSandbox.taskLanguage = "en";
checks.englishFileUnits = taskSandbox.__prettySize(2048) === "2.0 KB";
const failed = Object.entries(checks).filter(([,ok])=>!ok).map(([name])=>name);
console.log(JSON.stringify({ok:failed.length===0, failed, checks}, null, 2));
if (failed.length) process.exitCode = 1;
