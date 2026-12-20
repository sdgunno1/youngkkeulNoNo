let HKT={},SIDOS=[],ACAD=[],HD0=-730,LEAF=[],D=[],TOWN=[],JOBS=[],TRANSIT={lines:[],stations:[]},RAIL=[],RSTN=[],PLAN5=[],META={};
let JOB_YM="",T0=new Date(),YEAR=new Date().getFullYear();
let HAKGU=null,SCHOOLS=null,SEARCH=null;  // 필요할 때 불러옴
const BASE={},SCH_DT="__SCHDT__";
const AP={};  // 전역 번호 → 단지(구·시 파일을 불러올 때 채움)
const getJ=u=>fetch(u).then(r=>{if(!r.ok)throw new Error(u+" "+r.status);return r.json();});
const PER1=66.53, PAY={4:47.74,6:59.96};
const $=s=>document.querySelector(s), $$=s=>document.querySelectorAll(s);
const eok=v=>v==null?"-":(v>=10?v.toFixed(1):v.toFixed(2).replace(/0$/,""))+"억";
const eokM=m=>m==null?"-":eok(m/10000);
const band=a=>a>=55&&a<65?"59":a>=80&&a<90?"84":a>=100?"L":"etc";
const dstr=d=>{const t=new Date(T0.getTime()+d*864e5);return `${t.getFullYear()}.${String(t.getMonth()+1).padStart(2,"0")}.${String(t.getDate()).padStart(2,"0")}`};
const med=a=>{if(!a.length)return null;const s=a.slice().sort((x,y)=>x-y),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2};

// ── 데이터 정리 ──
function grade(){const v=LEAF.filter(l=>l.med["84"]!=null).sort((a,b)=>b.med["84"]-a.med["84"]),n=v.length;
  LEAF.forEach(l=>{l.g=0;l.gp=0;});v.forEach((l,i)=>{l.g=Math.floor(i*5/n)+1;l.gp=Math.max(1,Math.round((i+1)/n*100));});GN=n;}
let GN=0;
const gTxt=l=>l.g?`<span class="tag g${l.g}" title="영끌노노 급지: 국토부 실거래 84㎡형 중위가 순위 ${GN}곳 중 상위 ${l.gp}% (공식 등급 아님)">${l.g}급지</span>`:"";
function setGrade(){S.layer=S.layer==="grade"?"price":"grade";$("#cGrade").classList.toggle("on",S.layer==="grade");if(map.getZoom()>=AZ)map.setZoom(11);else redraw();}
function initCore(c){
  META=c.meta;LEAF=c.LEAF;D=c.D;JOBS=c.JOBS;TRANSIT=c.TRANSIT;RAIL=c.RAIL;RSTN=c.RSTN||[];PLAN5=c.PLAN5||[];TOWN=c.TOWN;ACAD=c.ACAD||[];SIDOS=c.SIDOS||[];JOB_YM=META.jobYm;
  T0=new Date(META.t0+"T00:00:00");YEAR=+META.end.slice(0,4);HD0=Math.round((new Date(META.hist.slice(0,4)+"-"+META.hist.slice(4)+"-01T00:00:00")-T0)/864e5);
  LEAF.forEach((l,i)=>{l.i=i;l.apts=[];l.r=l.ri>=0?D[l.ri]:null;l.st=0;if(l.bb)l.bounds=L.latLngBounds([l.bb[0],l.bb[1]],[l.bb[2],l.bb[3]]);});
}
// 구·시 단지 파일: [전역번호, 이름, 동, 준공년, 매매(평면 6칸, 36개월), 위치, 배정초, 전세(평면 3칸, 12개월), 단지정보]
function loadLeaf(li){const l=LEAF[li];if(l.st===2)return Promise.resolve(l);if(l.p)return l.p;
  l.st=1;l.p=getJ(`data/apt/${l.c}.json`).then(rows=>{
    rows.forEach(([gi,name,umd,by,f,pos,es,jf,K])=>{const T=[],J=[];
      for(let k=0;k<f.length;k+=6)T.push({d:f[k],a:f[k+1],p:f[k+2],fl:f[k+3],x:f[k+4],r:f[k+5]});
      for(let k=0;k<(jf||[]).length;k+=3)J.push({d:jf[k],a:jf[k+1],p:jf[k+2]});
      T.sort((x,y)=>y.d-x.d);const ok=T.filter(t=>!t.x&&t.d>=0),last={},cnt={all:ok.length};
      ok.forEach(t=>{const b=band(t.a);cnt[b]=(cnt[b]||0)+1;if(!last[b])last[b]=t;if(!last.all)last.all=t;});
      const a={i:gi,name,li,umd,by,age:by?YEAR-by+1:null,T,J,K:K||null,ok,last,cnt,es:es||[],pos,key:`${l.c}|${umd}|${name}`};AP[gi]=a;l.apts.push(a);});
    // 위치: 1=단지(OSM 이름 일치) 2=동 중심 근사 3=구 중심 근사
    const cos=Math.cos(l.lat*Math.PI/180),grp={};
    l.apts.forEach(a=>{const p=a.pos;if(p&&p[2]===1){a.q=1;a.lat=p[0];a.lng=p[1];return;}
      const key=p?p[0]+","+p[1]:"leaf",g=grp[key]=grp[key]||{c:p?[p[0],p[1]]:[l.lat,l.lng],n:0};
      const k=g.n++,r=(p?0.0005:0.0011)*Math.sqrt(k+1),th=k*2.39996;a.q=p?2:3;a.lat=g.c[0]+r*Math.sin(th);a.lng=g.c[1]+r*Math.cos(th)/cos;});
    l.st=2;return l;}).catch(e=>{l.st=0;l.p=null;console.error(e);});
  return l.p;}
function viewApts(b){const out=[];LEAF.forEach(l=>{if(!l.bounds||!b.intersects(l.bounds))return;
  if(l.st===2)out.push(...l.apts);else if(!l.st)loadLeaf(l.i).then(()=>{if(map.getZoom()>=AZ)drawA();});});return out;}
// ── 상태 ──
const S={poi:new Set(JSON.parse(localStorage.ynPoi||"[]")),zone:localStorage.ynZone==="1",aca:false,hh:0,cm:0,apl:true,pmin:0,pmax:40,nmin:0,near:{},pol:{},hide:{},job:false,sub:true,size:"84",age:"0",fit:false,layer:"price",dev:false,sel:null,work:JSON.parse(localStorage.getItem("ynWork")||"null"),...Object.assign({bon:false,inc:6000,cash:1.5,first:false,hm:3,dual:false,nw:false,bb:false,k2:false},JSON.parse(localStorage.getItem("ynBud")||"{}")),fav:new Set(JSON.parse(localStorage.getItem("ynFav2")||"[]"))};
const SIZES=[["84","84㎡형"],["59","59㎡형"],["L","대형"],["all","전체 면적"]];
const AGES=[["0","전체"],["5","5년 이내"],["10","10년 이내"],["20","20년 이내"],["99","20년 넘음"]];
const next=(arr,v)=>arr[(arr.findIndex(x=>x[0]===v)+1)%arr.length];

// 금융위 2025.6.27·10.15 대책: 6억 한도와 생애최초 LTV 70%는 수도권·규제지역만, 지방 생애최초는 80%
function budget(reg,jb){
  const dsr=S.inc*0.4/12/PER1,loanCap=(jb&&!reg)?dsr:Math.min(dsr,6),ltv=S.first?((jb&&!reg)?0.8:0.7):(reg?0.4:0.7);
  const byLtv=S.cash/(1-ltv),max=Math.min(S.cash+loanCap,byLtv);
  return {cash:S.cash,dsr,loanCap,ltv,max,limit:(S.cash+loanCap<=byLtv)?"소득(DSR)":"모은 돈(LTV)"};
}
function fitCls(p,l){if(p==null)return "na";if(!S.bon)return "";const m=budget(l.reg>0,!(l.m??1)).max,v=p/10000;return v<=m?"in":v<=m*1.1?"near":"out";}
const sk=()=>S.size;
const ageOk=a=>S.age==="0"?true:!a.age?false:S.age==="99"?a.age>20:a.age<=+S.age;
const aptP=a=>{const t=a.last[sk()];return t?t.p:null;};

// ── 지도 ──
const map=L.map("map",{zoomControl:false,minZoom:7,maxZoom:19,attributionControl:true,preferCanvas:true,renderer:L.canvas({padding:.3,tolerance:4}),zoomSnap:1,wheelPxPerZoomLevel:90,markerZoomAnimation:true}).setView([37.50,126.98],10);
// 배경: 외부 지도 서버 없이 OSM 자료로 직접 그림(큰 도로·물·녹지·경계만)
map.attributionControl.addAttribution('지도 자료 &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> contributors (ODbL)');
// 배경: OSM 표준 지도(색을 연하게). 호갱노노 수준의 국내 지도는 브이월드·카카오 등 키가 필요한 서비스로 교체 검토
const VK="__VWORLD_KEY__";
// 배경지도 색 다시 칠하기: 건물·단지 바닥은 옅게, 도로·학교·녹지는 또렷하게(타일 픽셀을 색 기준점으로 보간)
const RK=[[0xd6c5bd,0xf5f5f3],[0xd0c0b7,0xf1f0ee],[0xccbdb3,0xe8e6e3],[0xc4b8ac,0xdedcd8],[0xbcb3a6,0xdad7d2],[0xdcdbd8,0xf5f5f3],[0xe3e3e2,0xf5f5f3],[0xe6e6e6,0xf5f5f3],[0xe7e7e7,0xf5f5f3],[0xf1e9e6,0xffffff],[0xf0ebd8,0xfff1c0],[0xeeecd3,0xfff6d6],[0xdbe5e5,0xc9e0f6],
  [0xc9d6b7,0xaedd96],[0xcdd4b5,0xaedd96],[0xddddcc,0xcdeab9],[0xe6d6d6,0xf6e3e6],[0xe2d1db,0xf3dfe8]].map(([a,b])=>[a>>16,a>>8&255,a&255,(b>>16)-(a>>16),(b>>8&255)-(a>>8&255),(b&255)-(a&255)]);
const RCC=new Map();
function rcol(r,g,b){const k=r<<16|g<<8|b;let v=RCC.get(k);if(v!==undefined)return v;if(r-b>=28&&r-b<=60&&r-g<=30&&g>b&&r+g+b<470){const t=.74,m=(x,y)=>Math.round(x+(y-x)*t);v=m(r,0xc4)<<16|m(g,0xc0)<<8|m(b,0xba);RCC.set(k,v);return v;}  // 동 번호(갈색 글씨) 아주 흐리게
  let W=1/(24**4),dr=0,dg=0,db=0;
  for(const q of RK){const d2=(r-q[0])**2+(g-q[1])**2+(b-q[2])**2,w=1/(d2*d2+1);W+=w;dr+=w*q[3];dg+=w*q[4];db+=w*q[5];}
  const c=x=>x<0?0:x>255?255:Math.round(x);v=c(r+dr/W)<<16|c(g+dg/W)<<8|c(b+db/W);if(RCC.size<2e5)RCC.set(k,v);return v;}
const ReTile=L.TileLayer.extend({createTile(co,done){const cv=document.createElement("canvas"),im=new Image();cv.width=cv.height=256;im.crossOrigin="anonymous";
  im.onload=()=>{const x=cv.getContext("2d",{willReadFrequently:true});x.drawImage(im,0,0,256,256);
    try{const d=x.getImageData(0,0,256,256),u=new Uint32Array(d.data.buffer);let lp=-1,lv=0;  // 같은 색이 이어지면 계산 생략(타일 대부분이 넓은 단색 면)
      for(let i=0;i<u.length;i++){const p=u[i];if(p!==lp){lp=p;const v=rcol(p&255,p>>>8&255,p>>>16&255);lv=((p&0xff000000)|(v&255)<<16|(v>>>8&255)<<8|v>>>16)>>>0;}u[i]=lv;}x.putImageData(d,0,0);}catch(e){}
    done(null,cv);};im.onerror=e=>done(e,cv);im.src=this.getTileUrl(co);return cv;}});
if(VK&&!VK.startsWith("__"))new ReTile(`https://api.vworld.kr/req/wmts/1.0.0/${VK}/Base/{z}/{y}/{x}.png`,{minZoom:6,maxZoom:19,keepBuffer:4,updateWhenZooming:false,attribution:"배경지도 &copy; 브이월드(국토교통부)"}).addTo(map);
else L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,className:"soft",attribution:"&copy; OpenStreetMap contributors"}).addTo(map);
map.createPane("zone").style.zIndex=350;
const gZone=L.layerGroup().addTo(map),ZC={},ZCELL=.04,ZR=L.canvas({pane:"zone",padding:.3});
async function zoneCell(k){const [i,j]=k.split(",").map(Number),x0=j*ZCELL,y0=i*ZCELL,out=[];
  for(let pg=1;pg<=3;pg++){const r=await vwJ(`https://api.vworld.kr/req/data?service=data&request=GetFeature&version=2.0&format=json&errorformat=json&size=1000&page=${pg}&geometry=true&attribute=true&crs=EPSG:4326&data=LT_C_UQ111&attrFilter=uname:like:%EC%83%81%EC%97%85&geomFilter=BOX(${x0},${y0},${x0+ZCELL},${y0+ZCELL})&domain=https://sdgunno1.github.io&key=${VK}`);
    if(!r||r.status!=="OK")break;r.result.featureCollection.features.forEach(f=>out.push({t:f.properties.uname,g:f.geometry.coordinates.map(pl=>pl.map(rg=>rg.map(([x,y])=>[y,x])))}));
    if(pg>=+r.page.total)break;}
  return out;}
function setZone(){gZone.clearLayers();const z=map.getZoom();if(!S.zone||z<14||!VK||VK.startsWith("__"))return;const b=map.getBounds(),seen=new Set();
  for(let i=Math.floor(b.getSouth()/ZCELL);i<=Math.floor(b.getNorth()/ZCELL);i++)for(let j=Math.floor(b.getWest()/ZCELL);j<=Math.floor(b.getEast()/ZCELL);j++){const k=i+","+j;
    if(!ZC[k]){ZC[k]=zoneCell(k).then(v=>{ZC[k]=v;setZone();});continue;}if(ZC[k].then)continue;
    ZC[k].forEach(f=>{const id=JSON.stringify(f.g[0][0][0]);if(seen.has(id))return;seen.add(id);
      L.polygon(f.g,{renderer:ZR,pane:"zone",color:"#e64980",weight:1.3,opacity:.75,fillColor:"#ff8fab",fillOpacity:.26,interactive:false}).addTo(gZone);});}
}
const USE_BASE=false;const gDong=L.layerGroup().addTo(map);
function drawBase(){if(!USE_BASE)return;const z=map.getZoom();
  if(z>=12){roadPo.addTo(map);roadP.addTo(map);}else{map.removeLayer(roadPo);map.removeLayer(roadP);}
  if(z>=13){roadSo.addTo(map);roadS.addTo(map);}else{map.removeLayer(roadSo);map.removeLayer(roadS);}
  gDong.clearLayers();if(z<13)return;const b=map.getBounds();
  const PI={e:["🏫","초"],m:["🏫","중"],h:["🏫","고"],mart:["🛒",""],hosp:["🏥",""],peak:["⛰️",""],park:["🌳",""]};
  (BASE.poi||[]).forEach(([k,n,la,lo])=>{if(!b.contains([la,lo]))return;
    const minz={peak:13,park:14,mart:14,hosp:14,h:15,m:15,e:15}[k];if(z<minz)return;
    const [ic,tag]=PI[k],lab=z>=16||k==="peak"||k==="park"||k==="mart"?`<span>${n.replace(/주식회사|\(주\)/g,"")}</span>`:(tag?`<span>${tag}</span>`:"");
    L.marker([la,lo],{icon:L.divIcon({className:"",html:`<div class="poi">${ic}${lab}</div>`,iconSize:null}),zIndexOffset:-500}).bindTooltip(n).addTo(gDong);});
  BASE.dong.forEach(([n,la,lo])=>{if(b.contains([la,lo]))L.marker([la,lo],{icon:L.divIcon({className:"",html:`<div class="dlab">${n}</div>`,iconSize:null}),interactive:false,zIndexOffset:-1000}).addTo(gDong);});}
