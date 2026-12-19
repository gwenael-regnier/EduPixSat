import fs from "node:fs";
import path from "node:path";

const root = path.resolve("src");
const en = fs.readFileSync(path.join(root,"i18n","en.js"),"utf8");
const files=[];
function walk(dir){ for(const name of fs.readdirSync(dir)){ const p=path.join(dir,name); const st=fs.statSync(p); if(st.isDirectory()) walk(p); else if(/\.(js|html)$/.test(name) && !p.includes(path.join("src","i18n"))) files.push(p); } }
walk(root);
const frenchHint=/\b(ajouter|annuler|aperçu|aucun|aucune|bande|carte|chargement|choisir|classe|cliquer|croquis|corriger|données|enregistrer|fichier|image|légende|modifier|nouveau|nouvelle|ouvrir|pixel|remplacer|sélectionner|taille|valeur|visualiser|vous|votre)\b|[àâçéèêëîïôùûüœ]/i;
const candidates=[];
for(const file of files){
  const text=fs.readFileSync(file,"utf8");
  const lines=text.split(/\r?\n/);
  lines.forEach((line,i)=>{
    if(/^\s*\/\//.test(line) || /^\s*\*/.test(line)) return;
    const literals=[...line.matchAll(/(["'`])([^"'`]{3,220})\1/g)].map(m=>m[2]);
    for(const lit of literals){
      const norm=lit.replace(/\$\{[^}]+\}/g,"#").replace(/<[^>]+>/g," ").replace(/\s+/g," ").trim();
      if(!norm || !frenchHint.test(norm)) continue;
      if(en.includes(JSON.stringify(norm)) || en.includes('"'+norm.replaceAll('"','\\"')+'"')) continue;
      candidates.push(`${path.relative(process.cwd(),file)}:${i+1}: ${norm}`);
    }
  });
}
console.log(`i18n audit: ${candidates.length} likely French string(s) still require review.`);
for(const item of candidates.slice(0,120)) console.log(item);
// Informational audit: do not fail the build because comments, user-data examples and
// partially dynamic templates can produce false positives.
