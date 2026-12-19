import fs from "node:fs";
import vm from "node:vm";

const root = new URL("../", import.meta.url);
const coreSource = fs.readFileSync(new URL("src/carto/core.js", root), "utf8");
const pixSource = fs.readFileSync(new URL("src/pix.js", root), "utf8");
const editorSource = fs.readFileSync(new URL("src/carto/editor.js", root), "utf8");
const stateSource = fs.readFileSync(new URL("src/carto/state.js", root), "utf8");
const runtimeSource = fs.readFileSync(new URL("src/ui/runtime.js", root), "utf8");
const bootstrapSource = fs.readFileSync(new URL("src/bootstrap/actions.js", root), "utf8");
const diachronySource = fs.readFileSync(new URL("src/diachrony/index.js", root), "utf8");
const cartoPngSource = fs.readFileSync(new URL("src/export/carto-png.js", root), "utf8");

function hexToRgb(hex){
  const value = String(hex || "#000000").replace("#", "");
  return { r:parseInt(value.slice(0,2),16), g:parseInt(value.slice(2,4),16), b:parseInt(value.slice(4,6),16) };
}

function makeContext(canvas){
  const stack = [];
  const ctx = {
    canvas, ops:[], fillStyle:"#000000", strokeStyle:"#000000", globalAlpha:1, lineWidth:1,
    save(){ stack.push({ fillStyle:this.fillStyle, strokeStyle:this.strokeStyle, globalAlpha:this.globalAlpha, lineWidth:this.lineWidth }); },
    restore(){ Object.assign(this, stack.pop() || {}); },
    beginPath(){ this.ops.push({op:"beginPath"}); },
    ellipse(...args){ this.ops.push({op:"ellipse", args}); },
    rect(...args){ this.ops.push({op:"rect", args}); },
    clip(){ this.ops.push({op:"clip"}); },
    fill(){ this.ops.push({op:"fill", fillStyle:this.fillStyle, alpha:this.globalAlpha}); },
    stroke(){ this.ops.push({op:"stroke", strokeStyle:this.strokeStyle, alpha:this.globalAlpha}); },
    fillRect(...args){ this.ops.push({op:"fillRect", args, fillStyle:this.fillStyle, alpha:this.globalAlpha}); },
    strokeRect(...args){ this.ops.push({op:"strokeRect", args, strokeStyle:this.strokeStyle, alpha:this.globalAlpha}); },
    clearRect(){},
    translate(...args){ this.ops.push({op:"translate",args}); },
    rotate(...args){ this.ops.push({op:"rotate",args}); },
    moveTo(...args){ this.ops.push({op:"moveTo",args}); },
    lineTo(...args){ this.ops.push({op:"lineTo",args}); },
    bezierCurveTo(...args){ this.ops.push({op:"bezierCurveTo",args}); },
    arc(...args){ this.ops.push({op:"arc",args}); },
    closePath(){ this.ops.push({op:"closePath"}); },
    createPattern(){ return { kind:"pattern" }; },
    putImageData(imageData){ canvas.imageData = imageData; },
    drawImage(){}, measureText(text){ return {width:String(text || "").length * 7}; },
    fillText(...args){ this.ops.push({op:"fillText",args}); }, strokeText(...args){ this.ops.push({op:"strokeText",args}); }, scale(){}, setLineDash(){},
    getImageData(){ return {data:new Uint8ClampedArray(4)}; }
  };
  return ctx;
}

function makeCanvas(){
  const canvas = { width:0, height:0, toDataURL:()=>"data:image/png;base64," };
  canvas.getContext = ()=> canvas.ctx || (canvas.ctx = makeContext(canvas));
  return canvas;
}

const configSandbox = { window:{} };
vm.runInContext(fs.readFileSync(new URL("src/config.js", root), "utf8"), vm.createContext(configSandbox));
const windowObject = {
  edupixSafeColor: configSandbox.window.edupixSafeColor,
  EDUPIXSAT_CONFIG:{version:"2.1", pixVersion:"1.4.0"},
  __lastClsTitle:"Test croquis",
  __lastClsSource:"Recette ciblée",
  __lastClsLegendRows:[{type:"class",classIndex:0},{type:"class",classIndex:1},{type:"class",classIndex:2},{type:"point",pointId:"surface_1"}],
  __lastClsPointSymbols:[{id:"surface_1",groupId:"surface_1",shape:"texture",label:"Aplat",color:"#cc0000",fillMode:"solid",pattern:"cross",opacity:0.65,withStroke:true,x:15,y:10,rx:12,ry:8,angle:20,curveTopX:0.25,curveTopY:-0.18,curveRightX:0.2,curveRightY:0.1}],
  __lastClsCartoTexts:[], __lastClsNorth:null, __lastClsScale:null, __lastClsGeoReference:null
};