const gD=L.layerGroup().addTo(map),gA=L.layerGroup().addTo(map),gDev=L.layerGroup().addTo(map),gW=L.layerGroup().addTo(map),gSub=L.layerGroup();
map.createPane("subPane");map.getPane("subPane").style.zIndex=390;
function initSub(){TRANSIT.lines.forEach(l=>l.w.forEach(w=>L.polyline(w,{pane:"subPane",color:l.c,weight:3,opacity:.75}).bindTooltip(l.n,{sticky:true}).addTo(gSub)));}
const gStn=L.layerGroup();
function drawStn(){gStn.clearLayers();if(!S.sub||map.getZoom()<12)return;const b=map.getBounds().pad(.1),z=map.getZoom();
  TRANSIT.stations.forEach(([n,la,lo])=>{if(!b.contains([la,lo]))return;L.circleMarker([la,lo],{pane:"subPane",radius:z>=14?5:3.5,color:"#374151",weight:1.5,fillColor:"#fff",fillOpacity:1}).bindTooltip(n+"역",{permanent:z>=14,direction:"top",className:"stnlab"}).addTo(gStn);});}
const gJob=L.layerGroup();
function drawJob(){gJob.clearLayers();if(!S.job)return;const z=map.getZoom(),b=map.getBounds().pad(.2);
  JOBS.forEach((j,i)=>{if(!b.contains([j[5],j[6]]))return;if(z<11&&j[1]<3000)return;
    const r=Math.max(5,Math.sqrt(j[1])/6);
    L.circleMarker([j[5],j[6]],{radius:r,color:"#c2410c",weight:1.5,fillColor:"#fb923c",fillOpacity:.45}).bindTooltip(`${j[0]} · ${j[1].toLocaleString()}명`,{sticky:true}).on("click",()=>openJob(i)).addTo(gJob);
    if(j[1]>=(z>=12?2000:10000))L.marker([j[5],j[6]],{icon:L.divIcon({className:"",html:`<div class="dev" style="background:#ea580c">🏢 ${j[0].replace(/\(주\)|주식회사|㈜/g,"").trim().slice(0,12)}</div>`,iconSize:null}),zIndexOffset:4000}).on("click",()=>openJob(i)).addTo(gJob);});}
function setJob(on){S.job=on;on?gJob.addTo(map):map.removeLayer(gJob);drawJob();}
function openJob(i){const j=JOBS[i],l=LEAF[j[3]];
  show(hdr(`🏢 ${j[0]}`,`${l.s} ${l.f} ${j[4]} · ${j[2]}`)+
  `<div class="sec" style="border-top:0"><div class="kv"><div><div class="sm">국민연금 가입자 수</div><div class="big">${j[1].toLocaleString()}명</div><div class="sm">${JOB_YM} 기준</div></div></div>
   <div class="fit na" style="margin-top:10px;font-size:12px">회사가 본사 한 곳에 직원을 모아 신고하기도 해서, 이 숫자가 이 위치에서 일하는 사람 수와 다를 수 있어요. 지도 위치는 ${j[7]===1?"브이월드 장소 검색으로 찾은 사업장 위치":j[7]===2?"동 중심(근사)":"구 중심(근사)"}이에요.</div></div>
   <div class="sec"><h4>${l.f} 지역 지표</h4>${indicators(l)}</div>
   <div class="sec src">출처: 국민연금공단 국민연금 가입 사업장 내역(공공데이터포털, ${JOB_YM}). 법인이면서 가입자 1,000명 이상만 표시.</div>`);}
function nearJobs(a){return JOBS.map((j,i)=>({i,j,d:km(a,{lat:j[5],lng:j[6]})})).filter(x=>x.d<=10).sort((x,y)=>y.j[1]-x.j[1]).slice(0,5);}
function setSub(on){S.sub=on;on?(gSub.addTo(map),gStn.addTo(map)):(map.removeLayer(gSub),map.removeLayer(gStn));drawStn();}
const AZ=13;
const LAYERS={price:["시세","실거래 중위가"],grade:["급지","84㎡형 실거래 중위가 순 5단계(1급지가 가장 비쌈)"],job:["일자리","일자리 자족도",0],edu:["학군","천 명당 학원",1],green:["녹지","녹지 비율",2],life:["생활시설","10만 명당 문화시설",3],inc:["주민소득","주민 평균 급여",4]};

// ── 방문 수·개선 제안(운영자 구글 시트에 저장, 개인정보 받지 않음) ──
const FB="__FEEDBACK_URL__",FBON=FB.startsWith("https://script.google.com/");
function fbPost(o){return fetch(FB,{method:"POST",body:JSON.stringify(o)}).then(r=>r.json());}
// 관리자: 비밀번호는 운영자 앱스 스크립트(스크립트 속성)에서만 확인. 이 창을 닫으면 로그인도 사라짐(sessionStorage)
let ADM=null;
function admSheet(){const pw=sessionStorage.ynPw;if(pw)return admLoad(pw);
  show(`<div class="sh"><h2>관리자</h2><div class="act"><button onclick="hideSheet()">✕</button></div></div><div class="sec" style="border-top:0">
   <input id="apw" type="password" autocomplete="current-password" placeholder="관리자 비밀번호" onkeydown="if(event.key==='Enter')admLogin()" style="width:100%;box-sizing:border-box;border:var(--bw) solid var(--ink);border-radius:12px;padding:10px;font:inherit;font-size:14px">
   <button class="ideab" id="alog" style="margin-top:10px" onclick="admLogin()">로그인</button><div class="src" id="aerr" style="margin-top:8px;color:#c0392b"></div></div>`,"full");setTimeout(()=>$("#apw")&&$("#apw").focus(),100);}
function admLogin(){const pw=$("#apw").value;if(!pw)return;$("#alog").disabled=true;admLoad(pw);}
function admLoad(pw,extra){return fbPost({t:"admin",pw,a:"list",...(extra||{})}).then(o=>{
    if(!o.ok){delete sessionStorage.ynPw;if($("#aerr")){$("#aerr").textContent=o.err||"로그인하지 못했어요";$("#alog").disabled=false;}else admSheet();return;}
    sessionStorage.ynPw=pw;try{localStorage.ynAdmin="1";}catch(e){}ADM=o;admRender();})
  .catch(()=>{if($("#aerr")){$("#aerr").textContent="연결하지 못했어요";$("#alog").disabled=false;}});}
function admDone(row,st){admLoad(sessionStorage.ynPw,{a:"done",row,s:st});}
function admOut(){delete sessionStorage.ynPw;ADM=null;hideSheet();alertBox("로그아웃했어요");}
function admRender(){const o=ADM,mx=Math.max(1,...o.visits.map(v=>v[1]));
  show(`<div class="sh"><h2>관리자</h2><div class="meta">누적 방문 ${o.stats.total.toLocaleString()}회 · 오늘 ${o.stats.today.toLocaleString()}회 · 제안 ${o.ideas.length}건 · 이 브라우저는 방문 수에서 빠짐</div><div class="act"><button onclick="admOut()" title="로그아웃">⎋</button><button onclick="hideSheet()">✕</button></div></div>
  <div class="sec" style="border-top:0"><h4>날짜별 방문 (최근 60일)</h4><div style="display:flex;align-items:flex-end;gap:2px;height:70px">${o.visits.map(([d,n])=>`<i title="${d} · ${n}회" style="flex:1;background:#7c4dff;border-radius:2px 2px 0 0;height:${Math.max(2,n/mx*100)}%"></i>`).join("")||'<span class="src">아직 기록이 없어요</span>'}</div></div>
  <div class="sec"><h4>제안 (최근 것부터)</h4>${o.ideas.map(([row,t,k,m,v,st])=>`<div class="admi"><div><span class="tag">${esc(k)}</span> <small>${t}</small>${st?` <b class="st">${esc(st)}</b>`:""}</div><p>${esc(m)}</p>${v?`<small>${String(v).startsWith("#")?`<a href="${esc(String(v).split(" · ")[0])}" onclick="setTimeout(()=>location.reload(),50)">보던 화면</a>`:""} ${esc(String(v).split(" · ")[1]||"")}</small>`:""}
     <div class="admb">${["반영함","검토 중","보류"].map(x=>`<button onclick="admDone(${row},'${x}')">${x}</button>`).join("")}${st?`<button onclick="admDone(${row},'')">표시 지움</button>`:""}</div></div>`).join("")||'<span class="src">아직 제안이 없어요</span>'}</div>`,"full");}
