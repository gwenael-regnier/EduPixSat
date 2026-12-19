  function wrapCanvasText(ctx, text, maxWidth){
    const raw = String(text == null ? "" : text).replace(/\s+/g, " ").trim();
    if (!raw) return [""];
    const words = raw.split(" ");
    const lines = [];
    let line = "";

    function splitLongWord(word){
      const parts = [];
      let part = "";
      for (const ch of String(word)){
        const test = part + ch;
        if (part && ctx.measureText(test).width > maxWidth){
          parts.push(part);
          part = ch;
        } else {
          part = test;
        }
      }
      if (part) parts.push(part);
      return parts.length ? parts : [word];
    }

    words.forEach(word => {
      const candidates = ctx.measureText(word).width > maxWidth ? splitLongWord(word) : [word];
      candidates.forEach(piece => {
        const test = line ? (line + " " + piece) : piece;
        if (line && ctx.measureText(test).width > maxWidth){
          lines.push(line);
          line = piece;
        } else {
          line = test;
        }
      });
    });
    if (line) lines.push(line);
    return lines.length ? lines : [raw];
  }

  function wrapCanvasMultilineText(ctx, text, maxWidth){
    const raw=String(text == null ? "" : text).replace(/\r\n?/g,"\n");
    if (!raw) return [];
    const lines=[];
    raw.split("\n").forEach(manualLine=>{
      if (manualLine === "") lines.push("");
      else lines.push(...wrapCanvasText(ctx,manualLine,maxWidth));
    });
    return lines;
  }

  function drawWrappedCanvasText(ctx, lines, x, yTop, lineHeight){
    ctx.save();
    ctx.textBaseline = "top";
    lines.forEach((line, i) => ctx.fillText(line, x, yTop + i * lineHeight));
    ctx.restore();
  }

  function drawCenteredWrappedCanvasText(ctx, lines, x, centerY, lineHeight){
    ctx.save();
    ctx.textBaseline = "middle";
    const firstCenterY = centerY - ((lines.length - 1) * lineHeight) / 2;
    lines.forEach((line, i) => ctx.fillText(line, x, firstCenterY + i * lineHeight));
    ctx.restore();
  }

  function buildClassifyExportCanvas(){
    if (!classifyOut) throw new Error("Aucune classification à exporter.");
    // Export papier : la carte occupe 70 % de la largeur utile et la légende
    // 30 %. La carte conserve sa définition native ; élargir la page plutôt
    // que redimensionner le raster évite tout effet de flou.
    const legendW = Math.max(300, Math.round(classifyOut.w * 3 / 7));
    const classCfgSafe = Array.isArray(classCfg) ? classCfg : [];
    const clsTitle = getCartoTitle();
    const sourceText = getCartoSource();
    const pointSymbols = getCartoPointSymbols();
    const pointMap = new Map();
    pointSymbols.forEach(p => { const gid = getPointGroupId(p); if (gid && !pointMap.has(gid)) pointMap.set(gid, p); });
    const legendRows = getCartoLegendRows().filter(row => {
      if (row && row.type === "point") return pointMap.has(String(row.pointId));
      if (!row || row.type !== "class") return true;
      const classIndex = Number.isInteger(row.classIndex) ? row.classIndex : -1;
      return !classCfgSafe[classIndex] || classCfgSafe[classIndex].visible !== false;
    });
    const cartoTexts = getCartoTexts();
    const northObj = getCartoNorth();

    const pad = 12;
    // Petite marge de sécurité à droite du cadre cartographique. 8 px logiques
    // correspondent à environ 2 mm à 96 px/pouce ; l'exportScale haute
    // définition l'agrandit ensuite sans modifier sa proportion visuelle.
    const rightPageMargin = 8;
    const exportW = legendW + classifyOut.w + rightPageMargin;
    const measureC = document.createElement("canvas");
    const measureCtx = measureC.getContext("2d");
    // Titre : passage à la ligne au lieu d'être tronqué, bande de titre qui
    // grandit en conséquence (jamais moins que le minimum habituel).
    const titleFont = "bold 20px system-ui";
    const titleLineH = 25;
    const titlePadTop = 16;
    const titlePadBottom = 36;
    measureCtx.font = titleFont;
    const titleLines = clsTitle ? wrapCanvasText(measureCtx, clsTitle, Math.max(80, exportW - 20)) : [];
    // Le titre reste facultatif, mais sa bande conserve la hauteur habituelle
    // afin que la carte ne soit jamais collée au bord supérieur de la feuille.
    const titleH = titleLines.length ? Math.max(77, titlePadTop + titleLines.length * titleLineH + titlePadBottom) : 77;
    const rectW = 28;
    const rectH = 14;
    const textOffset = 12;
    const lineH = 18;
    // Espacement uniforme entre toutes les informations, quel que soit leur
    // type et qu'elles aient ou non un libellé.
    const itemGap = 20;
    // Sans le titre « Légende », une marge simple suffit au-dessus de la
    // première ligne. Les espacements entre les lignes restent inchangés.
    const legendTopPadding = 12;
    const textX = pad + rectW + textOffset;
    const textMaxW = Math.max(60, legendW - textX - pad);

    // Pré-calcul de la légende pour que l'export PNG reprenne les retours à la ligne
    // déjà visibles dans le module carto, sans modifier le rendu écran ni le .pix.
    const rowLayouts = legendRows.map((row, idx, arr) => {
      const gap = idx === arr.length - 1 ? 0 : itemGap;
      if (row && row.type === "subtitle"){
        measureCtx.font = "bold 14px system-ui";
        const lines = wrapCanvasText(measureCtx, String(row.text ?? ""), legendW - pad*2);
        return { row, lines, font:"bold 14px system-ui", x:pad, gap, h:Math.max(18, lines.length * lineH) + gap };
      }
      if (row && row.type === "point"){
        const p = pointMap.get(String(row.pointId));
        measureCtx.font = "14px system-ui";
        const label = p ? String(p.label ?? "").trim() : "";
        const lines = wrapCanvasText(measureCtx, label, textMaxW);
        return { row, p, lines, font:"14px system-ui", x:textX, gap, h:Math.max(rectH, lines.length * lineH) + gap };
      }
      const classIndex = row && Number.isInteger(row.classIndex) ? row.classIndex : idx;
      const c = classCfgSafe[classIndex] || { color:"#777777", label:("Classe " + (classIndex+1)), fillPattern:"solid" };
      measureCtx.font = "14px system-ui";
      const label = String(c.label ?? "").trim();
      const lines = wrapCanvasText(measureCtx, label, textMaxW);
      return { row, classIndex, c, lines, font:"14px system-ui", x:textX, gap, h:Math.max(rectH, lines.length * lineH) + gap };
    });

    const legendRowsH = rowLayouts.reduce((sum, r) => sum + r.h, 0);
    const legendH = legendTopPadding + legendRowsH + 30;
    measureCtx.font = "italic 12px system-ui";
    // Le champ est libre : l'export reprend exactement le texte saisi, sans
    // lui ajouter automatiquement « Source » ou « Crédit ».
    const sourceLines = sourceText ? wrapCanvasMultilineText(measureCtx, sourceText, Math.max(80, classifyOut.w - pad*2)) : [];
    const sourceLineH = 15;
    // Une zone basse reste disponible pour une source, une consigne ou une
    // réponse manuscrite, même lorsque le champ source est laissé vide.
    const bottomWorkspaceH = Math.max(96, sourceLines.length ? pad + sourceLines.length * sourceLineH + pad : 0);
    const exportH = titleH + Math.max(classifyOut.h + bottomWorkspaceH, legendH);

    // Export haute définition : textes et figurés sont redessinés à 3× quand
    // la mémoire le permet. Le fond classé reste volontairement en pixels nets.
    const targetScale = 3;
    const maxExportPixels = 24000000;
    const exportScale = Math.max(1, Math.min(targetScale, Math.sqrt(maxExportPixels / Math.max(1, exportW * exportH))));

    const outC = document.createElement("canvas");
    outC.width = Math.max(1, Math.round(exportW * exportScale));
    outC.height = Math.max(1, Math.round(exportH * exportScale));
    const outCtx = outC.getContext("2d");
    outCtx.scale(exportScale, exportScale);

    outCtx.fillStyle = "#ffffff";
    outCtx.fillRect(0,0,exportW,exportH);
    outCtx.fillStyle = "#111";
    outCtx.font = titleFont;
    // outCtx est déjà mis à l'échelle : le centrage doit donc utiliser la
    // largeur logique de l'export, et non la largeur physique du canevas 3×.
    // Chaque ligne est centrée individuellement ; les marges haute et basse
    // volontairement asymétriques réservent davantage d'espace sous le titre.
    outCtx.textBaseline = "middle";
    const titleBlockTop = titlePadTop + titleLineH / 2;
    titleLines.forEach((line, i) => {
      const tw = outCtx.measureText(line).width;
      outCtx.fillText(line, Math.max(10, (exportW - tw) / 2), titleBlockTop + i * titleLineH);
    });
    outCtx.fillStyle = "#111";
    outCtx.font = "bold 16px system-ui";
    // Pas de titre « Légende / Legend » dans l’export : la colonne de figurés
    // est explicite par elle-même.
    outCtx.textBaseline = "top";

    let yTop = titleH + legendTopPadding;
    rowLayouts.forEach(layout => {
      const rowCenterY = yTop + (layout.h - layout.gap) / 2;
      outCtx.fillStyle = "#111";
      outCtx.font = layout.font;

      if (layout.row && layout.row.type === "subtitle"){
        drawCenteredWrappedCanvasText(outCtx, layout.lines, pad, rowCenterY, lineH);
      } else if (layout.row && layout.row.type === "point") {
        const p = layout.p;
        if (p){
          const legendPoint = { ...p, angle: String((p && p.shape) || "") === "arrow" ? 0 : Number(p.angle || 0) };
          drawLegendPointSymbol(outCtx, legendPoint, pad, rowCenterY - rectH/2, rectW, rectH);
          outCtx.fillStyle = "#111";
          outCtx.font = layout.font;
          drawCenteredWrappedCanvasText(outCtx, layout.lines, textX, rowCenterY, lineH);
        }
      } else {
        const c = layout.c;
        drawClassLegendSwatch(outCtx,c,pad,rowCenterY-rectH/2,rectW,rectH);
        outCtx.fillStyle = "#111";
        outCtx.font = layout.font;
        drawCenteredWrappedCanvasText(outCtx, layout.lines, textX, rowCenterY, lineH);
      }
      yTop += layout.h;
    });

    outCtx.textBaseline = "alphabetic";
    const imgCanvas = buildClassifyRenderCanvas(pointSymbols, northObj, cartoTexts, classCfgSafe, exportScale);
    outCtx.imageSmoothingEnabled = false;
    outCtx.drawImage(imgCanvas, legendW, titleH, classifyOut.w, classifyOut.h);
    outCtx.strokeStyle = "#111";
    outCtx.lineWidth = 1;
    outCtx.strokeRect(legendW + 0.5, titleH + 0.5, classifyOut.w - 1, classifyOut.h - 1);
    if (sourceLines.length){
      // La source commence sous la carte ; le reste de la zone basse demeure
      // libre pour une consigne ou une annotation manuscrite.
      const sourceY = titleH + classifyOut.h;
      outCtx.fillStyle = "#374151";
      outCtx.font = "italic 12px system-ui";
      drawWrappedCanvasText(outCtx, sourceLines, legendW, sourceY + pad, sourceLineH);
    }
    return { canvas:outC, title:clsTitle.trim() || "croquis" };
  }

  async function exportClassifyImagePng(){
    const rendered = buildClassifyExportCanvas();
    const name = rendered.title;
    const safe = sanitizeExportName(name, "croquis");
    const blob = await canvasToPngBlob(rendered.canvas);
    await saveBlobAs(blob, safe, ".png", "image/png", "Croquis exporté en PNG");
  }
