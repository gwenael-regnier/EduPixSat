(function(){
  "use strict";

  const DEFAULT_LANGUAGE = "fr";
  const STORAGE_KEY = "edupixsat.language";
  const catalogs = Object.create(null);
  const supported = new Set([DEFAULT_LANGUAGE]);
  const legacyCatalogs = Object.create(null);
  const legacyPatterns = Object.create(null);
  const legacyReverseDefault = Object.create(null);
  const legacyTextOriginals = new WeakMap();
  const legacyAttrOriginals = new WeakMap();
  let legacyObserver = null;
  let currentLanguage = DEFAULT_LANGUAGE;

  function safeStorageGet(){
    try { return localStorage.getItem(STORAGE_KEY) || ""; }
    catch (_) { return ""; }
  }

  function safeStorageSet(value){
    try { localStorage.setItem(STORAGE_KEY, value); }
    catch (_) {}
  }

  function interpolate(value, vars){
    if (!vars) return String(value == null ? "" : value);
    return String(value == null ? "" : value).replace(/\{([A-Za-z0-9_]+)\}/g, function(match, name){
      return Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : match;
    });
  }

  function register(language, entries){
    const lang = String(language || "").trim().toLowerCase();
    if (!lang || !entries || typeof entries !== "object") return;
    if (!catalogs[lang]) catalogs[lang] = Object.create(null);
    Object.assign(catalogs[lang], entries);
    supported.add(lang);
  }

  function normalizeLegacy(value){
    return String(value == null ? "" : value).replace(/\s+/g, " ").trim();
  }

  function registerLegacy(language, entries){
    const lang = String(language || "").trim().toLowerCase();
    if (!lang || !entries || typeof entries !== "object") return;
    if (!legacyCatalogs[lang]) legacyCatalogs[lang] = Object.create(null);
    Object.entries(entries).forEach(function(pair){
      const source = normalizeLegacy(pair[0]);
      const translated = String(pair[1]);
      legacyCatalogs[lang][source] = translated;
      // Some historical modules call tLegacy() before inserting their DOM.
      // If a window is created while EN is active, the observer therefore sees
      // the English text as its “original”. Keep a safe reverse lookup so that
      // EN -> FR live switching can still restore the canonical French UI.
      if (lang !== DEFAULT_LANGUAGE){
        const reverseKey = normalizeLegacy(translated);
        if (reverseKey && !Object.prototype.hasOwnProperty.call(legacyReverseDefault, reverseKey)){
          legacyReverseDefault[reverseKey] = String(pair[0]);
        }
      }
    });
    supported.add(lang);
  }

  function registerLegacyPatterns(language, patterns){
    const lang = String(language || "").trim().toLowerCase();
    if (!lang || !Array.isArray(patterns)) return;
    if (!legacyPatterns[lang]) legacyPatterns[lang] = [];
    const compiled = [];
    patterns.forEach(function(item){
      if (!Array.isArray(item) || item.length < 2) return;
      const source = item[0];
      const replacement = item[1];
      let regex = null;
      if (source instanceof RegExp) regex = source;
      else {
        try { regex = new RegExp(String(source)); } catch (_) { return; }
      }
      compiled.push([regex, replacement]);
    });
    // As with registerLegacy(), a later catalog pass is a correction layer and
    // must therefore take precedence over older compatibility patterns.
    legacyPatterns[lang] = compiled.concat(legacyPatterns[lang]);
    supported.add(lang);
  }

  function translateLegacyForLanguage(language, value){
    const source = String(value == null ? "" : value);
    const lang = String(language || "").trim().toLowerCase();
    if (!lang || lang === DEFAULT_LANGUAGE) return source;
    const normalized = normalizeLegacy(source);
    if (!normalized) return source;
    const catalog = legacyCatalogs[lang] || Object.create(null);
    if (Object.prototype.hasOwnProperty.call(catalog, normalized)) return catalog[normalized];
    const patterns = legacyPatterns[lang] || [];
    for (const pair of patterns){
      pair[0].lastIndex = 0;
      if (pair[0].test(normalized)){
        pair[0].lastIndex = 0;
        return normalized.replace(pair[0], pair[1]);
      }
    }
    return source;
  }

  function translateLegacy(value){
    return translateLegacyForLanguage(currentLanguage, value);
  }


  function restoreLegacyDefault(value){
    const source = String(value == null ? "" : value);
    const normalized = normalizeLegacy(source);
    if (!normalized) return source;
    return Object.prototype.hasOwnProperty.call(legacyReverseDefault, normalized)
      ? legacyReverseDefault[normalized]
      : source;
  }

  function translateGeneratedDefault(value, frenchSource){
    const current = String(value == null ? "" : value);
    const source = String(frenchSource == null ? "" : frenchSource);
    if (!source) return current;
    const normalizedSource = normalizeLegacy(source);
    let isKnownDefault = normalizeLegacy(restoreLegacyDefault(current)) === normalizedSource;
    if (!isKnownDefault){
      for (const lang of supported){
        if (lang === DEFAULT_LANGUAGE) continue;
        if (normalizeLegacy(translateLegacyForLanguage(lang, source)) === normalizeLegacy(current)){
          isKnownDefault = true;
          break;
        }
      }
    }
    if (!isKnownDefault) return current;
    return currentLanguage === DEFAULT_LANGUAGE ? source : translateLegacy(source);
  }

  function applyGeneratedDefaults(root){
    if (typeof document === "undefined") return;
    const base = root && root.querySelectorAll ? root : document;
    const nodes = [];
    if (base.nodeType === 1 && base.matches && base.matches("[data-i18n-default-fr]")) nodes.push(base);
    nodes.push(...base.querySelectorAll("[data-i18n-default-fr]"));
    nodes.forEach(function(el){
      if (!("value" in el)) return;
      const source = el.getAttribute("data-i18n-default-fr") || "";
      const target = translateGeneratedDefault(el.value, source);
      if (el.value !== target) el.value = target;
    });
  }

  function legacyAttributeMap(el){
    let map = legacyAttrOriginals.get(el);
    if (!map){ map = Object.create(null); legacyAttrOriginals.set(el, map); }
    return map;
  }

  function shouldSkipLegacyNode(node){
    const parent = node && node.parentElement;
    if (!parent) return false;
    return !!parent.closest("script,style,textarea,[contenteditable='true'],[data-i18n-no-legacy]");
  }

  function applyLegacyNode(node){
    if (!node || shouldSkipLegacyNode(node)) return;
    if (node.nodeType === 3){
      if (!legacyTextOriginals.has(node)) legacyTextOriginals.set(node, node.nodeValue || "");
      const original = legacyTextOriginals.get(node);
      const frenchOriginal = restoreLegacyDefault(original);
      const translated = currentLanguage === DEFAULT_LANGUAGE ? frenchOriginal : translateLegacy(frenchOriginal);
      let targetValue = frenchOriginal;
      if (translated !== original){
        const leading = (original.match(/^\s*/) || [""])[0];
        const trailing = (original.match(/\s*$/) || [""])[0];
        targetValue = leading + translated + trailing;
      }
      // Important: ne pas réécrire une valeur identique. Le MutationObserver
      // surveille aussi characterData ; une affectation sans changement réel
      // peut sinon produire une boucle de mutations et bloquer l'ouverture.
      if ((node.nodeValue || "") !== targetValue) node.nodeValue = targetValue;
      return;
    }
    if (node.nodeType !== 1) return;
    const el = node;
    if (el.matches("script,style,textarea,[contenteditable='true'],[data-i18n-no-legacy]")) return;
    ["title","aria-label","placeholder"].forEach(function(attr){
      if (!el.hasAttribute(attr) || el.hasAttribute("data-i18n-" + attr)) return;
      const map = legacyAttributeMap(el);
      if (!Object.prototype.hasOwnProperty.call(map, attr)) map[attr] = el.getAttribute(attr) || "";
      const original = map[attr];
      const frenchOriginal = restoreLegacyDefault(original);
      const targetValue = currentLanguage === DEFAULT_LANGUAGE ? frenchOriginal : translateLegacy(frenchOriginal);
      // Même garde pour les attributs observés : ne pas générer de mutation
      // lorsque la valeur affichée est déjà la bonne.
      if ((el.getAttribute(attr) || "") !== targetValue) el.setAttribute(attr, targetValue);
    });
    Array.from(el.childNodes || []).forEach(applyLegacyNode);
  }

  function applyLegacy(root){
    if (typeof document === "undefined") return;
    const base = root && root.nodeType ? root : document;
    applyLegacyNode(base.nodeType === 9 ? base.documentElement : base);
  }

  function startLegacyObserver(){
    if (typeof MutationObserver === "undefined" || legacyObserver || typeof document === "undefined") return;
    const target = document.documentElement || document.body;
    if (!target) return;
    legacyObserver = new MutationObserver(function(records){
      records.forEach(function(record){
        if (record.type === "childList") {
          Array.from(record.addedNodes || []).forEach(applyLegacyNode);
          return;
        }
        if (record.type === "characterData") {
          const node = record.target;
          if (!node || shouldSkipLegacyNode(node)) return;
          const current = node.nodeValue || "";
          const previous = legacyTextOriginals.get(node);
          // A functional module may update an existing text node after it has
          // already been translated. In that case the new French value becomes
          // the source value, then is translated immediately. Changes generated
          // by this translator itself are ignored.
          if (currentLanguage !== DEFAULT_LANGUAGE && previous != null) {
            const expected = translateLegacy(previous);
            if (current === expected) return;
          }
          legacyTextOriginals.set(node, current);
          applyLegacyNode(node);
          return;
        }
        if (record.type === "attributes") {
          const el = record.target;
          const attr = record.attributeName;
          if (!el || !attr || !["title","aria-label","placeholder"].includes(attr)) return;
          if (el.hasAttribute("data-i18n-" + attr)) return;
          const map = legacyAttributeMap(el);
          const current = el.getAttribute(attr) || "";
          const previous = map[attr];
          if (currentLanguage !== DEFAULT_LANGUAGE && previous != null && current === translateLegacy(previous)) return;
          map[attr] = current;
          applyLegacyNode(el);
        }
      });
    });
    legacyObserver.observe(target, {
      childList:true,
      subtree:true,
      characterData:true,
      attributes:true,
      attributeFilter:["title","aria-label","placeholder"]
    });
  }

  function translate(key, vars, fallback){
    const id = String(key || "");
    const active = catalogs[currentLanguage] || Object.create(null);
    const french = catalogs[DEFAULT_LANGUAGE] || Object.create(null);
    const value = Object.prototype.hasOwnProperty.call(active, id)
      ? active[id]
      : Object.prototype.hasOwnProperty.call(french, id)
        ? french[id]
        : (fallback == null ? id : fallback);
    return interpolate(value, vars);
  }

  function apply(root){
    if (typeof document === "undefined") return;
    const base = root && root.querySelectorAll ? root : document;
    const nodes = [];
    if (base.nodeType === 1 && base.matches && base.matches("[data-i18n]")) nodes.push(base);
    nodes.push(...base.querySelectorAll("[data-i18n]"));
    nodes.forEach(function(el){
      el.textContent = translate(el.getAttribute("data-i18n"), null, el.textContent);
    });

    const attributes = [
      ["data-i18n-title", "title"],
      ["data-i18n-aria-label", "aria-label"],
      ["data-i18n-placeholder", "placeholder"],
      ["data-i18n-alt", "alt"]
    ];
    attributes.forEach(function(pair){
      const marker = pair[0];
      const target = pair[1];
      const attrNodes = [];
      if (base.nodeType === 1 && base.hasAttribute && base.hasAttribute(marker)) attrNodes.push(base);
      attrNodes.push(...base.querySelectorAll("[" + marker + "]"));
      attrNodes.forEach(function(el){
        el.setAttribute(target, translate(el.getAttribute(marker), null, el.getAttribute(target) || ""));
      });
    });

    applyLegacy(base);
    applyGeneratedDefaults(base);
    if (document.documentElement) document.documentElement.lang = currentLanguage;
    startLegacyObserver();
  }

  function setLanguage(language, options){
    const opts = options || {};
    const lang = String(language || "").trim().toLowerCase();
    currentLanguage = supported.has(lang) ? lang : DEFAULT_LANGUAGE;
    if (opts.persist !== false) safeStorageSet(currentLanguage);
    apply(document);
    try {
      window.dispatchEvent(new CustomEvent("edupixsat:languagechange", { detail:{ language:currentLanguage } }));
    } catch (_) {}
    return currentLanguage;
  }

  function restoreLanguage(){
    const stored = safeStorageGet().toLowerCase();
    if (stored && supported.has(stored)) currentLanguage = stored;
    apply(document);
    return currentLanguage;
  }

  function getLanguage(){ return currentLanguage; }
  function getSupportedLanguages(){ return Array.from(supported); }

  const api = Object.freeze({
    defaultLanguage:DEFAULT_LANGUAGE,
    register,
    registerLegacy,
    registerLegacyPatterns,
    t:translate,
    legacy:translateLegacy,
    translateGeneratedDefault,
    apply,
    setLanguage,
    restoreLanguage,
    getLanguage,
    getSupportedLanguages
  });

  window.EDUPIXSAT_I18N = api;
  window.t = translate;
  window.tLegacy = translateLegacy;
  window.applyEduPixSatI18n = apply;

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", function(){ apply(document); }, { once:true });
    } else {
      apply(document);
    }
  }
})();