const esc=t=>String(t??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
(function visitPing(){if(!FBON||location.hostname!=="sdgunno1.github.io")return;const d=new Date().toISOString().slice(0,10);try{if(localStorage.ynAdmin==="1"||localStorage.ynVd===d)return;localStorage.ynVd=d;}catch(e){}setTimeout(()=>fbPost({t:"visit"}).catch(()=>{}),3000);})();
function visitStat(){const el=$("#vstat");if(!el||!FBON)return;fetch(FB).then(r=>r.json()).then(o=>{el.textContent=`누적 방문 ${o.total.toLocaleString()}회 · 오늘 ${o.today.toLocaleString()}회 (브라우저당 하루 1회로 셈)${localStorage.ynAdmin==="1"?" · 이 브라우저는 관리자라 안 셈":""}`;}).catch(()=>{});}
function ideaSheet(){setTab("info");
  show(`<div class="sh"><h2>개선 제안</h2><div class="meta">불편한 점, 틀린 자료, 있었으면 하는 기능을 알려 주세요</div><div class="act"><button onclick="hideSheet()">✕</button></div></div>
  <div class="sec" style="border-top:0">${FBON?`<div class="seg" id="ik">${["기능 제안","오류 신고","자료가 틀려요","기타"].map((k,i)=>`<button class="${i?"":"on"}" onclick="$$('#ik button').forEach(b=>b.classList.remove('on'));this.classList.add('on')">${k}</button>`).join("")}</div>
   <textarea id="im" maxlength="1000" rows="6" placeholder="예) 출퇴근 시간에 버스도 넣어 주세요 / ○○아파트 위치가 실제와 달라요" style="width:100%;margin-top:10px;box-sizing:border-box;border:var(--bw) solid var(--ink);border-radius:12px;padding:10px;font:inherit;font-size:14px;resize:vertical"></textarea>
   <input id="ihp" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px" aria-hidden="true">
   <div class="src" style="margin:6px 0 10px">이름·전화번호 같은 개인정보는 적지 마세요. 보던 화면 위치(지도 좌표)가 함께 전달돼요. 답장은 블로그에 개선 소식으로 올려요.</div>
   <button class="ideab" id="isend" onclick="ideaSend()">보내기</button>`:`<div class="src">제안 받기 준비 중이에요. 그동안은 블로그 댓글로 알려 주세요.</div><a class="ideab" style="display:block;text-align:center;text-decoration:none" href="https://blog.naver.com/sdgunno11" target="_blank">블로그로 가기</a>`}</div>`,"full");}
function ideaSend(){const m=$("#im").value.trim();if(m.length<2)return alertBox("내용을 적어 주세요");const b=$("#isend");b.disabled=true;b.textContent="보내는 중…";
  const k=($("#ik .on")||{}).textContent||"기타",v=location.hash+(S.sel!=null&&AP[S.sel]?" · "+AP[S.sel].name:"");
  fbPost({t:"idea",k,m,v,hp:$("#ihp").value}).then(o=>{if(!o.ok)throw 0;alertBox("고맙습니다! 잘 받았어요");hideSheet();}).catch(()=>{b.disabled=false;b.textContent="보내기";alertBox("보내지 못했어요. 잠시 뒤 다시 해 주세요");});}
// 내 위치: 브라우저에서만 쓰고 어디에도 보내거나 저장하지 않음
const gMe=L.layerGroup().addTo(map);
function goMe(auto){if(!navigator.geolocation){if(!auto)alertBox("이 브라우저는 위치를 지원하지 않아요");return;}
  navigator.geolocation.getCurrentPosition(p=>{const la=p.coords.latitude,lo=p.coords.longitude;
    if(la<33||la>38.7||lo<124.5||lo>131){if(!auto)alertBox("국내 위치에서만 쓸 수 있어요");return;}
    gMe.clearLayers();L.circleMarker([la,lo],{radius:8,color:"#fff",weight:3,fillColor:"#2563eb",fillOpacity:1,interactive:false}).addTo(gMe);
    map.setView([la,lo],Math.max(map.getZoom(),14));},
   ()=>{if(!auto)alertBox("브라우저에서 위치 권한을 허용해 주세요");},{enableHighAccuracy:false,timeout:8000,maximumAge:600000});}
// 마커 재사용: 같은 키·같은 모양이면 그대로 두고, 화면에서 빠진 것만 지움
function syncM(g,C,items){const seen=new Set();
  for(const it of items){seen.add(it.k);let m=C.get(it.k);
    if(m&&m._h===it.h&&g.hasLayer(m)){if(m.options.zIndexOffset!==(it.z||0))m.setZIndexOffset(it.z||0);continue;}
    if(m)g.removeLayer(m);
    m=L.marker(it.ll,{icon:L.divIcon({className:"",html:it.h,iconSize:null}),zIndexOffset:it.z||0,interactive:!!it.c});m._h=it.h;
    if(it.c)m.on("click",it.c);if(it.t)m.bindTooltip(it.t);g.addLayer(m);C.set(it.k,m);}
  C.forEach((m,k)=>{if(!seen.has(k)){g.removeLayer(m);C.delete(k);}});}
const CD=new Map(),CA=new Map(),CP=new Map(),CC=new Map();
const SZ=10;   // 이보다 작게 보면 시도 단위
function drawD(){
  const it=[];
  if(map.getZoom()<SZ&&SIDOS.length){SIDOS.forEach(o=>{const m=o.med[sk()];
    it.push({k:"s"+o.s,ll:[o.lat,o.lng],h:`<div class="db sd"><b>${o.s}</b><span>${m==null?"거래 적음":eokM(m)}</span></div>`,c:()=>map.setView([o.lat,o.lng],SZ+1)});});return syncM(gD,CD,it);}
  const bD=map.getBounds().pad(.3);
  LEAF.forEach(l=>{if(!bD.contains([l.lat,l.lng]))return;
    let cls,val;
    if(S.layer==="price"){const m=l.med[sk()];val=m==null?"거래 적음":eokM(m);cls=fitCls(m,l);if(S.fit&&cls!=="in")cls+=" na";}
    else if(S.layer==="grade"){val=l.g?l.g+"급지":"거래 적음";cls=l.g?"g"+l.g:"na";}
    else{const c=l.r&&l.r.main[LAYERS[S.layer][2]];val=c?c.v:"-";cls=c?"t"+c.t:"na";}
    it.push({k:l.i,ll:[l.lat,l.lng],h:`<div class="db ${cls}"><b>${l.n}</b><span>${val}</span></div>`,z:l.napt,c:()=>openLeaf(l)});
  });
  syncM(gD,CD,it);
}
function aptOk(a){const p=aptP(a)/10000,f=fitCls(aptP(a),LEAF[a.li]);
  if(p<S.pmin||(S.pmax<40&&p>S.pmax))return false;if(a.cnt.all<S.nmin)return false;
  if(S.hh&&!(a.K&&a.K[0]>=S.hh))return false;if(S.cm&&S.work){const c=commute(a);if(c==null||c>S.cm)return false;}
  if((S.fit||S.hide.out)&&f==="out")return false;if(S.fit&&f!=="in")return false;
  if(S.hide.old&&a.age>30)return false;if(S.hide.ap&&a.q>1)return false;if(S.hide.few&&a.cnt.all<3)return false;return true;}
const AMAX=matchMedia("(max-width:820px)").matches?140:200;
function drawA(){
  const it=[];if(map.getZoom()<AZ||S.hide.all)return syncM(gA,CA,it);
  const b=map.getBounds().pad(0.1),placed=[];let dots=0,labels=0;
  viewApts(b).filter(a=>b.contains([a.lat,a.lng])&&ageOk(a)&&aptP(a)!=null&&aptOk(a))
   .sort((x,y)=>(y.i===S.sel)-(x.i===S.sel)||(S.fav.has(y.key)-S.fav.has(x.key))||y.cnt.all-x.cnt.all).slice(0,AMAX*2).forEach(a=>{
    const p=aptP(a),cls=fitCls(p,LEAF[a.li])+(S.sel===a.i?" sel":"")+(S.fav.has(a.key)?" fav":"")+(a.q>1?" ap":"");
    // 겹침 정리: 화면에서 이미 놓인 가격표와 겹치면 작은 점으로
    const pt=map.latLngToContainerPoint([a.lat,a.lng]),bx=[pt.x-27,pt.y-40,pt.x+27,pt.y-4],hit=placed.some(q=>bx[0]<q[2]&&bx[2]>q[0]&&bx[1]<q[3]&&bx[3]>q[1]);
    if(hit&&S.sel!==a.i){if(dots++<AMAX)it.push({k:"d"+a.i,ll:[a.lat,a.lng],h:`<div class="amd ${cls}"></div>`,z:-1,c:()=>openApt(a)});return;}
    if(labels++>=AMAX)return;placed.push(bx);
    it.push({k:a.i,ll:[a.lat,a.lng],h:`<div class="am ${cls}"><b>${eokM(p)}</b><small>${a.age?a.age+"년차":""}</small></div>`,z:S.sel===a.i?5000:a.cnt.all,c:()=>openApt(a)});
  });
  syncM(gA,CA,it);
}
function drawDev(){
  gDev.clearLayers();if(!S.dev)return;const z=map.getZoom(),vb=map.getBounds().pad(.2);
  RAIL.forEach((r,i)=>{const run=r.st.includes("운행")&&!r.st.includes("공사"),wk=r.st.includes("공사"),col=run?"#4c6ef5":wk?"#7048e8":"#c2255c",
      sty=run?{dashArray:null}:wk?{dashArray:"12 7"}:{dashArray:"3 8"},w=z<11?4:5;
    r.lines.forEach(l=>{L.polyline(l,{color:"#fff",weight:w+4,opacity:.95,lineCap:"round",interactive:false}).addTo(gDev);
      L.polyline(l,{color:col,weight:w,opacity:.95,lineCap:"round",...sty}).bindTooltip(`${r.n} (${r.st})`,{sticky:true}).on("click",()=>openRail(i)).addTo(gDev);});
    if(z<10)return;const L0=r.lines.reduce((a,b)=>b.length>a.length?b:a),m=L0[Math.floor(L0.length/2)];if(!vb.contains(m))return;
    const tag=run?"운행":wk?"공사중":"계획";
    L.marker(m,{icon:L.divIcon({className:"",html:`<div class="dvr" style="--c:${col}"><i>${tag}</i>${r.short}${r.open?`<small>${r.open}</small>`:""}</div>`,iconSize:null}),zIndexOffset:6000}).on("click",()=>openRail(i)).addTo(gDev);});
  // 예정역(OSM 위치) — 12단계~ 점, 13단계~ 이름
  if(z>=12){const RC={};RAIL.forEach(r=>RC[r.n]=r);RSTN.forEach(([nm,la,lo,ln])=>{if(!vb.contains([la,lo]))return;const r=RC[ln]||{},wk=(r.st||"").includes("공사"),col=wk?"#7048e8":"#c2255c";
    L.marker([la,lo],{icon:L.divIcon({className:"",html:`<div class="dvs" style="--c:${col}"><b></b>${z>=13?`<span>${nm}<small>${(m=>m&&!/착공|사업기간|다름/.test(r.open)?m[0]+" 예정":"예정")((r.open||"").match(/20\d\d(\.\d+)?/))}</small></span>`:""}</div>`,iconSize:null}),zIndexOffset:5800})
     .bindTooltip(`${nm}역(예정) · ${r.short||ln}${r.open?" · 개통 목표 "+r.open:""}`).on("click",()=>{const i=RAIL.indexOf(r);if(i>=0)openRail(i);}).addTo(gDev);});}
  // 제5차 국가철도망 구축계획(안) 신규사업 — 공식 문서의 시·종점만 잇는 개략선
  PLAN5.forEach(p=>{const ll=p.pts.map(x=>[x[1],x[2]]),tip=`제5차 국가철도망 구축계획(안) · ${p.n}<br><small>2026.12.4 공청회 계획안(고시 전) · 시·종점을 이은 개략선, 실제 노선 아님</small>`;
    L.polyline(ll,{color:"#fff",weight:8,opacity:.9,interactive:false}).addTo(gDev);
    L.polyline(ll,{color:"#f76707",weight:4,opacity:.95,dashArray:"1 7",lineCap:"round"}).bindTooltip(tip,{sticky:true}).addTo(gDev);
    if(z>=8){const a=ll[0],b=ll[ll.length-1],m=[(a[0]+b[0])/2,(a[1]+b[1])/2];if(vb.contains(m))L.marker(m,{icon:L.divIcon({className:"",html:`<div class="dvr" style="--c:#f76707"><i>5차(안)</i>${p.n}</div>`,iconSize:null}),zIndexOffset:5900}).bindTooltip(tip).addTo(gDev);}
    if(z>=11)p.pts.forEach(x=>L.circleMarker([x[1],x[2]],{radius:4,color:"#f76707",weight:2,fillColor:"#fff",fillOpacity:1,interactive:false}).addTo(gDev));});
  const tb=[];TOWN.map((d,i)=>[d,i]).sort((x,y)=>y[0].area-x[0].area).forEach(([d,i])=>{const big=d.area>=3e6;
    (d.poly?L.polygon(d.poly,{color:"#e8366e",weight:z<12?2:2.6,opacity:.95,dashArray:"3 5",fillColor:"#ff6b9a",fillOpacity:z<13?.2:.07}):L.circle([d.lat,d.lng],{radius:d.r,color:"#e8366e",weight:2,dashArray:"3 5",fillColor:"#ff6b9a",fillOpacity:.15})).bindTooltip(`${d.n} · ${d.stage}`,{sticky:true}).on("click",()=>openTown(i)).addTo(gDev);
    if(!(big&&z>=10||d.area>=1e6&&z>=11||z>=13)||!vb.contains([d.lat,d.lng]))return;
    const nm=z>=12?d.n:d.n.replace(/ ?(공공주택지구|도시개발구역|택지개발지구|지구)$/,"");
    const pt=map.latLngToContainerPoint([d.lat,d.lng]),hw=nm.length*6.5+6,bx=[pt.x-hw,pt.y-17,pt.x+hw,pt.y+17];if(tb.some(q=>bx[0]<q[2]&&bx[2]>q[0]&&bx[1]<q[3]&&bx[3]>q[1]))return;tb.push(bx);
    L.marker([d.lat,d.lng],{icon:L.divIcon({className:"",html:`<div class="dvt">${nm}<small>${d.stage}</small></div>`,iconSize:null}),zIndexOffset:big?5500:5000}).on("click",()=>openTown(i)).addTo(gDev);
  });
}
// ── 택지지구 토지이용계획(LH, 브이월드 데이터 API LT_C_LHBLPN): 13레벨 이상 + 개발호재 켬일 때만, 화면 칸(0.02°)별로 한 번만 부름 ──
const gLU=L.layerGroup().addTo(map),LUC={},LUCELL=.02;
const LUCAT=[["공동",/공동주택|아파트|주상복합|연립|임대주택|도시형/,"#f5d76e"],["단독",/단독|주거|근린주택|블록형/,"#f6ad6a"],["상업",/상업|근린생활|업무|준주거|주유소|자족|판매|숙박|의료/,"#f28d96"],
 ["학교",/학교|유치원|교육|대학/,"#8fb1da"],["공원",/공원|녹지|광장|하천|유수지|저류|수변|경관/,"#9fd47f"],["도로",/도로|보행|주차|철도|교통|정류/,"#ece3e3"],["산업",/산업|물류|공장|연구|유통/,"#c8b08c"],["공공",/./,"#cdbde3"]];
const luCat=t=>LUCAT.find(c=>c[1].test(t||""))||LUCAT[LUCAT.length-1];
function vwJ(u){return new Promise(res=>{const cb="_vj"+(++_wn),sc=document.createElement("script");const to=setTimeout(()=>{delete window[cb];sc.remove();res(null);},12000);
  window[cb]=d=>{clearTimeout(to);delete window[cb];sc.remove();res(d&&d.response);};sc.src=u+"&callback="+cb;sc.onerror=()=>{clearTimeout(to);delete window[cb];sc.remove();res(null);};document.body.appendChild(sc);});}
function inTown(y,x){return TOWN.some(d=>{if(!d.poly)return km({lat:y,lng:x},d)*1000<=d.r;const rings=[];(function f(a){if(typeof a[0][0]==="number")rings.push(a);else a.forEach(f);})(d.poly);
  let c=false;rings.forEach(r=>{for(let i=0,j=r.length-1;i<r.length;j=i++){const [yi,xi]=r[i],[yj,xj]=r[j];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)c=!c;}});return c;});}
async function luCell(k){const [i,j]=k.split(",").map(Number),x0=j*LUCELL,y0=i*LUCELL,out=[];
  for(let pg=1;pg<=4;pg++){const r=await vwJ(`https://api.vworld.kr/req/data?service=data&request=GetFeature&version=2.0&format=json&errorformat=json&size=1000&page=${pg}&geometry=true&attribute=true&crs=EPSG:4326&data=LT_C_LHBLPN&geomFilter=BOX(${x0},${y0},${x0+LUCELL},${y0+LUCELL})&domain=https://sdgunno1.github.io&key=${VK}`);
    if(!r||r.status!=="OK")break;r.result.featureCollection.features.forEach(f=>{const c=f.geometry.coordinates;let sy=0,sx=0,n=0;c[0][0].forEach(([x,y])=>{sy+=y;sx+=x;n++;});
      if(inTown(sy/n,sx/n))out.push({t:f.properties.blocktype,z:f.properties.zonename,g:c.map(pl=>pl.map(rg=>rg.map(([x,y])=>[y,x]))),c:[sy/n,sx/n]});});
    if(pg>=+r.page.total)break;}
  return out;}
function drawLU(){gLU.clearLayers();const z=map.getZoom();if(!S.dev||z<13)return;const b=map.getBounds();
  for(let i=Math.floor(b.getSouth()/LUCELL);i<=Math.floor(b.getNorth()/LUCELL);i++)for(let j=Math.floor(b.getWest()/LUCELL);j<=Math.floor(b.getEast()/LUCELL);j++){
    const k=i+","+j,cb=L.latLngBounds([i*LUCELL,j*LUCELL],[(i+1)*LUCELL,(j+1)*LUCELL]);if(!TOWN.some(d=>cb.contains([d.lat,d.lng])||(d.poly&&L.polygon(d.poly).getBounds().intersects(cb))))continue;
    if(!LUC[k]){LUC[k]=luCell(k).then(v=>{LUC[k]=v;drawLU();});continue;}if(LUC[k].then)continue;
    LUC[k].forEach(f=>{const c=luCat(f.t);L.polygon(f.g,{color:"#ffffff",weight:z<15?.6:1,fillColor:c[2],fillOpacity:z<15?.75:.85}).bindTooltip(`${f.t} · ${f.z}`,{sticky:true}).addTo(gLU);
      if(z>=16&&c[0]!=="도로")L.marker(f.c,{interactive:false,icon:L.divIcon({className:"",html:`<div class="lul">${f.t.replace(/용지$/,"")}</div>`,iconSize:null})}).addTo(gLU);});}
}
// ── 학원가(소상공인시장진흥공단 상가정보 입시·교과학원 좌표를 밀도로 묶은 영역) ──
const gAca=L.layerGroup().addTo(map);
let ACAG=null;const gAcaP=L.layerGroup().addTo(map);
function drawAca(){const it=[];gAcaP.clearLayers();if(!S.aca)return syncM(gAca,CC,it);
  if(!ACAG){ACAG="…";fetch("data/acad.json").then(r=>r.json()).then(d=>{ACAG=d;drawAca();}).catch(()=>{ACAG=[];});}if(!Array.isArray(ACAG))return syncM(gAca,CC,it);
  const z=map.getZoom(),b=map.getBounds().pad(.15),min=z<10?400:z<11?200:z<12?90:z<13?30:z<14?12:8;
  ACAG.forEach(([la,lo,n,dn,sg,rg,sd,rs,h])=>{if(n<min||!b.contains([la,lo]))return;const tier=n>=200?"a4":n>=80?"a3":n>=30?"a2":"a1",col={a4:"#e8590c",a3:"#f76707",a2:"#fd9a3c",a1:"#fcc419"}[tier];
    if(z>=12&&h.length>2)L.polygon(h,{color:col,weight:1.5,opacity:.95,fillColor:col,fillOpacity:z>=15?.28:.42,interactive:false}).addTo(gAcaP);
    const rk=rs<=3?`${sd} ${rs}위`:rg<=3?`${sg.split(" ").pop()} ${rg}위`:"",nm=z<13?dn+" ":"";
    it.push({k:"a"+la+","+lo,ll:[la,lo],z:3000+n,h:`<div class="acg ${tier}"><b>${nm}${n.toLocaleString()}개</b>${rk&&(z>=12||rs<=3)?`<small>${rk}</small>`:""}</div>`,
      t:`${dn} 학원가 · 입시·교과학원 ${n.toLocaleString()}곳 (${sg} ${rg}위 · ${sd} ${rs}위) · 소상공인시장진흥공단 상가정보`,c:()=>map.fitBounds(L.latLngBounds(h),{maxZoom:16,padding:[60,60]})});});
  syncM(gAca,CC,it);}
// ── 청약·분양(청약홈 분양정보, 한국부동산원) ──
const gApl=L.layerGroup().addTo(map);let APL=null;
const ymd=s=>s?new Date(s+"T00:00:00+09:00"):null,dday=d=>Math.ceil((d-Date.now())/864e5);
function aplSt(r){const sp=ymd(r[10]),en=ymd(r[11]),an=ymd(r[12]),now=Date.now();
  if(sp&&now<sp)return ["pre",`접수 D-${dday(sp)}`];if(en&&now<en.getTime()+864e5)return ["on","접수 중"];if(an&&now<an.getTime()+864e5)return ["ann","발표 대기"];return ["end","청약 마감"];}
