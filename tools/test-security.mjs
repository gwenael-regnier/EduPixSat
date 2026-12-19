// Vérifications de sécurité et de propreté avant publication.
import fs from "node:fs";
import vm from "node:vm";
import { execFileSync } from "node:child_process";

const root = new URL("../", import.meta.url);
const read = path => fs.readFileSync(new URL(path, root), "utf8");

// 1. Normalisation des couleurs importées (.pix, session diachronique).
const sandbox = { window:{} };
vm.runInContext(read("src/config.js"), vm.createContext(sandbox));
const safe = sandbox.window.edupixSafeColor;
const checks = {
  hex6: safe("#1a2b3c") === "#1a2b3c",
  hex3: safe("#abc") === "#abc",
  hex8: safe("#11223344") === "#11223344",
  empty: safe("") === "#777777",
  undefinedValue: safe(undefined, "#123456") === "#123456",
  attributeBreakout: safe('#fff"><img src=x onerror=alert(1)>') === "#777777",
  cssInjection: safe("red;background:url(javascript:alert(1))") === "#777777",
  namedColorRefused: safe("red") === "#777777"
};

// 2. Aucune clé d'API ni secret dans les sources versionnées.
const walk = (dir, prefix = "") => fs.readdirSync(new URL(dir, root), { withFileTypes: true }).flatMap(entry => {
  if ([".git", "node_modules", "dist", "dist-site"].includes(entry.name)) return [];
  const path = prefix + entry.name;
  return entry.isDirectory() ? walk(`${path}/`, `${path}/`) : [path];
});
const sourceFiles = walk("./").filter(file => /\.(js|mjs|cjs|html|css|json|md|cff)$/.test(file));
const leaks = [];
for (const file of sourceFiles) {
  const text = read(file);
  if (/[?&]key=[A-Za-z0-9_-]{8,}/.test(text) || /\bcb1_[A-Za-z0-9_]{10,}/.test(text)) leaks.push(file);
}
checks.noApiKeyInSources = leaks.length === 0;

// 3. Les couleurs importées ne sont jamais insérées sans échappement dans un attribut.
checks.noRawColorInAttribute = !/value="\$\{c\.color\}"/.test(read("src/classification/guided.js"));

// 4. La version publique ne contient ni exemples, ni clé.
execFileSync(process.execPath, ["build.mjs"], { cwd: new URL(".", root), stdio: "ignore" });
const publicBuild = read("dist/EduPixSat.html");
checks.publicBuildWithoutExamples = !/["']\.\/(cartes|images)\/[A-Za-z_0-9-]+\.(pix|tif)["']/.test(publicBuild) && !publicBuild.includes('data-action="openServerList"') && !publicBuild.includes('data-action="openCartoList"');
checks.publicBuildWithoutKey = !/cb1_[A-Za-z0-9_]{10,}|[?&]key=/.test(publicBuild);

// 5. Une construction « site » (clé, exemples) n'écrit jamais dans dist/.
const testKey = "essai" + "-cle-1234";
const publicBefore = read("dist/EduPixSat.html");
execFileSync(process.execPath, ["build.mjs", "--examples", "--carto-key=" + testKey], { cwd: new URL(".", root), stdio: "ignore" });
checks.siteBuildOutsideDist = read("dist/EduPixSat.html") === publicBefore
  && read("dist-site/EduPixSat.html").includes("?key=" + testKey)
  && fs.existsSync(new URL("dist-site/geotiff.js", root));
fs.rmSync(new URL("dist-site/", root), { recursive: true, force: true });

const failed = Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name);
console.log(JSON.stringify({ checks, leaks, failed }, null, 2));
if (failed.length) process.exitCode = 1;
