(() => {
"use strict";
const data=window.NC_DATA, {width:W,height:H,districts,locations}=data;
const rail=window.NC_RAIL, railLines=new Map(rail.lines.map(l=>[l.id,l])), stationEntries=rail.stations.map(l=>({...l,category:"Rail stop"})), railBounds=rail.bounds;
const railEnabledLines=new Set(rail.lines.map(l=>l.id));
const $=id=>document.getElementById(id),map=$("map"),stage=$("stage"),markers=$("markers"),img=$("atlas-image"),tip=$("tooltip"),list=$("location-list"),search=$("search"),district=$("district"),placeType=$("place-type"),detail=$("detail"),editor=$("editor");
const byDistrict=new Map(districts.map(d=>[d.code,d])), byId=new Map([...locations,...stationEntries].map(l=>[l.id,l]));
// Snapshot the published entries before restoring any browser-local corrections.
const publishedEntries=new Map([...byId].map(([id,entry])=>[id,{...entry}]));
let basePath="assets/streets-clean.webp"; const edited={},railEdits={},railGeometryEdits={};
const publishedGeometry=window.NC_RAIL_GEOMETRY.lines,geometryVersion=window.NC_RAIL_GEOMETRY.version;
const bendLayer=$("bend-handles"),geometryKey="nc2045-rail-geometry-v1";
let bendMode=false,bendLine="red",bendPath=0,bendIndex=null,bendAction="move",bendHandles=[];
let showLabels=true,showLogos=true,showPins=true,showRail=false,railOnly=false,placedOnly=false,selected=null,editing=false,ready=false,scale=.1,minScale=.04,maxScale=1.5,tx=0,ty=0,drag=null,filtered=[],pinNodes=[],frame=0;
try {const old=JSON.parse(localStorage.getItem("nc2045-edits-v1")||"{}");for(const [id,patch] of Object.entries(old)){if(byId.has(id)&&!byId.get(id).rail&&validPatch(patch)){const original=publishedEntries.get(id);const p={...patch};if(p.x===original.x&&p.y===original.y&&original.positionStatus==="verified")p.positionStatus="verified";if(p.x!==original.x||p.y!==original.y||p.positionStatus!==original.positionStatus||("description" in p&&p.description!==(original.description||"")))edited[id]=p;}}localStorage.setItem("nc2045-edits-v1",JSON.stringify(edited));} catch {}
function validPatch(p){return p&&((p.x===null&&p.y===null)||(Number.isFinite(p.x)&&p.x>=0&&p.x<=W&&Number.isFinite(p.y)&&p.y>=0&&p.y<=H))&&["approximate","verified","unplaced"].includes(p.positionStatus)&&(!("description" in p)||typeof p.description==="string");}
function validRailPatch(p){return p&&Number.isFinite(p.x)&&p.x>=0&&p.x<=railBounds.width&&Number.isFinite(p.y)&&p.y>=0&&p.y<=railBounds.height&&["approximate","verified"].includes(p.positionStatus);}
try{const old=JSON.parse(localStorage.getItem("nc2045-rail-edits-v1")||"{}");for(const [id,p] of Object.entries(old))if(byId.get(id)?.rail&&validRailPatch(p)){
  const original=publishedEntries.get(id);
  if(p.x!==original.x||p.y!==original.y||(p.positionStatus!==original.positionStatus&&original.positionStatus!=="verified"))railEdits[id]={x:p.x,y:p.y,positionStatus:p.positionStatus};
}localStorage.setItem("nc2045-rail-edits-v1",JSON.stringify(railEdits));}catch{}
try{const old=JSON.parse(localStorage.getItem(geometryKey)||"{}");for(const [id,paths] of Object.entries(old))if(validGeometry(id,paths)&&JSON.stringify(paths)!==JSON.stringify(publishedGeometry[id]))railGeometryEdits[id]=paths;localStorage.setItem(geometryKey,JSON.stringify(railGeometryEdits));}catch{}
function validBend(p){return p&&Number.isFinite(p.x)&&p.x>=-2000&&p.x<=railBounds.width+2000&&Number.isFinite(p.y)&&p.y>=-2000&&p.y<=railBounds.height+2000;}
function validGeometry(id,paths){
  const canonical=publishedGeometry[id];if(!Array.isArray(canonical)||!Array.isArray(paths)||paths.length!==canonical.length)return false;
  const fixed=path=>path.filter(p=>p.s||p.j).map(p=>p.s?"station:"+p.s:"junction:"+p.j).join("|"),junctions=new Map();
  const type=p=>p.s?"s:"+p.s:p.j?"j:"+p.j:"bend";
  for(let i=0;i<paths.length;i++){
    const path=paths[i],base=canonical[i];if(!Array.isArray(path)||path.length<2||path.length>300||!path.every(p=>p&&typeof p==="object"&&(p.s?typeof p.s==="string"&&byId.get(p.s)?.rail&&!p.j:validBend(p)))||fixed(path)!==fixed(base)||type(path[0])!==type(base[0])||type(path[path.length-1])!==type(base[base.length-1]))return false;
    for(const p of path)if(p.j){const known=junctions.get(p.j);if(known&&(known.x!==p.x||known.y!==p.y))return false;junctions.set(p.j,p);}
  }return true;
}
function routeNodes(id){return railGeometryEdits[id]||publishedGeometry[id];}
function pointOf(p){const n=p.s?byId.get(p.s):p;return [n.x,n.y];}
function cloneGeometry(id){return JSON.parse(JSON.stringify(routeNodes(id)));}
function storeGeometry(id,paths){if(!validGeometry(id,paths))return false;if(JSON.stringify(paths)===JSON.stringify(publishedGeometry[id]))delete railGeometryEdits[id];else railGeometryEdits[id]=paths;try{localStorage.setItem(geometryKey,JSON.stringify(railGeometryEdits));}catch{}updateRailGeometry();renderEditor();status("Rail bends updated locally. Export edits to publish the route.");return true;}
function selectedBend(){const path=routeNodes(bendLine)[bendPath];return bendIndex!==null&&path[bendIndex]&&!path[bendIndex].s?path[bendIndex]:null;}
function moveBend(x,y){const n=selectedBend();if(!n||!validBend({x,y}))return;const paths=cloneGeometry(bendLine);if(n.j){for(const path of paths)for(const p of path)if(p.j===n.j){p.x=x;p.y=y;}}else Object.assign(paths[bendPath][bendIndex],{x,y});storeGeometry(bendLine,paths);}
function canDeleteBend(){const n=selectedBend(),path=routeNodes(bendLine)[bendPath];return !!n&&!n.j&&bendIndex>0&&bendIndex<path.length-1;}
function deleteBend(){if(!canDeleteBend())return;const paths=cloneGeometry(bendLine);paths[bendPath].splice(bendIndex,1);bendIndex=null;storeGeometry(bendLine,paths);}
function closestSegment(path,x,y){let best=0,distance=Infinity;for(let i=0;i<path.length-1;i++){const [ax,ay]=pointOf(path[i]),[bx,by]=pointOf(path[i+1]),dx=bx-ax,dy=by-ay,t=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy||1))),d=Math.hypot(x-ax-t*dx,y-ay-t*dy);if(d<distance){best=i;distance=d;}}return best;}
function addBend(x,y){if(!validBend({x,y}))return;const paths=cloneGeometry(bendLine),path=paths[bendPath],i=closestSegment(path,x,y)+1;path.splice(i,0,{x,y});bendIndex=i;bendAction="move";storeGeometry(bendLine,paths);}
function selectBend(i,focus=false){bendIndex=i;bendAction="move";renderEditor();const p=selectedBend();if(p&&focus)centerAt(p.x,p.y,Math.max(scale,.65));}
function setBendMode(on){bendMode=on;bendIndex=null;bendAction="move";if(on){const l=byId.get(selected);if(l?.rail){bendLine=l.lines[0];bendPath=0;}railEnabledLines.add(bendLine);setRail(true);}renderEditor();schedule();}
function resetLineBends(){if(!railGeometryEdits[bendLine])return;if(!window.confirm("Restore published bends for "+railLines.get(bendLine).name+"?"))return;delete railGeometryEdits[bendLine];try{localStorage.setItem(geometryKey,JSON.stringify(railGeometryEdits));}catch{}bendIndex=null;bendAction="move";updateRailGeometry();renderEditor();status("Published line bends restored.");}
function buildBendHandles(){
  bendLayer.replaceChildren();bendHandles=[];
  if(!editing||!bendMode)return;
  for(const [i,p] of routeNodes(bendLine)[bendPath].entries()){if(p.s)continue;const junction=!!p.j,el=button("",()=>selectBend(i),"bend-handle"+(junction?" junction":"")+(i===bendIndex?" selected":""));el.title=(junction?"Shared junction ":"Bend ")+(i+1);el.setAttribute("aria-label",el.title+" at "+p.x+", "+p.y);el.dataset.bendIndex=i;bendLayer.append(el);bendHandles.push({el,p});}
}
function drawBendHandles(){bendLayer.hidden=!(editing&&bendMode&&showRail&&ready&&railEnabledLines.has(bendLine));if(bendLayer.hidden)return;for(const {el,p} of bendHandles){const x=tx+p.x*scale,y=ty+p.y*scale;el.hidden=x<-15||x>map.clientWidth+15||y<-15||y>map.clientHeight+15;if(!el.hidden){el.style.left=x+"px";el.style.top=y+"px";}}}
function renderBendEditor(){
 const lineSelect=node("select"),pathSelect=node("select"),bendSelect=node("select");lineSelect.setAttribute("aria-label","Rail line");pathSelect.setAttribute("aria-label","Rail path");bendSelect.setAttribute("aria-label","Bend point");
 for(const line of rail.lines)lineSelect.append(new Option(line.name,line.id));lineSelect.value=bendLine;
 const paths=routeNodes(bendLine);for(let i=0;i<paths.length;i++)pathSelect.append(new Option(i===0?(bendLine==="mono"?"Loop":"Main route"):"Branch "+i,String(i)));pathSelect.value=String(bendPath);
 lineSelect.onchange=()=>{bendLine=lineSelect.value;bendPath=0;bendIndex=null;bendAction="move";railEnabledLines.add(bendLine);syncRail();renderEditor();schedule();};
 pathSelect.onchange=()=>{bendPath=+pathSelect.value;bendIndex=null;bendAction="move";renderEditor();schedule();};
 const path=paths[bendPath];bendSelect.append(new Option("Select a bend",""));for(let i=0;i<path.length;i++){const p=path[i];if(!p.s)bendSelect.append(new Option((p.j?"Junction ":i===0||i===path.length-1?"Endpoint ":"Bend ")+(i+1)+" ("+p.x+", "+p.y+")",String(i)));}bendSelect.value=bendIndex===null?"":String(bendIndex);bendSelect.onchange=()=>selectBend(bendSelect.value===""?null:+bendSelect.value,bendSelect.value!=="");
 const row=node("div","bend-controls");row.append(lineSelect,pathSelect,bendSelect);editor.append(row);
 const add=button(bendAction==="add"?"Cancel add":"Add bend",()=>{bendAction=bendAction==="add"?"move":"add";bendIndex=null;renderEditor();schedule();});add.setAttribute("aria-pressed",bendAction==="add");
 editor.append(node("div","bend-instructions",bendAction==="add"?"Click near the selected route segment to insert a bend at that spot.":selectedBend()?"Click the map to move the selected square, or enter X/Y.":"Select a square on the map, or choose a bend from the list. Station markers are fixed to their rail stops."),add);
 const p=selectedBend();
 if(p){const x=node("input"),y=node("input");x.type=y.type="number";x.value=p.x;y.value=p.y;x.min=y.min=-2000;x.max=railBounds.width+2000;y.max=railBounds.height+2000;x.setAttribute("aria-label","Bend X");y.setAttribute("aria-label","Bend Y");const lx=node("label",null,"X"),ly=node("label",null,"Y");lx.append(x);ly.append(y);editor.append(lx,ly,button("Save bend",()=>{if(x.value!==""&&y.value!==""&&x.checkValidity()&&y.checkValidity())moveBend(+x.value,+y.value);}),button("Center bend",()=>centerAt(p.x,p.y,Math.max(scale,.65))));const del=button("Delete bend",deleteBend);del.disabled=!canDeleteBend();editor.append(del);}
 if(railGeometryEdits[bendLine])editor.append(button("Reset line bends",resetLineBends));
}
function applyEdits(){for(const [id,p] of Object.entries({...edited,...railEdits}))Object.assign(byId.get(id),p);}
applyEdits();
function node(tag,cls,txt){let e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e;}
function button(txt,fn,cls){const b=node("button",cls,txt);b.type="button";b.addEventListener("click",fn);return b;}
function isPlaced(l){return Number.isFinite(l.x)&&Number.isFinite(l.y);}
function savePatch(l,patch){const updated={...edited[l.id],...patch};if(!validPatch(updated))throw Error("Invalid location patch");edited[l.id]=updated;Object.assign(l,updated);try{localStorage.setItem("nc2045-edits-v1",JSON.stringify(edited));}catch{}refresh();renderDetail();renderEditor();status("Local edit saved. Export JSON to persist in GitHub.");}
function saveRailPatch(l,p){if(!validRailPatch(p))return;railEdits[l.id]=p;Object.assign(l,p,{offAtlas:p.x>W});try{localStorage.setItem("nc2045-rail-edits-v1",JSON.stringify(railEdits));}catch{}updateRailGeometry();refresh();renderDetail();renderEditor();status("Rail stop moved; connected lines updated. Export JSON to publish the changes.");}
function resetRailPatch(l){delete railEdits[l.id];Object.assign(l,rail.stations.find(s=>s.id===l.id));try{localStorage.setItem("nc2045-rail-edits-v1",JSON.stringify(railEdits));}catch{}updateRailGeometry();refresh();renderDetail();renderEditor();status("Local rail correction reset.");}
function status(s){$("status").textContent=s;}
function districtsInit(){district.append(new Option("All districts",""));for(const region of [...new Set(districts.map(d=>d.region))]){const group=document.createElement("optgroup");group.label=region;for(const d of districts.filter(v=>v.region===region)){group.append(new Option(d.code+" — "+d.name,d.code));}district.append(group);}}
districtsInit();
function placeTypes(l){return l.rail?["Rail stop"]:(l.types?.length?l.types:[l.category||"Unclassified"]);}
function initPlaceTypes(){placeType.append(new Option("All types",""));const types=[...new Set(locations.flatMap(placeTypes))].sort((a,b)=>a.localeCompare(b));for(const t of types)placeType.append(new Option(t,t));placeType.append(new Option("Rail stop","Rail stop"));}
initPlaceTypes();
function securitySummary(l){
 const format=p=>"Security Code: "+(p.securityCodeLabel??p.security??"Not listed")+(p.faction?", "+p.faction:"")+(p.intensity?", "+p.intensity:"");
 return l.securityProfiles?.length?l.securityProfiles.map(format).join(" / "):format(l);
}
function categoryMatch(l){return !placeType.value||placeTypes(l).includes(placeType.value);}
function norm(s){return s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();}
function railNames(l){return l.lines.map(id=>railLines.get(id).name).join(" · ");}
function railVisible(l){return l.lines.some(id=>railEnabledLines.has(id));}
function filter(){const q=norm(search.value);const entries=railOnly?stationEntries:showRail||q?[...locations,...stationEntries]:locations;
filtered=entries.filter(l=>{if(!categoryMatch(l))return false;if(l.rail){const text=norm([l.id,"RL-"+l.guideNumber,l.name,l.category,railNames(l)].join(" "));return (!district.value||railOnly)&&(!showRail||railVisible(l)||!!q)&&(!q||q.split(/\s+/).every(v=>text.includes(v)));}
const d=byDistrict.get(l.district),alt=d.guideLetter+"-"+l.guideNumber,padded=d.guideLetter+"-"+l.id.slice(l.district.length+1);const text=norm([l.id,l.name,d.name,placeTypes(l).join(" "),alt,padded,d.code+"-"+l.guideNumber].join(" "));return (!district.value||l.district===district.value)&&(!placedOnly||isPlaced(l))&&(!q||q.split(/\s+/).every(v=>text.includes(v)));});}
function refresh(){filter();renderList();rebuildPins();$("count").textContent=filtered.length+(filtered.some(l=>l.rail)?" entries":" location"+(filtered.length===1?"":"s"))+" · "+filtered.filter(isPlaced).length+" placed";}
function renderList(){const frag=document.createDocumentFragment();for(const l of filtered){const b=button("",()=>selectLocation(l.id,true),"location-row"+(selected===l.id?" selected":""));b.dataset.id=l.id;b.append(node("span","id",l.id));const n=node("span");n.append(node("span","row-name",l.name));n.append(node("span","row-sub",l.rail?railNames(l)+" · p. 27":byDistrict.get(l.district).name+" · "+placeTypes(l).join(" / ")+" · "+(isPlaced(l)?l.positionStatus==="approximate"?"Approximate pin":"Plotted":"Not plotted")+" · p. "+l.guidePage));b.append(n);frag.append(b);}if(!filtered.length)frag.append(node("div","empty","No matching locations."));list.replaceChildren(frag);}
function renderDetail(){const l=byId.get(selected);if(!l){detail.hidden=true;return;}
if(l.rail){detail.hidden=false;const top=node("div","detail-top");top.append(node("span","id",l.id),node("span","badge",l.lines.length>1?"Interchange":"Rail stop"));const close=button("×",()=>{selected=null;renderDetail();renderEditor();refresh();},"linkbtn");close.setAttribute("aria-label","Close rail stop details");top.append(close);detail.replaceChildren(top,node("h2",null,l.name));for(const lineId of l.lines){const line=railLines.get(lineId),row=node("div","meta rail-detail-line");const sw=node("span","rail-swatch");sw.style.background=line.color;row.append(sw,node("span",null,line.name));detail.append(row);}detail.append(node("p",null,"Guide: rail stop #"+l.guideNumber+" · p. 27 · "+(l.positionStatus==="verified"?"verified position":"approximate position")+(l.offAtlas?" · east of the atlas artwork":"")),button("Center on stop",()=>{setRail(true);centerAt(l.x,l.y,Math.max(.65,scale));}));return;}
let d=byDistrict.get(l.district);detail.hidden=false;const top=node("div","detail-top");top.append(node("span","id",l.id),node("span","badge",isPlaced(l)?l.positionStatus==="approximate"?"Approximate":"Verified":"Unplaced"));const close=button("×",()=>{selected=null;renderDetail();renderEditor();refresh();},"linkbtn");close.setAttribute("aria-label","Close location details");top.append(close);const heading=node("h2",null,l.name),meta=node("div","meta",d.name+" · "+placeTypes(l).join(" / "));const src=node("div","meta",l.link?"Guide: p. "+l.guidePage+" · park map p. "+l.mapPage+" · Night City Atlas W5":"Guide: "+d.guideLetter+" #"+l.guideNumber+" · p. "+l.guidePage+" · map p. "+l.mapPage);detail.replaceChildren(top,heading,meta);if(l.description)detail.append(node("p",null,l.description));detail.append(node("div","meta security-meta",securitySummary(l)));if(l.utility!=null)detail.append(node("div","meta","Location Utility Code: "+l.utility));detail.append(node("div","meta","District Security: "+d.security+" · Utility: "+d.utility),src);if(l.link)detail.append(button("Explore park map →",()=>location.href=l.link));if(isPlaced(l))detail.append(button("Center on pin",()=>centerAt(l.x,l.y,.7)));else detail.append(button("View district",()=>focusDistrict(d.code,false)));if(editing)detail.append(button("Edit position",()=>{renderEditor();map.focus();}));}
function selectLocation(id,focus){const l=byId.get(id);if(!l)return;selected=id;if(l.rail){setRail(true,false);if(!railVisible(l)){for(const line of l.lines)railEnabledLines.add(line);syncRail();}}renderDetail();renderEditor();refresh();if(focus){if(isPlaced(l))centerAt(l.x,l.y,Math.max(scale,.65));else focusDistrict(l.district,false);}const row=list.querySelector('[data-id="'+id+'"]');if(row)row.scrollIntoView({block:"nearest"});}
function rebuildPins(){tip.hidden=true;pinNodes=[];const frag=document.createDocumentFragment();
for(const l of filtered.filter(l=>!l.rail&&isPlaced(l))){const el=button("",()=>{if(l.link&&!editing)location.href=l.link;else selectLocation(l.id,false)},"marker "+(l.positionStatus==="approximate"?"approx ":"")+(selected===l.id?"selected":""));const dot=node("span","pin-dot");const label=node("span","pin-label",l.link?"Playland ↗":l.id);el.append(dot,label);el.setAttribute("aria-label",l.id+" "+l.name);el.addEventListener("pointerenter",()=>showTip(el,byDistrict.get(l.district),l));el.addEventListener("pointerleave",hideTip);el.addEventListener("focus",()=>showTip(el,byDistrict.get(l.district),l));el.addEventListener("blur",hideTip);frag.append(el);pinNodes.push({el,x:l.x,y:l.y,d:false,code:l.district,label,id:l.id,drilldown:!!l.link});}for(const l of stationEntries.filter(categoryMatch)){const el=button("",()=>selectLocation(l.id,false),"marker rail-marker "+(selected===l.id?"selected":""));const dot=node("span","station-dot"),label=node("span","pin-label",l.id);const colors=l.lines.map(id=>railLines.get(id).color);dot.style.background=colors.length>1?"linear-gradient(90deg,"+colors[0]+" 0 50%,"+colors[1]+" 50% 100%)":colors[0];el.style.setProperty("--station-color",colors[0]);el.append(dot,label);el.setAttribute("aria-label",l.id+" "+l.name+" — "+railNames(l));el.addEventListener("pointerenter",()=>showRailTip(el,l));el.addEventListener("pointerleave",hideTip);el.addEventListener("focus",()=>showRailTip(el,l));el.addEventListener("blur",hideTip);frag.append(el);pinNodes.push({el,x:l.x,y:l.y,rail:true,station:l,label,id:l.id});}
markers.replaceChildren(frag);schedule();}
function showTip(el,d,l){if(!ready)return;tip.replaceChildren(node("div","id",l?l.id:d.code+" / "+d.guideLetter),node("h3",null,l?l.name:d.name),node("p",null,l?securitySummary(l):d.region+" · guide p. "+d.guidePage));if(l?.description)tip.append(node("p",null,l.description));placeTip(el);}
function showRailTip(el,l){if(!ready)return;tip.replaceChildren(node("div","id",l.id+(l.lines.length>1?" · INTERCHANGE":" · RAIL")),node("h3",null,l.name),node("p",null,railNames(l)),node("p",null,"Guide #"+l.guideNumber+" · p. 27 · "+(l.positionStatus==="verified"?"verified position":"approximate position")));placeTip(el);}
function placeTip(el){tip.hidden=false;const r=el.getBoundingClientRect(),m=map.getBoundingClientRect();let x=r.right-m.left+9,y=r.top-m.top-tip.offsetHeight/2;x=Math.max(8,Math.min(x,m.width-tip.offsetWidth-8));y=Math.max(50,Math.min(y,m.height-tip.offsetHeight-12));if(x<r.right-m.left&&r.left-m.left-tip.offsetWidth-9>0)x=r.left-m.left-tip.offsetWidth-9;tip.style.left=x+"px";tip.style.top=y+"px";}
function hideTip(){tip.hidden=true;}
// Labels use original atlas pixel coordinates, and do not alter district focus points or pins.
const mapLabels=$("map-labels"), labelNodes=[];
const districtLabelText={
  LE:"Little\nEurope",UM:"Upper\nMarina",DT:"Downtown",HZ:"The Hot\nZone",LC:"Little\nChina",
  UD:"University\nDistrict",GL:"The\nGlen",OJ:"Old\nJapantown",SNC:"South\nNight\nCity",
  PNC:"Port of\nNight City",RZ:"Reclamation\nZone",OCZ:"Old\nCombat\nZone",
  NMB:"NorCal\nMilitary\nBase",WD:"Watson\nDevelopment",KB:"Kabuki",NWB:"New\nWestbrook",
  CH:"Charter\nHill",EZ:"Executive\nZone",HD:"Heywood\nDocks",NH:"North\nHeywood",
  HIZ:"Heywood\nIndustrial\nZone",SD:"Santo\nDomingo",PP:"Pacifica\nPlayground",RC:"Rancho\nCoronado"
};
const geographicLabels=[
  {name:"Estero Bay",text:"Estero\nBay",x:2475,y:1695},
  {name:"Morro Rock",text:"Morro\nRock",x:1385,y:3955},
  {name:"Del Coronado Bay",text:"Del Coronado\nBay",x:2305,y:3785},
  {name:"Coronado Bay Bridge",text:"Coronado Bay\nBridge",x:2840,y:3870},
  {name:"San Morro Bridge",text:"San Morro\nBridge",x:4215,y:5205},
  {name:"Morro Canal",text:"Morro\nCanal",x:3575,y:5940},
  {name:"San Morro Bay",text:"San Morro\nBay",x:2140,y:6290},
  {name:"Pacifica Bridge",text:"Pacifica\nBridge",x:2960,y:6285},
  {name:"Laguna Reservoir",text:"Laguna\nReservoir",x:5745,y:6485}
];
function initLabels(){
  const frag=document.createDocumentFragment();
  for(const d of districts){
    const el=button(districtLabelText[d.code]||d.name,()=>{if(!editing)focusDistrict(d.code,true);},"map-label district-label");
    el.setAttribute("aria-label",d.name+" district");el.title="View "+d.name;frag.append(el);
    labelNodes.push({el,x:d.x,y:d.y,geo:false});
  }
  for(const g of geographicLabels){const el=node("span","map-label geographic-label",g.text);el.setAttribute("aria-label",g.name);frag.append(el);labelNodes.push({el,x:g.x,y:g.y,geo:true});}
  mapLabels.replaceChildren(frag);
}
function drawLabels(){
  mapLabels.hidden=!showLabels||!ready;
  if(mapLabels.hidden)return;
  const gs=Math.max(8,Math.min(18,scale*75)),ds=gs;
  for(const p of labelNodes){const x=tx+p.x*scale,y=ty+p.y*scale;
    p.el.hidden=x<-125||x>map.clientWidth+125||y<-65||y>map.clientHeight+65;
    if(!p.el.hidden){p.el.style.left=x+"px";p.el.style.top=y+"px";p.el.style.fontSize=(p.geo?gs:ds)+"px";}
  }
}
initLabels();
// Logos are placed in atlas coordinates and scale with the artwork, never with screen-space pin size.
const logoLayer=$("logo-layer"),logoNodes=[];
for(const l of window.NC_LOGOS){const el=node("img","atlas-logo "+l.kind);el.src=l.src;el.alt=l.name;el.draggable=false;el.style.width=l.width+"px";el.style.height=l.height+"px";el.dataset.logoId=l.id;logoLayer.append(el);logoNodes.push({el,l});}
function drawLogos(){logoLayer.hidden=!showLogos||!ready;if(logoLayer.hidden)return;for(const {el,l} of logoNodes){const loc=l.locationId&&byId.get(l.locationId),placed=loc&&isPlaced(loc);const x=placed?loc.x:l.x,y=placed?loc.y:l.y;const offset=placed&&showPins&&filtered.includes(loc)&&(scale>=.26||selected===loc.id||district.value)?(l.height/2+16/scale):0;el.style.left=x+"px";el.style.top=(y-offset)+"px";}}
$("toggle-logos").onclick=()=>{showLogos=!showLogos;$("toggle-logos").setAttribute("aria-pressed",showLogos);$("toggle-logos").textContent=showLogos?"Logos on":"Logos off";schedule();};
$("toggle-labels").onclick=()=>{showLabels=!showLabels;$("toggle-labels").setAttribute("aria-pressed",showLabels);$("toggle-labels").textContent=showLabels?"Labels on":"Labels off";schedule();};
function schedule(){if(frame)return;frame=requestAnimationFrame(()=>{frame=0;draw();});}
function draw(){stage.style.transform="translate("+tx+"px,"+ty+"px) scale("+scale+")";drawLabels();drawLogos();drawBendHandles();const compact=scale<.26,labels=scale>=.36;for(const p of pinNodes){const x=tx+p.x*scale,y=ty+p.y*scale;const visible=ready&&x>=-45&&x<=map.clientWidth+45&&y>=-15&&y<=map.clientHeight+15&&(p.rail?showRail&&railVisible(p.station):showPins&&(!compact||p.drilldown||p.id===selected||district.value||placeType.value));p.el.hidden=!visible;if(visible){p.el.style.left=x+"px";p.el.style.top=y+"px";if(p.label){p.label.hidden=!labels&&!p.drilldown&&p.id!==selected;p.el.classList.toggle("full",labels||p.drilldown||p.id===selected);}}}updateRailStroke();$("zoom-label").textContent=Math.round(scale*100)+"%";hideTip();}
function clampView(){const mw=map.clientWidth,mh=map.clientHeight,margin=120,w=showRail?railBounds.width:W;if(w*scale<mw)tx=(mw-w*scale)/2;else tx=Math.min(margin,Math.max(mw-w*scale-margin,tx));if(H*scale<mh)ty=(mh-H*scale)/2;else ty=Math.min(margin,Math.max(mh-H*scale-margin,ty));}
function updateView(){clampView();schedule();}
function centerAt(x,y,s){scale=Math.min(maxScale,Math.max(minScale,s));tx=map.clientWidth/2-x*scale;ty=map.clientHeight/2-y*scale;updateView();}
function cityOverview(){minScale=Math.min(map.clientWidth/W,map.clientHeight/H)*.7;const s=Math.min(map.clientWidth/5600,map.clientHeight/7200)*.94;centerAt(3400,4750,s);}
function focusDistrict(code,setFilter){const d=byDistrict.get(code);if(!d)return;if(setFilter){district.value=code;selected=null;search.value="";if(placeType.value==="Rail stop")placeType.value="";railOnly=false;$("rail-only").setAttribute("aria-pressed","false");renderDetail();renderEditor();refresh();}const review=locations.filter(l=>l.district===code&&isPlaced(l)),pending=review.some(l=>l.positionStatus==="approximate");
if(pending&&review.length>1){const xs=review.map(l=>l.x),ys=review.map(l=>l.y),minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);const fit=Math.min(.8,Math.max(90,map.clientWidth-100)/Math.max(100,maxX-minX),Math.max(90,map.clientHeight-140)/Math.max(100,maxY-minY));centerAt((minX+maxX)/2,(minY+maxY)/2,fit);}else centerAt(d.x,d.y,Math.max(.32,Math.min(.8,map.clientHeight/1050)));}
function zoomTo(s,cx=map.clientWidth/2,cy=map.clientHeight/2){const old=scale;scale=Math.max(minScale,Math.min(maxScale,s));tx=cx-(cx-tx)*scale/old;ty=cy-(cy-ty)*scale/old;updateView();}
function local(e){const r=map.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top};}
function atlasPoint(e){const p=local(e);return {x:Math.round((p.x-tx)/scale),y:Math.round((p.y-ty)/scale)};}
map.addEventListener("wheel",e=>{if(e.target.closest("button,input,select,textarea,.editor,#map-error"))return;e.preventDefault();const p=local(e);zoomTo(scale*Math.exp(-e.deltaY*.0015),p.x,p.y);},{passive:false});
const pointers=new Map();let pinch=null;
map.addEventListener("pointerdown",e=>{if(e.target.closest("button,input,select,label,textarea,.editor,#map-error"))return;if(e.button!==0)return;map.setPointerCapture(e.pointerId);pointers.set(e.pointerId,local(e));if(pointers.size===2){const [a,b]=pointers.values();pinch={dist:Math.hypot(a.x-b.x,a.y-b.y),cx:(a.x+b.x)/2,cy:(a.y+b.y)/2};drag=null;return;}drag={id:e.pointerId,x:e.clientX,y:e.clientY,tx,ty,moved:false};map.classList.add("dragging");});
map.addEventListener("pointermove",e=>{if(pointers.has(e.pointerId))pointers.set(e.pointerId,local(e));if(pinch&&pointers.size===2){const [a,b]=pointers.values(),dist=Math.hypot(a.x-b.x,a.y-b.y),cx=(a.x+b.x)/2,cy=(a.y+b.y)/2;if(pinch.dist>0){zoomTo(scale*dist/pinch.dist,pinch.cx,pinch.cy);tx+=cx-pinch.cx;ty+=cy-pinch.cy;updateView();}pinch={dist,cx,cy};return;}const p=atlasPoint(e);$("coords").textContent="X "+p.x+" · Y "+p.y;if(drag&&drag.id===e.pointerId){const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.hypot(dx,dy)>4)drag.moved=true;if(drag.moved){tx=drag.tx+dx;ty=drag.ty+dy;updateView();}}});
function pointerEnd(e,cancel){pointers.delete(e.pointerId);if(pinch){pinch=null;drag=null;map.classList.remove("dragging");return;}if(drag?.id!==e.pointerId)return;const click=!drag.moved&&!cancel;drag=null;map.classList.remove("dragging");if(click&&editing&&ready&&bendMode){const p=atlasPoint(e);if(bendAction==="add")addBend(p.x,p.y);else if(selectedBend())moveBend(p.x,p.y);return;}if(click&&editing&&selected&&ready){const p=atlasPoint(e),l=byId.get(selected),patch={x:p.x,y:p.y,positionStatus:"approximate"};if(l.rail){if(validRailPatch(patch))saveRailPatch(l,patch);}else if(p.x>=0&&p.x<=W&&p.y>=0&&p.y<=H)savePatch(l,patch);}}
map.addEventListener("pointerup",e=>pointerEnd(e,false));map.addEventListener("pointercancel",e=>pointerEnd(e,true));
map.addEventListener("keydown",e=>{if(e.target!==map)return;if(e.key==="+"||e.key==="=")zoomTo(scale*1.3);else if(e.key==="-")zoomTo(scale/1.3);else if(e.key==="Home")cityOverview();else if(e.key==="ArrowLeft")tx+=70;else if(e.key==="ArrowRight")tx-=70;else if(e.key==="ArrowUp")ty+=70;else if(e.key==="ArrowDown")ty-=70;else return;e.preventDefault();updateView();});
function loadLayer(){ready=false;markers.hidden=true;mapLabels.hidden=true;logoLayer.hidden=true;img.hidden=false;status("Loading street-name atlas…");img.src=basePath;}
img.addEventListener("load",()=>{if(img.naturalWidth!==W||img.naturalHeight!==H){img.hidden=true;$("map-error").hidden=false;status("Incorrect image dimensions; select the original 6600 × 10200 atlas.");return;}ready=true;markers.hidden=false;$("map-error").hidden=true;status("Drag to pan · scroll to zoom · select any location");schedule();});
img.addEventListener("error",()=>{ready=false;img.hidden=true;$("map-error").hidden=false;status("Atlas image failed to load.");schedule();});
$("base-file").addEventListener("change",e=>{const f=e.target.files[0];if(f){if(basePath.startsWith("blob:"))URL.revokeObjectURL(basePath);basePath=URL.createObjectURL(f);loadLayer();}});
$("zoom-in").onclick=()=>zoomTo(scale*1.35);$("zoom-out").onclick=()=>zoomTo(scale/1.35);$("reset").onclick=()=>{district.value="";placeType.value="";search.value="";selected=null;railOnly=false;$("rail-only").setAttribute("aria-pressed","false");renderDetail();refresh();renderEditor();cityOverview();};
$("toggle-pins").onclick=()=>{showPins=!showPins;$("toggle-pins").setAttribute("aria-pressed",showPins);$("toggle-pins").textContent=showPins?"Pins on":"Pins off";schedule();};
district.addEventListener("change",()=>{if(placeType.value==="Rail stop")placeType.value="";railOnly=false;$("rail-only").setAttribute("aria-pressed","false");selected=null;renderDetail();renderEditor();refresh();if(district.value)focusDistrict(district.value,false);else cityOverview();});
search.addEventListener("input",()=>refresh());
placeType.addEventListener("change",()=>{selected=null;railOnly=false;$("rail-only").setAttribute("aria-pressed","false");if(placeType.value==="Rail stop"){district.value="";setRail(true,false);}renderDetail();renderEditor();refresh();});
$("rail-only").onclick=()=>{railOnly=!railOnly;if(railOnly){district.value="";placeType.value="";}$("rail-only").setAttribute("aria-pressed",railOnly);refresh();};$("placed-filter").onclick=()=>{placedOnly=!placedOnly;$("placed-filter").setAttribute("aria-pressed",placedOnly);refresh();};$("help-toggle").onclick=()=>$("help").showModal();$("close-help").onclick=()=>$("help").close();
function editCount(){return Object.keys(edited).length+Object.keys(railEdits).length+Object.keys(railGeometryEdits).length;}
function resetAllEdits(){
  const count=editCount();
  if(count&&!window.confirm("Reset all "+count+" local edit"+(count===1?"":"s")+"? This restores the published pins and rail routes and clears the pending export. Previously downloaded JSON files will not be deleted."))return;
  for(const id of new Set([...Object.keys(edited),...Object.keys(railEdits)])){
    const entry=byId.get(id),published=publishedEntries.get(id);
    if(!entry||!published)continue;
    for(const key of Object.keys(entry))if(!Object.hasOwn(published,key))delete entry[key];
    Object.assign(entry,published);
  }
  for(const id of Object.keys(edited))delete edited[id];
  for(const id of Object.keys(railEdits))delete railEdits[id];
  for(const id of Object.keys(railGeometryEdits))delete railGeometryEdits[id];bendIndex=null;bendAction="move";
  let storageCleared=true;
  try{localStorage.removeItem("nc2045-edits-v1");localStorage.removeItem("nc2045-rail-edits-v1");localStorage.removeItem(geometryKey);}catch{storageCleared=false;}
  updateRailGeometry();refresh();renderDetail();renderEditor();
  status(storageCleared?"All local edits cleared. Published locations and rail routes restored.":"Local edits reset for this session; browser storage could not be cleared.");
}
function exportEdits(){if(!editCount())return;const out={atlas:{width:W,height:H},edits:edited,railEdits,railGeometryVersion:geometryVersion,railGeometryEdits,railRoutes:Object.fromEntries(rail.lines.map(l=>[l.id,l.paths.map((p,i)=>adjustedPath(l,i))]))};const url=URL.createObjectURL(new Blob([JSON.stringify(out,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download="night-city-pin-edits.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function renderEditor(){editor.hidden=!editing;map.classList.toggle("placing",editing);if(!editing){buildBendHandles();schedule();return;}const l=byId.get(selected);editor.replaceChildren(node("strong",null,"PIN EDITOR · LOCAL CHANGES"));const modes=node("div","editor-modes");for(const [label,on] of [["Pins & stations",false],["Rail bends",true]]){const b=button(label,()=>setBendMode(on));b.setAttribute("aria-pressed",bendMode===on);modes.append(b);}editor.append(modes);if(bendMode){renderBendEditor();}else if(!l){editor.append(node("div",null,"Select a location or rail stop to place or refine its pin."));}else if(l.rail){editor.append(node("div",null,l.id+" — "+l.name+" · click the map to move the station and its connected lines."));const x=document.createElement("input"),y=document.createElement("input");x.type=y.type="number";x.min=y.min=0;x.max=railBounds.width;y.max=railBounds.height;x.value=l.x;y.value=l.y;const lx=node("label",null,"X"),ly=node("label",null,"Y");lx.append(x);ly.append(y);const p=node("div");p.append(lx,ly);editor.append(p);const save=positionStatus=>{if(x.value!==""&&y.value!==""&&x.checkValidity()&&y.checkValidity())saveRailPatch(l,{x:+x.value,y:+y.value,positionStatus});};editor.append(button("Save provisional",()=>save("approximate")),button("Mark verified",()=>save("verified")));if(railEdits[l.id])editor.append(button("Reset local rail edit",()=>resetRailPatch(l)));}else{editor.append(node("div",null,l.id+" — "+l.name+" · click the map to place a provisional pin."));const x=document.createElement("input"),y=document.createElement("input");x.type=y.type="number";x.min=y.min=0;x.max=W;y.max=H;x.value=l.x??"";y.value=l.y??"";const lx=node("label",null,"X"),ly=node("label",null,"Y");lx.append(x);ly.append(y);const p=node("div");p.append(lx,ly);editor.append(p);const desc=document.createElement("textarea");desc.rows=2;desc.placeholder="Optional original campaign note / public description";desc.value=l.description||"";editor.append(desc);editor.append(button("Save provisional",()=>{if(x.value===""||y.value===""||!x.checkValidity()||!y.checkValidity())return;savePatch(l,{x:+x.value,y:+y.value,positionStatus:"approximate",description:desc.value});}),button("Mark verified",()=>{if(x.value===""||y.value===""||!x.checkValidity()||!y.checkValidity())return;savePatch(l,{x:+x.value,y:+y.value,positionStatus:"verified",description:desc.value});}),button("Remove pin",()=>savePatch(l,{x:null,y:null,positionStatus:"unplaced",description:desc.value})));}const exportButton=button("Export edits ("+editCount()+")",exportEdits);exportButton.disabled=!editCount();editor.append(exportButton,button("Reset all edits",resetAllEdits));buildBendHandles();schedule();}
$("edit-toggle").onclick=()=>{editing=!editing;$("edit-toggle").setAttribute("aria-pressed",editing);renderDetail();renderEditor();};
new ResizeObserver(()=>{minScale=Math.min(map.clientWidth/W,map.clientHeight/H)*.7;updateView();}).observe(map);
const railSvg=$("rail-routes"),railPanel=$("rail-panel"),railPaths=[],railButtons=new Map();
const svgNS="http://www.w3.org/2000/svg";
railSvg.setAttribute("viewBox","0 0 "+railBounds.width+" "+railBounds.height);
railSvg.setAttribute("width",railBounds.width);railSvg.setAttribute("height",railBounds.height);
for(const line of rail.lines){const g=document.createElementNS(svgNS,"g");g.dataset.railLine=line.id;for(const [pathIndex,pts] of line.paths.entries()){const coord=adjustedPath(line,pathIndex).map(p=>p.join(",")).join(" ");const halo=document.createElementNS(svgNS,"polyline"),stroke=document.createElementNS(svgNS,"polyline");for(const el of [halo,stroke]){el.setAttribute("points",coord);el.setAttribute("fill","none");el.setAttribute("stroke-linecap","round");el.setAttribute("stroke-linejoin","round");}halo.setAttribute("stroke",line.id==="cargo"?"#e1e5ed":"#12131c");stroke.setAttribute("stroke",line.id==="cargo"?"#12131c":line.color);g.append(halo,stroke);railPaths.push({halo,stroke,line,pathIndex});}railSvg.append(g);const short={red:"Red",green:"Green",blue:"Blue",orange:"Orange",cargo:"Cargo",mono:"Monorail"}[line.id];const b=button("",()=>{if(railEnabledLines.has(line.id))railEnabledLines.delete(line.id);else railEnabledLines.add(line.id);syncRail();refresh();},"rail-line");b.setAttribute("aria-label",line.name);const sw=node("span","rail-swatch");sw.style.background=line.id==="cargo"?"#12131c":line.color;if(line.id==="cargo")sw.style.border="1px solid #e1e5ed";b.append(sw,node("span",null,short));railPanel.append(b);railButtons.set(line.id,{b,g});}
// Rebuild from the canonical route every time, so local corrections never accumulate distortion.
// A shared junction can anchor several paths, and an interchange anchors every member line.
function adjustedPath(line,i){return routeNodes(line.id)[i].map(pointOf);}
function updateRailGeometry(){for(const {line,pathIndex,halo,stroke} of railPaths){const points=adjustedPath(line,pathIndex).map(p=>p.join(",")).join(" ");halo.setAttribute("points",points);stroke.setAttribute("points",points);}schedule();}
function updateRailStroke(){if(!showRail)return;const w=Math.max(2.5,3.6/scale);for(const {halo,stroke} of railPaths){halo.setAttribute("stroke-width",w+2.4/scale);stroke.setAttribute("stroke-width",w);}}
function syncRail(){for(const [id,{b,g}] of railButtons){const active=railEnabledLines.has(id);b.setAttribute("aria-pressed",active);g.style.display=active?"":"none";}railSvg.hidden=!showRail;railSvg.toggleAttribute("hidden",!showRail);railPanel.hidden=!showRail;$("rail-only").hidden=!showRail;$("toggle-rail").textContent=showRail?"Rails on":"Rails off";$("toggle-rail").setAttribute("aria-pressed",showRail);map.classList.toggle("rail-enabled",showRail);updateRailStroke();}
function setRail(on,doRefresh=true){showRail=on;if(!on){if(placeType.value==="Rail stop")placeType.value="";if(bendMode){bendMode=false;bendIndex=null;bendAction="move";renderEditor();}railOnly=false;$("rail-only").setAttribute("aria-pressed","false");if(byId.get(selected)?.rail){selected=null;renderDetail();renderEditor();}}syncRail();updateView();if(doRefresh)refresh();}
$("toggle-rail").onclick=()=>setRail(!showRail);
syncRail();
refresh();cityOverview();loadLayer();
})();