function drawApl(){if(!S.apl)return syncM(gApl,CP,[]);if(!APL){APL=[];getJ("data/apply.json").then(d=>{APL=d;const n=d.rows.filter(r=>aplSt(r)[0]!=="end").length;$("#cApl").textContent=`청약 ${n}`;drawApl();});return;}if(!APL.rows)return;
  const z=map.getZoom(),b=map.getBounds().pad(.2),it=[];APL.rows.forEach((r,i)=>{if(!b.contains([r[3],r[4]]))return;const [k,t]=aplSt(r);if((k==="end"&&z<AZ)||z<SZ)return;
    if(z<12){it.push({k:i,ll:[r[3],r[4]],z:k==="end"?3000:8000,h:`<div class="apld ${k}"></div>`,t:`청약 ${t} · ${r[1].replace(/\(.*?\)/g,"")}`,c:()=>openApl(i)});return;}
    const nm=r[1].replace(/\(.*?\)/g,"").trim();it.push({k:i,ll:[r[3],r[4]],z:k==="end"?3000:8000,h:`<div class="apl ${k}${r[5]>1?" ap":""}"><b><em>청약</em>${t}</b>${z>=AZ?`<span>${nm.length>14?nm.slice(0,14)+"…":nm}</span>`:""}</div>`,c:()=>openApl(i)});});
  syncM(gApl,CP,it);}
function aplSheet(){if(!APL||!APL.rows){setTimeout(aplSheet,300);if(!APL)drawApl();return;}const o={on:0,pre:1,ann:2,end:3};
  const rows=APL.rows.map((r,i)=>[r,i,aplSt(r)]).sort((a,b)=>o[a[2][0]]-o[b[2][0]]||(a[0][10]||"").localeCompare(b[0][10]||"")*(a[2][0]==="end"?-1:1));
  show(`<div class="sh"><h2>청약·분양</h2><div class="meta">최근 180일 모집공고 · 전국 ${rows.length}곳 (청약홈 ${APL.asOf} 받음)</div><div class="act"><button onclick="hideSheet()">✕</button></div></div>
  <div class="sec list" style="border-top:0">${rows.map(([r,i,[k,t]])=>`<div onclick="map.setView([${r[3]},${r[4]}],14);openApl(${i})"><span><span class="tag apl-t ${k}">${t}</span> ${r[1].replace(/\(.*?\)/g,"")}<small style="display:block;color:#888;margin-top:2px">${r[2].split(" ").slice(0,3).join(" ")} · ${(r[8]||0).toLocaleString()}세대</small></span><span style="white-space:nowrap;color:#888;font-size:12px">${(r[10]||"").slice(5).replace("-",".")}</span></div>`).join("")}</div>`,"full");
  if(!S.apl){S.apl=true;drawApl();}}
function spBox(r){const m=r[16];if(!m||!m.sp)return "";const [gen,sp,nw,lf,bb,mc,op,ins,yg,tr,etc]=m.sp,pub=r[7]==="국민",pc=incPct(),D=S.dual;
  // [유형, 세대수, 우선 %, 일반 % (맞벌이 아닐 때/맞벌이)] — 청약홈 특별공급 안내 기준
  const T=pub?[["신혼부부",nw,D?120:100,D?140:130],["생애최초",lf,D?120:100,D?140:130],["신생아",bb,D?120:100,D?150:140],["다자녀",mc,D?130:120,null],["노부모",op,D?130:120,null],["청년",yg,140,null]]
             :[["신혼부부",nw,D?120:100,D?160:140],["생애최초",lf,130,160],["신생아",bb,130,160],["다자녀",mc,null,null],["노부모",op,null,null]];
  const rows=T.filter(t=>t[1]>0).map(([n,c,a,b])=>`<tr><td>${n}</td><td>${c}세대</td><td>${a==null?"소득기준 없음":pc<=a?"✅ 우선":b&&pc<=b?"🟡 일반":"❌ 초과"}</td></tr>`).join("");
  return `<div style="margin-top:12px"><h4 style="margin:0 0 6px">공급 세대수</h4><div class="sm2">일반 ${gen}세대 · 특별공급 ${sp}세대${m.amt.length?` · 분양가(최고가 기준) ${eokM(m.amt[0])}${m.amt[1]!==m.amt[0]?"~"+eokM(m.amt[1]):""}`:""}</div>
   <table class="tr"><tr><th>특별공급</th><th>세대</th><th>내 소득 ${pc}% (${S.hm||3}인${D?"·맞벌이":""})</th></tr>${rows}${ins?`<tr><td>기관추천</td><td>${ins}세대</td><td>추천기관 선정</td></tr>`:""}</table>
   ${ins?`<div class="fit na" style="margin-top:8px;font-size:12px;line-height:1.6"><b>중소기업 다니면 기관추천도 보세요.</b> 기관추천 물량 일부를 지방중소벤처기업청이 중소기업 근로자에게 추천해요. 예: 경기지방중소벤처기업청 공고(2026.12.17.) — 중소기업 재직 합산 5년 이상 또는 같은 회사 3년 이상, 고용보험 가입, 무주택세대구성원. 단지마다 추천 공고가 따로 나요. <a href="https://mss.go.kr/site/gyeonggi/ex/bbs/View.do?cbIdx=323&bcIdx=1073402&parentSeq=1073402" target="_blank">공고 예시</a></div>`:""}
   <div class="src">내 소득 % = 내 예산의 가구 연봉 ÷ 12 ÷ 2025년도 도시근로자 ${S.hm||3}인 가구 월평균소득(청약홈 게시 기준). ${pub?"공공(국민)주택":"민영주택"} 기준표로 판정했어요. 자산·청약통장·무주택 기간 등 다른 조건과 정확한 소득 기준은 모집공고로 확인하세요.</div></div>`;}
function openApl(i){const r=APL.rows[i],[k,t]=aplSt(r),d=s=>s?s.replace(/-/g,".").slice(2):"-";
  show(hdr(r[1],`<span class="tag apl-t ${k}">${t}</span> ${r[6]}${r[7]?" · "+r[7]:""} · ${r[8].toLocaleString()}세대${r[15]?" · 분양가상한제":""}`)+
  `<div class="sec" style="border-top:0"><table class="tr"><tr><td>공급 위치</td><td>${r[2]}</td></tr><tr><td>모집공고일</td><td>${d(r[9])}</td></tr><tr><td>청약 접수</td><td>${d(r[10])} ~ ${d(r[11])}</td></tr>
   <tr><td>당첨자 발표</td><td>${d(r[12])}</td></tr><tr><td>입주 예정</td><td>${r[13]?r[13].slice(0,4)+"."+r[13].slice(4):"-"}</td></tr></table>
   ${spBox(r)}
   ${r[5]>1?`<div class="fit na" style="margin-top:10px;font-size:12px">주소가 '○○동 일원'처럼 넓게 적혀 있어 지도 위치는 동 중심 근사예요.</div>`:""}
   <a class="btn g" style="background:#7048e8" href="${r[14]}" target="_blank">청약홈에서 모집공고 보기</a>
   <div class="src" style="margin-top:8px">출처: 한국부동산원 청약홈 분양정보(공공데이터포털, ${APL.asOf} 받음). 일정·자격은 반드시 모집공고 원문으로 확인하세요.</div></div>`,"peek");}
function redraw(){
  const z=map.getZoom();
  if(z<AZ){map.addLayer(gD);drawD();syncM(gA,CA,[]);$("#hint").textContent=`${LAYERS[S.layer][1]} · 확대하면 단지별 시세`;}
  else{map.removeLayer(gD);drawA();$("#hint").textContent="단지별 최근 실거래가 · 점선 = 위치 근사";}
  drawDev();drawLU();drawApl();drawAca();drawStn();drawJob();drawSch();drawReg();drawBase();
}
let _rq=0;const redrawSoon=()=>{if(_rq)return;_rq=requestAnimationFrame(()=>{_rq=0;redraw();});};map.on("moveend",redrawSoon);map.on("moveend",setZone);setTimeout(setZone,0);map.on("moveend",()=>{const c=map.getCenter();history.replaceState(null,"",`#${c.lat.toFixed(4)},${c.lng.toFixed(4)},${map.getZoom()}${S.dev?",dev":""}`);});

// ── 생활시설(소상공인시장진흥공단 상가정보) — 크게 확대(16단계~)했을 때만 ──
const PC={cv:["🏪","편의점"],mt:["🛒","슈퍼마켓"],cf:["☕","카페"],ph:["💊","약국"],hp:["🏥","병원"],cl:["🩺","내과·소아과"]},PG={cv:"cv",mt:"mt",cf:"cf",ph:"ph",hp:"hp",cl:"hp"};
const gPoi=L.layerGroup().addTo(map),CPo=new Map(),PT={};let PIX=null;
function drawPoi(){const it=[],on=S.poi;if(!on.size||map.getZoom()<16)return syncM(gPoi,CPo,it);
  if(!PIX){PIX="…";getJ("data/poi/index.json").then(d=>{PIX=new Set(d);drawPoi();}).catch(()=>{PIX=new Set();});}if(!(PIX instanceof Set))return syncM(gPoi,CPo,it);
  const b=map.getBounds().pad(.1),need=[];
  for(let i=Math.floor(b.getSouth()*20);i<=Math.floor(b.getNorth()*20);i++)for(let j=Math.floor(b.getWest()*20);j<=Math.floor(b.getEast()*20);j++){const k=i+"_"+j;
    if(!PIX.has(k))continue;if(!PT[k]){PT[k]="…";getJ(`data/poi/${k}.json`).then(d=>{PT[k]=d;drawPoi();}).catch(()=>{PT[k]=[];});}if(Array.isArray(PT[k]))need.push(PT[k]);}
  for(const t of need)for(const [c,la,lo,nm] of t){if(!on.has(PG[c])||!b.contains([la,lo]))continue;const [ic,cn]=PC[c];
    it.push({k:c+la+","+lo,ll:[la,lo],z:500,h:`<div class="lf ${c}">${ic}</div>`,t:`${esc(nm)} · ${cn}`,c:()=>{if(S.sel!=null)goPlace(la,lo,nm,ic);}});if(it.length>=500)break;}
  syncM(gPoi,CPo,it);}
function tPoi(k){S.poi.has(k)?S.poi.delete(k):S.poi.add(k);localStorage.ynPoi=JSON.stringify([...S.poi]);drawPoi();openPop("near");if(S.poi.has(k)&&map.getZoom()<16)alertBox("지도를 더 확대하면(16단계~) 보여요");}
map.on("moveend",drawPoi);setTimeout(drawPoi,0);
// ── 학교·통학구역 ──
const gSch=L.layerGroup().addTo(map),gHak=L.layerGroup().addTo(map),gReg=L.layerGroup().addTo(map);
function needSch(){const n=S.near;
  if(n.e&&map.getZoom()>=13){if(!HAKGU)HAKGU=[];const b=map.getBounds();
    for(let y=Math.floor(b.getSouth()*2)-1;y<=Math.floor(b.getNorth()*2);y++)for(let x=Math.floor(b.getWest()*2)-1;x<=Math.floor(b.getEast()*2);x++){const k=y+"_"+x;if(HKT[k])continue;HKT[k]=1;
      getJ("data/hakgu/"+k+".json").then(h=>{h.forEach(h=>{let a=90,b=0,c=-90,d=-999;h[2].forEach(r=>r.forEach(([y,x])=>{a=Math.min(a,y);b=Math.max(b,x);c=Math.max(c,y);d=d===-999?x:Math.min(d,x);}));h.bb=L.latLngBounds([a,d],[c,b]);});HAKGU.push(...h);drawSch();}).catch(()=>{});}}
  if((n.e||n.m||n.h)&&!SCHOOLS){SCHOOLS=[];getJ("data/school.json").then(x=>{SCHOOLS=x;drawSch();});}}
function drawSch(){gSch.clearLayers();gHak.clearLayers();needSch();const z=map.getZoom(),bd=map.getBounds().pad(.1),n=S.near;
  if(n.e&&z>=13)(HAKGU||[]).forEach(h=>{if(!bd.intersects(h.bb))return;
    (h._p||(h._p=L.polygon(h[2],{color:"#2f9e44",weight:h[1]?1:1.3,opacity:.55,dashArray:h[1]?"4 4":null,fillColor:"#40c057",fillOpacity:h[1]?.02:.04,smoothFactor:1.5})
     .bindTooltip("🎒 "+h[0].join(" · ")+(h[1]?" (공동)":""),{sticky:true}))).addTo(gHak);});
  if(z<14)return;
  (SCHOOLS||[]).forEach(([nm,lv,la,lo,ty,sp,cr])=>{if(!n[lv]||!bd.contains([la,lo]))return;const hot=sp&&sp!=="특성화고";
    const t={e:"초",m:"중",h:"고"}[lv],lab=z>=15||hot?nm.replace(/(초등학교|중학교|고등학교)$/,m=>m[0]):"";
    L.marker([la,lo],{icon:L.divIcon({className:"",html:`<div class="sch ${lv}${hot?" sp":""}"><i>${t}</i>${lab}${sp?`<em>${sp}</em>`:""}</div>`,iconSize:null}),zIndexOffset:hot?300:-200}).bindTooltip(`${nm} (${ty==="사"?"사립":ty==="국"?"국립":"공립"}${sp?" · "+sp:""})${cr?" · 눌러서 진학 실적":""}`).on("click",()=>schPop(nm,lv,la,lo,ty,sp,cr)).addTo(gSch);});}
// 졸업생 진로(교육부 학교알리미 공시)
function schPop(nm,lv,la,lo,ty,sp,cr){const fd=ty==="사"?"사립":ty==="국"?"국립":"공립",pc=(x,g)=>g?(x/g*100).toFixed(1)+"%":"-";
  const row=(t,x,g,c)=>`<div class="crw"><span>${t}</span><b style="--w:${g?Math.min(100,x/g*100):0}%;--c:${c}"><i></i></b><em>${x.toLocaleString()}명 · ${pc(x,g)}</em></div>`;
  let b="";if(cr&&lv==="m"){const [g,sci,fl,ja,ge,tk,art,mei,jg]=cr,top=sci+fl+ja;
    b=`<div class="crh">졸업 ${g.toLocaleString()}명 · <b>과학고·외고·국제고·자사고 ${pc(top,g)}</b></div>${row("과학고",sci,g,"#e8590c")}${row("외고·국제고",fl,g,"#f08c00")}${row("자사고",ja,g,"#d6336c")}${row("일반고",ge,g,"#4c6ef5")}${row("특성화고",tk,g,"#868e96")}${art+mei+jg?row("예·체·마이스터·자공고",art+mei+jg,g,"#adb5bd"):""}`;}
  else if(cr&&lv==="h"){const [g,u4,u2,ab,job]=cr;
    b=`<div class="crh">졸업 ${g.toLocaleString()}명 · <b>4년제 대학 ${pc(u4,g)}</b></div>${row("4년제 대학",u4,g,"#4c6ef5")}${row("전문대학",u2,g,"#15aabf")}${row("국외 진학",ab,g,"#7048e8")}${row("취업",job,g,"#868e96")}<div class="crn">나머지는 '기타'(재수·진로 미정 등)로 공시돼요.</div>`;}
  else b=`<div class="crn">${lv==="e"?"초등학교는 진학 실적 공시가 없어요.":"이 학교의 졸업생 진로 공시를 찾지 못했어요."}</div>`;
  L.popup({maxWidth:300,className:"crp"}).setLatLng([la,lo]).setContent(`<div class="crt">${esc(nm)} <small>${fd}${sp?" · "+sp:""}</small></div>${b}<div class="crs">출처: 교육부 학교알리미 ${META.careerYr||""}년 공시(졸업생 진로 현황)</div>`).openOn(map);}
function drawReg(){gReg.clearLayers();if(!S.pol.reg)return;
  LEAF.forEach(l=>{if(!l.reg||!l.poly)return;L.polygon(l.poly,{color:l.reg===1?"#dc2626":"#d97706",weight:1.5,dashArray:l.reg===2?"6 5":null,fillColor:l.reg===1?"#ef4444":"#f59e0b",fillOpacity:.07,interactive:false}).addTo(gReg);});}