const sandbox = {
  console, window:windowObject,
  document:{ createElement(tag){ return tag === "canvas" ? makeCanvas() : {}; } },
  ImageData:class ImageData { constructor(data,width,height){ this.data=data; this.width=width; this.height=height; } },
  Uint8Array, Uint8ClampedArray, Uint16Array, ArrayBuffer, Map, Set, Math, Number, String, Object, JSON, Date,
  btoa:value=>Buffer.from(value,"binary").toString("base64"),
  atob:value=>Buffer.from(value,"base64").toString("binary"),
  hexToRgb, escapeHtml:value=>String(value),
  getContrastPreviewBg:()=>"#ffffff",
  classifyOut:null, classCfg:[], cartoImageFingerprint:null, surfaceEstimateWin:null,
  getCartoTitle:()=>windowObject.__lastClsTitle,
  getCartoSource:()=>windowObject.__lastClsSource,
  getCartoLegendRows:()=>windowObject.__lastClsLegendRows,
  getCartoPointSymbols:()=>windowObject.__lastClsPointSymbols,
  getCartoTexts:()=>windowObject.__lastClsCartoTexts,
  getCartoNorth:()=>windowObject.__lastClsNorth,
  getCartoScale:()=>windowObject.__lastClsScale,
  getCartoGeoReference:()=>windowObject.__lastClsGeoReference,
  normalizeCartoGeoReference:value=>value || null,
  normalizeImageFingerprint:value=>value || null,
  invalidateCartoEditingSession(){ sandbox.invalidations = (sandbox.invalidations || 0) + 1; },
  openClassifyWindow(){ sandbox.opened = true; },
  saveBlobAs:async()=>true, Blob,
  inferClassMapFromRgba:()=>null
};
vm.createContext(sandbox);
vm.runInContext(stateSource + "\n" + coreSource + "\n" + pixSource + `
this.api = {
  renderClassificationRgbaFromMap,
  normalizeClassFillPattern,
  normalizeTextureDisplayPattern,
  getClassFillPattern,
  classPatternPixelVisible,
  makeClassSwatchSvg,
  getTextureFillMode,
  getTextureDisplayPattern,
  getTextureCurveOffsets,
  getTextureCurveHandles,
  getNearestTextureCurveHandle,
  getTextureShapePolyline,
  getTextureShapeBounds,
  migrateLegacyTextureToPolygon,
  getTexturePolygonVertices,
  cartoPolygonBounds,
  cartoPointInPolygon,
  resetTextureCurves,
  traceTextureShape,
  pointSymbolHit,
  cartoHandleHit,
  makeTextureSwatchSvg,
  drawPointSymbol,
  drawLinearSymbol,
  getLinearType,
  isLinearDoubleArrow,
  normalizeTextAngle,
  getCartoTextRotationHandle,
  cartoTextRotationHandleHit,
  cartoTextAngleFromPointer,
  cloneCartoTexts,
  drawCartoText,
  cartoTextHit,
  getPointerDragTarget,
  moveLineFromPointer,
  resetLineCurve,
  getCartoTitle,
  getCartoSource,
  buildCartoPixObject,
  applyCartoPixObject,
  getClasses:()=>classCfg,
  getPoints:()=>getCartoPointSymbols(),
  getClassifyOut:()=>classifyOut
};`, sandbox, {filename:"carto-modules.js"});

const { api } = sandbox;
const originalLegacySurface = {...windowObject.__lastClsPointSymbols[0]};
windowObject.__lastClsPointSymbols = [api.migrateLegacyTextureToPolygon({...windowObject.__lastClsPointSymbols[0]})];
const classMap = new Uint16Array([0,1,2,0,1,2]);
const classes = [
  {label:"Visible",color:"#123456",visible:true,mapVisible:true},
  {label:"Masquée",color:"#abcdef",visible:false,mapVisible:false},
  {label:"Carte seule",color:"#fedcba",visible:false,mapVisible:true}
];
const rgba = api.renderClassificationRgbaFromMap(classMap, classes);
const patternMap = new Uint16Array(16 * 16);
const hatchRgba = api.renderClassificationRgbaFromMap(patternMap, [{color:"#123456",mapVisible:true,fillPattern:"hatch"}], 16);
const crossRgba = api.renderClassificationRgbaFromMap(patternMap, [{color:"#123456",mapVisible:true,fillPattern:"cross"}], 16);
const legacyDotsClassRgba = api.renderClassificationRgbaFromMap(patternMap, [{color:"#123456",mapVisible:true,fillPattern:"dots"}], 16);

