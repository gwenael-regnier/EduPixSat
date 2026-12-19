  // =======================
  //  Export PNG — image "complète" (pas seulement ce qui est visible dans la fenêtre)
  // =======================
  function sanitizeExportName(name, fallback){
    const base = String(name || fallback || "document").trim() || String(fallback || "document");
    return base.replace(/[\\/:*?"<>|]+/g, "_").replace(/\s+/g, "_").slice(0, 100);
  }

  function ensureExtension(filename, extension){
    const ext = extension.startsWith(".") ? extension : "." + extension;
    const clean = String(filename || "").trim();
    return clean.toLowerCase().endsWith(ext.toLowerCase()) ? clean : clean + ext;
  }

  async function saveBlobAs(blob, suggestedBaseName, extension, mimeType, description){
    const ext = extension.startsWith(".") ? extension : "." + extension;
    const suggestedName = ensureExtension(sanitizeExportName(suggestedBaseName, "document"), ext);
    try{
      if (typeof window.showSaveFilePicker === "function"){
        try{ toast((typeof tLegacy === "function") ? tLegacy("Pour retrouver ton document, utilise le format prenom.classe.theme") : "Pour retrouver ton document, utilise le format prenom.classe.theme"); }catch(e){}
        const handle = await window.showSaveFilePicker({
          suggestedName,
          types: [{ description: description || ("Fichier " + ext), accept: { [mimeType]: [ext] } }],
          excludeAcceptAllOption: true
        });
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
        return true;
      }
    }catch(err){
      if (err && err.name === "AbortError") return false;
      console.warn("Enregistrer sous indisponible, téléchargement classique utilisé.", err);
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = suggestedName;
    document.body.appendChild(a);
    a.click();
    setTimeout(()=>{ try{ URL.revokeObjectURL(url); }catch(e){} try{ a.remove(); }catch(e){} }, 1000);
    return true;
  }

  function canvasToPngBlob(canvas){
    return new Promise((resolve, reject)=>{
      if (!canvas) return reject(new Error("Aucune image à enregistrer."));
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Impossible de créer l'image PNG.")), "image/png");
    });
  }

  async function downloadPngFromCanvas(srcCanvas, filenameBase){
    const blob = await canvasToPngBlob(srcCanvas);
    return saveBlobAs(blob, filenameBase || "visuel", ".png", "image/png", "Image PNG EduPixSat");
  }


