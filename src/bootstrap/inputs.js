  function clickId(id){
    const el = document.getElementById(id);
    if (el) el.click();
  }

  const pixFileInput = document.getElementById("pixFile");
  if (pixFileInput){
    pixFileInput.addEventListener("change", async ()=>{
      const file = pixFileInput.files && pixFileInput.files[0];
      if (!file) return;
      try{
        await importCartoPixFile(file);
      }catch(err){
        console.error(err);
        showPixCompatHint();
      }finally{
        try{ pixFileInput.value = ""; }catch(e){}
      }
    });
  }