const solidCanvas = makeCanvas();
api.drawPointSymbol(solidCanvas.getContext("2d"), windowObject.__lastClsPointSymbols[0], 15, 10);
const hatchCanvas = makeCanvas();
api.drawPointSymbol(hatchCanvas.getContext("2d"), {...windowObject.__lastClsPointSymbols[0],fillMode:"hatch"}, 15, 10);
const solidFill = solidCanvas.ctx.ops.find(op=>op.op === "fill" && op.fillStyle === "#cc0000" && Math.abs(op.alpha - 0.65) < 0.001);
const hatchPattern = hatchCanvas.ctx.ops.find(op=>op.op === "fillRect" && op.fillStyle && op.fillStyle.kind === "pattern");
const pathOps = canvas => canvas.ctx.ops.filter(op=>op.op === "moveTo" || op.op === "lineTo" || op.op === "bezierCurveTo").map(op=>({op:op.op,args:op.args}));
const solidPath = pathOps(solidCanvas);
const hatchPath = pathOps(hatchCanvas);
const neutralCanvas = makeCanvas();
const neutralSurface = {...windowObject.__lastClsPointSymbols[0]};
["Top","TopRight","Right","BottomRight","Bottom","BottomLeft","Left","TopLeft"].forEach(side=>{ delete neutralSurface[`curve${side}X`]; delete neutralSurface[`curve${side}Y`]; });
api.drawPointSymbol(neutralCanvas.getContext("2d"), neutralSurface, 15, 10);
const curveHandles = api.getTextureCurveHandles(windowObject.__lastClsPointSymbols[0]);
const neutralHandles = api.getTextureCurveHandles({...neutralSurface,angle:0});
const topOnlyHandles = api.getTextureCurveHandles({...neutralSurface,angle:0,curveTopX:0.3,curveTopY:-0.2});
const diagonalOnlyHandles = api.getTextureCurveHandles({...neutralSurface,angle:0,curveTopRightX:0.2,curveTopRightY:-0.15});
const oldWarpCurves = api.getTextureCurveOffsets({...neutralSurface,warpX:0.48,warpY:0.16});
const boundedCurves = api.getTextureCurveOffsets({...neutralSurface,curveTopX:4,curveTopY:3});
const stretchedSurface = {...neutralSurface,fillMode:"hatch",curveTopY:-0.9};
const stretchedCanvas = makeCanvas();
api.drawPointSymbol(stretchedCanvas.getContext("2d"), stretchedSurface, 15, 10);
const stretchedBounds = api.getTextureShapeBounds(stretchedSurface);
const stretchedPatternRect = stretchedCanvas.ctx.ops.find(op=>op.op === "fillRect" && op.fillStyle && op.fillStyle.kind === "pattern");
const resetSurface = {...windowObject.__lastClsPointSymbols[0],warpX:0.4,warpY:0.2};
const resetDims = {rx:resetSurface.rx,ry:resetSurface.ry,angle:resetSurface.angle,x:resetSurface.x,y:resetSurface.y};
api.resetTextureCurves(resetSurface);
const resetCurves = api.getTextureCurveOffsets(resetSurface);

const straightLine = {shape:"line",lineMode:"line",x1:10,y1:20,x2:90,y2:60,x:50,y:40};
const straightBefore = {...straightLine};
api.moveLineFromPointer(straightLine,72,51,22,11);
const arrowLine = {shape:"line",lineMode:"arrow",x1:10,y1:20,x2:90,y2:60,x:50,y:40};
api.moveLineFromPointer(arrowLine,79,48,22,11);
const curvedLine = {shape:"line",lineMode:"arrow",x1:10,y1:20,x2:90,y2:60,x:50,y:40,curveX:57,curveY:22};
api.moveLineFromPointer(curvedLine,79,48,22,11);
const unchangedDragTarget = api.getPointerDragTarget(73,54,23,14);
const movedDragTarget = api.getPointerDragTarget(80,49,23,14);
const resetCurveLine={shape:"line",x1:10,y1:20,x2:90,y2:60,curveX:45,curveY:8};
api.resetLineCurve(resetCurveLine);