// ── 오른쪽 메뉴(필터·주변·정책·숨김) ──
let POP=null;const pop=$("#pop");
const seg=(arr,cur,fn)=>`<div class="seg">${arr.map(([v,t])=>`<button class="${v===cur?"on":""}" onclick="${fn}('${v}')">${t}</button>`).join("")}</div>`;
const opt=(on,txt,fn,tip="")=>`<div class="opt ${on?"on":""}" onclick="${fn}" title="${tip}">${txt}</div>`;
function fSize(v){S.size=v;$("#cSize").textContent=SIZES.find(x=>x[0]===v)[1];redraw();openPop("filter");}
function fAge(v){S.age=v;redraw();openPop("filter");}
function fN(v){S.nmin=+v;redraw();openPop("filter");}
function fHH(v){S.hh=+v;redraw();railState();openPop("filter");}
function fCM(v){S.cm=+v;redraw();railState();openPop("filter");}
function fFit(v){S.fit=v==="1";redraw();openPop("filter");}
function fReset(){S.size="84";S.age="0";S.nmin=0;S.fit=false;S.pmin=0;S.pmax=40;S.hh=0;S.cm=0;$("#cSize").textContent="84㎡형";redraw();openPop("filter");}
const prTxt=()=>S.pmin===0&&S.pmax>=40?"전체":`${S.pmin}억~${S.pmax>=40?"":S.pmax+"억"}`;
function openPop(k){POP=k;pop.className="pop show"+(k==="filter"?"":" menu");let h="";const n=S.near,p=S.pol,hd=S.hide;
  if(k==="filter")h=`<h5>면적</h5>${seg(SIZES,S.size,"fSize")}
   <h5>최근 실거래가 <em id="prT">${prTxt()}</em></h5>
   <div class="dual"><div class="tr"><i id="prB"></i></div><input type="range" id="pr0" min="0" max="40" step="0.5" value="${S.pmin}"><input type="range" id="pr1" min="0" max="40" step="0.5" value="${S.pmax}"></div>
   <div class="seg" style="justify-content:space-between;font-size:11px;color:#9ca3af"><span>0</span><span>10억</span><span>20억</span><span>30억</span><span>최대</span></div>
   <h5>입주</h5>${seg(AGES,S.age,"fAge")}
   <h5>세대수</h5>${seg([["0","전체"],["300","300+"],["500","500+"],["1000","1,000+"]],String(S.hh),"fHH")}
   ${S.work?`<h5>출퇴근 <em>${S.work.n.slice(0,10)}</em></h5>${seg([["0","전체"],["30","30분"],["45","45분"],["60","60분 이내"]],String(S.cm),"fCM")}`:""}
   ${S.bon?`<h5>내 예산</h5>${seg([["0","전체"],["1","예산 안만"]],S.fit?"1":"0","fFit")}`:""}
   <div class="pfoot"><button onclick="fReset()">↺ 초기화</button><button onclick="closePop()">닫기</button></div>`;
  if(k==="near")h=opt(S.sub,"지하철","tg('sub')")+opt(S.job,"큰 회사","tg('job')")+opt(n.e,"초등학교 · 통학구역","tn('e')",`한국교육시설안전원 ${SCH_DT}`)+opt(n.m,"중학교","tn('m')")+opt(n.h,"고등학교","tn('h')")+opt(S.aca,"학원가","S.aca=!S.aca;drawAca();openPop('near')","소상공인시장진흥공단 상가정보, 입시·교과학원 밀집 영역")+opt(S.zone,"상권(상업지역)","tZone()","국토부 용도지역 중 상업지역, 확대(14단계~) 시 표시")+opt(S.apl,"청약·분양","S.apl=!S.apl;drawApl();openPop('near')","청약홈 분양정보, 최근 180일 공고")+`<h5 style="margin:8px 4px 2px">생활시설 <small style="font-weight:400;color:#9ca3af">크게 확대 시</small></h5>`+["cv","mt","cf","ph","hp"].map(k=>opt(S.poi.has(k),PC[k][0]+" "+(k==="hp"?"병원·소아과":PC[k][1]),`tPoi('${k}')`,"소상공인시장진흥공단 상가(상권)정보")).join("");
  if(k==="policy")h=opt(p.reg,"규제지역","tp('reg')","투기과열지구·조정대상지역, __REGASOF__ 국토부 발표 기준")+opt(S.dev,"개발호재","setDev(!S.dev);openPop('policy')")+`<div class="opt dis">토지거래허가 <small>준비 중</small></div><div class="opt dis">정비구역 <small>준비 중</small></div>`;
  if(k==="hide")h=opt(hd.out,"예산 초과","th('out')")+opt(hd.old,"30년 넘은 단지","th('old')")+opt(hd.few,"거래 3건 미만","th('few')")+opt(hd.ap,"위치 근사 단지","th('ap')")+opt(hd.all,"단지 가격 모두","th('all')");
  pop.innerHTML=h;$$("#rbar button").forEach(b=>b.classList.toggle("open",b.dataset.p===k));
  if(k==="filter"){const r0=$("#pr0"),r1=$("#pr1"),bar=()=>{$("#prB").style.left=S.pmin/40*100+"%";$("#prB").style.right=(100-S.pmax/40*100)+"%";$("#prT").textContent=prTxt();};
    const on=e=>{let a=+r0.value,b=+r1.value;if(a>b){if(e.target===r0)a=b;else b=a;r0.value=a;r1.value=b;}S.pmin=a;S.pmax=b;bar();};
    [r0,r1].forEach(r=>{r.oninput=on;r.onchange=()=>{redraw();railState();};});bar();}
  railState();}
function closePop(){POP=null;pop.className="pop";$$("#rbar button").forEach(b=>b.classList.remove("open"));}
function tg(k){k==="sub"?setSub(!S.sub):setJob(!S.job);openPop("near");}
function tZone(){S.zone=!S.zone;localStorage.ynZone=S.zone?"1":"0";setZone();openPop("near");if(S.zone&&map.getZoom()<14)alertBox("지도를 더 확대하면 상업지역이 보여요");}
function tn(k){S.near[k]=!S.near[k];drawSch();openPop("near");}
function tp(k){S.pol[k]=!S.pol[k];drawReg();openPop("policy");}
function th(k){S.hide[k]=!S.hide[k];redraw();openPop("hide");}
function railState(){const a={filter:S.size!=="84"||S.age!=="0"||S.nmin>0||S.hh>0||S.cm>0||S.fit||S.pmin>0||S.pmax<40,
  near:S.poi.size>0||S.zone||S.aca||S.apl||S.sub||S.job||S.near.e||S.near.m||S.near.h,policy:S.pol.reg||S.dev,hide:Object.values(S.hide).some(Boolean)};
  $$("#rbar button").forEach(b=>b.classList.toggle("act",!!a[b.dataset.p]));}
$$("#rbar button").forEach(b=>b.onclick=()=>POP===b.dataset.p?closePop():openPop(b.dataset.p));
map.on("click",closePop);

// ── 시트 ──
const sheet=$("#sheet"),SB=$("#sbody");
function show(html,size="peek"){SB.innerHTML=html;sheet.className=size;SB.scrollTop=0;}
// 단지 → 장소: 직선 거리선과 도보 시간(직선 × 1.3, 시속 4.5km 가정)을 그리고 두 곳이 다 보이게 이동
const gPl=L.layerGroup().addTo(map);
function goPlace(la,lo,n,ic){const a=AP[S.sel];if(!a)return;gPl.clearLayers();
  const d=km(a,{lat:la,lng:lo}),wk=Math.round(d*1.3/4.5*60),lab=`${dist(d)}${d<=3?` · 도보 약 ${wk}분`:""}`;
  L.polyline([[a.lat,a.lng],[la,lo]],{color:"#7c4dff",weight:3,dashArray:"6 6",interactive:false}).addTo(gPl);
  L.marker([la,lo],{zIndexOffset:9500,interactive:false,icon:L.divIcon({className:"",html:`<div class="plc"><b>${ic} ${n}</b><span>${lab}</span></div>`,iconSize:null})}).addTo(gPl);
  const mob=innerWidth<=820;map.fitBounds(L.latLngBounds([[a.lat,a.lng],[la,lo]]),{maxZoom:16,paddingTopLeft:[60,90],paddingBottomRight:mob?[60,innerHeight*.55]:[440,60]});}
function goSchool(nm){const go=()=>{const a=AP[S.sel];if(!a)return;const b=nm.replace(/초$/,"");
  const c=(SCHOOLS||[]).filter(x=>x[1]==="e"&&(x[0]===b+"초등학교"||x[0].startsWith(b+"초"))).sort((p,q)=>km(a,{lat:p[2],lng:p[3]})-km(a,{lat:q[2],lng:q[3]}))[0];
  if(c)goPlace(c[2],c[3],c[0].replace("초등학교","초"),"🎒");else alertBox("학교 위치를 찾지 못했어요");};
  if(SCHOOLS&&SCHOOLS.length)go();else getJ("data/school.json").then(x=>{SCHOOLS=x;go();});}
