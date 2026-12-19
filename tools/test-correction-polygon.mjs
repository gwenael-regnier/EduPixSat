import fs from "node:fs";
import vm from "node:vm";

const correctionSource = fs.readFileSync(new URL("../src/correction/manual.js", import.meta.url), "utf8");
const coreSource = fs.readFileSync(new URL("../src/carto/core.js", import.meta.url), "utf8");
const editorSource = fs.readFileSync(new URL("../src/carto/editor.js", import.meta.url), "utf8");
const configSource = fs.readFileSync(new URL("../src/config.js", import.meta.url), "utf8");

const begin = coreSource.indexOf("function normalizeCartoPolygonVertices");
const end = coreSource.indexOf("function cartoPolygonEdgeDistance", begin);
if (begin < 0 || end < 0) throw new Error("Fonctions polygonales communes introuvables.");
const sandbox = {Math, Number, Array};
vm.createContext(sandbox);
vm.runInContext(coreSource.slice(begin, end) + "\nthis.api={cartoPolygonBounds,cartoPointInPolygon,cartoPolygonTouchesPixel};", sandbox);
const {cartoPolygonBounds, cartoPointInPolygon, cartoPolygonTouchesPixel} = sandbox.api;

const square = [{x:1,y:1},{x:5,y:1},{x:5,y:5},{x:1,y:5}];
const triangle = [{x:0,y:0},{x:6,y:0},{x:0,y:6}];
let squarePixelCenters = 0;
for (let y=0; y<10; y++) for (let x=0; x<10; x++) if (cartoPointInPolygon(x + 0.5, y + 0.5, square)) squarePixelCenters++;
const bounds = cartoPolygonBounds(square, 10, 10);
const validateBlock = correctionSource.slice(correctionSource.indexOf('validate.addEventListener("click"'), correctionSource.indexOf("function performCancel"));
const cancelBlock = correctionSource.slice(correctionSource.indexOf("function performCancel"), correctionSource.indexOf("state.closeUi"));
function rasterize(points, width=10, height=10){
  const pixels=new Set();
  for(let y=0;y<height;y++) for(let x=0;x<width;x++) if(cartoPolygonTouchesPixel(x,y,points)) pixels.add(y*width+x);
  return pixels;
}
const topZone=rasterize([{x:0.1,y:0.1},{x:4.4,y:0.1},{x:2.2,y:2.2}]);
const bottomZone=rasterize([{x:5.2,y:7.1},{x:9.7,y:7.1},{x:8.4,y:9.8}]);
const successiveZones=new Set([...topZone,...bottomZone]);

const checks = {
  bounds:bounds && bounds.minX === 1 && bounds.maxX === 5 && bounds.minY === 1 && bounds.maxY === 5,
  inside:cartoPointInPolygon(2.5, 2.5, square),
  outside:!cartoPointInPolygon(7.5, 2.5, square),
  boundaryIncluded:cartoPointInPolygon(1, 3, square),
  triangleInside:cartoPointInPolygon(1.5, 1.5, triangle),
  triangleOutside:!cartoPointInPolygon(4.5, 4.5, triangle),
  squarePixelCount:squarePixelCenters === 16,
  crossedPixelIncluded:cartoPolygonTouchesPixel(0, 2, square) && cartoPolygonTouchesPixel(5, 2, square),
  cornerTouchIncluded:cartoPolygonTouchesPixel(0, 0, square),
  remotePixelExcluded:!cartoPolygonTouchesPixel(7, 7, square),
  polygonAtTopEdge:topZone.size>0 && [...topZone].some(index=>Math.floor(index/10)===0),
  successiveIndependentZones:bottomZone.size>0 && successiveZones.size>Math.max(topZone.size,bottomZone.size),
  sharedEngine:correctionSource.includes("startCartoPolygonDraft(winObj") && !correctionSource.includes("function correctionPointInPolygon"),
  pixelAndBorderIntersection:correctionSource.includes("cartoPolygonTouchesPixel(px, py, points)"),
  boundingBoxTraversal:correctionSource.includes("cartoPolygonBounds(points, w, h)") && correctionSource.includes("bounds.minX-1") && correctionSource.includes("bounds.maxY+1"),
  applyOnClosure:correctionSource.includes("onComplete:(vertices, controller)") && correctionSource.includes("correctCleanupPolygon(vertices)") && correctionSource.includes("startCleanupPolygon();"),
  globalValidation:correctionSource.includes("chaque polygone fermé a déjà été appliqué") && correctionSource.includes("state.originalMap=new Uint16Array(classifyOut.classMap)") && correctionSource.includes("classifyOut.classMap=new Uint16Array(state.originalMap)"),
  validateClosesCorrection:validateBlock.includes("state.sessionActive=false") && validateBlock.includes('panel.style.display="none"') && validateBlock.includes("closeCorrectionFloatingWindow()") && !validateBlock.includes('state.mode === "nettoyage"'),
  cancelClosesCorrection:cancelBlock.includes("state.sessionActive=false") && cancelBlock.includes('panel.style.display="none"') && cancelBlock.includes("closeCorrectionFloatingWindow()"),
  fullDraftReset:coreSource.includes("pendingTap=null") && coreSource.includes("points=[]") && coreSource.includes('overlay.replaceChildren()') && coreSource.includes("releasePointerCapture"),
  touchClosureTarget:coreSource.includes("tap.touch?24:12"),
  pointerCancel:coreSource.includes('canvas.addEventListener("pointercancel",onPointerCancel)'),
  circleRemoved:!correctionSource.includes("correctBrush") && !correctionSource.includes("brushRadius") && !editorSource.includes("classificationCorrectionRadius"),
  threeModesPreserved:["pixel", "grappe", "nettoyage"].every(mode => editorSource.includes(`data-correction-mode="${mode}"`)),
  pixVersion:configSource.includes('pixVersion: "1.4.0"'),
  publicVersion:configSource.includes('version: "2.1"')
};

const failed = Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name);
console.log(JSON.stringify({checks, failed}, null, 2));
if (failed.length) process.exit(1);
