  function buildBaseClassifyCanvas(classes){
    if (!classifyOut) throw new Error("Aucun croquis à exporter.");
    const c = document.createElement("canvas");
    c.width = classifyOut.w;
    c.height = classifyOut.h;
    const ctx = c.getContext("2d");
    const rgba = getClassificationRgba(classes);
    const imgData = new ImageData(rgba, classifyOut.w, classifyOut.h);
    ctx.putImageData(imgData, 0, 0);
    return c;
  }

  function buildCartoPixObject(){
    if (!classifyOut) throw new Error("Aucun croquis à exporter.");
    const exportClasses = (Array.isArray(classCfg) ? classCfg : []).map(c => ({
      label: String(c.label || ""),
      color: String(c.color || "#777777"),
      visible: c.visible !== false,
      mapVisible: c.mapVisible !== false,
      fillPattern: getClassFillPattern(c)
    }));
    const baseCanvas = buildBaseClassifyCanvas(exportClasses);
    const out = {
      format: "EduPixSatCarto",
      extension: ".pix",
      version: window.EDUPIXSAT_CONFIG?.pixVersion || "1.4.0",
      exportedAt: new Date().toISOString(),
      title: getCartoTitle(),
      source: getCartoSource(),
      classes: exportClasses,
      legendRows: getCartoLegendRows().map(r => ({ ...r })),
      pointSymbols: getCartoPointSymbols().map(p => ({ ...p })),
      cartoTexts: getCartoTexts().map(t => ({ ...t })),
      north: getCartoNorth(),
      scale: getCartoScale(),
      geoReference: getCartoGeoReference(),
      image: {
        width: classifyOut.w,
        height: classifyOut.h,
        pngDataUrl: baseCanvas.toDataURL("image/png")
      }
    };
    if (cartoImageFingerprint) out.imageFingerprint = cartoImageFingerprint;
    if (classifyOut.classMap instanceof Uint16Array && classifyOut.classMap.length === classifyOut.w * classifyOut.h){
      out.classMap = {
        width: classifyOut.w,
        height: classifyOut.h,
        encoding: "uint16-base64",
        data: uint16ArrayToBase64(classifyOut.classMap)
      };
    }
    return out;
  }

  async function exportCartoPix(){
    const data = buildCartoPixObject();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const titleSafe = sanitizeExportName(data.title || "croquis", "croquis");
    return saveBlobAs(blob, titleSafe, ".pix", "application/json", "Croquis EduPixSat (.pix)");
  }

  function dataURLToImageData(dataUrl){
    return new Promise((resolve, reject)=>{
      const img = new Image();
      img.onload = ()=>{
        try{
          const c = document.createElement("canvas");
          c.width = img.naturalWidth || img.width;
          c.height = img.naturalHeight || img.height;
          const ctx = c.getContext("2d");
          ctx.drawImage(img, 0, 0);
          const imgData = ctx.getImageData(0, 0, c.width, c.height);
          resolve({ width: c.width, height: c.height, rgba: new Uint8ClampedArray(imgData.data) });
        }catch(err){ reject(err); }
      };
      img.onerror = ()=> reject(new Error("Impossible de lire l'image contenue dans le fichier .pix."));
      img.src = dataUrl;
    });
  }

  async function applyCartoPixObject(data){
    if (!data || data.format !== "EduPixSatCarto") throw new Error("Fichier .pix non reconnu.");
    if (!data.image || !data.image.pngDataUrl) throw new Error("Le fichier .pix ne contient pas d'image de carte.");
    if (surfaceEstimateWin && surfaceEstimateWin.el){ try{ surfaceEstimateWin.el.remove(); }catch(e){} }
    surfaceEstimateWin = null;
    const importedClasses = Array.isArray(data.classes) && data.classes.length ? data.classes.map(c => ({
      label: String(c.label || ""),
      color: window.edupixSafeColor(c.color, "#777777"),
      visible: c.visible !== false,
      // Les .pix antérieurs à 1.3.0 n'avaient qu'un état de légende : une
      // classe décochée restait donc visible sur la carte.
      mapVisible: Object.prototype.hasOwnProperty.call(c || {}, "mapVisible") ? c.mapVisible !== false : true,
      fillPattern: normalizeClassFillPattern(c && c.fillPattern)
    })) : [];
    const importedLegendRows = Array.isArray(data.legendRows) ? data.legendRows.map(r => ({ ...r })) : [];
    // Dans les anciens .pix, supprimer une classe de la légende ne supprimait
    // pas toujours sa définition ni ses pixels. On la restitue dans l'éditeur,
    // décochée mais avec l'œil actif : elle reste colorée sur le croquis sans
    // réapparaître dans la légende.
    const classesReferencedInLegend = new Set(
      importedLegendRows
        .filter(r => r && r.type === "class" && Number.isInteger(r.classIndex))
        .map(r => r.classIndex)
    );
    importedClasses.forEach((c, classIndex) => {
      if (classesReferencedInLegend.has(classIndex)) return;
      c.visible = false;
      c.mapVisible = true;
      importedLegendRows.push({ type:"class", classIndex });
    });
    let importedClassMap = null;
    if (data.classMap && data.classMap.encoding === "uint16-base64" && data.classMap.data) {
      const cmW = Number(data.classMap.width || data.image.width || 0);
      const cmH = Number(data.classMap.height || data.image.height || 0);
      const expected = cmW * cmH;
      if (expected > 0) importedClassMap = base64ToUint16Array(data.classMap.data, expected);
    }
    if (importedClassMap) {
      const w = Number(data.classMap.width || data.image.width || 0);
      const h = Number(data.classMap.height || data.image.height || 0);
      classifyOut = { w, h, classMap: importedClassMap, rgba: null };
      classifyOut.rgba = renderClassificationRgbaFromMap(importedClassMap, importedClasses, w);
    } else {
      const imgObj = await dataURLToImageData(data.image.pngDataUrl);
      const inferredMap = inferClassMapFromRgba(imgObj.rgba, importedClasses);
      classifyOut = { w: imgObj.width, h: imgObj.height, rgba: imgObj.rgba };
      if (inferredMap){
        classifyOut.classMap = inferredMap;
        classifyOut.rgba = renderClassificationRgbaFromMap(inferredMap, importedClasses, imgObj.width);
      }
    }
    classCfg = importedClasses;
    window.__lastClsTitle = Object.prototype.hasOwnProperty.call(data,"title") ? String(data.title == null ? "" : data.title).trim() : "Classification";
    window.__lastClsSource = normalizeCartoSource(data.source);
    window.__lastClsLegendRows = importedLegendRows;
    window.__lastClsPointSymbols = clonePointSymbols(data.pointSymbols);
    window.__lastClsCartoTexts = cloneCartoTexts(data.cartoTexts);
    window.__lastClsNorth = data.north && typeof data.north === "object" ? { ...data.north } : null;
    window.__lastClsGeoReference = normalizeCartoGeoReference(data.geoReference);
    cartoImageFingerprint = normalizeImageFingerprint(data.imageFingerprint);
    window.__lastClsScale = window.__lastClsGeoReference && data.scale && typeof data.scale === "object" ? { ...data.scale } : null;
    invalidateCartoEditingSession();
    openClassifyWindow();
  }

  async function importCartoPixFile(file){
    if (!file) return;
    const text = await file.text();
    let data;
    try{ data = JSON.parse(text); }catch(err){ throw new Error("Le fichier .pix est invalide."); }
    await applyCartoPixObject(data);
  }
