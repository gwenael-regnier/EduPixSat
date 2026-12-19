// Construit EduPixSat.html à partir de src/ (aucune dépendance, aucun réseau).
//
//   Version publique (sans clé, sans exemples)  →  dist/
//   Version « site » (clé CARTO et/ou exemples)  →  dist-site/   (jamais versionné)
//
//   npm run build                       construction standard
//   npm run check                       construit puis vérifie l'empreinte attendue
//   EDUPIXSAT_CARTO_KEY=xxxx npm run build
//   node build.mjs --carto-key=xxxx     construit avec votre clé CARTO Basemaps
//   node build.mjs --examples           construit la version « site » : menus d'exemples
//                                       (images/*.tif, cartes/*.pix) en plus
//
// La clé CARTO n'est jamais versionnée : elle est injectée à la construction.
// Les fichiers de assets/ sont copiés tels quels à côté du HTML (voir assets/README.md).
// Toute construction avec clé ou exemples écrit dans dist-site/, pour qu'elle ne puisse
// jamais remplacer ni se confondre avec la version publique de dist/.
import { createHash } from "node:crypto";
import { access, cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const manifest = JSON.parse(await readFile(resolve(root, "source-order.json"), "utf8"));
const argKey = process.argv.find(a => a.startsWith("--carto-key="))?.slice("--carto-key=".length);
const withExamples = process.argv.includes("--examples") || process.env.EDUPIXSAT_EXAMPLES === "1";
const cartoKey = (argKey ?? process.env.EDUPIXSAT_CARTO_KEY ?? "").trim();
if (cartoKey && !/^[A-Za-z0-9_.-]+$/.test(cartoKey)) {
  throw new Error("La clé CARTO contient des caractères inattendus.");
}

let output = await readFile(resolve(root, manifest.template), "utf8");

for (const part of manifest.parts) {
  const occurrences = output.split(part.token).length - 1;
  if (occurrences !== 1) {
    throw new Error(`Le jeton ${part.token} doit apparaître exactement une fois (trouvé : ${occurrences}).`);
  }
  let content = await readFile(resolve(root, part.file), "utf8");
  if (part.trimFinalNewline) content = content.replace(/\r?\n$/, "");
  output = output.replace(part.token, () => content);
}

// Exemples du menu Fichier : absents de la version publique (leurs fichiers ne sont pas dans le dépôt).
const exampleLists = withExamples
  ? await readFile(resolve(root, "src/image/example-lists.js"), "utf8")
  : "const SERVER_IMAGE_OPTIONS = [];\n  const SERVER_CARTO_OPTIONS = [];\n";
output = output.replace("@@EDUPIXSAT_EXAMPLE_LISTS@@", () => exampleLists.trim());
output = withExamples
  ? output.replace(/<!--\/?examples-->/g, "")
  : output.replace(/[ \t]*<!--examples-->[\s\S]*?<!--\/examples-->\r?\n/g, "");

// Clé CARTO Basemaps (facultative) : sans clé, CARTO affiche un filigrane.
output = output.split("@@EDUPIXSAT_CARTO_QUERY@@").join(cartoKey ? `?key=${cartoKey}` : "");

const unresolved = output.match(/@@EDUPIXSAT_[A-Z_]+@@/g) || [];
if (unresolved.length) throw new Error(`Jetons non résolus : ${unresolved.join(", ")}`);

const localReferences = [...output.matchAll(/(?:src|href)=["']\.\/([^"'?#]+)/g)].map(match => match[1]);
const unexpected = [...new Set(localReferences.filter(file => !manifest.allowedRuntimeFiles.includes(file)))];
if (unexpected.length) throw new Error(`Références locales inattendues : ${unexpected.join(", ")}`);

const siteBuild = Boolean(cartoKey) || withExamples;
const outputPath = resolve(root, siteBuild ? manifest.output.replace(/^dist\//, "dist-site/") : manifest.output);
await mkdir(dirname(outputPath), { recursive: true });
await writeFile(outputPath, output, "utf8");

// Ressources d'exécution (assets/ → dossier de sortie) : geotiff.js, images, exemples.
await cp(resolve(root, "assets"), dirname(outputPath), { recursive: true, force: true, filter: source => !/README\.md$/.test(source) });
const missing = [];
for (const file of manifest.allowedRuntimeFiles) {
  try { await access(resolve(dirname(outputPath), file)); } catch { missing.push(file); }
}
if (missing.length) {
  process.stderr.write(`Attention : ressource(s) absente(s) de assets/ : ${missing.join(", ")}\n`);
}

const sha256 = createHash("sha256").update(output).digest("hex");
const result = { output: outputPath, bytes: Buffer.byteLength(output), sha256, withCartoKey: Boolean(cartoKey), withExamples, missingAssets: missing };
if (process.argv.includes("--check")) {
  if (cartoKey || withExamples) throw new Error("--check se fait sans clé CARTO et sans --examples.");
  result.expectedSha256 = manifest.expectedSha256;
  result.ok = sha256 === manifest.expectedSha256;
  if (!result.ok) process.exitCode = 1;
}
process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