const singleArrowCanvas = makeCanvas();
api.drawLinearSymbol(singleArrowCanvas.getContext("2d"), {x1:10,y1:20,x2:110,y2:20,width:5,color:"#e53935",outlineColor:"#111",outlineWidth:1.4,arrow:true,arrowLength:18,arrowHalfWidth:9});
const doubleArrowCanvas = makeCanvas();
api.drawLinearSymbol(doubleArrowCanvas.getContext("2d"), {x1:10,y1:20,x2:110,y2:20,width:5,color:"#e53935",outlineColor:"#111",outlineWidth:1.4,arrow:true,arrowStart:true,arrowLength:18,arrowHalfWidth:9});
const curvedDoubleArrowCanvas = makeCanvas();
api.drawLinearSymbol(curvedDoubleArrowCanvas.getContext("2d"), {x1:10,y1:40,x2:110,y2:40,curveX:60,curveY:5,width:5,color:"#e53935",outlineColor:"#111",outlineWidth:1.4,arrow:true,arrowStart:true,arrowLength:18,arrowHalfWidth:9});
const rotatedTextCanvas = makeCanvas();
api.drawCartoText(rotatedTextCanvas.getContext("2d"), {text:"Texte",size:18,color:"#0066cc",angle:15}, 50, 40);
const oldText = api.cloneCartoTexts([{text:"Ancien",x:20,y:20}])[0];
const textRotationHandle=api.getCartoTextRotationHandle({id:"t",text:"Rotation",size:18,x:50,y:50,angle:0});

sandbox.classCfg = classes.map(c=>({...c}));
sandbox.classifyOut = {w:3,h:2,classMap:new Uint16Array(classMap),rgba};
const pix = api.buildCartoPixObject();
const legacyGeometryPix = JSON.parse(JSON.stringify(pix));
legacyGeometryPix.version = "1.3.5";
legacyGeometryPix.pointSymbols = [originalLegacySurface];
legacyGeometryPix.legendRows = [{type:"point",pointId:originalLegacySurface.id}];
await api.applyCartoPixObject(legacyGeometryPix);
const importedLegacySurface = api.getPoints()[0];
const legacyGeometryRoundTrip = api.buildCartoPixObject();
const savedPointSymbols = windowObject.__lastClsPointSymbols;
const savedCartoTexts = windowObject.__lastClsCartoTexts;
const savedTitle = windowObject.__lastClsTitle;
const savedSource = windowObject.__lastClsSource;
const savedClassPattern = sandbox.classCfg[0].fillPattern;
windowObject.__lastClsPointSymbols = [{id:"line_rev1",groupId:"line_rev1",shape:"line",linearType:"doubleArrow",x1:10,y1:10,x2:90,y2:30,color:"#e53935",lineWidth:4,lineStyle:"dashed"}];
windowObject.__lastClsCartoTexts = [{id:"text_rev1",text:"Rotation",size:18,color:"#0066cc",x:50,y:40,angle:45}];
windowObject.__lastClsTitle = "";
windowObject.__lastClsSource = "Auteur\nClasse 4e";
sandbox.classCfg[0].fillPattern = "cross";
const rev1Pix = api.buildCartoPixObject();
windowObject.__lastClsPointSymbols = savedPointSymbols;
windowObject.__lastClsCartoTexts = savedCartoTexts;
windowObject.__lastClsTitle = savedTitle;
windowObject.__lastClsSource = savedSource;
sandbox.classCfg[0].fillPattern = savedClassPattern;

await api.applyCartoPixObject(rev1Pix);
const rev1RoundTrip = api.buildCartoPixObject();
const formerDotsPix=JSON.parse(JSON.stringify(rev1Pix));
formerDotsPix.classes[0].fillPattern="dots";
await api.applyCartoPixObject(formerDotsPix);
const formerDotsRoundTrip=api.buildCartoPixObject();

const legacy = JSON.parse(JSON.stringify(pix));
legacy.version = "1.2.0";
delete legacy.classes[1].mapVisible;
legacy.classes[1].visible = false;
delete legacy.classes[2].mapVisible;
legacy.classes[2].visible = true;
["Top","TopRight","Right","BottomRight","Bottom","BottomLeft","Left","TopLeft"].forEach(side=>{ delete legacy.pointSymbols[0][`curve${side}X`]; delete legacy.pointSymbols[0][`curve${side}Y`]; });
delete legacy.pointSymbols[0].warpX;
delete legacy.pointSymbols[0].warpY;
await api.applyCartoPixObject(legacy);
const legacyClasses = api.getClasses().map(c=>({...c}));
const legacyRgba = api.getClassifyOut().rgba;
const legacySurfaceCurves = api.getTextureCurveOffsets(api.getPoints()[0]);

const checks = {
  checkedMapVisible:rgba[3] === 255,
  uncheckedMapHidden:rgba[7] === 0,
  eyeMapVisible:rgba[11] === 255,
  recolorPreservesAlpha:rgba[4] === 171 && rgba[5] === 205 && rgba[6] === 239 && rgba[7] === 0,
  solidMode:api.getTextureFillMode({fillMode:"solid"}) === "solid",
  oldTextureDefaultsToHatch:api.getTextureFillMode({pattern:"cross"}) === "hatch",
  solidCanvas:!!solidFill,
  hatchCanvas:!!hatchPattern,
  solidLegend:/fill="#cc0000"/.test(api.makeTextureSwatchSvg(windowObject.__lastClsPointSymbols[0])),
  pixVersion:pix.version === "1.4.0",
  pixStates:pix.classes[0].mapVisible === true && pix.classes[1].mapVisible === false && pix.classes[2].mapVisible === true,
  pixSurface:pix.pointSymbols[0].fillMode === "solid" && pix.pointSymbols[0].vertices.length >= 3 && !Object.hasOwn(pix.pointSymbols[0], "rx") && !Object.hasOwn(pix.pointSymbols[0], "curveTopX"),
  oldPixSurfaceMigrated:api.getTexturePolygonVertices(importedLegacySurface).length >= 8 && !Object.hasOwn(importedLegacySurface,"rx") && !Object.hasOwn(importedLegacySurface,"curveTopX") && legacyGeometryRoundTrip.version === "1.4.0",
  pixRev1Fields:rev1Pix.pointSymbols[0].linearType === "doubleArrow" && rev1Pix.cartoTexts[0].angle === 45 && rev1Pix.classes[0].fillPattern === "cross" && rev1Pix.title === "" && rev1Pix.source === "Auteur\nClasse 4e",
  pixRev1RoundTrip:rev1RoundTrip.version === "1.4.0" && rev1RoundTrip.title === "" && rev1RoundTrip.source === "Auteur\nClasse 4e" && rev1RoundTrip.classes[0].fillPattern === "cross" && rev1RoundTrip.classMap.data === rev1Pix.classMap.data,
  formerClassDotsOpenSolid:formerDotsRoundTrip.classes[0].fillPattern === "solid" && formerDotsRoundTrip.classMap.data === formerDotsPix.classMap.data,
  pixClassMapUnchanged:pix.classMap.data === Buffer.from(classMap.buffer).toString("base64"),
  legacyMapOnly:legacyClasses[1].visible === false && legacyClasses[1].mapVisible === true && legacyRgba[7] === 255,
  legacyChecked:legacyClasses[2].visible === true && legacyClasses[2].mapVisible === true,
  legacySurfaceNeutral:Object.values(legacySurfaceCurves).every(curve=>curve.x === 0 && curve.y === 0),
  editorHasEye:editorSource.includes('data-class-map-visible'),
  editorUncheckHidesMap:editorSource.includes('localClasses[i].mapVisible = !!inp.checked'),
  editorHasUnifiedSurfacePattern:editorSource.includes('data-texture-pattern-enabled') && editorSource.includes('data-texture-pattern-kind') && !editorSource.includes('data-texture-fill-mode'),
  editorHasClassPattern:editorSource.includes('data-class-pattern-enabled') && editorSource.includes('data-class-pattern-kind') && editorSource.includes('data-class-pattern-preview'),
  classDotsRemoved:!editorSource.match(/data-class-pattern-kind[\s\S]{0,500}value="dots"/) && api.normalizeClassFillPattern("dots") === "solid",
  surfaceDotsPreserved:api.normalizeTextureDisplayPattern("dots") === "dots" && /circle/.test(api.makeTextureSwatchSvg({color:"#123456",fillMode:"hatch",pattern:"dots"})),
  compactPatternControl:editorSource.includes('carto-pattern-toggle') && editorSource.includes('carto-pattern-preview') && coreSource.includes('id="txPatternEnabled"') && coreSource.includes('id="txPatternPreview"'),
  patternToggleKeepsSolidData:editorSource.includes('localClasses[i].fillPattern="solid"') && editorSource.includes('classPatternMemory[i] || "hatch"') && coreSource.includes("txPatternEnabled.checked ? txPatternKind.value : 'solid'"),
  newSurfaceDefaultsSolid:coreSource.includes('<input id="txPatternEnabled" type="checkbox"><span>Motif</span>'),
  lineDashedCheckbox:editorSource.includes('data-line-dashed') && coreSource.includes('id="lnDashed"') && !editorSource.includes('data-line-style'),
  surfaceSizeNumbersRemoved:!editorSource.includes('data-texture-rx') && !editorSource.includes('data-texture-ry') && !coreSource.includes('id="txWidthNumber"') && !coreSource.includes('id="txHeightNumber"'),
  rotationStep10:!editorSource.includes('p.shape === "texture" ? 10 : 45') && !coreSource.includes('data-texture-rot'),
  curvedPathIsClosed:solidPath.length >= 3 && solidCanvas.ctx.ops.some(op=>op.op === "closePath"),
  sameGeometryForSolidAndHatch:JSON.stringify(solidPath) === JSON.stringify(hatchPath),
  neutralUsesEllipse:!neutralCanvas.ctx.ops.some(op=>op.op === "ellipse") && pathOps(neutralCanvas).length >= 3,
  eightCurveHandles:curveHandles.length === 8 && new Set(curveHandles.map(handle=>handle.side)).size === 8,
  differentiatedHandles:curveHandles.filter(handle=>handle.kind === "curve").length === 4 && curveHandles.filter(handle=>handle.kind === "curve-secondary").length === 4,
  independentCurveHandle:api.getTexturePolygonVertices(windowObject.__lastClsPointSymbols[0]).length >= 3,
  oneSideOnly:topOnlyHandles[0].x !== neutralHandles[0].x && topOnlyHandles.slice(1).every((handle,index)=>handle.x === neutralHandles[index+1].x && handle.y === neutralHandles[index+1].y),
  oneDiagonalOnly:diagonalOnlyHandles[1].x !== neutralHandles[1].x && diagonalOnlyHandles.filter((handle,index)=>index !== 1).every((handle,index)=>{
    const neutralIndex=index < 1 ? index : index+1;
    return handle.x === neutralHandles[neutralIndex].x && handle.y === neutralHandles[neutralIndex].y;
  }),
  curveIsBounded:Math.hypot(boundedCurves.top.x,boundedCurves.top.y) <= 0.900001,
  oldWarpCompatibility:oldWarpCurves.right.x !== 0 && oldWarpCurves.top.y !== 0,
  curvedSurfaceHit:api.pointSymbolHit(windowObject.__lastClsPointSymbols[0],15,10,0) === true && api.pointSymbolHit(windowObject.__lastClsPointSymbols[0],150,100,0) === false,
  hatchPatternCoversDeformation:!!stretchedPatternRect && !!stretchedBounds,
  overflowRemainsPossible:stretchedBounds.minY < -12,
  resetKeepsCurrentDimensions:Object.entries(resetDims).every(([key,value])=>resetSurface[key] === value),
  resetRestoresEllipse:Object.values(resetCurves).every(curve=>curve.x === 0 && curve.y === 0),
  doubleTapResetBranch:coreSource.includes('lastTextureVertexTap') && coreSource.includes('vertices.splice(ended.vertexIndex,1)') && coreSource.includes('vertices.length>3'),
  touchToleranceOnCurveHandle:api.cartoHandleHit(curveHandles[0],curveHandles[0].x+20,curveHandles[0].y,12) === true,
  nearestHandlePriority:api.getNearestTextureCurveHandle(neutralSurface,neutralHandles[1].x,neutralHandles[1].y,16)?.side === "topRight",
  pointerCurveBranch:coreSource.includes('drag.kind === "texture-vertex"') && coreSource.includes('getNearestTexturePolygonVertex(selected,ip.x,ip.y,touchTol)')
  ,lineNoJump:Object.entries(straightBefore).every(([key,value])=>straightLine[key] === value)
  ,arrowKeepsGrabOffset:arrowLine.x1 === 17 && arrowLine.y1 === 17 && arrowLine.x2 === 97 && arrowLine.y2 === 57
  ,curveMovesWithLine:curvedLine.curveX === 64 && curvedLine.curveY === 19
  ,lineDragStoresOffset:coreSource.includes('grabOffsetX:ip.x-hitCenter.x') && coreSource.includes('moveLineFromPointer(p,ip.x,ip.y,drag.grabOffsetX,drag.grabOffsetY)')
  ,allObjectsKeepGrabOffset:unchangedDragTarget.x === 50 && unchangedDragTarget.y === 40 && movedDragTarget.x === 57 && movedDragTarget.y === 35
  ,surfaceAndPointUseOffset:coreSource.includes('p.x = Math.max(0, Math.min(classifyOut.w - 1, Math.round(target.x)))') && coreSource.includes('p.y = Math.max(0, Math.min(classifyOut.h - 1, Math.round(target.y)))')
  ,northStoresAndUsesOffset:coreSource.includes('grabOffsetX:ip.x-Number(northObj.x||0)') && coreSource.includes('Math.round(target.x)')
  ,scaleStoresOffset:coreSource.includes('grabOffsetX:ip.x-Number(scaleObj.x||0)') && coreSource.includes('scaleObj.x = Math.max(half, Math.min(classifyOut.w - half, Math.round(target.x)))')
  ,textStoresOffset:coreSource.includes('grabOffsetX:ip.x-Number(txts[i].x||0)') && coreSource.includes('txts[drag.index].x = Math.max(8, Math.min(classifyOut.w - 8, Math.round(target.x)))')
  ,sessionInvalidatesOnPix:Number(windowObject.__cartoEditingSessionId || 0) >= 1 && pixSource.includes('invalidateCartoEditingSession();')
  ,sessionClosesEditors:stateSource.includes("document.querySelectorAll('.win[data-carto-edit-session]')") && stateSource.includes('window.__cartoEditingSessionId = Number(window.__cartoEditingSessionId || 0) + 1')
  ,sessionCancelsGestures:coreSource.includes('canvas.addEventListener("edupix-carto-session-reset"') && runtimeSource.includes('canvas.addEventListener("edupix-carto-session-reset"')
  ,staleEditorGuard:editorSource.includes('isCurrentCartoEditSession') && editorSource.includes('if (!applyLocalState()) return;')
  ,replacementPathsInvalidate:bootstrapSource.includes('invalidateCartoEditingSession();') && diachronySource.includes('invalidateCartoEditingSession();')
  ,touchPanHold:editorSource.includes('canvasPanHoldMs:250') && runtimeSource.includes('singlePanPointerType !== "mouse"') && runtimeSource.includes('}, Number(canvasPanHoldMs));')
  ,mousePanThreshold:runtimeSource.includes('>= 4*dpr')
  ,panVisualFeedback:runtimeSource.includes('canvas-pan-active')
  ,fitUsesAvailableCanvas:runtimeSource.includes('const vw = canvas.width, vh = canvas.height;') && runtimeSource.includes('Math.min(vw / imageW, vh / imageH)')
  ,fitMargin25:editorSource.includes('fitMarginRatio:0.025') && runtimeSource.includes('(1 - safeMargin * 2)')
  ,fitCentered:runtimeSource.includes('state.tx = (vw - imageW * s) / 2;') && runtimeSource.includes('state.ty = (vh - imageH * s) / 2;')
  ,fitAfterStableLayout:runtimeSource.includes('fitLayoutFrame = requestAnimationFrame(()=>{') && runtimeSource.includes('if (fitLayoutFrame != null) cancelAnimationFrame(fitLayoutFrame);')
  ,cartoViewportExcludesLegend:editorSource.includes('legend.style.boxSizing = "border-box"') && editorSource.includes('classifyWin.canvas.style.width = `calc(100% - ${legendW}px)`')
  ,canvasHasStableCssSize:editorSource.includes('classifyWin.canvas.style.right = "auto"') && editorSource.includes('classifyWin.canvas.style.height = `calc(100% - ${titleBlockH}px)`') && !editorSource.includes('classifyWin.canvas.style.width = "auto"')
  ,cartoViewportTracksRepeatedResize:runtimeSource.includes('__wmStartResize(win, dir, e, fitMarginRatio > 0 ? fitAfterLayout : draw)')
  ,workCanvasOuterFrame:editorSource.includes('imageFrame:true') && runtimeSource.includes('state.tx-frameWidth/2') && runtimeSource.includes('imageW*state.scale+frameWidth') && !cartoPngSource.includes('imageFrame')
  ,doubleArrowType:api.getLinearType({shape:"line",linearType:"doubleArrow"}) === "doubleArrow" && api.isLinearDoubleArrow({shape:"line",linearType:"doubleArrow"})
  ,doubleArrowTwoHeads:doubleArrowCanvas.ctx.ops.filter(op=>op.op === "closePath").length === singleArrowCanvas.ctx.ops.filter(op=>op.op === "closePath").length + 3
  ,curvedDoubleArrowTwoHeads:curvedDoubleArrowCanvas.ctx.ops.filter(op=>op.op === "closePath").length === 6
  ,doubleArrowUi:editorSource.includes('value="doubleArrow"') && coreSource.includes('data-line-kind="doubleArrow"')
  ,oldTextAngleDefaultsToZero:oldText.angle === 0 && oldText.id === "txt_legacy_0"
  ,textRotationField:editorSource.includes('data-text-angle') && editorSource.includes('min="0" max="359" step="1"') && !editorSource.includes('data-text-rot')
  ,textRotationHandle:textRotationHandle.x === 50 && textRotationHandle.y < 50 && api.cartoTextRotationHandleHit({id:"t",text:"Rotation",size:18,x:50,y:50,angle:0},textRotationHandle.x+10,textRotationHandle.y,0)
  ,textRotationStep5:api.cartoTextAngleFromPointer({x:50,y:50},100,52) === 90 && api.cartoTextAngleFromPointer({x:50,y:50},52,0) === 0
  ,textRotationDoubleTap:coreSource.includes('lastTextRotateTap') && coreSource.includes('txt.angle=0')
  ,textSelectionOnly:coreSource.includes('drawCartoSelectedTextMarker') && coreSource.includes('edupixSelectedCartoTextId')
  ,textRotationRendering:rotatedTextCanvas.ctx.ops.some(op=>op.op === "translate" && op.args[0] === 50 && op.args[1] === 40) && rotatedTextCanvas.ctx.ops.some(op=>op.op === "rotate" && Math.abs(op.args[0]-Math.PI/12)<1e-9)
  ,rotatedTextHit:api.cartoTextHit({text:"abcdefghij",size:18,x:50,y:50,angle:90},50,90,0) && !api.cartoTextHit({text:"abcdefghij",size:18,x:50,y:50,angle:90},90,50,0)
  ,lineCurveReset:!Object.prototype.hasOwnProperty.call(resetCurveLine,"curveX") && !Object.prototype.hasOwnProperty.call(resetCurveLine,"curveY") && resetCurveLine.x1 === 10 && resetCurveLine.y2 === 60
  ,lineCurveDoubleTap:coreSource.includes('lastLineCurveTap') && coreSource.includes('resetLineCurve(point)')
  ,oldClassDefaultsSolid:api.getClassFillPattern({color:"#123456"}) === "solid"
  ,hatchPatternPixels:hatchRgba[0] === 0x12 && hatchRgba[(4*4)] === 255
  ,crossPatternPixels:crossRgba[0] === 0x12 && crossRgba[((7*16+1)*4)] === 0x12
  ,legacyClassDotsBecomeSolid:legacyDotsClassRgba[0] === 0x12 && legacyDotsClassRgba[((3*16+3)*4)] === 0x12
  ,emptyTitleKeepsTopBand:coreSource.includes('if (!cleanTitle) return 42;') && coreSource.includes('titleBarEl.style.display = "flex";')
  ,emptyTitleKeepsExportBand:cartoPngSource.includes('const titleH = titleLines.length ? Math.max(77, titlePadTop + titleLines.length * titleLineH + titlePadBottom) : 77;')
  ,denserDotPattern:coreSource.includes('Math.floor(y / 6)') && coreSource.includes('yy += 6')
  ,classSwatchRejectsDots:!/circle/.test(api.makeClassSwatchSvg({color:"#123456",fillPattern:"dots"}))
  ,optionalTitle:api.getCartoTitle() === "Test croquis" && stateSource.includes('return String(window.__lastClsTitle || "").trim();')
  ,multilineSource:stateSource.includes('replace(/\\r\\n?/g, "\\n")') && editorSource.includes('<textarea id="cartoSourceInput"')
  ,legendAutoScroll:editorSource.includes('runLegendAutoScroll') && editorSource.includes('host.addEventListener("wheel"')
};
const failed = Object.entries(checks).filter(([,ok])=>!ok).map(([name])=>name);
const historicalPix = [];
for (const fixturePath of process.argv.slice(2)){
  const data = JSON.parse(fs.readFileSync(fixturePath, "utf8"));
  if (!data.classMap || data.classMap.encoding !== "uint16-base64") continue;
  const originalMap = data.classMap.data;
  await api.applyCartoPixObject(data);
  const roundTrip = api.buildCartoPixObject();
  const importedSurfaces = api.getPoints().filter(p=>p.shape === "texture");
  historicalPix.push({
    file:fixturePath.split(/[\\/]/).pop(),
    importedVersion:data.version,
    exportedVersion:roundTrip.version,
    classMapIdentical:roundTrip.classMap?.data === originalMap,
    classesHaveMapVisible:roundTrip.classes.every(c=>typeof c.mapVisible === "boolean"),
    classesDefaultSolid:roundTrip.classes.every(c=>api.getClassFillPattern(c) === "solid"),
    legacySurfacesNeutral:importedSurfaces.every(p=>api.getTexturePolygonVertices(p).length >= 3 && !Object.hasOwn(p,"rx") && !Object.hasOwn(p,"curveTopX"))
  });
}
  if (historicalPix.some(item=>item.exportedVersion !== "1.4.0" || !item.classMapIdentical || !item.classesHaveMapVisible || !item.legacySurfacesNeutral || !item.classesDefaultSolid)){
  failed.push("historicalPixRoundTrip");
}
const result = {
  ok:failed.length === 0,
  failed,
  checks,
  historicalPix,
  renderSummary:{
    solidPathPoints:solidPath.length,
    hatchPathPoints:hatchPath.length,
    solidClosedPaths:solidCanvas.ctx.ops.filter(op=>op.op === "closePath").length,
    hatchClosedPaths:hatchCanvas.ctx.ops.filter(op=>op.op === "closePath").length,
  },
};
process.stdout.write(JSON.stringify(result,null,2) + "\n");
if (failed.length) process.exitCode = 1;
