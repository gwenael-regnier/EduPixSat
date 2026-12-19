  // Render helpers
  async function makeRGBImageCanvasProgressive(R, G, B, stretchMode, task){
    setLongTaskStage(task, "Préparation de la visualisation…", "Calcul du rendu des bandes.");
    setLongTaskProgress(task, 48, "Calcul des contrastes", false);
    task.throwIfCancelled();
    const sR = computeStretch(R, stretchMode);
    task.throwIfCancelled();
    const sG = computeStretch(G, stretchMode);
    task.throwIfCancelled();
    const sB = computeStretch(B, stretchMode);
    task.throwIfCancelled();

    const c = document.createElement("canvas");
    c.width = width; c.height = height;
    const ctx = c.getContext("2d");
    const img = ctx.createImageData(width, height);
    const out = img.data;
    const total = R.length;

    // Les images ordinaires conservent le chemin rapide historique.
    // Le découpage progressif n'est activé que pour les compositions réellement lourdes.
    if (total <= 10000000){
      setLongTaskStage(task, "Création de la visualisation…", "Composition de l'image RVB.");
      for (let i=0, p=0; i<total; i++, p+=4){
        out[p] = scaleToByte(R[i], sR.mn, sR.mx);
        out[p+1] = scaleToByte(G[i], sG.mn, sG.mx);
        out[p+2] = scaleToByte(B[i], sB.mn, sB.mx);
        out[p+3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      setLongTaskProgress(task, 98, "Finalisation de l'affichage", false);
      task.throwIfCancelled();
      return c;
    }

    const chunk = Math.max(120000, Math.min(600000, Math.floor(total / 18) || 120000));
    setLongTaskStage(task, "Création de la visualisation…", "Composition progressive de l'image RVB.");
    for (let start=0; start<total; start+=chunk){
      task.throwIfCancelled();
      const end = Math.min(total, start + chunk);
      for (let i=start, p=start*4; i<end; i++, p+=4){
        out[p] = scaleToByte(R[i], sR.mn, sR.mx);
        out[p+1] = scaleToByte(G[i], sG.mn, sG.mx);
        out[p+2] = scaleToByte(B[i], sB.mn, sB.mx);
        out[p+3] = 255;
      }
      setLongTaskProgress(task, 50 + (end / total) * 46, `Pixels composés : ${Math.round((end/total)*100)} %`, false);
      await yieldAndCheck(task);
    }
    ctx.putImageData(img, 0, 0);
    setLongTaskProgress(task, 98, "Finalisation de l'affichage", false);
    task.throwIfCancelled();
    return c;
  }

  async function makeGrayImageCanvasProgressive(A, stretchMode, task){
    setLongTaskStage(task, "Préparation de la visualisation…", "Calcul du rendu de la bande unique.");
    setLongTaskProgress(task, 55, "Calcul du contraste", false);
    task.throwIfCancelled();
    const stretch = computeStretch(A, stretchMode);
    task.throwIfCancelled();

    const c = document.createElement("canvas");
    c.width = width;
    c.height = height;
    const ctx = c.getContext("2d");
    const img = ctx.createImageData(width, height);
    const out = img.data;
    const total = A.length;

    // Chemin direct pour les images usuelles : une seule lecture, un seul calcul
    // de contraste et aucune composition RVB redondante.
    if (total <= 10000000){
      setLongTaskStage(task, "Création de la visualisation…", "Composition de l'image en niveaux de gris.");
      for (let i = 0, p = 0; i < total; i++, p += 4){
        const value = scaleToByte(A[i], stretch.mn, stretch.mx);
        out[p] = value;
        out[p + 1] = value;
        out[p + 2] = value;
        out[p + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      setLongTaskProgress(task, 98, "Finalisation de l'affichage", false);
      task.throwIfCancelled();
      return c;
    }

    const chunk = Math.max(160000, Math.min(800000, Math.floor(total / 14) || 160000));
    setLongTaskStage(task, "Création de la visualisation…", "Composition progressive en niveaux de gris.");
    for (let start = 0; start < total; start += chunk){
      task.throwIfCancelled();
      const end = Math.min(total, start + chunk);
      for (let i = start, p = start * 4; i < end; i++, p += 4){
        const value = scaleToByte(A[i], stretch.mn, stretch.mx);
        out[p] = value;
        out[p + 1] = value;
        out[p + 2] = value;
        out[p + 3] = 255;
      }
      setLongTaskProgress(task, 58 + (end / total) * 39, `Pixels composés : ${Math.round((end / total) * 100)} %`, false);
      await yieldAndCheck(task);
    }
    ctx.putImageData(img, 0, 0);
    setLongTaskProgress(task, 98, "Finalisation de l'affichage", false);
    task.throwIfCancelled();
    return c;
  }

  function makeGrayImageCanvas(A, stretchMode){
    const s = computeStretch(A, stretchMode);

    const c = document.createElement("canvas");
    c.width = width; c.height = height;

    const ctx = c.getContext("2d");
    const img = ctx.createImageData(width, height);
    const out = img.data;

    for (let i = 0, p = 0; i < A.length; i++, p += 4){
      const g = scaleToByte(A[i], s.mn, s.mx);
      out[p] = g; out[p + 1] = g; out[p + 2] = g; out[p + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }

