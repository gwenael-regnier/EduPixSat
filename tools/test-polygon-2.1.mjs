import fs from "node:fs";

const core = fs.readFileSync(new URL("../src/carto/core.js", import.meta.url), "utf8");
const editor = fs.readFileSync(new URL("../src/carto/editor.js", import.meta.url), "utf8");
const correction = fs.readFileSync(new URL("../src/correction/manual.js", import.meta.url), "utf8");
const pix = fs.readFileSync(new URL("../src/pix.js", import.meta.url), "utf8");
const config = fs.readFileSync(new URL("../src/config.js", import.meta.url), "utf8");

const checks = {
  publicVersion:config.includes('version: "2.1"'),
  pixFormat:config.includes('pixVersion: "1.4.0"') && pix.includes('pixVersion || "1.4.0"'),
  sharedDraft:core.includes("function startCartoPolygonDraft") && editor.includes("startCartoPolygonDraft(classifyWin") && correction.includes("startCartoPolygonDraft(winObj"),
  minimumThree:core.includes("if (points.length<3) return") && core.includes("vertices.length>3"),
  tactileClosure:core.includes("tap.touch?24:12"),
  temporaryCancellation:editor.includes("cancelPendingSurfaceDraft") && core.includes('controller.cancel("session-reset")') && core.includes('event.key==="Escape"'),
  permanentVertices:editor.includes("vertices:normalizeCartoPolygonVertices(vertices)") && core.includes("getTexturePolygonVertices(sym)"),
  vertexDrag:core.includes('kind:"texture-vertex"') && core.includes('drag.kind === "texture-vertex"'),
  wholePolygonDrag:core.includes("p.vertices=getTexturePolygonVertices(p).map(vertex=>({x:vertex.x+dx,y:vertex.y+dy}))"),
  vertexDelete:core.includes("vertices.splice(ended.vertexIndex,1)") && core.includes("vertices.length>3"),
  noSurfaceResize:core.includes("if (shape==='texture') return null") && !editor.includes('data-texture-rx'),
  noSurfaceCurvatureRuntime:!core.includes('drag.kind === "texture-curve"') && !editor.includes('data-texture-curve'),
  legacyMigration:core.includes("function migrateLegacyTextureToPolygon") && core.includes("getTextureShapePolyline(sym)") && core.includes('delete sym[key]'),
  stylePreserved:editor.includes("const sym={...surfaceStyle") && core.includes("fillMode: 'hatch'") && core.includes("withStroke: !!host.querySelector('#txStroke').checked"),
  cleanupAtClosure:correction.includes("onComplete:(vertices, controller)") && correction.includes("correctCleanupPolygon(vertices)") && correction.includes("startCleanupPolygon();"),
  cleanupGlobalUndo:correction.includes("state.originalMap=new Uint16Array(classifyOut.classMap)") && correction.includes("classifyOut.classMap=new Uint16Array(state.originalMap)"),
  cleanupBoundingBox:correction.includes("cartoPolygonBounds(points, w, h)") && correction.includes("cartoPolygonTouchesPixel(px, py, points)"),
  cleanupClosesAfterValidate:correction.slice(correction.indexOf('validate.addEventListener("click"'),correction.indexOf("function performCancel")).includes('panel.style.display="none"') && correction.slice(correction.indexOf('validate.addEventListener("click"'),correction.indexOf("function performCancel")).includes("closeCorrectionFloatingWindow()"),
  cleanupHardReset:core.includes("points=[]") && core.includes('overlay.replaceChildren()') && core.includes("releasePointerCapture"),
  pointerCancel:core.includes('canvas.addEventListener("pointercancel",onPointerCancel)')
};

const failed = Object.entries(checks).filter(([, ok])=>!ok).map(([name])=>name);
console.log(JSON.stringify({checks, failed}, null, 2));
if (failed.length) process.exit(1);