function hideSheet(){gPl.clearLayers();sheet.className="";S.sel=null;drawA();setTab("map");}
$("#grab").onclick=()=>{sheet.className=sheet.className==="full"?"peek":"full";};
const regTxt=l=>l.reg===1?' · <span style="color:#b03a2e">규제지역<small style="color:#8a83a0"> (__REGASOF__ 국토부 발표)</small></span>':l.reg===2?' · <span style="color:#b37900">일부 규제(확인 필요)</span>':"";
const km=(a,b)=>{const r=Math.PI/180,h=Math.sin((b.lat-a.lat)*r/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin((b.lng-a.lng)*r/2)**2;return 12742*Math.asin(Math.sqrt(h));};
const workL=()=>S.work;
const workTxt=l=>{const w=workL();return w?` · 직장까지 직선 ${km(l,w).toFixed(0)}km`:"";};
function hdr(t,m,extra=""){return `<div class="sh"><h2>${t}</h2><div class="meta">${m}</div><div class="act">${extra}<button onclick="hideSheet()">✕</button></div></div>`;}
function indicators(l){
  if(!l.r)return '<div class="src">KOSIS 지표 없음</div>';
  const nm=["일자리 자족도","천 명당 학원","녹지 비율","10만 명당 문화시설","주민 평균 급여"],tn=["상위","중간","하위"];
  return '<div class="ind">'+l.r.main.map((c,i)=>`<div>${nm[i]}</div><div><b>${c.v}</b><span class="tier t${c.t}">${tn[c.t]}</span></div>`).join("")+"</div>"+
   '<details><summary>관심사별 자세히</summary>'+Object.entries(l.r.detail).map(([k,rows])=>`<div style="margin-top:6px"><b>${k}</b><table>${rows.map(r=>`<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join("")}</table></div>`).join("")+"</details>"+
   (l.r.blog?`<a class="btn o" href="${l.r.blog.u}" target="_blank">📝 블로그 임장기: ${l.r.blog.t}</a>`:"");
}
// 출퇴근 추정: 직장 1.5km 안 역에서 출발해 지하철 그래프(역 × 노선, 환승 5분)를 최단거리로 펼친 뒤, 단지 1.5km 안 역까지 걷기를 더함
let CM=null,CMK="";
function commuteBase(){const w=S.work;if(!w)return null;const k=w.lat+","+w.lng;if(CMK===k)return CM;CMK=k;
  const st=TRANSIT.stations,sl=TRANSIT.sl,NL=64,dist={},adj={},add=(u,v,c)=>{(adj[u]=adj[u]||[]).push([v,c]);};
  TRANSIT.g.forEach(([i,j,li,m])=>{add(i*NL+li,j*NL+li,m);add(j*NL+li,i*NL+li,m);});
  const grp={};st.forEach((s,i)=>{const g=grp[s[0]]=grp[s[0]]||[];g.push(i);});
  Object.values(grp).forEach(g=>{const nodes=[];g.forEach(i=>(sl[i]||[]).forEach(li=>nodes.push(i*NL+li)));nodes.forEach(u=>nodes.forEach(v=>{if(u!==v)add(u,v,5);}));});
  const walk=k=>k*1.3/4.5*60,q=[];
  st.forEach((s,i)=>{const k=km(w,{lat:s[1],lng:s[2]});if(k<=1.5)(sl[i]||[]).forEach(li=>{const u=i*NL+li;dist[u]=walk(k);q.push(u);});});
  const done=new Set();while(q.length){let bi=0;for(let t=1;t<q.length;t++)if(dist[q[t]]<dist[q[bi]])bi=t;const u=q.splice(bi,1)[0];if(done.has(u))continue;done.add(u);
    (adj[u]||[]).forEach(([v,c])=>{const nd=dist[u]+c;if(dist[v]==null||nd<dist[v]){dist[v]=nd;q.push(v);}});}
  const best={};Object.entries(dist).forEach(([u,d])=>{const i=Math.floor(u/NL);if(best[i]==null||d<best[i])best[i]=d;});CM=best;return CM;}
function commute(a){const w=S.work;if(!w)return null;const B=commuteBase();if(a._cmk===CMK)return a._cm;const walk=k=>k*1.3/4.5*60;
  let m=km(a,w)<=1.5?walk(km(a,w)):Infinity;TRANSIT.stations.forEach((s,i)=>{if(B[i]==null)return;const k=km(a,{lat:s[1],lng:s[2]});if(k<=1.5)m=Math.min(m,B[i]+walk(k));});
  a._cmk=CMK;a._cm=isFinite(m)?Math.round(m/5)*5:null;return a._cm;}
function nearStn(a){let best=null,bd=1e9;TRANSIT.stations.forEach(([n,la,lo])=>{const k=km(a,{lat:la,lng:lo});if(k<bd){bd=k;best=[n,la,lo];}});return best?{n:best[0],lat:best[1],lng:best[2],d:bd}:null;}
function nearDev(l){const l0=l;
  const out=[];TOWN.forEach((d,i)=>{const k=km(l0,d);if(k<=5)out.push(`<div onclick="openTown(${i})"><span>🏗️ ${d.n} <small style="color:#888">${d.stage}</small></span><span>약 ${k.toFixed(1)}km</span></div>`);});  RAIL.forEach((r,i)=>{let best=1e9;r.lines.forEach(l=>l.forEach(p=>{const k=km(l0,{lat:p[0],lng:p[1]});if(k<best)best=k;}));
    if(best<=5)out.push(`<div onclick="openRail(${i})"><span>🚆 ${r.n} <small style="color:#888">${r.st}</small></span><span>약 ${best.toFixed(1)}km</span></div>`);});
  return out.length?`<div class="list">${out.join("")}</div><div class="src">직선거리. 택지지구 단계는 국토교통부 택지정보(2026-10 고시 기준), 철도는 노선 위치만.</div>`:'<div class="src">5km 안 개발호재 없음</div>';
}
function bars(vals,lab,col,fmt){const W=340,H=96,pl=30,pb=16,n=vals.length,v=vals.map(x=>x||0),mx=Math.max(...v.map(Math.abs),1),neg=v.some(x=>x<0),z=neg?6+(H-pb-6)/2:H-pb,bw=(W-pl-4)/n;
  let g=`<line x1="${pl}" x2="${W}" y1="${z}" y2="${z}" stroke="#ccc"/>`;v.forEach((x,i)=>{const h=Math.abs(x)/mx*(neg?(H-pb-6)/2:H-pb-6);g+=`<rect x="${pl+i*bw+1}" y="${x>=0?z-h:z}" width="${Math.max(1,bw-2)}" height="${h}" fill="${typeof col==="function"?col(x):col}" rx="1.5"/>`;});
  lab.forEach(([i,t])=>g+=`<text x="${pl+i*bw}" y="${H-3}" font-size="9" fill="#888">${t}</text>`);g+=`<text x="${pl-3}" y="10" font-size="9" fill="#888" text-anchor="end">${fmt(mx)}</text>`;
  return `<svg viewBox="0 0 ${W} ${H}" width="100%">${g}</svg>`;}
function leafFlow(l){const M=META.months,lab=M.map((m,i)=>[i,m]).filter(([i,m])=>m.endsWith("01")).map(([i,m])=>[i,m.slice(2,4)+"."+m.slice(4)]);
  const m84=l.m84||[],pts=m84.map((v,i)=>v==null?null:[i,v]).filter(Boolean),mn=Math.min(...pts.map(p=>p[1])),mx=Math.max(...pts.map(p=>p[1]));
  const W=340,H=110,pl=38,bw=(W-pl-4)/M.length,y=v=>8+(H-26)*(1-(v-mn)/((mx-mn)||1));
  const line=pts.length>2?`<svg viewBox="0 0 ${W} ${H}" width="100%"><text x="${pl-3}" y="${y(mx)+3}" font-size="9" text-anchor="end" fill="#888">${eokM(mx)}</text><text x="${pl-3}" y="${y(mn)+3}" font-size="9" text-anchor="end" fill="#888">${eokM(mn)}</text>
   <polyline fill="none" stroke="#4c6ef5" stroke-width="2" points="${pts.map(([i,v])=>`${pl+i*bw+bw/2},${y(v)}`).join(" ")}"/>${lab.map(([i,t])=>`<text x="${pl+i*bw}" y="${H-3}" font-size="9" fill="#888">${t}</text>`).join("")}</svg>`:'<div class="src">84㎡형 월별 거래가 적어 그래프를 그리지 않았어요</div>';
  const jr=l.jmed&&l.med["84"]?Math.round(l.jmed/l.med["84"]*100):null;
  const mg=l.mig,ml=META.migYm||[],mg12=mg?mg.m.slice(-12).reduce((s,x)=>s+(x||0),0):null;
  const yr=YEAR,sup=l.sup||{},sy=[yr,yr+1,yr+2,yr+3].map(y=>[y,sup[y]||0]);
  return `<div class="sec"><h4>시장 흐름</h4>
   <div class="sm2">84㎡형 월별 중위가 (3년)</div>${line}
   <div class="sm2">월별 거래량 (해제 제외, 모든 면적)</div>${bars(l.vol||[],lab,"#91a7ff",m=>Math.round(m)+"건")}
   <div class="facts" style="margin-top:8px"><div><small>84㎡형 전세가율</small><b>${jr!=null?jr+"%":"-"}</b><small>${l.jmed?"전세 중위 "+eokM(l.jmed):"전세 거래 적음"}</small></div>
    <div><small>최근 12개월 순이동</small><b style="color:${mg12>0?"#087f5b":"#c92a2a"}">${mg12!=null?(mg12>0?"+":"")+mg12.toLocaleString()+"명":"-"}</b><small>${mg?(mg.lv==="시"?mg.n+" 전체 값":"전입 − 전출"):"자료 없음"}</small></div></div>
   ${mg?`<div class="sm2">월별 순이동 (${ml[0].slice(2,4)}.${ml[0].slice(4)}~${ml[ml.length-1].slice(2,4)}.${ml[ml.length-1].slice(4)})</div>${bars(mg.m,ml.map((m,i)=>[i,m]).filter(([i,m])=>m.endsWith("01")).map(([i,m])=>[i,m.slice(2,4)+"년"]),x=>x>=0?"#63e6be":"#ffa8a8",m=>Math.round(m).toLocaleString())}`:""}
   <div class="sm2">입주 예정 세대수 (청약홈 모집공고 기준)</div><div class="supy">${sy.map(([y,n])=>`<div><b>${n?n.toLocaleString():"-"}</b><small>${y}년</small></div>`).join("")}</div>
   <div class="src">거래량·중위가: 국토교통부 매매 실거래 · 전세가율: 전월세 실거래(월세 0원) 중위 ÷ 매매 중위(최근 1년) · 순이동: 통계청 KOSIS 시군구별 순이동자수 · 입주 예정: 청약홈 분양정보의 공급세대수(조합원분 등 청약 외 물량 빠짐, ${META.supAsOf} 받음)</div></div>`;}
function openLeaf(l){
  S.sel=null;const k=sk(),m=l.med[k],fc=fitCls(m,l),b=budget(l.reg>0,!(l.m??1));
  const top=l.top||[];
  show(hdr(`${l.s} ${l.f}`,`${gTxt(l)} 단지 ${l.napt}곳 · 1년 거래 ${l.nn.all.toLocaleString()}건${regTxt(l)}${workTxt(l)}`)+
  `<div class="sec" style="border-top:0"><div class="kv">${[["59","59㎡형"],["84","84㎡형"],["L","대형"]].map(([x,t])=>`<div><div class="sm">${t} 중위</div><div class="big" style="font-size:19px">${eokM(l.med[x])}</div><div class="sm">${l.nn[x]}건</div></div>`).join("")}</div>
   ${S.bon?"":"<!--"}<div class="fit ${fc}" style="margin-top:10px">내 최대 집값 <b>${eok(b.max)}</b>${m==null?"":fc==="in"?" → 중위가 기준 예산 안":" → 중위가가 "+eok(m/10000-b.max)+" 더 높아요"}</div>${S.bon?"":"-->"}</div>
   ${leafFlow(l)}
   <div class="sec"><h4>거래 많은 단지</h4><div class="list">${top.map(([gi,nm,umd,p])=>`<div onclick="goApt(${gi},${l.i})"><span>${nm} <small style="color:#888">${umd}</small></span><span>${eokM(p)}</span></div>`).join("")}</div></div>
   <div class="sec"><h4>주변 개발호재 <span class="tag">철도 노선은 실제 위치</span></h4>${nearDev(l)}</div>
   <div class="sec"><h4>지역 지표</h4>${indicators(l)}</div>
   <div class="sec src">출처: 국토교통부 실거래가 상세(${META.start.slice(0,4)}.${META.start.slice(4)}~${META.end.slice(0,4)}.${META.end.slice(4)}, 해제 거래 제외) · 통계청 KOSIS</div>`);
}
async function goApt(i,li){if(!AP[i]&&li!=null)await loadLeaf(li);const a=AP[i];if(!a)return;map.setView([a.lat,a.lng],15);openApt(a);}
function chart(T,fa,J){
  const W=340,H=160,pl=38,pb=18,ts=T.filter(t=>fa==="all"||Math.floor(t.a)==fa),js=(J||[]).filter(t=>fa==="all"||Math.floor(t.a)==fa);if(!ts.length)return "";
  const ps=ts.map(t=>t.p).concat(js.map(t=>t.p)),lo=Math.min(...ps)*.95,hi=Math.max(...ps)*1.05,x=d=>pl+(W-pl-6)*(d-HD0)/(365-HD0),y=p=>6+(H-pb-6)*(1-(p-lo)/(hi-lo||1));
  let g="";for(let k=0;k<=3;k++){const p=lo+(hi-lo)*k/3;g+=`<line x1="${pl}" x2="${W}" y1="${y(p)}" y2="${y(p)}" stroke="#eee"/><text x="${pl-3}" y="${y(p)+3}" font-size="9" text-anchor="end" fill="#888">${eokM(p)}</text>`;}
  for(let d=HD0;d<365;d+=183)g+=`<text x="${x(d)}" y="${H-3}" font-size="9" fill="#888">${dstr(d).slice(2,7)}</text>`;
  g+=`<line x1="${x(0)}" x2="${x(0)}" y1="4" y2="${H-pb}" stroke="#ddd" stroke-dasharray="3 3"/>`;
  return `<svg viewBox="0 0 ${W} ${H}" width="100%">${g}${js.map(t=>`<circle cx="${x(t.d)}" cy="${y(t.p)}" r="2.4" fill="#20c997" fill-opacity=".55"/>`).join("")}${ts.map(t=>t.x?`<path d="M${x(t.d)-3},${y(t.p)-3}l6,6m0,-6l-6,6" stroke="#c0392b" stroke-width="1.5"/>`:t.r?`<circle cx="${x(t.d)}" cy="${y(t.p)}" r="3.2" fill="#fff" stroke="#f08c00" stroke-width="1.6"/>`:`<circle cx="${x(t.d)}" cy="${y(t.p)}" r="3" fill="#4c6ef5" fill-opacity=".7"/>`).join("")}</svg>
  <div class="lg"><span><i style="background:#4c6ef5"></i>매매</span><span><i style="border:1.6px solid #f08c00;background:#fff"></i>직거래</span>${js.length?'<span><i style="background:#20c997"></i>전세</span>':""}<span style="color:#c0392b">✕ 해제</span><span>점선 오른쪽 = 최근 1년</span></div>`;
}
function toggleFav(i){const k=AP[i].key;S.fav.has(k)?S.fav.delete(k):S.fav.add(k);localStorage.setItem("ynFav2",JSON.stringify([...S.fav]));openApt(AP[i],window._fa,true);drawA();}
function dist(d){return d<1?Math.round(d*1000)+"m":d.toFixed(1)+"km";}
function nearestDev(a){let best=null;RAIL.forEach(r=>r.lines.forEach(l=>l.forEach(p=>{const k=km(a,{lat:p[0],lng:p[1]});if(!best||k<best.d)best={n:r.n,d:k,ic:"🚆",lat:p[0],lng:p[1]};})));
  TOWN.forEach(t=>{const k=km(a,t);if(!best||k<best.d)best={n:t.n.replace(/ ?(공공주택지구|도시개발구역|택지개발지구|지구)$/,""),d:k,ic:"🏗️",lat:t.lat,lng:t.lng};});return best&&best.d<=5?best:null;}
function focusApt(a){if(!a||a.lat==null)return;const sz=map.getSize(),pt=map.latLngToContainerPoint([a.lat,a.lng]),mob=innerWidth<=820;
  if(mob){const top=sz.y*.08+60,bot=sz.y*.42;if(pt.y<top||pt.y>bot||pt.x<30||pt.x>sz.x-30)map.panBy([pt.x-sz.x/2,pt.y-sz.y*.27],{animate:true});}
  else{const right=sz.x-440;if(pt.x>right-30||pt.x<40||pt.y<80||pt.y>sz.y-40)map.panBy([pt.x-(right/2),pt.y-sz.y/2],{animate:true});}}
function openApt(a,fa,keep){
  if(S.sel!==a.i)gPl.clearLayers();S.sel=a.i;if(!keep)setTimeout(()=>focusApt(a),80);const l=LEAF[a.li],areas={};a.T.forEach(t=>{const k=Math.floor(t.a);areas[k]=(areas[k]||0)+1;});
  const keys=Object.keys(areas).sort((x,y)=>areas[y]-areas[x]);
  if(fa==null)fa=(S.size!=="all"&&keys.find(k=>band(+k)===S.size))||keys[0];window._fa=fa;
  const ts=a.T.filter(t=>fa==="all"||Math.floor(t.a)==fa),okA=ts.filter(t=>!t.x),ok=okA.filter(t=>t.d>=0),last=okA[0],md=med(ok.map(t=>t.p));
  const pk=okA.reduce((m,t)=>!m||t.p>m.p?t:m,null),drop=last&&pk?Math.round((last.p/pk.p-1)*100):null;
  const js=a.J.filter(t=>t.d>=0&&(fa==="all"||Math.floor(t.a)==fa)),jmd=med(js.map(t=>t.p)),jr=jmd&&md?Math.round(jmd/md*100):null;
  const K=a.K,cm=S.work?commute(a):null;
  const b=budget(l.reg>0,!(l.m??1)),fc=last?fitCls(last.p,l):"na",need=last?Math.max(0,last.p/10000-b.cash):0;
  const q=encodeURIComponent(`${l.f} ${a.umd} ${a.name} 매물`);
  const st=nearStn(a),jb=nearJobs(a)[0],dv=nearestDev(a),ap=a.q>1?"≈":"";
  const es=a.es||[];
  const PQ=(la,lo,n,ic)=>`onclick='goPlace(${la},${lo},${JSON.stringify(n).replace(/'/g,"")},"${ic}")'`;
  const chips=[es.length?`<span class="ic" title="배정 초등학교 위치 보기 (통학구역: 한국교육시설안전원 ${SCH_DT})" onclick='goSchool(${JSON.stringify(es[0]).replace(/'/g,"")})'>🎒 ${es.slice(0,2).join("·")}${es.length>2?" 외":""}</span>`:"",st?`<span class="ic" title="역 위치 보기(직선거리)" ${PQ(st.lat,st.lng,st.n+"역","🚇")}>🚇 ${st.n} ${ap}${dist(st.d)}</span>`:"",
    jb?`<span class="ic" title="사업장 위치 보기 (10km 안 가장 큰 사업장)" ${PQ(jb.j[5],jb.j[6],jb.j[0].replace(/\(주\)|주식회사|㈜/g,"").trim(),"🏢")}>🏢 ${jb.j[0].replace(/\(주\)|주식회사|㈜/g,"").trim().slice(0,10)} ${dist(jb.d)}</span>`:"",
    dv?`<span class="ic" title="위치 보기 (가까운 개발호재)" ${PQ(dv.lat,dv.lng,dv.n,dv.ic)}>${dv.ic} ${dv.n.slice(0,10)} ${dist(dv.d)}</span>`:""].join("");
  const gap=last?last.p/10000-b.max:0;
  show(hdr(a.name,`${gTxt(l)} ${l.f} ${a.umd} · ${a.age?a.age+"년차":""}${l.reg>0?' · <span title="투기과열지구·조정대상지역 (__REGASOF__ 국토부 발표 기준)">🔒</span>':""}${a.q>1?' · <span title="지도 위치는 근사">📍≈</span>':""}`,`<button onclick="toggleFav(${a.i})">${S.fav.has(a.key)?"★":"☆"}</button>`)+
  `<div class="sec" style="border-top:0"><div class="tabs">${keys.slice(0,4).map(k=>`<button class="${k==fa?"on":""}" onclick="openApt(AP[${a.i}],'${k}',1)">${k}㎡</button>`).join("")}<button class="${fa==="all"?"on":""}" onclick="openApt(AP[${a.i}],'all',1)">전체</button></div>
   <div class="kv"><div><div class="big">${last?eokM(last.p):"-"}</div><div class="sm">${last?dstr(last.d).slice(2)+" · "+last.fl+"층":""}</div></div><div class="sm" style="padding-bottom:6px">중위 <b>${eokM(md)}</b> · ${ok.length}건</div></div>
   ${chart(a.T,fa,a.J)}
   <div class="facts">${pk&&last?`<div><small>3년 최고가 대비</small><b>${drop===0?"최고가":drop+"%"}</b><small>최고 ${eokM(pk.p)} (${dstr(pk.d).slice(2,7)})</small></div>`:""}
    <div><small>전세가율</small><b>${jr!=null?jr+"%":"-"}</b><small>${jmd?"전세 중위 "+eokM(jmd)+" · "+js.length+"건":"1년 전세 거래 없음"}</small></div>
    ${K?`<div><small>단지 규모</small><b>${K[0].toLocaleString()}세대</b><small>${K[1]}개동 · 최고 ${K[4]}층${K[3]?" · 주차 "+(K[3]/K[0]).toFixed(1)+"대/세대":""}</small></div>`:`<div><small>단지 규모</small><b>-</b><small>공동주택관리정보에 없음</small></div>`}
    ${S.work?`<div><small>출퇴근(${S.work.n.slice(0,8)})</small><b>${cm!=null?"약 "+cm+"분":"-"}</b><small>${cm!=null?"지하철 기준 추정":"근처에 역이 없어요"}</small></div>`:""}</div>
   <div class="icrow">${chips}</div></div>
   <div class="sec">${last&&S.bon?`<div class="fit ${fc}" style="display:flex;justify-content:space-between;align-items:center"><span>💰 내 예산 <b>${eok(b.max)}</b></span><b>${fc==="in"?"✅ 가능":"❌ "+eok(gap)+" 부족"}</b></div>
     <div style="margin-top:8px;font-size:13px">🏦 대출 <b>${eok(need)}</b> → 월 <b>${Math.round(need*PAY[4])}만</b> <span class="sm">(4%·30년)</span></div>`:""}
     <a class="btn g" href="https://search.naver.com/search.naver?query=${q}" target="_blank">🏠 매물 보기 (네이버)</a></div>
   <div class="sec"><details><summary>📋 실거래 내역</summary><table class="tr"><tr><th>계약일</th><th>㎡</th><th>층</th><th>가격</th></tr>${ts.slice(0,40).map(t=>`<tr class="${t.x?"cx":""}"><td>${dstr(t.d).slice(2)}${t.r?' <span class="tag ex">직거래</span>':""}</td><td>${Math.floor(t.a)}</td><td>${t.fl}</td><td>${eokM(t.p)}</td></tr>`).join("")}</table>
     <div class="src">직거래는 중개 없이 당사자끼리 신고한 거래라 시세와 다를 수 있어요.</div></details>
   ${js.length?`<details><summary>🔑 전세 실거래 (1년)</summary><table class="tr"><tr><th>계약일</th><th>㎡</th><th>보증금</th></tr>${js.slice().sort((x,y)=>y.d-x.d).slice(0,30).map(t=>`<tr><td>${dstr(t.d).slice(2)}</td><td>${Math.floor(t.a)}</td><td>${eokM(t.p)}</td></tr>`).join("")}</table></details>`:""}
   ${K?`<details><summary>🏢 단지 정보</summary><table class="tr"><tr><td>세대수</td><td>${K[0].toLocaleString()}세대 (${K[1]}개동)</td></tr><tr><td>사용승인</td><td>${K[2].slice(0,4)}.${K[2].slice(4,6)}</td></tr><tr><td>최고층</td><td>${K[4]}층</td></tr><tr><td>주차</td><td>${K[3]?K[3].toLocaleString()+"대 (세대당 "+(K[3]/K[0]).toFixed(2)+"대)":"-"}</td></tr><tr><td>분양 구분</td><td>${K[5]||"-"}</td></tr></table><div class="src">국토교통부 공동주택관리정보(K-apt). 지번으로 실거래 단지와 맞췄어요.</div></details>`:""}
   <details><summary>📊 ${l.f} 지역 지표</summary>${indicators(l)}</details>
   <details><summary>ℹ️ 출처</summary><div class="src">국토교통부 아파트 매매·전월세 실거래가(✕ = 해제된 거래, 전세 = 월세 0원) · 공동주택관리정보 · 통계청 KOSIS · 국민연금 사업장 · 택지정보 · © OpenStreetMap contributors (ODbL). 거리는 직선, 대출은 30년 원리금균등 추정, 출퇴근은 역까지 걷기(시속 4.5km) + 지하철 역간 거리로 낸 추정(배차 대기 제외, 환승 5분). 가격 전망 없음.</div></details></div>`,keep?sheet.className||"peek":"peek");
  drawA();
}function openTown(i){
  const d=TOWN[i],ha=d.area/1e4;
  show(hdr(`🏗️ ${d.n}`,`${d.t} 택지 · 현재 단계: <b>${d.stage}</b>`)+
  `<div class="sec" style="border-top:0"><h4>공식 단계</h4><table class="tr">${d.dates.map(([s,v])=>`<tr><td>${s}</td><td>${v||'<span class="tag">자료 없음</span>'}</td></tr>`).join("")}
    ${d.chg?`<tr><td>최근 계획 변경</td><td>${d.chg}</td></tr>`:""}</table>
    <div class="src" style="margin-top:6px">준공예정은 계획상 날짜라 바뀔 수 있어요. 토지보상·착공·청약 일정은 이 자료에 없어요.</div></div>
   <div class="sec"><h4>규모</h4><table class="tr"><tr><td>면적</td><td>${ha>=1?Math.round(ha).toLocaleString()+"ha":Math.round(d.area).toLocaleString()+"㎡"}</td></tr>
    <tr><td>계획인구</td><td>${d.pop?d.pop.toLocaleString()+"명":"-"}</td></tr><tr><td>건설호수</td><td>${d.hh?d.hh.toLocaleString()+"호":"-"}</td></tr>
    <tr><td>위치</td><td style="text-align:left">${d.loc}</td></tr></table></div>
   <div class="sec src">출처: 국토교통부·한국국토정보공사 택지정보 지구정보(2026-10 고시 기준, 자료 수정일 ${d.upd}). 가격 전망은 제공하지 않아요.<br>${d.poly?"지도 위 경계: 택지정보 공간자료 지구경계(2026-11-26).":"이 지구는 경계 자료가 없어 동 중심에 면적만큼 원으로 그린 근사예요."}</div>`);
}function openRail(i){
  const r=RAIL[i];
  show(hdr(`🚆 ${r.n}`,`철도 · 지도상 상태: ${r.st}`)+
  `<div class="sec" style="border-top:0"><table class="tr">
    <tr><td>노선 모양</td><td>오픈스트리트맵 선로 자료(실제 위치)</td></tr>
    <tr><td>지도상 상태</td><td>${r.st} <span class="src">(파랑 실선 운행 · 보라 긴 점선 공사 · 자주 짧은 점선 계획)</span></td></tr>
    <tr><td>개통 목표</td><td>${r.open?`<b>${r.open}</b> <a class="src" href="${r.src}" target="_blank" rel="noopener">공식 출처</a>`:'<span class="tag">공식 자료 확인 후 표시</span>'}</td></tr>
    <tr><td>예정역</td><td>${RSTN.filter(x=>x[3]===r.n).map(x=>x[0]).join(" · ")||"-"} <span class="src">(오픈스트리트맵 위치)</span></td></tr>
    <tr><td>근거 계획</td><td>국가철도망 구축계획 · 대도시권 광역교통 시행계획 (확인 후 연결)</td></tr></table>
    <div class="fit na" style="margin-top:10px;font-size:12px">지도상 상태는 오픈스트리트맵 자원봉사자가 입력한 값이라 공식 단계와 다를 수 있어요. 가격 전망은 쓰지 않아요.</div>
    <div class="src" style="margin-top:6px">노선 자료 © OpenStreetMap contributors (ODbL)</div></div>`);
}
function budSheet(){
  show(`<div class="sh"><h2>내 예산</h2><div class="meta">입력값은 이 기기에만 저장되고 서버로 보내지 않아요. 직장 검색어만 브이월드 검색으로 보내요</div><div class="act"><button onclick="hideSheet()">✕</button></div></div>
  <div class="sec form" style="border-top:0">
   <label class="tgl">예산으로 지도 색칠하기<input type="checkbox" id="bon" class="sw" ${S.bon?"checked":""}></label>
   <div class="sm" style="font-size:12px;color:#8a83a0;margin:0 4px 6px">끄면 예산과 상관없이 모든 단지를 같은 색으로 보여 줘요</div>
   <label>가구 연봉(만 원)<input type="number" id="inc" value="${S.inc}" step="500"></label>
   <label>모은 돈(억 원)<input type="number" id="cash" value="${S.cash}" step="0.1"></label>
   <label>생애최초 구입<input type="checkbox" id="first" class="sw" ${S.first?"checked":""}></label>
   <label>가구원 수<select id="hm">${[1,2,3,4,5,6].map(n=>`<option value="${n}" ${S.hm==n?"selected":""}>${n}${n===6?"명 이상":"명"}</option>`).join("")}</select></label>
   <label>맞벌이<input type="checkbox" id="dual" class="sw" ${S.dual?"checked":""}></label>
   <label>신혼(혼인 7년 이내)<input type="checkbox" id="nw" class="sw" ${S.nw?"checked":""}></label>
   <label>2년 안에 출산·입양<input type="checkbox" id="bb" class="sw" ${S.bb?"checked":""}></label>
   <label>자녀 2명 이상<input type="checkbox" id="k2" class="sw" ${S.k2?"checked":""}></label>
   <div class="wk"><div class="wkh">직장 위치${S.work?`<span><b>${S.work.n}</b><button onclick="setWork(null)">지우기</button></span>`:""}</div>
    <input id="workq" placeholder="회사·역·도로명 주소 검색" autocomplete="off"><div id="workres"></div></div>
   <div class="maxbox" id="mbox"></div><div id="polbox"></div></div>`,"full");
  const upd=e=>{if(e&&e.target.id!=="bon")$("#bon").checked=true;S.bon=$("#bon").checked;S.inc=+$("#inc").value||0;S.cash=+$("#cash").value||0;S.first=$("#first").checked;
    S.hm=+$("#hm").value;S.dual=$("#dual").checked;S.nw=$("#nw").checked;S.bb=$("#bb").checked;S.k2=$("#k2").checked;
    localStorage.setItem("ynBud",JSON.stringify({bon:S.bon,inc:S.inc,cash:S.cash,first:S.first,hm:S.hm,dual:S.dual,nw:S.nw,bb:S.bb,k2:S.k2}));renderBud();drawWork();redraw();};
  ["bon","inc","cash","first","hm","dual","nw","bb","k2"].forEach(id=>$("#"+id).addEventListener("input",upd));$("#workq").addEventListener("input",workSearch);renderBud();
}
// 정책 주택구입대출(주택도시기금, 2026-12-20 확인 · 2025.6.27. 이후 계약분 한도). 수도권은 LTV 70%, DTI 60%(금리 상단·30년으로 보수 계산)
const POL_SRC="https://nhuf.molit.go.kr/FP/FP05/FP0503/FP05030101.jsp";
function payPer1(r){const i=r/1200;return 1e4*i/(1-Math.pow(1+i,-360));}
function polLoans(bank){const inc=S.inc,c=S.cash,P=[];
  const add=(n,ok,why,cap,lim,r0,r1,u)=>{if(!ok){P.push(`<div class="pl off"><b>${n}</b><span>${why}</span></div>`);return;}
    const dti=inc*0.6/12/payPer1(r1),loan=Math.min(lim,dti),mx=Math.min(cap,c+loan,c/0.3),ln=Math.max(0,Math.min(loan,mx-c));
    P.push(`<div class="pl ${mx>bank?"up":""}"><b>${n}</b><span>최대 집값 <em>${eok(mx)}</em> · 대출 ${eok(ln)} · 금리 ${r0}~${r1}%</span><small>주택가격 ${cap}억 이하 · 한도 ${lim}억 · LTV 70%(지방 생애최초 80%) · DTI 60%${mx>=cap?" · 주택가격 상한이 한도":""} <a href="${u}" target="_blank">조건 원문</a></small></div>`);};
  const cap1=(S.nw||S.k2)?6:5,lim1=(S.nw||S.k2)?3.2:S.first?2.4:2,inc1=S.nw?8500:(S.first||S.k2)?7000:6000;
  add("내집마련 디딤돌",inc<=inc1,`부부합산 연소득 ${inc1.toLocaleString()}만 원 초과`,cap1,lim1,2.85,4.15,POL_SRC);
  if(S.nw)add("신혼부부전용 구입자금",S.first&&inc<=8500,!S.first?"생애최초 구입만 가능":"부부합산 연소득 8,500만 원 초과",6,3.2,2.55,3.85,"https://nhuf.molit.go.kr/FP/FP05/FP0503/FP05030601.jsp");
  if(S.bb)add("신생아 특례 디딤돌",inc<=(S.dual?20000:13000),`부부합산 연소득 ${S.dual?"2억":"1.3억"} 초과`,9,4,1.8,4.5,"https://nhuf.molit.go.kr/FP/FP05/FP0503/FP05030801.jsp");
  return `<div class="polw"><h4 style="margin:14px 0 6px">정책대출로 보면</h4>${P.join("")}
   <div class="src">은행 대출 기준 최대(위) ${eok(bank)}와 비교해 더 크면 초록색이에요. 공통 조건: 무주택, 순자산 5.11억 원 이하, 전용 85㎡ 이하 등. 한도는 2025.6.27. 이후 계약분 기준(주택도시기금, 2026-12-20 확인). 소득·만기별 세부 금리와 보금자리론 조건은 공식 원문을 확인하지 못해 넣지 않았어요. 실제 가능 여부는 은행 심사로 정해져요.</div></div>`;}
// 청약 특별공급 소득기준: 청약홈 '2025년도 도시근로자 가구원수별 월평균소득'(100%, 원), 6~8인은 LH청약플러스
const UW={1:7533763,2:7533763,3:7533763,4:8802202,5:9326985,6:9906263};
function incPct(){return Math.round(S.inc*1e4/12/UW[Math.min(6,S.hm||3)]*100);}
function renderBud(){
  const b0=budget(false),b1=budget(true),b2=budget(false,true),cb=$("#cBud");cb.textContent=S.bon?`내 예산 ${eok(b0.max)}`:"내 예산 끔";cb.classList.toggle("on2",S.bon);
  const mb=$("#mbox");if(!mb)return;const pb=$("#polbox");if(pb)pb.innerHTML=polLoans(b0.max);
  const byInc=b0.cash+b0.loanCap,byLtv=b0.cash/(1-b0.ltv),top=Math.max(byInc,byLtv,0.01),w=v=>Math.min(100,v/top*100).toFixed(0);
  const bar=(t,v,on)=>`<div class="bar2 ${on?"min":""}">${t} <b style="font-size:14px;color:inherit">${eok(v)}</b>${on?" ← 이게 한도":""}<i><s style="width:${w(v)}%"></s></i></div>`;
  mb.innerHTML=`비규제지역 최대 <b>${eok(b0.max)}</b><br>규제지역 최대 ${eok(b1.max)}${S.first?" (생애최초 70%)":""}<br>지방(수도권 밖) 최대 ${eok(b2.max)}<small style="color:#8a83a0">${S.first?" (생애최초 80%)":""}${b0.dsr>6?" · 6억 상한 없음":""}</small>
   <div style="margin-top:10px;font-size:13px">두 계산 중 <b style="font-size:13px;color:inherit">작은 쪽</b>이 살 수 있는 최대예요(수도권 비규제 기준)</div>
   ${bar("① 연봉(DSR)으로: 모은 돈 "+eok(b0.cash)+" + 대출 "+eok(b0.loanCap),byInc,byInc<=byLtv)}${bar("② LTV "+Math.round(b0.ltv*100)+"%로: 모은 돈 "+eok(b0.cash)+" + 대출 "+eok(byLtv-b0.cash)+" (집값의 "+Math.round(b0.ltv*100)+"%)",byLtv,byLtv<byInc)}
   <div class="src" style="margin-top:8px">${byLtv<byInc?"지금은 모은 돈이 한도예요. 연봉을 올려도 최대가 그대로이고, 모은 돈을 늘려야 올라가요.":"지금은 연봉이 한도예요. 연봉이 오르면 최대도 올라가요."}<br>DSR 40%(스트레스 금리 7%, 30년) 대출 ${eok(b0.dsr)}${b0.dsr>6?" → 수도권 대출 상한 6억 적용":""} · LTV 비규제 ${Math.round(b0.ltv*100)}%/규제 ${S.first?70:40}%</div>`;
}
// 직장 검색: 브이월드 검색 API(장소·도로명 주소), 고른 위치는 이 기기에만 저장
let _wt=0,_wn=0;
function vwSearch(q,type){return new Promise(res=>{const cb="_vw"+(++_wn),sc=document.createElement("script");
  const to=setTimeout(()=>{delete window[cb];sc.remove();res([]);},6000);
  window[cb]=d=>{clearTimeout(to);delete window[cb];sc.remove();const r=d&&d.response;res(r&&r.status==="OK"?r.result.items:[]);};
  sc.src=`https://api.vworld.kr/req/search?service=search&request=search&version=2.0&size=8&format=json&errorformat=json&query=${encodeURIComponent(q)}&type=${type}${type==="address"?"&category=road":""}&key=${VK}&callback=${cb}`;
  sc.onerror=()=>{clearTimeout(to);delete window[cb];sc.remove();res([]);};document.body.appendChild(sc);});}
function workSearch(){clearTimeout(_wt);const q=$("#workq").value.trim(),box=$("#workres");if(q.length<2){box.innerHTML="";return;}
  _wt=setTimeout(async()=>{box.innerHTML='<div class="sm">찾는 중…</div>';
    const [pl,ad]=await Promise.all([vwSearch(q,"place"),vwSearch(q,"address")]);
    const inSdg=it=>{const y=+it.point.y,x=+it.point.x;return y>36.85&&y<38.35&&x>125.9&&x<127.95;};
    const rows=[...pl.filter(inSdg).map(it=>({n:it.title,sub:it.address.road||it.address.parcel,lat:+it.point.y,lng:+it.point.x})),
                ...ad.filter(inSdg).map(it=>({n:(it.address.bldnm||it.address.road).replace(/ \(.*\)$/,""),sub:it.address.road,lat:+it.point.y,lng:+it.point.x}))].filter((r,i,a)=>a.findIndex(o=>o.n===r.n&&o.sub===r.sub)===i).slice(0,10);
    window._wrows=rows;
    box.innerHTML=rows.length?rows.map((r,i)=>`<div onclick="setWork(_wrows[${i}])"><b>${r.n}</b><small>${r.sub||""}</small></div>`).join(""):'<div class="sm">찾지 못했어요</div>';},300);}
function setWork(w){S.work=w?{n:w.n,lat:w.lat,lng:w.lng}:null;w?localStorage.setItem("ynWork",JSON.stringify(S.work)):localStorage.removeItem("ynWork");
  drawWork();redraw();budSheet();if(w)map.setView([w.lat,w.lng],12);}
function drawWork(){gW.clearLayers();const l=workL();if(!l)return;[10,20].forEach(r=>L.circle([l.lat,l.lng],{radius:r*1000,color:"#2563eb",weight:1,fillOpacity:.03,dashArray:"4 4"}).addTo(gW));L.marker([l.lat,l.lng],{icon:L.divIcon({className:"",html:'<div class="wpin">직장</div>',iconSize:null}),zIndexOffset:9000}).addTo(gW);}
function laySheet(){
  show(`<div class="sh"><h2>지도에 표시</h2><div class="meta">구·시 색깔 기준을 하나 고르고, 개발호재를 켜고 끌 수 있어요</div><div class="act"><button onclick="hideSheet()">✕</button></div></div>
  <div class="sec lay" style="border-top:0"><h4>구·시 색깔 기준</h4>${Object.entries(LAYERS).map(([k,v])=>`<label>${v[0]}<small>${v[1]}</small><input type="radio" name="ly" class="sw" value="${k}" ${S.layer===k?"checked":""}></label>`).join("")}</div>
  <div class="sec lay"><h4>땅 쓰임새</h4><label>🏙️ 상업지역(상권)<small>확대하면(14단계~) 도시계획상 상업지역을 분홍으로 칠해요. 국토부 용도지역 공식 자료(브이월드)</small><input type="checkbox" class="sw" id="lZone" ${S.zone?"checked":""}></label></div>
  <div class="sec lay"><h4>개발호재</h4>
   <label>🚆 철도 노선(OSM) + 🏗️ 택지지구(국토부 공식 단계)<small>크게 확대하면 택지 안 토지이용계획(LH)을 용도별 색으로 보여 줘요</small><input type="checkbox" class="sw" id="lDev" ${S.dev?"checked":""}></label>
   <label>🔨 재개발·재건축 정비구역<small>시제품: 서울시·경기도 공식 정비구역 자료 연결</small><span class="tag">준비 중</span></label></div>
  <div class="sec lay"><h4>매물</h4><label>🏠 매물 표시<small>공식 공개 API가 없어 지도에 직접 못 올려요. 단지 화면에서 네이버 검색으로 연결</small><span class="tag off">불가</span></label></div>`,"full");
  $$('input[name=ly]').forEach(r=>r.onchange=()=>{S.layer=r.value;$("#cGrade").classList.toggle("on",S.layer==="grade");if(map.getZoom()>=AZ)map.setZoom(11);else redraw();});
  $("#lDev").onchange=e=>setDev(e.target.checked);
  $("#lZone").onchange=e=>{S.zone=e.target.checked;localStorage.ynZone=S.zone?"1":"0";setZone();};
}
function cmpSheet(ids){if(ids.length<2||ids.length>4){alertBox("2~4곳을 골라 주세요");return;}const A=ids.map(i=>AP[i]),k=S.size==="all"?"84":S.size,C=["#4c6ef5","#f76707","#12b886","#ae3ec9"];
  const row=(t,f)=>`<tr><td>${t}</td>${A.map(a=>`<td>${f(a)}</td>`).join("")}</tr>`;
  const T=a=>a.T.filter(t=>!t.x&&band(t.a)===k),T1=a=>T(a).filter(t=>t.d>=0),J1=a=>a.J.filter(t=>t.d>=0&&band(t.a)===k);
  const mm=a=>{const by={};T(a).forEach(t=>{const q=Math.floor((t.d-HD0)/91);(by[q]=by[q]||[]).push(t.p);});return Object.entries(by).map(([q,v])=>[+q,med(v)]);};
  const all=A.flatMap(a=>mm(a).map(x=>x[1])),lo=Math.min(...all),hi=Math.max(...all),W=340,H=140,pl=38,nq=Math.ceil((365-HD0)/91),x=q=>pl+(W-pl-8)*q/(nq-1||1),y=v=>8+(H-26)*(1-(v-lo)/((hi-lo)||1));
  const svg=all.length?`<svg viewBox="0 0 ${W} ${H}" width="100%"><text x="${pl-3}" y="${y(hi)+3}" font-size="9" text-anchor="end" fill="#888">${eokM(hi)}</text><text x="${pl-3}" y="${y(lo)+3}" font-size="9" text-anchor="end" fill="#888">${eokM(lo)}</text>${A.map((a,j)=>{const p=mm(a).sort((u,v)=>u[0]-v[0]);return `<polyline fill="none" stroke="${C[j]}" stroke-width="2.2" points="${p.map(([q,v])=>x(q)+","+y(v)).join(" ")}"/>`+p.map(([q,v])=>`<circle cx="${x(q)}" cy="${y(v)}" r="2.5" fill="${C[j]}"/>`).join("");}).join("")}
   ${[0,4,8].filter(q=>q<nq).map(q=>`<text x="${x(q)}" y="${H-3}" font-size="9" fill="#888">${dstr(HD0+q*91).slice(2,7)}</text>`).join("")}</svg>`:"";
  const fmtJ=a=>{const s=med(T1(a).map(t=>t.p)),j=med(J1(a).map(t=>t.p));return s&&j?Math.round(j/s*100)+"%":"-";};
  const drop=a=>{const t=T(a);if(!t.length)return "-";const pk=Math.max(...t.map(u=>u.p)),la=t.sort((u,v)=>v.d-u.d)[0].p;return la===pk?"최고가":Math.round((la/pk-1)*100)+"%";};
  show(`<div class="sh"><h2>단지 비교</h2><div class="meta">${k==="L"?"대형":k+"㎡형"} 기준 · 그래프는 3개월 묶음 중위가</div><div class="act"><button onclick="favSheet()">←</button><button onclick="hideSheet()">✕</button></div></div>
  <div class="sec" style="border-top:0"><div class="lg">${A.map((a,j)=>`<span><i style="background:${C[j]}"></i>${a.name}</span>`).join("")}</div>${svg}
  <div style="overflow-x:auto"><table class="tr cmp"><tr><th></th>${A.map((a,j)=>`<th style="color:${C[j]}">${a.name}</th>`).join("")}</tr>
  ${row("위치",a=>LEAF[a.li].n+" "+a.umd)}${row("최근 거래",a=>{const t=T(a)[0];return t?eokM(t.p)+"<br><small>"+dstr(t.d).slice(2)+"</small>":"-";})}${row("1년 중위",a=>eokM(med(T1(a).map(t=>t.p))))}
  ${row("3년 최고가 대비",drop)}${row("전세가율",fmtJ)}${row("1년 거래",a=>T1(a).length+"건")}${row("세대수",a=>a.K?a.K[0].toLocaleString():"-")}${row("연차",a=>a.age?a.age+"년차":"-")}
  ${row("주차/세대",a=>a.K&&a.K[3]?(a.K[3]/a.K[0]).toFixed(2)+"대":"-")}${row("가까운 역",a=>{const s=nearStn(a);return s?s.n+"<br><small>"+dist(s.d)+"</small>":"-";})}${row("배정 초",a=>(a.es||[]).slice(0,2).join("<br>")||"-")}
  ${S.work?row("출퇴근(추정)",a=>{const c=commute(a);return c!=null?"약 "+c+"분":"-";}):""}${row("규제지역",a=>LEAF[a.li].reg?"예":"아니오")}${row("급지",a=>LEAF[a.li].g?LEAF[a.li].g+"급지":"-")}</table></div>
  <div class="src">국토교통부 매매·전월세 실거래, 공동주택관리정보. 거리는 직선, 출퇴근은 지하철 기준 추정. 가격 전망 없음.</div></div>`,"full");}
function alertBox(t){const d=document.createElement("div");d.className="toast";d.textContent=t;document.body.appendChild(d);setTimeout(()=>d.remove(),1800);}
async function favSheet(){
  const keys=[...S.fav],lis=[...new Set(keys.map(k=>LEAF.findIndex(l=>l.c===k.split("|")[0])).filter(i=>i>=0))];
  await Promise.all(lis.map(loadLeaf));
  const list=keys.map(k=>Object.values(AP).find(a=>a.key===k)).filter(Boolean);
  show(`<div class="sh"><h2>관심단지</h2><div class="meta">이 기기에만 저장돼요</div><div class="act"><button onclick="hideSheet()">✕</button></div></div><div class="sec" style="border-top:0">${list.length?`<div class="list cmpl">${list.map(a=>`<div><label><input type="checkbox" class="cmpk" value="${a.i}"></label><span onclick="goApt(${a.i},${a.li})" style="flex:1">${a.name} <small style="color:#888">${LEAF[a.li].f}</small></span><span>${eokM(a.last.all&&a.last.all.p)}</span></div>`).join("")}</div>
   <button class="btn g" style="width:100%;border:0;cursor:pointer" onclick="cmpSheet([...document.querySelectorAll('.cmpk:checked')].map(x=>+x.value))">고른 단지 비교 (2~4곳)</button>`:'<div class="src">단지 화면에서 ☆를 누르면 여기 모여요. 2~3곳을 모아 비교해 보세요.</div>'}</div>`,"peek");
}
function blogSheet(){
  const posts=[["2022.11.05 루원, 검로푸, 검단","https://blog.naver.com/sdgunno11/222921205899","인천 서구"],["2022.12.17 부천/부평 임장기","https://blog.naver.com/sdgunno11/222958436589","부천시·부평구"],["부동산 어플 비교: 호갱노노와 네이버페이 부동산 쓰는 순서","https://blog.naver.com/sdgunno11/224522508470","앱 사용법"]];
  show(`<div class="sh"><h2>영끌노노 임장기</h2><div class="meta">블로그 글로 연결돼요</div><div class="act"><button onclick="hideSheet()">✕</button></div></div><div class="sec" style="border-top:0"><div class="list">${posts.map(p=>`<div onclick="window.open('${p[1]}')"><span>${p[0]}</span><span style="color:#888;font-size:12px">${p[2]}</span></div>`).join("")}</div></div>`,"peek");
}
function setTab(t){$$(".tabbar button").forEach(b=>b.classList.toggle("on",b.dataset.t===t));}
$$(".tabbar button").forEach(b=>b.onclick=()=>{const t=b.dataset.t;setTab(t);if(t==="map")hideSheet();if(t==="bud")budSheet();if(t==="fav")favSheet();if(t==="blog")blogSheet();if(t==="info"){show(`<div class="sh"><h2>안내</h2><div class="act"><button onclick="hideSheet()">✕</button></div></div><div class="sec" style="border-top:0"><button class="ideab" onclick="ideaSheet()">💬 개선 제안·오류 신고 보내기</button><div id="vstat" class="src" style="margin-top:8px"></div>${FBON?`<a href="javascript:admSheet()" class="src" style="display:inline-block;margin-top:6px;text-decoration:underline">관리자</a>`:""}</div><div class="sec" style="font-size:13px;line-height:1.65">${document.querySelector(".note").innerHTML}</div>`,"full");visitStat();}});
function setDev(on){S.dev=on;drawDev();drawLU();railState();}
$("#cBud").onclick=()=>{setTab("bud");budSheet();};
$("#cSize").onclick=e=>{const n=next(SIZES,S.size);S.size=n[0];e.target.textContent=n[1];e.target.classList.toggle("on",true);redraw();if(POP==="filter")openPop("filter");};
$("#bLayer").onclick=laySheet;
$("#bWork").onclick=()=>{setTab("bud");budSheet();setTimeout(()=>$("#workq").focus(),250);};
// 검색
const q=$("#q"),sr=$("#sres");
q.addEventListener("input",function srch(){const s=q.value.trim();if(!s){sr.style.display="none";return;}
  if(!SEARCH){SEARCH=[];sr.innerHTML="<div>불러오는 중…</div>";sr.style.display="block";getJ("data/search.json").then(x=>{SEARCH=x;srch();});return;}
  const ls=LEAF.filter(l=>l.f.includes(s)).slice(0,4).map(l=>`<div onclick="goLeaf(${l.i})">📍 ${l.s} ${l.f}</div>`);
  const as=SEARCH.filter(([gi,nm,li,umd])=>nm.includes(s)||umd.includes(s)).sort((x,y)=>y[4]-x[4]).slice(0,10).map(([gi,nm,li,umd])=>`<div onclick="sr.style.display='none';goApt(${gi},${li})">🏢 ${nm}<small>${LEAF[li].f} ${umd}</small></div>`);
  sr.innerHTML=(ls.join("")+as.join(""))||"<div>결과 없음</div>";sr.style.display="block";});
function goLeaf(i){const l=LEAF[i];sr.style.display="none";q.blur();map.setView([l.lat,l.lng],12);openLeaf(l);}

getJ("data/core.json").then(c=>{initCore(c);grade();{const m=location.hash.match(/^#(3[3-8]\.\d+),(12[4-9]\.\d+|13[01]\.\d+),(\d+)(,dev)?/);if(m){if(m[4])S.dev=true;map.setView([+m[1],+m[2]],+m[3]);}else goMe(true);}initSub();renderBud();drawWork();setSub(false);redraw();railState();
  const ft=$("#foot");if(ft)ft.textContent=`실거래 ${META.start.slice(0,4)}.${META.start.slice(4)}~${META.end.slice(0,4)}.${META.end.slice(4)} · ${META.built} 갱신`;})
 .catch(e=>{document.body.insertAdjacentHTML("afterbegin",`<div style="position:fixed;z-index:9999;top:0;left:0;right:0;background:#c0392b;color:#fff;padding:10px">자료를 불러오지 못했어요: ${e.message}</div>`);});
