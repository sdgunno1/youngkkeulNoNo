// @ts-nocheck — 지도 본체(옛 legacy/app.js). 크기가 커서 아직 타입을 붙이지 않았다.
// React 부품과 이어지는 부분(상태 S·칩·예산 계산·도구 함수)은 타입이 있는 state.ts·budget.ts·util.ts 에 있다.
// React 쪽은 bridge의 call("이름")으로 여기 함수를 부른다(아래 register). 화면은 모두 React가 그려 전역(window)에는 YN만 둔다.
import { register, API, sheetMem } from "../bridge";
import { backTo } from "./navBack";
import { $, $$, getJ, eok, eokM, band, med, esc, km, dist, next, unEnt } from "./util";
import { S, CHIP, SIZES, mapSize, AGES, PC, PG, SCH_DT, railState, prTxt, BUD_KEYS, BUD0 } from "./state";
import { budget, budMax, budSaved, incPct, renderBud } from "./budget";
import { spIncome, pcShow, noticeOf, leafOf } from "./apl";
import { uwOf, isPD, val as polVal, permitOf, SRC } from "./policy";
import { visitPing } from "./visit";
import { readLink } from "./link";
import { snap as nSnap, diff as nDiff, dpTxt, readAll as nRead } from "./news";
import { ReTile } from "./tiles";
import { commuteBase as cmBase, commuteMin, stnNear } from "./commute";
import { repOf, aptVal, bandVal, jrBand, areasOf, defFa, pickBand, jTxt } from "./aptVal";
import { makeIx } from "./aptName";
import { LOADF, readFavP } from "./favDlg";
import { P5_S, P5_T, areaT, nearDevOf, stnsOf } from "./devDlg";
import { indNote, jrOf, mig12, schOf, supYrs } from "./hoodDlg";
import { gradeOf, GRADE_RULE } from "./grade";
import { qOf, qFull, sameSize } from "./cmpHist";
import { VecBase } from "./vecBase";
import { liveMap } from "./vecLive";
import { DotCanvas, DotM, DOT_COL, dotOpts } from "./dots";
declare const L: any;

let HKT={},SIDOS=[],ACAD=[],HD0=-730,LEAF=[],D=[],TOWN=[],JOBS=[],TRANSIT={lines:[],stations:[]},RAIL=[],RSTN=[],PLAN5=[],META={};
let JOB_YM="",T0=new Date(),YEAR=new Date().getFullYear();
let HAKGU=null,SCHOOLS=null,SEARCH=null;  // 필요할 때 불러옴
const AP={};  // 전역 번호 → 단지(구·시 파일을 불러올 때 채움)
const dstr=d=>{const t=new Date(T0.getTime()+d*864e5);return `${t.getFullYear()}.${String(t.getMonth()+1).padStart(2,"0")}.${String(t.getDate()).padStart(2,"0")}`};
const med=a=>{if(!a.length)return null;const s=a.slice().sort((x,y)=>x-y),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2};

// ── 데이터 정리 ──
function grade(){LEAF.forEach(l=>{l.g=gradeOf(l.c,l.med["84"]);});}
const gTxt=l=>l.g?`<span class="tag g${l.g}" title="${GRADE_RULE}(공식 등급 아님)">${l.g}급지</span>`:"";
function setGrade(){S.layer=S.layer==="grade"?"price":"grade";railState();if(map.getZoom()>=AZ)map.setZoom(11);else redraw();}
function initCore(c){for(const k in LS)delete LS[k];
  META=c.meta;LEAF=c.LEAF;D=c.D;JOBS=c.JOBS;TRANSIT=c.TRANSIT;RAIL=c.RAIL;RSTN=c.RSTN||[];PLAN5=c.PLAN5||[];TOWN=c.TOWN;ACAD=c.ACAD||[];SIDOS=c.SIDOS||[];JOB_YM=META.jobYm;
  T0=new Date(META.t0+"T00:00:00");YEAR=+META.end.slice(0,4);HD0=Math.round((new Date(META.hist.slice(0,4)+"-"+META.hist.slice(4)+"-01T00:00:00")-T0)/864e5);
  LEAF.forEach((l,i)=>{l.i=i;l.apts=[];l.r=l.ri>=0?D[l.ri]:null;l.st=0;if(l.bb)l.bounds=L.latLngBounds([l.bb[0],l.bb[1]],[l.bb[2],l.bb[3]]);});
}
// 구·시 단지 파일: [전역번호, 이름, 동, 준공년, 매매(평면 6칸, 36개월), 위치, 배정초, 전세(평면 3칸, 12개월), 단지정보]
// 계산은 6ms씩 나눠서 함(사이사이 화면을 그리게): 구 하나가 많게는 700KB라 한 번에 하면 확대·이동 중 화면이 멈춤. 다 끝난 뒤에 한꺼번에 AP·apts에 넣음(반만 된 값이 보이지 않게)
const _mc=new MessageChannel(),_mq=[];_mc.port1.onmessage=()=>{const f=_mq.shift();if(f)f();};
// 지도가 움직이는 중이거나 막 멈춘 뒤(0.8초)에는 여러 구를 합쳐 한 프레임에 한 조각만, 그 밖에는(조건 찾기 등) 쉬지 않고 이어서
const _bq=[];let _br=0,_mvT=-1e9;const bRun=()=>{_br=0;const f=_bq.shift();if(f)f();if(_bq.length)_br=setTimeout(()=>requestAnimationFrame(bRun),0);};
const breathe=()=>new Promise(r=>{if(!document.hidden&&(_mv||performance.now()-_mvT<800)){_bq.push(r);if(!_br)_br=requestAnimationFrame(bRun);}else{_mq.push(r);_mc.port2.postMessage(0);}});
document.addEventListener("visibilitychange",()=>{if(document.hidden)_bq.splice(0).forEach(f=>f());});  // 숨은 창에서는 프레임이 오지 않으므로 기다리던 것을 바로 이어 감
function loadLeaf(li){const l=LEAF[li];if(l.st===2)return Promise.resolve(l);if(l.p)return l.p;
  l.st=1;l.p=getJ(`data/apt/${l.c}.json`,breathe).then(async rows=>{const apts=[];let t0=performance.now();
    for(const [gi,nm0,umd,by,f,pos,es,jf,K] of rows){if(performance.now()-t0>6){await breathe();t0=performance.now();}const T=[],J=[],name=unEnt(nm0);
      for(let k=0;k<f.length;k+=6)T.push({d:f[k],a:f[k+1],p:f[k+2],fl:f[k+3],x:f[k+4],r:f[k+5]});
      for(let k=0;k<(jf||[]).length;k+=3)J.push({d:jf[k],a:jf[k+1],p:jf[k+2]});
      T.sort((x,y)=>y.d-x.d);const ok=T.filter(t=>!t.x&&t.d>=0),last={},cnt={all:ok.length};
      ok.forEach(t=>{const b=band(t.a);cnt[b]=(cnt[b]||0)+1;if(!last[b])last[b]=t;if(!last.all)last.all=t;});
      // 대표가: 면적대별(59·84·대형) 타입(전용면적)마다 최근 3건 평균 중 가장 비싼 값. 전체 면적은 거래가 가장 많은 면적대의 값
      const rep={};["59","84","L","etc"].forEach(b=>{const r=repOf(T.filter(t=>band(t.a)===b));if(r)rep[b]=r;});
      const tb=Object.keys(cnt).filter(k=>k!=="all"&&rep[k]).sort((x,y)=>cnt[y]-cnt[x])[0];rep.all=tb?rep[tb]:null;
      const a={i:gi,name,li,umd,by,age:by?YEAR-by+1:null,T,J,K:K||null,ok,last,rep,cnt,es:es||[],pos,key:`${l.c}|${umd}|${nm0}`};apts.push(a);} // key는 저장한 관심단지가 남게 자료 글자 그대로
    // 위치: 1=단지(OSM 이름 일치) 2=동 중심 근사 3=구 중심 근사
    const cos=Math.cos(l.lat*Math.PI/180),grp={};
    apts.forEach(a=>{const p=a.pos;if(p&&p[2]===1){a.q=1;a.lat=p[0];a.lng=p[1];return;}
      const key=p?p[0]+","+p[1]:"leaf",g=grp[key]=grp[key]||{c:p?[p[0],p[1]]:[l.lat,l.lng],n:0};
      const k=g.n++,r=(p?0.0005:0.0011)*Math.sqrt(k+1),th=k*2.39996;a.q=p?2:3;a.lat=g.c[0]+r*Math.sin(th);a.lng=g.c[1]+r*Math.cos(th)/cos;});
    // 동네 1위: 같은 동(법정동·읍면 리)에서 최근 1년 거래 LEAD_N건 이상인 단지가 2곳 이상일 때, 그중 ㎡당 중위 매매가가 가장 높은 곳(면적 상관없이 비교)
    const byU={};apts.forEach(a=>{if(a.ok.length<LEAD_N||a.q===3)return;a._pm=med(a.ok.map(t=>t.p/t.a));(byU[a.umd]=byU[a.umd]||[]).push(a);});
    Object.values(byU).forEach(as=>{if(as.length<2)return;as.sort((x,y)=>y._pm-x._pm);const a=as[0];a.lead={v:Math.round(a._pm),n:a.ok.length,of:as.length};});
    apts.forEach(a=>{AP[a.i]=a;});l.apts=apts;l.st=2;l.fail=0;l.at=0;if(!LEAF.some(x=>x.fail>=LRETRY.length+1))failOff("leaf");return l;}).catch(e=>{l.st=0;l.p=null;console.error(e);
      // 못 받으면: 지도 그리기에서 2초·6초 뒤 두 번만 더 해 보고, 그래도 안 되면 멈추고 '다시 시도' 안내(끝없이 다시 부르지 않게)
      l.fail=(l.fail||0)+1;const w=LRETRY[l.fail-1];l.at=Date.now()+(w||0);
      if(w!=null)setTimeout(()=>{if(map.getZoom()>=AZ)drawA();},w+50);
      else failNote("leaf","단지 자료를 불러오지 못했어요",()=>{LEAF.forEach(x=>{if(x.fail){x.fail=0;x.at=0;}});drawA();});});
  return l.p;}
const LRETRY=[2000,6000];
function viewApts(b){const out=[],now=Date.now();LEAF.forEach(l=>{if(!l.bounds||!b.intersects(l.bounds))return;
  if(l.st===2)out.push(...l.apts);else if(!l.st&&!(l.fail>LRETRY.length)&&!(l.at>now))loadLeaf(l.i).then(x=>{if(x)leafDraw();});});return out;}
// 자료가 도착하면 가격표를 다시 그림: 여러 구가 잇달아 와도 한 프레임에 한 번만, 지도가 움직이는 중이면 멈춘 뒤 redraw가 그림
let _ld=0,_mv=false;function leafDraw(){if(_ld)return;_ld=requestAnimationFrame(()=>{_ld=0;if(!_mv&&map.getZoom()>=AZ)drawA();});}
// 자료 파일을 못 받았을 때 지도 위 작은 안내(다시 시도·닫기). 종류(k)마다 하나만
function failNote(k,t,retry){let w=$(".fnotes");if(!w){w=document.createElement("div");w.className="fnotes";$("#app").appendChild(w);}
  let d=w.querySelector(`[data-k="${k}"]`);if(!d){d=document.createElement("div");d.className="fnote";d.dataset.k=k;d.setAttribute("role","alert");w.appendChild(d);}
  d.innerHTML=`<span>${esc(t)}</span><button type="button" class="fr">다시 시도</button><button type="button" class="fx" aria-label="안내 닫기">✕</button>`;
  d.querySelector(".fr").onclick=()=>{d.remove();retry();};d.querySelector(".fx").onclick=()=>d.remove();}
function failOff(k){const d=document.querySelector(`.fnotes [data-k="${k}"]`);if(d)d.remove();}
// ── 상태 ──
// on: 예산 판정을 할지(지도 색칠은 S.bon, 단지·구 화면의 예산 상자는 내 예산 저장 여부 budSaved)
function fitCls(p,l,on=S.bon){if(p==null)return "na";if(!on)return "";const m=budMax(l.reg>0,!(l.m??1)),v=p/10000;return v<=m?"in":v<=m*1.1?"near":"out";}
const sk=()=>mapSize(S);
const ageOk=a=>S.age==="0"?true:!a.age?false:S.age==="99"?a.age>20:a.age<=+S.age;
const aptP=a=>{const r=a.rep[sk()];return r?r.p:null;};
// 대표가 계산 규칙은 aptVal.ts repOf(AI 대화의 요약·비교와 같이 씀)
const repTxt=r=>`최근 ${r.n}건 평균 · ${r.a}㎡ · ${dstr(r.d0).slice(2,7)}${dstr(r.d0).slice(0,7)!==dstr(r.d1).slice(0,7)?"~"+dstr(r.d1).slice(2,7):""}${r.ref?" · 저층·직거래 포함(참고)":""}`;

// ── 지도 ──
const map=L.map("map",{zoomControl:false,minZoom:7,maxZoom:19,attributionControl:true,preferCanvas:true,renderer:new DotCanvas({padding:.3,tolerance:4}),zoomSnap:1,wheelPxPerZoomLevel:90,markerZoomAnimation:false}).setView([37.50,126.98],10);
// 표식·말풍선을 하나하나 따로 합성하지 않게(translate3d → translate). 가격표가 100장 넘게 저마다 층이 되면 지도를 끌 때마다 층을 모으는 일이 가장 오래 걸림. 칸(markerPane·tooltipPane) 하나만 층으로 둠(lean.css)
[[L.Marker,"_setPos","_icon"],[L.Tooltip,"_setPosition","_container"]].forEach(([C,f,e])=>{const o=C.prototype[f];C.prototype[f]=function(p){o.call(this,p);const s=this[e]&&this[e].style;if(s&&s.transform)s.transform=s.transform.replace(/translate3d\(([^,]+),\s*([^,]+),\s*0(?:px)?\)/,"translate($1,$2)");};});
// 확대·축소하는 동안 HTML 표식(가격표·이름표·말풍선)은 숨기고, 새 위치로 다시 그린 뒤(redraw) 보여 줌. 표식마다 따라 움직이는 계산·그리기를 아낌
// (칸 자체의 투명도만 바꿔서 표식 하나하나의 모양 계산은 다시 하지 않음)
const ZH=[map.getPane("markerPane"),map.getPane("tooltipPane")],zHide=on=>ZH.forEach(p=>{p.style.opacity=on?"0":"";});map.on("zoomstart",()=>zHide(true));
// 다시 그리기 나눠 하기: 지도가 멈추면 단지(drawA)·구(drawD)를 먼저 그리고, 나머지 층은 브라우저가 한가할 때 조금씩 그린다.
// 층마다 '무엇을 보고 그렸나(서명)'를 기억해 두고, 나눠 그리기 차례에서 서명이 같으면 건너뜀(직접 부를 때는 늘 그림)
const LS={};let _sch=false,_q=[],_qh=0;
const vsig=()=>map.getZoom()+"|"+map.getBounds().toBBoxString();
function same(k,s){if(_sch&&LS[k]===s)return true;LS[k]=s;return false;}
const ric=typeof requestIdleCallback==="function"?f=>requestIdleCallback(f,{timeout:120}):f=>setTimeout(()=>f({timeRemaining:()=>10,didTimeout:true}),0);
const cic=typeof cancelIdleCallback==="function"?cancelIdleCallback:clearTimeout;
function qStop(){if(_qh)cic(_qh);_qh=0;_q=[];}
function qRun(dl){_qh=0;const t0=performance.now();_sch=true;
  try{do{const f=_q.shift();try{f();}catch(e){console.error(e);}}while(_q.length&&dl.timeRemaining()>2&&performance.now()-t0<10);}finally{_sch=false;}
  if(_q.length)_qh=ric(qRun);else{window.__perfAll=performance.now();const v=txM();if(_fsV&&v!==_fsV){_fsV=v;redrawSoon();}}}  // __perfA·__perfAll: 성능 측정용 시각(화면에는 안 씀)
map.on("movestart",()=>{_mv=true;qStop();});map.on("moveend",()=>{_mv=false;_mvT=performance.now();});
// 배경: 외부 지도 서버 없이 OSM 자료로 직접 그림(큰 도로·물·녹지·경계만)
map.attributionControl.addAttribution('지도 자료 &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors (ODbL)');
// 배경: OSM 표준 지도(색을 연하게). 호갱노노 수준의 국내 지도는 브이월드·카카오 등 키가 필요한 서비스로 교체 검토
const VK="__VWORLD_KEY__";
// 배경지도 색 다시 칠하기(건물·단지 바닥은 옅게, 도로·학교·녹지는 또렷하게)는 tiles.ts·tile.worker.ts가 화면을 막지 않게 따로 계산한다
// 지도 종류(레이어 판 '지도'): 기본(오픈스트리트맵 자료를 우리 색으로 직접 그림, vecBase.ts) · 위성(브이월드 사진 + 이름). 고른 것은 이 기기에만 저장(ynBase)
// 직접 그리는 지도를 못 쓰면(아이폰 16.4 전처럼 작업자 캔버스가 없는 기기, 무료 지도 서버 고장) 그 창에서는 예전 브이월드 기본지도로 저절로 바꿈
const vwT=(k,ext)=>`https://api.vworld.kr/req/wmts/1.0.0/${VK}/${k}/{z}/{y}/{x}.${ext}`,hasVK=!!VK&&!VK.startsWith("__"),VWA="배경지도 &copy; 브이월드(국토교통부)";
const TOPT={minZoom:6,maxZoom:19,keepBuffer:4,updateWhenZooming:false};
let _base=[],_glL=null,_noGl="",_lblOn=false;
const vwBase=()=>hasVK?[new ReTile(vwT("Base","png"),{...TOPT,attribution:VWA})]:[];
function glFail(why){if(_noGl)return;_noGl=why||"?";console.warn("기본 지도를 예전 지도로 바꿈:",why);window.__glFail=_noGl;if(S.base==="map")setBase("map",false);}
function setBase(k,save=true){if(k!=="sat"||!hasVK)k="map";_base.forEach(l=>map.removeLayer(l));_base=[];_glL=null;S.base=k;
  if(k==="sat")_base=[L.tileLayer(vwT("Satellite","jpeg"),{...TOPT,attribution:VWA}),L.tileLayer(vwT("Hybrid","png"),TOPT)];
  else if(_noGl)_base=vwBase();
  else {_glL=new VecBase(glFail);_glL.onLab=ms=>{LV.miss(ms);lvWant();};_base=[_glL];}
  _base.forEach(l=>l.addTo(map));if(_glL&&_lblOn)glFeed();
  if(save){try{if(k==="map")localStorage.removeItem("ynBase");else localStorage.setItem("ynBase",k);}catch(e){}railState();}}
{let b="map";try{b=localStorage.getItem("ynBase")||"map";}catch(e){}setBase(b,false);}
// 직접 그리는 지도에 단지 이름과 '비워 둘 자리'(가격표·청약·회사·역 이름표)를 알려 줌. 여러 번 불러도 한 프레임에 한 번만
let _gf=0;function glFeed(){if(_gf||!_glL)return;_gf=requestAnimationFrame(()=>{_gf=0;if(!_glL||_mv||!LEAF.length)return;const z=map.getZoom(),nm=[],bx=[],ts=txS(),b=map.getBounds().pad(.3);
  const o=map.containerPointToLayerPoint([0,0]);if(z>=AZ)[_lbl,_aplBx].forEach(B=>B.forEach(q=>bx.push([q[0]+o.x,q[1]+o.y,q[2]+o.x,q[3]+o.y].map(Math.round))));_jobBx.forEach(q=>bx.push([q[0]+o.x,q[1]+o.y,q[2]+o.x,q[3]+o.y].map(Math.round)));
  if(z>=15){const bS=b.getSouth(),bN=b.getNorth(),bW=b.getWest(),bE=b.getEast();
    LEAF.forEach(l=>{if(l.st!==2||!l.bounds||!b.intersects(l.bounds))return;for(const a of l.apts){if(a.lat<bS||a.lat>bN||a.lng<bW||a.lng>bE)continue;const on=_amOn.has(a.i);if(a.q!==1&&!on)continue;
      nm.push([a.lat,a.lng,a.name,on?1:0,a.cnt.all]);}});}
  if(z>=15)ntView(b).forEach(n=>nm.push([n.la,n.lo,n.r[0],_ntOn.has(n.r[2])?1:0,0]));
  _glL.setSub(TRANSIT);_glL.setNames(nm,bx,ts,!S.sub,z<17?[]:LV.shops.filter(s=>b.contains([s[0],s[1]])&&!nm.some(n=>Math.abs(n[0]-s[0])<4e-4&&Math.abs(n[1]-s[1])<5e-4)).map(s=>[s[0],s[1],s[2]]));});}
// ── 지도 자료에 빠진 건물과 거래 없는 단지: 보는 곳만 브이월드에서 그때그때 불러옴(vecLive.ts, 저장하지 않음) ──
const NT=new Map(),_ntOn=new Set();  // NT: 구·시 번호 → 거래 없는 단지 목록(받는 중이면 null) · _ntOn: 지금 이름표가 있는 것
const LV=liveMap({key:VK,call:u=>vwJ(u),add:d=>{if(_glL)_glL.addLive(d);},placed:()=>{if(map.getZoom()>=AZ&&!_mv)redrawSoon();},
  zone:async k=>{if(Array.isArray(ZC[k]))return ZC[k].flatMap(f=>f.g);const v=await(ZC[k]||zoneCell(k));if(!v)return null;ZC[k]=v;return v.flatMap(f=>f.g);},ground:z=>{if(_glL)_glL.addZone(z);},named:()=>glFeed()});
const ntView=b=>{const o=[];NT.forEach(L=>L&&L.forEach(n=>{if(n.la!==null&&b.contains([n.la,n.lo]))o.push(n);}));return o;};
let _lw=0;function lvWant(){if(_lw||!hasVK)return;_lw=setTimeout(()=>{_lw=0;if(_mv)return;const z=map.getZoom(),b=map.getBounds();if(z<15)return;const nts=[];
  LEAF.forEach((l,li)=>{if(l.st!==2||!l.bounds||!b.pad(.5).intersects(l.bounds))return;const L=NT.get(li);if(L){  // 지금 화면 둘레에 그 동의 다른 단지가 있거나, 동 중심이 2.2km 안이면
      const w=b.pad(.35),on=new Set();l.apts.forEach(a=>{if(a.q<3&&w.contains([a.lat,a.lng]))on.add(a.umd);});
      const cl=(v,x,y)=>Math.max(x,Math.min(y,v));L.forEach(n=>{if(n.la===null&&(on.has(n.r[1])||km({lat:n.r[3],lng:n.r[4]},{lat:cl(n.r[3],b.getSouth(),b.getNorth()),lng:cl(n.r[4],b.getWest(),b.getEast())})<2.2))nts.push(n);});}
    else if(L===undefined){NT.set(li,null);getJ(`data/nt/${l.c}.json`).then(rs=>{const C={};l.apts.forEach(a=>{if(a.q>2)return;const c=C[a.umd]=C[a.umd]||[0,0,0];c[0]+=a.lat;c[1]+=a.lng;c[2]++;});
    NT.set(li,rs.map(r=>{if(!r[3]){const c=C[r[1]];[r[3],r[4]]=c?[c[0]/c[2],c[1]/c[2]]:[l.lat,l.lng];}return {r,li,la:null,lo:0};}));lvWant();}).catch(()=>{});}});
  LV.want([b.getSouth(),b.getWest(),b.getNorth(),b.getEast()],nts,z,!!_glL);},120);}
function openNt(n){const r=n.r,l=LEAF[n.li],u=r[5],j=+r[2].slice(11,15),k=+r[2].slice(15);
  showR("nt",{n:r[0],kind:r[10],meta:`${l.s} ${l.f} ${r[1]}`,addr:`${r[1]} ${r[2][10]==="2"?"산":""}${j}${k?"-"+k:""}`,use:u?`${+u.slice(0,4)}년 ${+u.slice(4,6)}월`:"",hh:r[6],dong:r[7],top:r[8],park:r[9],heat:r[11],isNew:!!u&&+u.slice(0,4)>=YEAR-1,q:encodeURIComponent(`${l.f} ${r[0]}`)},"peek");}
map.createPane("zone").style.zIndex=350;
const gZone=L.layerGroup().addTo(map),ZC={},ZCELL=.04,ZR=L.canvas({pane:"zone",padding:.3});
async function zoneCell(k){const [i,j]=k.split(",").map(Number),x0=j*ZCELL,y0=i*ZCELL,out=[];
  for(let pg=1;pg<=3;pg++){const r=await vwJ(`https://api.vworld.kr/req/data?service=data&request=GetFeature&version=2.0&format=json&errorformat=json&size=1000&page=${pg}&geometry=true&attribute=true&crs=EPSG:4326&data=LT_C_UQ111&attrFilter=uname:like:%EC%83%81%EC%97%85&geomFilter=BOX(${x0},${y0},${x0+ZCELL},${y0+ZCELL})&domain=https://sdgunno1.github.io&key=${VK}`);
    if(!r||r.status==="ERROR")return null;if(r.status!=="OK")break;r.result.featureCollection.features.forEach(f=>out.push({t:f.properties.uname,g:f.geometry.coordinates.map(pl=>pl.map(rg=>rg.map(([x,y])=>[y,x])))}));
    if(pg>=+r.page.total)break;}
  return out;}
function setZone(){if(same("zone",S.zone&&map.getZoom()>=14?vsig():"off"))return;gZone.clearLayers();const z=map.getZoom();if(!S.zone||z<14||!VK||VK.startsWith("__"))return;const b=map.getBounds(),seen=new Set();
  for(let i=Math.floor(b.getSouth()/ZCELL);i<=Math.floor(b.getNorth()/ZCELL);i++)for(let j=Math.floor(b.getWest()/ZCELL);j<=Math.floor(b.getEast()/ZCELL);j++){const k=i+","+j;
    if(!ZC[k]){ZC[k]=zoneCell(k).then(v=>{ZC[k]=v||undefined;if(v)setZone();return v;});continue;}if(ZC[k].then)continue;
    ZC[k].forEach(f=>{const id=JSON.stringify(f.g[0][0][0]);if(seen.has(id))return;seen.add(id);
      L.polygon(f.g,{renderer:ZR,pane:"zone",color:"#e64980",weight:1.3,opacity:.75,fillColor:"#ff8fab",fillOpacity:.26,interactive:false}).addTo(gZone);});}
}
const gD=L.layerGroup().addTo(map),gA=L.layerGroup().addTo(map),gDev=L.layerGroup().addTo(map),gW=L.layerGroup().addTo(map),gSub=L.layerGroup();
map.createPane("subPane");map.getPane("subPane").style.zIndex=390;
function initSub(){TRANSIT.lines.forEach(l=>l.w.forEach(w=>L.polyline(w,{pane:"subPane",color:l.c,weight:3,opacity:.75}).bindTooltip(l.n,{sticky:true}).addTo(gSub)));}
const gStn=L.layerGroup();
function drawStn(){if(same("stn",S.sub&&map.getZoom()>=12?vsig():"off"))return;gStn.clearLayers();if(!S.sub||map.getZoom()<12)return;const b=map.getBounds().pad(.1),z=map.getZoom();
  TRANSIT.stations.forEach(([n,la,lo])=>{if(!b.contains([la,lo]))return;L.circleMarker([la,lo],{pane:"subPane",radius:z>=14?5:3.5,color:"#374151",weight:1.5,fillColor:"#fff",fillOpacity:1}).bindTooltip(n+"역",{permanent:z>=14,direction:"top",className:"stnlab"}).addTo(gStn);});}
const gJob=L.layerGroup();
// 이름표 겹침 정리용: 지금 화면에 놓인 구·단지 가격표 자리(drawD·drawA가 남김)와 청약 이름표 자리(drawApl). 화면 좌표 [왼,위,오른,아래]
let _lbl=[],_aplBx=[],_jobBx=[],_aN=0;const _amOn=new Set();_lblOn=true;  // _amOn: 지금 가격표나 점이 있는 단지
const hitB=(P,bx)=>P.some(q=>bx[0]<q[2]&&bx[2]>q[0]&&bx[1]<q[3]&&bx[3]>q[1]);
const tw=(s,f)=>[...s].reduce((a,c)=>a+(c.charCodeAt(0)>0x2e80?f:c===" "?f*.3:f*.62),0);  // 글자 폭 어림(한글 = 글자 크기, 영문·숫자 0.62배)
// 글자 크기 배율(휴대폰·웹뷰 '글자 크기'를 키우면 지도 이름표 글자도 커짐 → 겹침 상자도 이만큼 키움. 1~2배, 보통 1 = 예전 그대로).
// 지도판 안 숨은 견본(인라인 100px 글자)의 계산된 크기로 잼. 브라우저 기본 글꼴 크기 설정(px 글자는 안 커짐)에는 반응하지 않음
// 값은 기억해 두고 씀(그릴 때마다 물으면 그때마다 화면 전체의 모양을 다시 계산함). 그리기가 다 끝난 한가한 때 다시 재서, 달라졌으면 한 번 더 그림
let _fsP=null,_fsV=0;const txS=()=>_fsV||(_fsV=txM()),txM=()=>{if(!_fsP){_fsP=document.createElement("i");_fsP.style.cssText="position:absolute;left:-999px;top:0;visibility:hidden;pointer-events:none;font-size:100px";map.getPane("markerPane").appendChild(_fsP);}
  const v=parseFloat(getComputedStyle(_fsP).fontSize)/100;return v>1?Math.min(v,2):1;};
// 직장 핀(.wpin '직장', 점 위에 39×23px) 자리: 구·시·단지 가격표·청약·회사 이름표가 피함(시도 단위 표는 빼고). 화면 좌표 [왼,위,오른,아래], 직장이 없으면 null
const wBox=s=>{if(!S.work)return null;const p=map.latLngToContainerPoint([S.work.lat,S.work.lng]);return [p.x-19.5*s,p.y-23.5*s,p.x+19.5*s,p.y];};
function drawJob(){if(same("job",S.job?vsig()+"|"+_aN:"off"))return;gJob.clearLayers();_jobBx=[];if(!S.job){glFeed();return;}const z=map.getZoom(),b=map.getBounds().pad(.2),vb=map.getBounds();
  // 회사 이름표: 큰 회사부터(JOBS는 가입자 많은 순) 놓고, 이미 놓인 회사 이름표·가격표·청약 이름표와 겹치면 이름표 없이 원만(원을 누르면 회사 화면)
  const P=[..._lbl,..._aplBx],ts=txS();
  JOBS.forEach((j,i)=>{if(!b.contains([j[5],j[6]]))return;if(z<11&&j[1]<3000)return;
    const r=Math.max(5,Math.sqrt(j[1])/6);
    L.circleMarker([j[5],j[6]],{radius:r,color:"#c2410c",weight:1.5,fillColor:"#fb923c",fillOpacity:.45}).bindTooltip(`${esc(j[0])} · ${j[1].toLocaleString()}명`,{sticky:true}).on("click",()=>openJob(i)).addTo(gJob);
    if(j[1]<(z>=12?2000:10000)||!vb.contains([j[5],j[6]]))return;
    const nm=j[0].replace(/\(주\)|주식회사|㈜/g,"").trim().slice(0,12),p=map.latLngToContainerPoint([j[5],j[6]]),hw=tw(nm,11*ts)/2+9,bx=[p.x-hw,p.y-12*ts,p.x+hw,p.y+12*ts];
    if(hitB(P,bx))return;P.push(bx);_jobBx.push(bx);
    L.marker([j[5],j[6]],{icon:L.divIcon({className:"",html:`<div class="dev" style="background:#ea580c">${esc(nm)}</div>`,iconSize:null}),zIndexOffset:4000}).on("click",()=>openJob(i)).addTo(gJob);});glFeed();}
function setJob(on){S.job=on;on?gJob.addTo(map):map.removeLayer(gJob);drawJob();}
// 큰 회사·구 시트 화면은 React(web/src/LeafSheets.tsx)가 그린다. 여기서는 값만 만든다
// 지역 지표(KOSIS, 수도권 구·시): 지표가 다른 곳 값이면 적음(일반구 → 시 전체, 인천 새 구 → 옛 구), 모은 날·항목별 기준 연도도 함께
function indOf(l){const r=l.r;if(!r)return null;const ind=META.ind||{};
  return {...r,note:indNote(l,r),asOf:ind.asOf||"",yr:ind.yr||[]};}
function openJob(i){const j=JOBS[i],l=LEAF[j[3]];
  showR("job",{n:j[0],meta:`${l.s} ${l.f} ${j[4]} · ${j[2]}`,cnt:j[1],ym:JOB_YM,loc:j[7]===1?"브이월드 장소 검색으로 찾은 사업장 위치":j[7]===2?"동 중심(근사)":"구 중심(근사)",f:l.f,ind:indOf(l)});}
function nearJobs(a){return JOBS.map((j,i)=>({i,j,d:km(a,{lat:j[5],lng:j[6]})})).filter(x=>x.d<=10).sort((x,y)=>y.j[1]-x.j[1]).slice(0,5);}
function setSub(on){S.sub=on;on?(gSub.addTo(map),gStn.addTo(map)):(map.removeLayer(gSub),map.removeLayer(gStn));drawStn();glFeed();}
const AZ=13;
const LAYERS={price:["시세","실거래 중위가"],grade:["급지",GRADE_RULE],job:["일자리","일자리 자족도",0],edu:["학군","천 명당 학원",1],green:["녹지","녹지 비율",2],life:["생활시설","10만 명당 문화시설",3],inc:["주민소득","주민 평균 급여",4]};

// ── 개선 제안·관리자(운영자 구글 시트에 저장, 개인정보 받지 않음) ──
// 관리자 화면·개선 제안 화면은 React(web/src/InfoSheets.tsx)가 그린다. 로그인하면 2시간짜리 서명 토큰만 이 창 sessionStorage("ynTok")에 두고 비밀번호는 보관하지 않음(토큰을 안 주는 옛 스크립트일 때만 예전처럼 아이디·비밀번호를 sessionStorage에)
function admSheet(){showR("adm",true,"full");}
// 바로 열기 링크(블로그 글·공유, 여는 일은 아래 linkGo). 열기 전에 지도가 움직여도 주소를 덮어쓰지 않게 여기에 먼저 둠
let LINK=readLink(location.hash),_ui=false,_go=null;if(LINK)$("#app").classList.add("link");
visitPing(LINK&&LINK.from);
function ideaSheet(){setTab("info");showR("idea",true,"full");}
const selName=()=>S.sel!=null&&AP[S.sel]?AP[S.sel].name:"";
// 내 위치: 브라우저에서만 쓰고 어디에도 보내거나 저장하지 않음
const gMe=L.layerGroup().addTo(map);
function goMe(auto){if(!navigator.geolocation){if(!auto)alertBox("이 브라우저는 위치를 지원하지 않아요");return;}
  navigator.geolocation.getCurrentPosition(p=>{const la=p.coords.latitude,lo=p.coords.longitude;
    if(la<33||la>38.7||lo<124.5||lo>131){if(!auto)alertBox("국내 위치에서만 쓸 수 있어요");return;}
    gMe.clearLayers();L.circleMarker([la,lo],{radius:8,color:"#fff",weight:3,fillColor:"#2563eb",fillOpacity:1,interactive:false}).addTo(gMe);
    map.setView([la,lo],Math.max(map.getZoom(),14));},
   ()=>{if(!auto)alertBox("브라우저에서 위치 권한을 허용해 주세요");},{enableHighAccuracy:false,timeout:8000,maximumAge:600000});}
// 마커 재사용: 같은 키·같은 모양이면 그대로 두고, 화면에서 빠진 것만 지움
// 새로 붙이는 일은 한 프레임에 6ms까지만 하고 나머지는 다음 프레임으로(지도를 놓거나 확대한 순간 한꺼번에 붙이면 화면이 멈춤). 지울 것은 바로 지움
const SQ=new Map();let _sq=0;
function sqRun(){_sq=0;const t0=performance.now();let n=0;
  for(const [C,q] of SQ){while(q.i<q.add.length){if(n&&performance.now()-t0>6){_sq=requestAnimationFrame(sqRun);return;}n++;mkM(q.g,C,q.add[q.i++]);}SQ.delete(C);}}
function mkM(g,C,it){const m=L.marker(it.ll,{icon:L.divIcon({className:"",html:it.h,iconSize:null}),zIndexOffset:it.z||0,interactive:!!it.c});m._h=it.h;
  if(it.c)m.on("click",it.c);if(it.t)m.bindTooltip(it.t);g.addLayer(m);C.set(it.k,m);}
function syncM(g,C,items){const seen=new Set(),add=[];SQ.delete(C);
  for(const it of items){seen.add(it.k);const m=C.get(it.k);
    if(m&&m._h===it.h&&g.hasLayer(m)){if(m.options.zIndexOffset!==(it.z||0))m.setZIndexOffset(it.z||0);continue;}
    if(m){g.removeLayer(m);C.delete(it.k);}add.push(it);}
  C.forEach((m,k)=>{if(!seen.has(k)){g.removeLayer(m);C.delete(k);}});
  if(add.length){SQ.set(C,{g,add,i:0});if(!_sq)sqRun();}}
const CD=new Map(),CA=new Map(),CP=new Map(),CC=new Map();
// 단지 작은 점: HTML 대신 지도 캔버스에 그림(dots.ts). 같은 단지·같은 색이면 그대로 둠
const gAD=L.layerGroup().addTo(map),CAD=new Map();
function syncDots(items){const seen=new Set();
  for(const it of items){seen.add(it.k);let m=CAD.get(it.k);if(m&&m._col===it.col)continue;if(m)gAD.removeLayer(m);
    m=new DotM(it.ll,dotOpts(it.col));m._col=it.col;m.on("click",it.c);gAD.addLayer(m);CAD.set(it.k,m);}
  CAD.forEach((m,k)=>{if(!seen.has(k)){gAD.removeLayer(m);CAD.delete(k);}});}
const SZ=10;   // 이보다 작게 보면 시도 단위
// 구·시(시도) 가격표 겹침 정리: 중요한 것(표의 가격이 높은 곳. 급지 층은 급지가 높은 곳. 같으면 1년 거래가 많은 곳. 거래 적음·회색(g=0)은 맨 뒤)부터 놓고, 이미 놓인 표와 겹치는 것은 숨김
// 표 크기는 글자 수로 어림(.db: 가격 12px·이름 10px, 화면 가운데 기준). 구·시는 수백 곳이라 매번 계산해도 가벼움
function dbFit(it){const s=txS(),wb=map.getZoom()<SZ?null:wBox(s),pl=wb?[wb]:[],out=[];  // 시도 단위(SZ 아래)에서는 직장 핀이 '서울' 같은 큰 표를 가리지 않게 빼고 셈
  it.sort((x,y)=>(y.g-x.g)||(y.pr-x.pr)||(y.n-x.n));
  for(const o of it){const p=map.latLngToContainerPoint(o.ll),w=Math.max(o.vl*9.5*s+12,o.nl*10.5*s+16)/2+2,h=20*s;
    const bx=[p.x-w,p.y-h,p.x+w,p.y+h];if(pl.some(q=>bx[0]<q[2]&&bx[2]>q[0]&&bx[1]<q[3]&&bx[3]>q[1]))continue;pl.push(bx);out.push(o);}
  _lbl=pl;_aN++;return out;}
function drawD(){
  const it=[];
  if(S.hide.all&&(S.layer==="price"||map.getZoom()<SZ)){_lbl=[];_aN++;return syncM(gD,CD,it);}  // 매물 숨기기: 구·시 가격표도 숨김(급지·학군 같은 지표 색은 남김)
  if(map.getZoom()<SZ&&SIDOS.length){SIDOS.forEach(o=>{const m=o.med[sk()],v=m==null?"거래 적음":eokM(m);
    it.push({k:"s"+o.s,ll:[o.lat,o.lng],g:m==null?0:1,pr:m||0,n:(o.nn&&o.nn.all)||0,nl:o.s.length,vl:v.length,h:`<div class="db sd"><b>${o.s}</b><span>${v}</span></div>`,c:()=>map.setView([o.lat,o.lng],SZ+1)});});return syncM(gD,CD,dbFit(it));}
  const bD=map.getBounds().pad(.3);
  LEAF.forEach(l=>{if(!bD.contains([l.lat,l.lng]))return;
    let cls,val;
    if(S.layer==="price"){const m=l.med[sk()];val=m==null?"거래 적음":eokM(m);cls=fitCls(m,l);if(S.fit&&cls!=="in")cls+=" na";}
    else if(S.layer==="grade"){val=l.g?l.g+"급지":"거래 적음";cls=l.g?"g"+l.g:"na";}
    else{const c=l.r&&l.r.main[LAYERS[S.layer][2]];val=c?c.v:"-";cls=c?"t"+c.t:"na";}
    // 겹칠 때 순서: 가격(급지 층은 급지 먼저, 같은 급지 안에서 84㎡형 중위가. 다른 지표 층은 그 곳의 가격) 높은 순, 같으면 1년 거래 많은 순. 회색(na)은 맨 뒤
    const g=/\bna\b/.test(cls)?0:1,pr=S.layer==="grade"?(6-l.g)*1e7+(l.med["84"]||0):l.med[sk()]||0,n=(l.nn&&l.nn.all)||l.napt||0;
    it.push({k:l.i,ll:[l.lat,l.lng],g,pr,n,nl:l.n.length,vl:String(val).length,h:`<div class="db ${cls}"><b>${l.n}</b><span>${val}</span></div>`,z:l.napt,c:()=>openLeaf(l)});
  });
  syncM(gD,CD,dbFit(it));
}
function aptOk(a,p0=aptP(a),f=fitCls(p0,LEAF[a.li])){const p=p0/10000;
  if(p<S.pmin||(S.pmax<40&&p>S.pmax))return false;if(a.cnt.all<S.nmin)return false;
  if(S.hh&&!(a.K&&a.K[0]>=S.hh))return false;if(S.cm&&S.work){const c=commute(a);if(c==null||c>S.cm)return false;}
  if((S.fit||S.hide.out)&&f==="out")return false;if(S.fit&&f!=="in")return false;
  if(S.hide.old&&a.age>30)return false;if(S.hide.ap&&a.q>1)return false;if(S.hide.few&&a.cnt.all<3)return false;return true;}
const LEAD_N=5;
const AMAX=matchMedia("(max-width:820px)").matches?140:200;
// 찾은 단지(rankMark): 가격표를 보라색으로 천천히 깜빡이게 하고 찾은 면적의 가격·번호를 보임. FD: 단지 → 순위
const FD=new Map(),FDM=new Map();let FDJ=false;
const szNm=k=>SIZES.find(x=>x[0]===k)[1];
const fdSz=a=>{const r=a.rep[sk()];return (FDJ?"매매 ":"")+(r?Math.floor(r.a)+"㎡":"");};
/** 가격표에 번호가 붙은 단지는 지도 위 번호를 숨김(가격표가 없을 때만 보임) */
function fdBadge(on){FDM.forEach((m,i)=>{const e=m.getElement();if(e)e.style.display=on&&on.has(i)?"none":"";});}
/** 찾은 단지 표시를 지우고 원래 보던 면적으로 */
function fdClear(){const ch=FD.size||S.szx;gFind.clearLayers();FD.clear();FDM.clear();FDJ=false;S.szx="";S.fdn=0;if(ch){redraw();railState();}}
/** 매물 숨기기(오른쪽 '매물 숨김' 버튼): 가격표·점·찾은 단지 표시·청약 이름표·구·시 가격표를 한꺼번에 숨김. 지하철·학교·보고 있는 단지의 고리는 남김. 새로 열면 다시 보임 */
function hid(on){S.hide.all=on;on?map.removeLayer(gFind):gFind.addTo(map);}
function hideApts(){hid(!S.hide.all);redraw();railState();}
/** 지도에서 단지를 보여 달라고 한 때(찾은 단지·청약 위치): 숨겨 두었으면 다시 보임 */
function unhide(){if(S.hide.all){hid(false);redraw();railState();}}
function drawA(){
  const it=[],dt=[],ts=txS(),wb=wBox(ts),aw=27*ts,ah=4+36*ts;_amOn.clear();_ntOn.clear();if(map.getZoom()<AZ||S.hide.all){glFeed();if(map.getZoom()>=AZ){_lbl=wb?[wb]:[];_aN++;lblAfter();}syncDots(dt);fdBadge();return syncM(gA,CA,it);}
  // 진행 중인 청약 이름표 자리는 먼저 비워 둠(가격표가 그 자리를 피함, M5)
  const z=map.getZoom(),b=map.getBounds().pad(0.1),bS=b.getSouth(),bN=b.getNorth(),bW=b.getWest(),bE=b.getEast(),placed=[...(wb?[wb]:[]),...aplLay().lab.map(o=>o.bx)];let dots=0,labels=0;
  // 단지마다 가격·예산 판정은 한 번만 계산하고, 정렬 열쇠(선택·관심·가격·거래 수)도 미리 만들어 둠
  // 고른 면적(예 84㎡)의 거래가 없는 단지는 가격표 대신 회색 점(누르면 단지 화면에서 다른 면적 가격). 가격·예산 거르기를 켰으면 판단할 값이 없어 빼고
  const noP=[],pf=!S.fit&&!S.hide.out&&!S.pmin&&S.pmax>=40&&!S.hh&&!(S.cm&&S.work);
  const c=[],fdOn=new Set();for(const a of viewApts(b)){if(a.q===3||(S.lead&&!a.lead&&!FD.has(a.i)))continue; // 위치를 모르는 단지(구 중심에 둔 것)는 지도에 찍지 않음(검색·목록으로만)
    const m=FD.has(a.i)?1:0;if(a.lat<bS||a.lat>bN||a.lng<bW||a.lng>bE||!m&&!ageOk(a))continue;const p=aptP(a);
    if(p==null){if(m||pf&&a.cnt.all>=S.nmin&&!(S.hide.old&&a.age>30)&&!(S.hide.ap&&a.q>1)&&!(S.hide.few&&a.cnt.all<3))noP.push(a);continue;}
    const f=fitCls(p,LEAF[a.li]);if(m||aptOk(a,p,f))c.push({a,p,f,m,s:a.i===S.sel?1:0,v:S.fav.has(a.key)?1:0});}
  // 그릴 후보(최대 AMAX*2곳)와 점 개수 상한(AMAX)은 지금처럼 선택·관심·거래 수 순으로 고름(가격 순으로 고르면 붐비는 곳에서 싼 단지가 점까지 통째로 빠짐)
  c.sort((x,y)=>(y.s-x.s)||(y.m-x.m)||(y.v-x.v)||y.a.cnt.all-x.a.cnt.all);
  const cand=c.slice(0,AMAX*2),hc=new Set();
  // 화면 좌표 = 반올림한 투영 좌표 − (픽셀 원점 − 지도판 위치). 투영 좌표는 확대 단계마다 단지에 기억(latLngToContainerPoint와 같은 값)
  const o=map.getPixelOrigin(),q0=map.containerPointToLayerPoint([0,0]),ox=o.x+q0.x,oy=o.y+q0.y;
  // 겹칠 때 가격표를 받는 순서: 선택·관심 단지 먼저, 다음은 표의 가격(대표가) 높은 순(급지 높은 곳이 남음), 같으면 거래 많은 순
  for(const e of cand.slice().sort((x,y)=>(y.s-x.s)||(y.m-x.m)||(y.v-x.v)||(y.p-x.p)||y.a.cnt.all-x.a.cnt.all)){const {a,p,f,s,v,m}=e;
    if(a._pz!==z){const pp=map.project([a.lat,a.lng],z);a._pz=z;a._px=Math.round(pp.x);a._py=Math.round(pp.y);}
    const cls=(m?"fd":f)+(s?" sel":"")+(v?" fav":"")+(a.q>1?" ap":"")+(a.lead?" lead":"")+(a.rep[sk()]&&a.rep[sk()].ref?" ref":"");
    // 겹침 정리: 화면에서 이미 놓인 가격표와 겹치면 작은 점으로(점은 아래에서 후보 순서대로 상한까지)
    const x=a._px-ox,y=a._py-oy,bx=[x-aw,y-ah,x+aw,y-4],hit=placed.some(q=>bx[0]<q[2]&&bx[2]>q[0]&&bx[1]<q[3]&&bx[3]>q[1]);
    if(hit&&!s){hc.add(e);continue;}
    if(labels++>=AMAX)continue;placed.push(m?[bx[0],bx[1]-9,bx[2]+9,bx[3]]:bx);if(m)fdOn.add(a.i);
    it.push({k:a.i,ll:[a.lat,a.lng],h:`<div class="am ${cls}"><b>${eokM(p)}</b><small>${m?fdSz(a):a.age?a.age+"년차":""}</small>${m?`<u></u><i>${FD.get(a.i)}</i>`:""}</div>`,z:s?5000:m?4500:a.cnt.all,c:()=>openApt(a)});
  }
  for(const e of cand)if(hc.has(e)&&dots++<AMAX){const {a,f}=e;dt.push({k:"d"+a.i,ll:[a.lat,a.lng],col:e.m?"#6d3bf0":DOT_COL[f]||"#2b3a55",c:()=>openApt(a)});}
  // 다른 면적만 거래된 단지: 회색 가격표(그 면적의 최근 가격 + 면적). 겹치면 회색 점
  // 가격표는 표의 가격 높은 순(같으면 거래 많은 순), 점 상한은 지금처럼 거래 수 순
  noP.sort((x,y)=>y.cnt.all-x.cnt.all);const hn=new Set();
  for(const a of noP.slice().sort((x,y)=>((y.rep.all?y.rep.all.p:0)-(x.rep.all?x.rep.all.p:0))||y.cnt.all-x.cnt.all)){const t=a.rep.all;if(!t)continue;
    if(a._pz!==z){const pp=map.project([a.lat,a.lng],z);a._pz=z;a._px=Math.round(pp.x);a._py=Math.round(pp.y);}
    const x=a._px-ox,y=a._py-oy,bx=[x-aw,y-ah,x+aw,y-4],hit=placed.some(q=>bx[0]<q[2]&&bx[2]>q[0]&&bx[1]<q[3]&&bx[3]>q[1]);
    const sl=a.i===S.sel;
    if((hit||labels>=AMAX)&&!sl){hn.add(a);continue;}
    labels++;placed.push(bx);
    it.push({k:a.i,ll:[a.lat,a.lng],z:sl?5000:0,h:`<div class="am oth${sl?" sel":""}${a.q>1?" ap":""}${a.lead?" lead":""}"><b>${eokM(t.p)}</b><small>${Math.round(t.a)}㎡</small></div>`,c:()=>openApt(a)});}
  for(const a of noP)if(hn.has(a)&&dots++<AMAX)dt.push({k:"d"+a.i,ll:[a.lat,a.lng],col:"#a8adbb",c:()=>openApt(a)});
  // 거래 신고가 없는 단지(새 아파트·임대): 자리가 남을 때만 옅은 이름표. 조건으로 거르는 중이면 빼고
  if(z>=15&&pf&&!S.lead)for(const n of ntView(b)){const p=map.latLngToContainerPoint([n.la,n.lo]),bx=[p.x-aw-4*ts,p.y-ah,p.x+aw+4*ts,p.y-4];if(hitB(placed,bx))continue;placed.push(bx);_ntOn.add(n.r[2]);const u=n.r[5],rent=n.r[10]==="임대";
    it.push({k:"n"+n.r[2],ll:[n.la,n.lo],z:-1,h:`<div class="am nt"><b>${rent?"임대":"거래 없음"}</b><small>${!u?"":+u.slice(0,4)>=YEAR-1?`${u.slice(2,4)}.${+u.slice(4,6)} 준공`:YEAR-u.slice(0,4)+1+"년차"}</small></div>`,c:()=>openNt(n)});}
  it.forEach(o=>_amOn.add(o.k));dt.forEach(o=>_amOn.add(+o.k.slice(1)));glFeed();
  _lbl=placed;_aN++;syncM(gA,CA,it);syncDots(dt);fdBadge(fdOn);lblAfter();
}
// 가격표 자리가 바뀌면(단지 자료가 늦게 도착 등) 청약·큰 회사 이름표도 다음 프레임에 한 번 다시 맞춤(겹침 방지). redraw 차례에서는 같은 값이면 건너뜀
let _la=0;function lblAfter(){if(_la)return;_la=requestAnimationFrame(()=>{_la=0;if(S.apl)drawApl();glFeed();if(S.job)drawJob();});}
function drawDev(){if(same("dev",S.dev?vsig():"off"))return;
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
  PLAN5.forEach(p=>{const ll=p.pts.map(x=>[x[1],x[2]]),tip=`${P5_T} · ${p.n}<br><small>${P5_S} · 시·종점을 이은 개략선, 실제 노선 아님</small>`;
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
function drawLU(){if(same("lu",S.dev&&map.getZoom()>=13?vsig():"off"))return;gLU.clearLayers();const z=map.getZoom();if(!S.dev||z<13)return;const b=map.getBounds();
  for(let i=Math.floor(b.getSouth()/LUCELL);i<=Math.floor(b.getNorth()/LUCELL);i++)for(let j=Math.floor(b.getWest()/LUCELL);j<=Math.floor(b.getEast()/LUCELL);j++){
    const k=i+","+j,cb=L.latLngBounds([i*LUCELL,j*LUCELL],[(i+1)*LUCELL,(j+1)*LUCELL]);if(!TOWN.some(d=>cb.contains([d.lat,d.lng])||(d.poly&&L.polygon(d.poly).getBounds().intersects(cb))))continue;
    if(!LUC[k]){LUC[k]=luCell(k).then(v=>{LUC[k]=v;drawLU();});continue;}if(LUC[k].then)continue;
    LUC[k].forEach(f=>{const c=luCat(f.t);L.polygon(f.g,{color:"#ffffff",weight:z<15?.6:1,fillColor:c[2],fillOpacity:z<15?.75:.85}).bindTooltip(`${esc(f.t)} · ${esc(f.z)}`,{sticky:true}).addTo(gLU);
      if(z>=16&&c[0]!=="도로")L.marker(f.c,{interactive:false,icon:L.divIcon({className:"",html:`<div class="lul">${esc(String(f.t||"").replace(/용지$/,""))}</div>`,iconSize:null})}).addTo(gLU);});}
}
// ── 학원가(소상공인시장진흥공단 상가정보 입시·교과학원 좌표를 밀도로 묶은 영역) ──
const gAca=L.layerGroup().addTo(map);
let ACAG=null;const gAcaP=L.layerGroup().addTo(map);
function drawAca(){if(same("aca",S.aca?vsig()+"|"+(Array.isArray(ACAG)?ACAG.length:String(ACAG)):"off"))return;const it=[];gAcaP.clearLayers();if(!S.aca)return syncM(gAca,CC,it);
  if(!ACAG){ACAG="…";getJ("data/acad.json").then(d=>{ACAG=d;drawAca();}).catch(()=>{ACAG=[];});}if(!Array.isArray(ACAG))return syncM(gAca,CC,it);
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
// 청약 자료 받기(한 번만). 못 받으면 저절로 다시 받지 않고 안내의 '다시 시도'나 청약 칩을 누를 때 다시 받음
let _aplP=null;
function aplLoad(){if(APL&&APL.rows)return Promise.resolve(APL);if(_aplP)return _aplP;
  _aplP=getJ("data/apply.json").then(d=>{APL=d;_aplP=null;const n=d.rows.filter(r=>aplSt(r)[0]!=="end").length;CHIP.apl=`청약 ${n}`;railState();failOff("apl");redraw();return APL;})
    .catch(e=>{_aplP=null;APL={err:1};console.error(e);failNote("apl","청약 자료를 불러오지 못했어요",()=>{aplLoad().then(d=>{if(d)aplSheet();});});return null;});
  return _aplP;}
// 청약 이름표(확대 13~): 같은 자리(약 10m 안) 공고는 한 표로 묶음('이름 외 n곳', 누르면 그 자리 목록).
// 진행 중(접수 전·중·발표 대기) 표는 가격표보다 먼저 자리를 잡고(drawA가 비움), 서로 겹치면 뒤의 것은 점. 마감 표는 가격표·다른 표와 겹치면 점
const APR={on:0,pre:1,ann:2,end:3},aplNm=r=>r[1].replace(/\(.*?\)/g,"").trim();
function aplGroups(){const b=map.getBounds().pad(.2),G={};
  APL.rows.forEach((r,i)=>{if(!b.contains([r[3],r[4]]))return;const [k,t]=aplSt(r),key=(+r[3]).toFixed(4)+","+(+r[4]).toFixed(4);(G[key]=G[key]||[]).push([r,i,k,t]);});
  return Object.values(G).map(g=>{g.sort((x,y)=>APR[x[2]]-APR[y[2]]||x[1]-y[1]);const [r,i,k,t]=g[0],nm=aplNm(r),sn=nm.length>14?nm.slice(0,14)+"…":nm;
    return {g,i,k,t:k==="end"?"마감":t,ll:[r[3],r[4]],ap:r[5]>1,sn,more:g.length>1?` 외 ${g.length-1}곳`:""};});}
function aplBox(o,s=txS()){const p=map.latLngToContainerPoint(o.ll),w=Math.max(34*s+tw(o.t,13*s),tw(o.sn+o.more,10*s))/2+14;return [p.x-w,p.y-46*s,p.x+w,p.y+6];}
function aplLay(){if(!S.apl||!APL||!APL.rows||map.getZoom()<AZ)return {lab:[],rest:[]};const lab=[],rest=[],s=txS(),wb=wBox(s);
  aplGroups().sort((x,y)=>APR[x.k]-APR[y.k]||x.i-y.i).forEach(o=>{if(o.k==="end"){rest.push(o);return;}o.bx=aplBox(o,s);if(hitB(wb?[wb,...lab.map(x=>x.bx)]:lab.map(x=>x.bx),o.bx))rest.push(o);else lab.push(o);});
  return {lab,rest};}
function drawApl(){if(same("apl",S.apl&&!S.hide.all?vsig()+"|"+(APL&&APL.rows?APL.rows.length:"-")+"|"+_aN:"off"))return;_aplBx=[];if(!S.apl||S.hide.all)return syncM(gApl,CP,[]);if(!APL){aplLoad();return;}if(!APL.rows)return syncM(gApl,CP,[]);
  const z=map.getZoom(),it=[];if(z<12)return syncM(gApl,CP,it);
  const tip=o=>`청약 ${o.t} · ${esc(o.sn)}${o.more}`,go=o=>o.g.length>1?()=>aplSheet(o.g.map(x=>x[1])):()=>openApl(o.i),dot=o=>({k:"g"+o.i,ll:o.ll,z:o.k==="end"?3000:8000,h:`<div class="apld ${o.k}"></div>`,t:tip(o),c:go(o)});
  if(z<AZ){aplGroups().forEach(o=>{if(o.k!=="end")it.push(dot(o));});return syncM(gApl,CP,it);}
  const {lab,rest}=aplLay(),P=[..._lbl,...lab.map(o=>o.bx)],lb=o=>({k:"g"+o.i,ll:o.ll,z:o.k==="end"?3000:8000,h:`<div class="apl ${o.k}${o.ap?" ap":""}"><b><em>청약</em>${o.t}</b><span>${esc(o.sn)}${o.more}</span></div>`,c:go(o)});
  lab.forEach(o=>{it.push(lb(o));_aplBx.push(o.bx);});
  const s=txS();rest.forEach(o=>{if(o.k==="end"){o.bx=aplBox(o,s);if(!hitB(P,o.bx)){P.push(o.bx);_aplBx.push(o.bx);it.push(lb(o));return;}}it.push(dot(o));});
  syncM(gApl,CP,it);}
// 청약 목록·단지 화면은 React(web/src/MapSheets.tsx)가 그린다. only: 지도에서 묶음 표를 눌렀을 때 그 자리 공고 번호들
// h: AI 대화에서 찾은 공고 목록일 때 제목('이번 달 청약') · me: '내 청약 가점' 칸을 펼쳐 둠(바로 열기)
function aplSheet(only,h,me){if(!APL||!APL.rows){aplLoad().then(d=>{if(d)aplSheet(only,h,me);});return;}const o={on:0,pre:1,ann:2,end:3},pick=Array.isArray(only)?new Set(only):null;
  const rows=APL.rows.map((r,i)=>[r,i,aplSt(r)]).filter(x=>!pick||pick.has(x[1])).sort((a,b)=>o[a[2][0]]-o[b[2][0]]||(a[0][10]||"").localeCompare(b[0][10]||"")*(a[2][0]==="end"?-1:1));
  // k: 기록 칸 열쇠(지도 같은 자리 묶음은 묶음마다 따로 → 전체 목록에서 묶음을 열어도 전체 목록 칸이 덮이지 않음)
  showR("aplList",{asOf:APL.asOf,grp:!!pick,h:pick&&h||undefined,me:!!me,k:pick?"g"+[...pick].join(","):"",rows:rows.map(([r,i,[k,t]])=>({i,k,t,name:r[1].replace(/\(.*?\)/g,""),addr:r[2].split(" ").slice(0,3).join(" "),hh:r[8]||0,date:(r[10]||"").slice(5).replace("-","."),pub:r[7]==="국민",sp:(r[16]&&r[16].sp)||null,amt:(r[16]&&r[16].amt)||[],n:aplN(r)}))},"full");
  if(!S.apl){S.apl=true;redraw();}}
function aplGo(i){unhide();const r=APL.rows[i];navHold(()=>{map.setView([r[3],r[4]],14);openApl(i);});}
// AI 대화가 쓰는 값: 받은 공고 자료(아직이면 null) · 지금 열려 있는 공고 화면의 번호
const aplData=()=>APL&&APL.rows?APL:null,aplAt=()=>{const e=NAV.L[NAV.i];return e&&e.k==="apl"&&sheet.className&&e.d&&e.d.ix!=null?e.d.ix:null;};
register({aplLoad,aplData,aplAt});
// 공고 판정 정보(규제 여부·면적·옛 광주/전남): 공고 주소의 시·군·구를 지도 자료(LEAF, 규제 표시 reg)에서 찾고 규칙은 policy.ts(apl.ts noticeOf). 지도 자료를 받은 뒤에만 기억
function aplN(r){if(r._n)return r._n;const n=noticeOf({addr:r[2],name:r[1],pub:r[7]==="국민",ann:r[9]||"",ty:(r[16]&&r[16].ty)||[]},leafOf(r[2],LEAF));if(LEAF.length)r._n=n;return n;}
function spBox(r){const m=r[16];if(!m||!m.sp)return null;const [gen,sp,,,,,,ins]=m.sp,pub=r[7]==="국민",pcx=incPct(),D=!!S.dual;
  // 소득 기준표는 apl.ts spIncome(주택공급에 관한 규칙 2026.11.24. 시행, 공공주택 특별법 시행규칙 별표 6·6의5·6의6 2026.11.13. 시행, 2026-12-21 확인)
  // 판정(소득 구간 + 자격)은 화면(MapSheets Supply)이 apl.ts spTable로: '내 청약 가점' > 내 예산 가구 조건(저장한 적이 있을 때만) > 모름('소득만 보면')
  const {rows,law}=spIncome(pub,r[1]||"",m.sp,D),R=rows.filter(t=>t.c>0);
  return {gen,sp,amt:m.amt.length?` · 분양가(최고가 기준) ${eokM(m.amt[0])}${m.amt[1]!==m.amt[0]?"~"+eokM(m.amt[1]):""}`:"",pc:pcShow(pcx,R),pcx,hm:S.hm||3,uw:uwOf(S.hm||3),dual:D,pub,ins:ins||0,law,rent:/임대/.test(r[6]||""),
    rows:R,fam:localStorage.getItem("ynBud")!=null?{nw:!!S.nw,first:!!S.first,bb:!!S.bb,k2:!!S.k2}:null};}
function openApl(i){const r=APL.rows[i],[k,t]=aplSt(r),d=s=>s?s.replace(/-/g,".").slice(2):"-";
  showR("apl",{ix:i,name:r[1],k,t,kind:r[6],kind2:r[7]||"",hh:r[8],cap:!!r[15],addr:r[2],ann:d(r[9]),rcpt:`${d(r[10])} ~ ${d(r[11])}`,win:d(r[12]),
    move:r[13]?r[13].slice(0,4)+"."+r[13].slice(4):"-",sp:spBox(r),approx:r[5]>1,url:r[14],asOf:APL.asOf,pub:r[7]==="국민",spRaw:(r[16]&&r[16].sp)||null,amt:(r[16]&&r[16].amt)||[],n:aplN(r)},"full");}
// 지도 안내 글(가운데 위 알약): 가격표를 가리지 않게 4초 뒤 숨기고, 글이 바뀔 때만 잠깐 다시 보여 줌
let _hintT=0;
function setHint(t){const h=$("#hint");if(!h||h.textContent===t)return;h.textContent=t;h.classList.remove("off");clearTimeout(_hintT);_hintT=setTimeout(()=>h.classList.add("off"),4000);}
// 급지 흐름(flowMode.ts)이 켜진 동안: 지도 위 앱 표시는 CSS(#app.flow)로 숨기고 다시 그리기를 멈춤. 끄면 지금 화면으로 다시 그림
let FLOW=false;function flowHold(on){FLOW=!!on;if(FLOW)qStop();else redraw();}
function redraw(){
  if(FLOW)return;
  const z=map.getZoom();zHide(false);  // 같은 작업 안에서 다시 그리므로 옛 위치 표식이 보이는 일은 없음
  if(z<AZ){map.addLayer(gD);drawD();syncM(gA,CA,[]);syncDots([]);setHint(S.layer==="grade"?GRADE_RULE:`${LAYERS[S.layer][1]} · 확대하면 단지별 시세`);}
  else{map.removeLayer(gD);drawA();if(!S.hide.all)setHint(S.szx?`찾은 면적(${szNm(S.szx)}) 가격 · 위쪽 '찾은 ${S.fdn}곳 ✕'를 누르면 ${szNm(S.size)} 가격으로`:"단지 대표가(4층 이상 최근 3건 평균) · 점선 = 위치 근사");}
  if(S.hide.all&&(z>=AZ||z<SZ||S.layer==="price"))setHint("매물을 숨겼어요 · 오른쪽 '매물 보기'를 누르면 다시 보여요");
  window.__perfA=performance.now();
  // 나머지 층(생활시설·상업지역 포함)은 한가할 때 차례로. 새로 움직이기 시작하면(movestart) 남은 차례는 버림
  qStop();lvWant();_q=[drawDev,drawLU,drawApl,drawAca,drawStn,drawJob,drawSch,drawReg,drawPoi,setZone,glFeed];_qh=ric(qRun);
}
let _rq=0;const redrawSoon=()=>{if(_rq)return;_rq=requestAnimationFrame(()=>{_rq=0;redraw();});};map.on("moveend",redrawSoon);setTimeout(setZone,0);map.on("moveend",()=>{if(LINK)return;const c=map.getCenter();history.replaceState(history.state,"",`#${c.lat.toFixed(4)},${c.lng.toFixed(4)},${map.getZoom()}${S.dev?",dev":""}`);});

// ── 생활시설(소상공인시장진흥공단 상가정보) — 크게 확대(16단계~)했을 때만 ──
const gPoi=L.layerGroup().addTo(map),CPo=new Map(),PT={};let PIX=null;
function drawPoi(){if(same("poi",S.poi.size&&map.getZoom()>=16?vsig()+"|"+[...S.poi].join()+"|"+(PIX instanceof Set?PIX.size:"-"):"off"))return;const it=[],on=S.poi;if(!on.size||map.getZoom()<16)return syncM(gPoi,CPo,it);
  if(!PIX){PIX="…";getJ("data/poi/index.json").then(d=>{PIX=new Set(d);drawPoi();}).catch(()=>{PIX=new Set();});}if(!(PIX instanceof Set))return syncM(gPoi,CPo,it);
  const b=map.getBounds().pad(.1),need=[];
  for(let i=Math.floor(b.getSouth()*20);i<=Math.floor(b.getNorth()*20);i++)for(let j=Math.floor(b.getWest()*20);j<=Math.floor(b.getEast()*20);j++){const k=i+"_"+j;
    if(!PIX.has(k))continue;if(!PT[k]){PT[k]="…";getJ(`data/poi/${k}.json`).then(d=>{PT[k]=d;drawPoi();}).catch(()=>{PT[k]=[];});}if(Array.isArray(PT[k]))need.push(PT[k]);}
  for(const t of need)for(const [c,la,lo,nm] of t){if(!on.has(PG[c])||!b.contains([la,lo]))continue;const [ic,cn]=PC[c];
    it.push({k:c+la+","+lo,ll:[la,lo],z:500,h:`<div class="lf ${c}">${ic}</div>`,t:`${esc(nm)} · ${cn}`,c:()=>{if(S.sel!=null)goPlace(la,lo,nm,ic);}});if(it.length>=500)break;}
  syncM(gPoi,CPo,it);}
function tPoi(k){S.poi.has(k)?S.poi.delete(k):S.poi.add(k);localStorage.ynPoi=JSON.stringify([...S.poi]);drawPoi();openPop("near");if(S.poi.has(k)&&map.getZoom()<16)alertBox("지도를 더 확대하면(16단계~) 보여요");}
setTimeout(drawPoi,0);
// ── 학교·통학구역 ──
const gSch=L.layerGroup().addTo(map),gHak=L.layerGroup().addTo(map),gReg=L.layerGroup().addTo(map);
function needSch(){const n=S.near;
  if(n.e&&map.getZoom()>=13){if(!HAKGU)HAKGU=[];const b=map.getBounds();
    for(let y=Math.floor(b.getSouth()*2)-1;y<=Math.floor(b.getNorth()*2);y++)for(let x=Math.floor(b.getWest()*2)-1;x<=Math.floor(b.getEast()*2);x++){const k=y+"_"+x;if(HKT[k])continue;HKT[k]=1;
      getJ("data/hakgu/"+k+".json").then(h=>{h.forEach(h=>{let a=90,b=0,c=-90,d=-999;h[2].forEach(r=>r.forEach(([y,x])=>{a=Math.min(a,y);b=Math.max(b,x);c=Math.max(c,y);d=d===-999?x:Math.min(d,x);}));h.bb=L.latLngBounds([a,d],[c,b]);});HAKGU.push(...h);drawSch();}).catch(()=>{});}}
  if((n.e||n.m||n.h)&&!SCHOOLS){SCHOOLS=[];getJ("data/school.json").then(x=>{SCHOOLS=x;drawSch();});}}
function drawSch(){{const n=S.near;if(same("sch",n.e||n.m||n.h?vsig()+"|"+n.e+n.m+n.h+"|"+(SCHOOLS?SCHOOLS.length:"-")+"|"+(HAKGU?HAKGU.length:"-"):"off"))return;}gSch.clearLayers();gHak.clearLayers();needSch();const z=map.getZoom(),bd=map.getBounds().pad(.1),n=S.near;
  if(n.e&&z>=13)(HAKGU||[]).forEach(h=>{if(!bd.intersects(h.bb))return;
    (h._p||(h._p=L.polygon(h[2],{color:"#2f9e44",weight:h[1]?1:1.3,opacity:.55,dashArray:h[1]?"4 4":null,fillColor:"#40c057",fillOpacity:h[1]?.02:.04,smoothFactor:1.5})
     .bindTooltip("통학구역: "+h[0].join(" · ")+(h[1]?" (공동)":""),{sticky:true}))).addTo(gHak);});
  if(z<14)return;
  (SCHOOLS||[]).forEach(([nm,lv,la,lo,ty,sp,cr])=>{if(!n[lv]||!bd.contains([la,lo]))return;const hot=sp&&sp!=="특성화고";
    const t={e:"초",m:"중",h:"고"}[lv],lab=z>=15||hot?nm.replace(/(초등학교|중학교|고등학교)$/,m=>m[0]):"";
    L.marker([la,lo],{icon:L.divIcon({className:"",html:`<div class="sch ${lv}${hot?" sp":""}"><i>${t}</i>${lab}${sp?`<em>${sp}</em>`:""}</div>`,iconSize:null}),zIndexOffset:hot?300:-200}).bindTooltip(`${nm} (${ty==="사"?"사립":ty==="국"?"국립":"공립"}${sp?" · "+sp:""})${cr?" · 눌러서 진학 실적":""}`).on("click",()=>schPop(nm,lv,la,lo,ty,sp,cr)).addTo(gSch);});}
// 졸업생 진로(교육부 학교알리미 공시)
// 말풍선 내용은 React(web/src/SchoolPop.tsx)가 빈 div에 그린다
function schPop(nm,lv,la,lo,ty,sp,cr){const el=document.createElement("div");
  dispatchEvent(new CustomEvent("yn:schpop",{detail:{el,d:{nm,lv,ty,sp:sp||"",cr:cr||null,yr:META.careerYr||""}}}));
  L.popup({maxWidth:300,className:"crp"}).setLatLng([la,lo]).setContent(el).openOn(map);}
function drawReg(){if(same("reg","r"+!!S.pol.reg+!!S.pol.per))return;gReg.clearLayers();
  if(S.pol.per)LEAF.forEach(l=>{if(l.poly&&permitOf(l.s,l.f))L.polygon(l.poly,{color:"#0b7285",weight:2.5,dashArray:"2 6",fillColor:"#15aabf",fillOpacity:.1,interactive:false}).addTo(gReg);});
  if(!S.pol.reg)return;
  LEAF.forEach(l=>{if(!l.reg||!l.poly)return;L.polygon(l.poly,{color:l.reg===1?"#dc2626":"#d97706",weight:1.5,dashArray:l.reg===2?"6 5":null,fillColor:l.reg===1?"#ef4444":"#f59e0b",fillOpacity:.07,interactive:false}).addTo(gReg);});}
// ── 펼침 판: 필터(검색칸 버튼) · 레이어(지도·주변·정책·숨김, 오른쪽 '레이어' 버튼) ──
// 판 화면은 React(web/src/RightMenu.tsx)가 그린다. 여기서는 열기·닫기·상태 바뀜 신호만 보낸다.
let POP=null;
function openPop(k){POP=k;dispatchEvent(new CustomEvent("yn:pop",{detail:k}));}
function closePop(){POP=null;dispatchEvent(new CustomEvent("yn:pop",{detail:null}));}
function fSize(v){S.size=v;S.szx="";redraw();openPop("filter");}
function fAge(v){S.age=v;redraw();openPop("filter");}
function fN(v){S.nmin=+v;redraw();openPop("filter");}
function fHH(v){S.hh=+v;redraw();railState();openPop("filter");}
function fCM(v){S.cm=+v;redraw();railState();openPop("filter");}
function fFit(v){S.fit=v==="1";redraw();openPop("filter");}
function fLead(v){S.lead=v==="1";redraw();openPop("filter");}
function fReset(){S.lead=false;S.size="84";S.szx="";S.age="0";S.nmin=0;S.fit=false;S.pmin=0;S.pmax=40;S.hh=0;S.cm=0;redraw();openPop("filter");}
function tg(k){k==="sub"?setSub(!S.sub):setJob(!S.job);openPop("near");}
function tZone(){S.zone=!S.zone;localStorage.ynZone=S.zone?"1":"0";setZone();openPop("near");if(S.zone&&map.getZoom()<14)alertBox("지도를 더 확대하면 상업지역이 보여요");}
function tn(k){S.near[k]=!S.near[k];drawSch();openPop("near");}
function tp(k){S.pol[k]=!S.pol[k];drawReg();openPop("policy");}
function th(k){k==="all"?hid(!S.hide.all):S.hide[k]=!S.hide[k];redraw();openPop("hide");}
function tAca(){S.aca=!S.aca;drawAca();openPop("near");}
function tApl(){S.apl=!S.apl;redraw();openPop("near");}  // 가격표가 청약 이름표 자리를 비우거나 되찾게 전체를 다시 그림
window.YN={S,map,SIZES,AGES,PC,SCH_DT,prTxt,CHIP,AP,fn:API};dispatchEvent(new Event("yn:ready"));
map.on("click",closePop);
map.on("click",()=>{const e=NAV.L[NAV.i];if(e&&e.ov&&e.ov.go)ovSet("srch",null);});  // 바로 열기로 연 검색칸 안내는 지도를 누르면 접음

// ── 시트 ──
const sheet=$("#sheet"),SB=$("#sbody");
// 시트 내용은 React(web/src/Sheet.tsx)가 #sbody 안에 그린다. html 문자열(아직 안 옮긴 화면) 또는 단지 상세 값
// re: 뒤로·앞으로로 되살리는 기록 칸(그 칸에 적어 둔 화면 값 ui를 React에 돌려줌). 새 화면을 그리기 전에 떠나는 목록의 상태를 먼저 적음(navSave)
function showApt(d,size){showR("apt",d,size);}
function showR(k,d,size="full",re){if(!NAV.busy)navSave();
  dispatchEvent(new CustomEvent("yn:sheet",{detail:{[k]:d,_m:re&&re.ui||null,_b:navBackTo(k,d)}}));sheet.className=size;SB.scrollTop=0;navRec(k,d,size);}
function openAptI(i,k){openApt(AP[i],k,1);}
// 단지 → 장소: 직선 거리선과 도보 시간(직선 × 1.3, 시속 4.5km 가정)을 그리고 두 곳이 다 보이게 이동
const gPl=L.layerGroup().addTo(map);
function goPlace(la,lo,n,ic){const a=AP[S.sel];if(!a)return;gPl.clearLayers();
  const d=km(a,{lat:la,lng:lo}),wk=Math.round(d*1.3/4.5*60),lab=`${dist(d)}${d<=3?` · 도보 약 ${wk}분`:""}`;
  L.polyline([[a.lat,a.lng],[la,lo]],{color:"#7c4dff",weight:3,dashArray:"6 6",interactive:false}).addTo(gPl);
  L.marker([la,lo],{zIndexOffset:9500,interactive:false,icon:L.divIcon({className:"",html:`<div class="plc"><b>${esc(n)}</b><span>${lab}</span></div>`,iconSize:null})}).addTo(gPl);
  const mob=innerWidth<=820;if(mob&&sheet.className==="full")sheet.className="peek";  // 휴대폰: 시트를 반으로 내려 두 곳이 다 보이게
  map.fitBounds(L.latLngBounds([[a.lat,a.lng],[la,lo]]),{maxZoom:16,paddingTopLeft:[60,90],paddingBottomRight:mob?[60,innerHeight*.55]:[440,60]});}
function goSchool(nm){const go=()=>{const a=AP[S.sel];if(!a)return;const b=nm.replace(/초$/,"");
  const c=(SCHOOLS||[]).filter(x=>x[1]==="e"&&(x[0]===b+"초등학교"||x[0].startsWith(b+"초"))).sort((p,q)=>km(a,{lat:p[2],lng:p[3]})-km(a,{lat:q[2],lng:q[3]}))[0];
  if(c)goPlace(c[2],c[3],c[0].replace("초등학교","초"),"초");else alertBox("학교 위치를 찾지 못했어요");};
  if(SCHOOLS&&SCHOOLS.length)go();else getJ("data/school.json").then(x=>{SCHOOLS=x;go();});}
function hideSheet(){navSave();gPl.clearLayers();gHL.clearLayers();_hlI=null;_nwI=null;sheet.className="";S.sel=null;drawA();setTab("map");navRec(null);}
// ── 뒤로·앞으로 ──
// 화면(시트 종류·단지) 하나가 기록 한 칸. 같은 화면을 다시 그리면(별 누름·예산 바꿈 등) 칸을 늘리지 않고 덮어씀.
// 지도를 옮기면 지금 칸의 지도 위치만 고침 → 뒤로 가면 그 화면과 그때 보던 지도 위치로 돌아감.
// 브라우저 기록(pushState)과 같이 써서 휴대폰의 뒤로 가기(제스처·버튼)도 앱 안에서 한 화면씩 돌아감.
// 목록 → 상세: 넘어가기 직전에 목록 칸에 스크롤·펼친 칸(details)·시트 높이·React 화면 값(useNavState: 추천 결과 등)을 적어 두고(navSave),
// 뒤로·앞으로로 그 칸에 오면 다시 찾지 않고 그대로 되살림(navGo). 목록에서 들어온 화면 맨 위에는 '‹ 목록 이름' 막대(navBackTo, 누르면 history.go).
// AI 대화창·검색 목록에서 단지로 갔으면 그 칸에 ov(겹친 창)를 적어 두고, 그 칸으로 돌아오면 다시 열고 떠나면 닫음
const NAV={L:[],i:-1,id:Math.random().toString(36).slice(2),busy:false,hold:false,leave:false};let _tab="map";
addEventListener("yn:tab",e=>{_tab=e.detail;});
const navView=()=>{const c=map.getCenter();return [c.lat,c.lng,map.getZoom()];};
const navKey=(k,d)=>k==null?"map":k==="apt"?"apt:"+S.sel:k+":"+((d&&typeof d==="object"&&(d.i??d.n??d.name??d.k))??"");
const navSt=()=>({...(history.state||{}),nav:NAV.i,navId:NAV.id});
function navSig(){dispatchEvent(new CustomEvent("yn:nav",{detail:{back:NAV.i>0,fwd:NAV.i<NAV.L.length-1}}));}
// 대화창·검색 목록에서 넘어가는 중(NAV.leave)이면 같은 화면이라도 새 칸(뒤로 가면 대화창·검색 목록으로). 다른 길로 떠나면 그 칸의 겹친 창 표시는 지움
function navRec(k,d,size){if(NAV.busy||NAV.i<0)return;const key=navKey(k,d),cur=NAV.L[NAV.i],lv=NAV.leave;NAV.leave=false;
  const e={key,k,d,size:size||"full",sel:S.sel,fa:_fa,tab:k==null?"map":_tab,v:navView()};
  if(cur&&cur.key===key&&!lv){if(cur.ov)e.ov=cur.ov;if(cur.go)e.go=cur.go;NAV.L[NAV.i]=e;return;}
  if(cur&&cur.ov&&!lv){if(cur.ov.go)ovSet("srch",null);else delete cur.ov;}  // go: 바로 열기로 연 검색칸(ovOpen)은 접기만 하고, 뒤로 오면 다시 엶
  NAV.L.splice(NAV.i+1);NAV.L.push(e);NAV.i=NAV.L.length-1;if(k==="leaf")e.go=_go;goSet(e.go);history.pushState(navSt(),"",location.href);navSig();}
// 지도 위치를 먼저 맞춘 뒤 화면을 그림(지도 화면 기준으로 다시 찾는 목록이 그때 화면으로 찾게). 떠나는 칸의 상태는 먼저 적어 둠
function navGo(i){const e=NAV.L[i];if(!e)return;const f=NAV.L[NAV.i];navSave();NAV.i=i;NAV.busy=true;NAV.leave=false;
  try{closePop();
    map.setView([e.v[0],e.v[1]],e.v[2],{animate:false});
    if(e.k==null)hideSheet();
    else if(e.k==="apt"&&AP[e.sel])openApt(AP[e.sel],e.fa,true,e.size);
    else{if(e.k==="apt")S.sel=e.sel;if(e.k==="fav")e.d=favNow();showR(e.k,e.d,e.size,e);}
    if(e.k){sheet.className=e.size;navPos(e);}
    setTab(e.tab);
  }finally{NAV.busy=false;}
  if(f&&f!==e&&f.ov&&!(e.ov&&e.ov.t===f.ov.t))ovSet(f.ov.t,null);if(e.ov)ovSet(e.ov.t,e.ov);
  goSet(e.go||(e.ov&&e.ov.go));navSig();}
function navInit(){NAV.L=[{key:"map",k:null,size:"",sel:null,tab:"map",v:navView()}];NAV.i=0;history.replaceState(navSt(),"",location.href);navSig();}
map.on("moveend",()=>{const e=NAV.L[NAV.i];if(e&&!NAV.busy&&!NAV.hold)e.v=navView();});
/** 떠나기 직전 지금 칸(시트가 열려 있을 때)의 화면 상태: 스크롤·펼친 칸·React 화면 값·시트 높이(반만 열었으면 반으로 돌아옴) */
function navSave(){const e=NAV.L[NAV.i];if(!e||!e.k||NAV.busy||!sheet.className)return;
  e.sy=SB.scrollTop;e.det=[...SB.querySelectorAll("details")].map(x=>x.open);e.ui={...sheetMem.cur};e.size=sheet.className;}
/** 되살린 칸의 펼친 칸·스크롤(같은 목록을 그대로 그렸을 때만 펼친 칸 개수가 맞음).
 *  내용이 늦게 차는 화면(안내 방문 수 등)은 1초쯤 다시 맞춰 봄 — 그사이 사용자가 스크롤하면 멈춤 */
function navPos(e){if(e.det){const D=SB.querySelectorAll("details");if(D.length===e.det.length)D.forEach((x,k)=>{x.open=e.det[k];});}
  if(!e.sy)return;let last=-1,k=0;
  const f=()=>{if(NAV.L[NAV.i]!==e||(last>=0&&Math.abs(SB.scrollTop-last)>1))return;
    SB.scrollTop=e.sy;last=SB.scrollTop;if(Math.abs(last-e.sy)>1&&++k<12)setTimeout(f,90);};
  f();}
/** 목록에서 상세로 가며 지도를 먼저 옮길 때(지도에서 보기·청약 공고·검색): 옮기는 동안 목록 칸의 지도 위치가 상세 위치로 바뀌지 않게 */
function navHold(f){NAV.hold=true;try{f();}finally{NAV.hold=false;}}
/** 그릴 화면(k,d)의 뒤로 막대 {t: 돌아갈 화면 이름, n: 칸 수}(규칙은 navBack.ts). 같은 화면을 다시 그리면 지금 칸, 아니면 다음 칸 기준 */
function navBackTo(k,d){if(NAV.i<0)return null;
  const cur=NAV.L[NAV.i],at=NAV.busy||(cur&&cur.key===navKey(k,d)&&!NAV.leave)?NAV.i:NAV.i+1;
  return backTo(NAV.L,at,k);}
/** 뒤로 막대: n칸 뒤로(브라우저 기록으로 → popstate → navGo) */
function navBackN(n){n=Math.max(1,Math.min(+n||1,NAV.i));if(NAV.i>0)history.go(-n);}
// AI 대화창·검색 목록(ov): 단지·추천으로 넘어갈 때 지금 칸에 적어 둠. 대화창은 휴대폰에서 단지를 열 때·자세히 조정을 누를 때 닫힘
const ovSet=(t,o)=>dispatchEvent(new CustomEvent(t==="chat"?"yn:chat":"yn:srch",{detail:o}));
function ovMark(o){const e=NAV.L[NAV.i];if(e){e.ov=e.ov&&e.ov.t===o.t?{...e.ov,...o}:o;NAV.leave=true;}}
function chatLeave(sy){ovMark({t:"chat",sy:+sy||0});ovSet("chat",null);}
function srchLeave(q,sy){ovMark({t:"srch",q:String(q||"").slice(0,40),sy:+sy||0});}
/** 사용자가 대화창·검색 목록을 직접 닫으면 지금 칸의 표시를 지움(뒤로 와도 다시 열지 않게). 바로 열기로 만든 대화창 칸(lk)은 떠나서 바로 앞 지도 칸으로 */
function ovClear(t){const e=NAV.L[NAV.i],o=e&&e.ov;if(!o||o.t!==t||o.go)return;if(o.lk){NAV.L[NAV.i-1].v=navView();history.back();}else delete e.ov;}
/** 바로 열기: 지도 위에 대화창·검색칸을 새 칸으로 엶(뒤로 가면 닫히고 지도) */
function ovOpen(o){NAV.leave=true;navRec(null);NAV.L[NAV.i].ov=o;ovSet(o.t,o);goSet(o.go);}
addEventListener("popstate",ev=>{const st=ev.state;
  if(!st&&linkGo(1))return;  // 앱을 연 채로 주소만 바로 열기 링크로 바뀜
  if(st&&st.navId===NAV.id&&NAV.L[st.nav])navGo(st.nav);
  else if(NAV.i>=0){NAV.L=NAV.L.slice(0,1);hideSheet();NAV.i=0;history.replaceState(navSt(),"",location.href);navSig();}});
// ── 바로 열기: 블로그 글·공유 링크의 주소 끝 #go=…·#apt=…(읽기는 link.ts) ──
// 지도 자료를 받고(navInit) React 화면이 붙은 뒤(linkUi) 한 번 열고, 새로 고침·공유 때 다시 열리지 않게 주소에서 지움.
// 늘 지도 칸 위에 새 칸으로 열어 뒤로 가면 지도. 처음 안내(Onboard)는 그 화면이 열릴 때까지, 링크로 연 대화창·검색칸은 떠날 때까지 숨김(#app.link)
/** 다음에 여는 단지 화면에서 바로 보일 칸("cost"·"jeonse"). 단지나 다른 화면을 열면 지움(구·시 화면은 거쳐 갈 수 있음) */
function goSet(v){_go=v||null;const e=NAV.L[NAV.i];$("#app").classList.toggle("link",!!(LINK||_go||(e&&e.ov&&e.ov.lk)));}
function linkUi(){_ui=true;linkGo();}
/** ev: 앱을 연 채로 주소가 바뀌면(popstate·hashchange) 다시 읽음. 링크면 true */
function linkGo(ev){if(ev){const n=readLink(location.hash);if(!n)return false;LINK=n;goSet(null);if(n.from)visitPing(n.from);}
  const l=LINK;if(!l||!_ui||NAV.i<0)return !!l;
  LINK=null;history.replaceState(history.state,"",location.pathname+location.search);
  // 주소가 바뀌며 브라우저가 만든 기록(상태 없음)은 새 지도 칸으로 삼음
  if((history.state||{}).navId!==NAV.id){navSave();NAV.L.splice(NAV.i+1);NAV.L.push({key:"map",k:null,size:"",sel:null,tab:"map",v:navView()});NAV.i++;NAV.leave=false;history.replaceState(navSt(),"",location.href);navSig();}
  closePop();ovSet("chat",null);ovSet("srch",null);hideSheet();
  const g=l.go,go=g==="cost"||g==="jeonse"?g:null,end=()=>goSet(_go);
  if(l.apt)goKey(l.apt,go).finally(end);
  else if(g==="gajeom")aplLoad().then(d=>{if(d)aplSheet(null,"",true);}).finally(end);
  else{if(g==="budget")goTab("bud");else if(g==="ai")ovOpen({t:"chat",sy:0,lk:1});else if(go)ovOpen({t:"srch",q:"",sy:0,go});end();}
  return true;}
addEventListener("hashchange",()=>{linkGo(1);});
function navBack(){if(NAV.i>0)history.back();}
function navFwd(){if(NAV.i<NAV.L.length-1)history.forward();}
$("#grab").onclick=()=>{sheet.className=sheet.className==="full"?"peek":"full";};
const regTxt=l=>l.reg===1?' · <span style="color:#b03a2e">규제지역<small style="color:#8a83a0"> (__REGASOF__ 국토부 발표)</small></span>':l.reg===2?' · <span style="color:#b37900">일부 규제(확인 필요)</span>':"";
/** 아파트 토지거래허가구역 안내(policy.ts per) */
const perOf=l=>{const x=permitOf(l.s,l.f);return x?{until:x.until.slice(0,7).replace("-","년 ").replace(/ 0/," ")+"월 "+ +x.until.slice(8)+"일",end:x.end,apt:x.apt,url:SRC[x.src].url}:null;};
const perTxt=l=>{const x=perOf(l);return x?` · <span style="color:#0b7285">토지거래허가구역<small style="color:#8a83a0"> (${x.end?x.until+"에 끝남, 연장 확인 필요":x.until+"까지"})</small></span>`:"";};
const workL=()=>S.work;
const workTxt=l=>{const w=workL();return w?` · 직장까지 직선 ${km(l,w).toFixed(0)}km`:"";};
// 출퇴근 추정(map/commute.ts): 직장 1.5km 안 역에서 출발해 지하철 그래프(역 × 노선, 환승 5분)를 최단거리로 펼친 뒤, 단지 1.5km 안 역까지 걷기를 더함.
// 직장이 같으면 역까지 시간표(CM)와 단지별 값(a._cm)을 다시 쓰지 않음
let CM=null,CMK="";
function commuteBase(){const w=S.work;if(!w)return null;const k=w.lat+","+w.lng;if(CMK===k)return CM;CMK=k;CM=cmBase(TRANSIT,w);return CM;}
function commute(a){const w=S.work;if(!w)return null;const B=commuteBase();if(a._cmk===CMK)return a._cm;a._cmk=CMK;a._cm=commuteMin(TRANSIT,B,w,a);return a._cm;}
function nearStn(a){let best=null,bd=1e9;TRANSIT.stations.forEach(([n,la,lo])=>{const k=km(a,{lat:la,lng:lo});if(k<bd){bd=k;best=[n,la,lo];}});return best?{n:best[0],lat:best[1],lng:best[2],d:bd}:null;}
const nearDev=l=>nearDevOf(l,TOWN,RAIL);
function bars(vals,lab,col,fmt){const W=340,H=96,pl=30,pb=16,n=vals.length,v=vals.map(x=>x||0),mx=Math.max(...v.map(Math.abs),1),neg=v.some(x=>x<0),z=neg?6+(H-pb-6)/2:H-pb,bw=(W-pl-4)/n;
  let g=`<line x1="${pl}" x2="${W}" y1="${z}" y2="${z}" stroke="#ccc"/>`;v.forEach((x,i)=>{const h=Math.abs(x)/mx*(neg?(H-pb-6)/2:H-pb-6);g+=`<rect x="${pl+i*bw+1}" y="${x>=0?z-h:z}" width="${Math.max(1,bw-2)}" height="${h}" fill="${typeof col==="function"?col(x):col}" rx="1.5"/>`;});
  lab.forEach(([i,t])=>g+=`<text x="${pl+i*bw}" y="${H-3}" font-size="9" fill="#888">${t}</text>`);g+=`<text x="${pl-3}" y="10" font-size="9" fill="#888" text-anchor="end">${fmt(mx)}</text>`;
  return `<svg viewBox="0 0 ${W} ${H}" width="100%">${g}</svg>`;}
function leafFlow(l){const M=META.months,lab=M.map((m,i)=>[i,m]).filter(([i,m])=>m.endsWith("01")).map(([i,m])=>[i,m.slice(2,4)+"."+m.slice(4)]);
  const m84=l.m84||[],pts=m84.map((v,i)=>v==null?null:[i,v]).filter(Boolean),mn=Math.min(...pts.map(p=>p[1])),mx=Math.max(...pts.map(p=>p[1]));
  const W=340,H=110,pl=38,bw=(W-pl-4)/M.length,y=v=>8+(H-26)*(1-(v-mn)/((mx-mn)||1));
  const line=pts.length>2?`<svg viewBox="0 0 ${W} ${H}" width="100%"><text x="${pl-3}" y="${y(mx)+3}" font-size="9" text-anchor="end" fill="#888">${eokM(mx)}</text><text x="${pl-3}" y="${y(mn)+3}" font-size="9" text-anchor="end" fill="#888">${eokM(mn)}</text>
   <polyline fill="none" stroke="#4c6ef5" stroke-width="2" points="${pts.map(([i,v])=>`${pl+i*bw+bw/2},${y(v)}`).join(" ")}"/>${lab.map(([i,t])=>`<text x="${pl+i*bw}" y="${H-3}" font-size="9" fill="#888">${t}</text>`).join("")}</svg>`:'<div class="src">84㎡형 월별 거래가 적어 그래프를 그리지 않았어요</div>';
  const jr=jrOf(l);
  const mg=l.mig,ml=META.migYm||[],mg12=mig12(mg);
  const yr=YEAR,sup=l.sup||{},sy=supYrs(META.end).map(y=>[y,sup[y]||0]);
  return `<div class="sec"><h4>시장 흐름</h4>
   <div class="sm2">84㎡형 월별 중위가 (3년)</div>${line}
   <div class="sm2">월별 거래량 (해제 제외, 모든 면적)</div>${bars(l.vol||[],lab,"#91a7ff",m=>Math.round(m)+"건")}
   <div class="facts" style="margin-top:8px"><div><small>84㎡형 전세가율</small><b>${jr!=null?jr+"%":"-"}</b><small>${l.jmed?"전세 중위 "+eokM(l.jmed):"전세 거래 적음"}</small></div>
    <div><small>최근 12개월 순이동</small><b style="color:${mg12>0?"#087f5b":"#c92a2a"}">${mg12!=null?(mg12>0?"+":"")+mg12.toLocaleString()+"명":"-"}</b><small>${mg?(mg.lv==="시"?mg.n+" 전체 값":"전입 − 전출"):"자료 없음"}</small></div></div>
   ${mg?`<div class="sm2">월별 순이동 (${ml[0].slice(2,4)}.${ml[0].slice(4)}~${ml[ml.length-1].slice(2,4)}.${ml[ml.length-1].slice(4)})</div>${bars(mg.m,ml.map((m,i)=>[i,m]).filter(([i,m])=>m.endsWith("01")).map(([i,m])=>[i,m.slice(2,4)+"년"]),x=>x>=0?"#63e6be":"#ffa8a8",m=>Math.round(m).toLocaleString())}`:""}
   <div class="sm2">입주 예정 세대수 (청약홈 모집공고 기준)</div><div class="supy">${sy.map(([y,n])=>`<div><b>${n?n.toLocaleString():"-"}</b><small>${y}년</small></div>`).join("")}</div>
   <details class="more"><summary>출처</summary><div class="src">거래량·중위가: 국토교통부 매매 실거래 · 전세가율: 전월세 실거래(월세 0원) 중위 ÷ 매매 중위(최근 1년) · 순이동: 통계청 KOSIS 시군구별 순이동자수 · 입주 예정: 청약홈 분양정보의 공급세대수(조합원분 등 청약 외 물량 빠짐, ${META.supAsOf} 받음)</div></details></div>`;}
function openLeaf(l){
  S.sel=null;const k=sk(),m=l.med[k],fc=fitCls(m,l,budSaved()),b={max:budMax(l.reg>0,!(l.m??1))};
  showR("leaf",{i:l.i,t:`${l.s} ${l.f}`,meta:`${gTxt(l)} 단지 ${l.napt}곳 · 1년 거래 ${l.nn.all.toLocaleString()}건${regTxt(l)}${perTxt(l)}${workTxt(l)}`,
    sizes:[["59","59㎡형"],["84","84㎡형"],["L","대형"]].map(([x,t])=>({t,v:eokM(l.med[x]),n:l.nn[x]})),
    bud:budSaved()?{fc,max:eok(b.max),msg:m==null?"":fc==="in"?"중위가 기준 예산 안":"중위가가 "+eok(m/10000-b.max)+" 높아요"}:null,
    flow:leafFlow(l),top:(l.top||[]).map(([gi,nm,umd,p])=>({gi,nm:unEnt(nm),umd,p:eokM(p)})),dev:nearDev(l),ind:indOf(l),gosi:(META.town||{}).gosi||"",
    src:`${META.start.slice(0,4)}.${META.start.slice(4)}~${META.end.slice(0,4)}.${META.end.slice(4)}`});
}
/** o.map: 목록의 '지도에서 보기' — 단지 화면을 낮게(peek) 열어 지도에서 단지가 보이게(focusApt가 시트 위 지도 칸으로 옮김). 표식 누르기·검색은 크게(full) */
/** 찾은 면적(sz)의 칸: 지도 면적 칩(84㎡형)과 다른 면적으로 찾았을 때 단지 화면이 그 면적으로 열리게 */
const szFa=(a,sz)=>sz?defFa(a,sz):undefined;
async function goApt(i,li,o){if(!AP[i]&&li!=null)await loadLeaf(li);const a=AP[i];if(!a)return;
  // 확대 15에서 단지가 시트 위 빈 칸(휴대폰: 위에서 27%, PC: 오른쪽 시트 왼쪽 가운데)에 오도록 처음부터 그 중심으로 옮김
  // (예전: 단지를 가운데 두고 80ms 뒤 panBy → 확대 애니메이션이 끝나며 덮여서 단지가 시트 경계에 걸림)
  // 옮기는 동안은 목록 칸의 지도 위치를 그대로 둠(navHold) → 뒤로 가면 목록과 그때 지도로 한 번에 돌아옴
  navHold(()=>{if(o&&o.map)setTab("map");const sz=map.getSize(),tg=innerWidth<=820?L.point(sz.x/2,sz.y*.27):L.point((sz.x-440)/2,sz.y/2);
    map.setView(a.q===3?[a.lat,a.lng]:map.unproject(map.project([a.lat,a.lng],15).subtract(tg).add(sz.divideBy(2)),15),15);openApt(a,o&&(o.fa??szFa(a,o.sz)),false,o&&o.map?"peek":"full",true,o&&o.go);});}
// 단지 화면 '시세' 그래프: 매매만(해제는 빼고, 직거래는 빈 동그라미). 첫 거래부터 지금까지, 선은 달마다의 중위 가격(전체 면적이면 섞이므로 선 없음)
function chart(T,fa){
  const ts=T.filter(t=>!t.x&&(fa==="all"||String(t.a)===fa));if(!ts.length)return "";
  const W=340,H=160,pr=40,pb=20,ps=ts.map(t=>t.p),mn=Math.min(...ps),mx=Math.max(...ps),gp=Math.max((mx-mn)*.12,mx*.01),lo=mn-gp,hi=mx+gp;
  const d0=Math.max(HD0,Math.min(...ts.map(t=>t.d),0)),x=d=>5+(W-pr-10)*(d-d0)/(365-d0),y=p=>8+(H-pb-14)*(1-(p-lo)/(hi-lo));
  const g=[mx,(mx+mn)/2,mn].filter((p,k)=>mx>mn||!k).map(p=>`<line x1="0" x2="${W-pr}" y1="${y(p)}" y2="${y(p)}" stroke="#eceef2"/><text x="${W-pr+5}" y="${y(p)+4}" font-size="11" fill="#6b7280">${eokM(p)}</text>`).join("");
  const M={};if(fa!=="all")ts.forEach(t=>{if(!t.r)(M[dstr(t.d).slice(0,7)]??=[]).push(t);});
  const pts=Object.values(M).map(L=>[L.reduce((s,t)=>s+t.d,0)/L.length,med(L.map(t=>t.p))]).sort((a,b)=>a[0]-b[0]).map(([d,p])=>`${x(d).toFixed(1)},${y(p).toFixed(1)}`),few=ts.length<=40;
  return `<svg class="ach" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="매매 실거래가 ${ts.length}건, ${eokM(mn)}에서 ${eokM(mx)}">${g}<text x="0" y="${H-3}" font-size="11" fill="#6b7280">${dstr(d0).slice(2,7)}</text><text x="${W-pr}" y="${H-3}" font-size="11" text-anchor="end" fill="#6b7280">${dstr(364).slice(2,7)}</text>`
    +ts.map(t=>t.r?`<circle cx="${x(t.d)}" cy="${y(t.p)}" r="3.2" fill="#fff" stroke="#f08c00" stroke-width="1.6"/>`:`<circle cx="${x(t.d)}" cy="${y(t.p)}" r="${few?3.6:2.4}" fill="#6c7cff" fill-opacity="${few?1:.35}"/>`).join("")
    +(pts.length>1?`<polyline fill="none" stroke="#4c5be0" stroke-width="2" stroke-linejoin="round" points="${pts.join(" ")}"/>`:"")+`</svg>`
    +(ts.some(t=>t.r)?'<div class="lg"><span><i style="background:#6c7cff"></i>매매</span><span><i style="border:1.6px solid #f08c00;background:#fff"></i>직거래</span></div>':"");
}
let _fa=null;  // 단지 화면에서 고른 면적(관심단지 별을 눌러 다시 그릴 때 유지)
/** 전세 위험 신호에 넘기는 값(단지 상세와 AI 대화가 같이 씀): 고른 면적(fa)의 최근 1년 매매가·전세 보증금(만 원), 기간, 수도권 여부 */
const jeoOf=(l,fa,ok,js)=>({s:ok.map(t=>t.p),j:js.map(t=>t.p),from:META.start.slice(0,4)+"."+META.start.slice(4),to:META.end.slice(0,4)+"."+META.end.slice(4),metro:!!(l.m??1),area:fa==null||fa==="all"?null:+fa});
/** 별 누르기. o: AI 대화에서 담고 뺄 때(화면은 favDraw가 다시 그림). 이 기기에 저장했으면 true */
function toggleFav(i,o){const a=AP[i],k=a.key;if(S.fav.has(k))favOff(k);else{S.fav.add(k);NEWS[k]=nSnap(trs(a),today());FP[k]={t:today(),p:repsOf(a)};}newsSave();const ok=favSave();newsCount();if(o)return ok;
  if(!ok)alertBox("이 기기에 저장하지 못했어요");openApt(a,_fa,true);drawA();return ok;}
function nearestDev(a){let best=null;RAIL.forEach(r=>r.lines.forEach(l=>l.forEach(p=>{const k=km(a,{lat:p[0],lng:p[1]});if(!best||k<best.d)best={n:r.n,d:k,ic:"철도",lat:p[0],lng:p[1]};})));
  TOWN.forEach(t=>{const k=km(a,t);if(!best||k<best.d)best={n:t.n.replace(/ ?(공공주택지구|도시개발구역|택지개발지구|지구)$/,""),d:k,ic:"택지",lat:t.lat,lng:t.lng};});return best&&best.d<=5?best:null;}
function focusApt(a){if(!a||a.lat==null)return;const sz=map.getSize(),pt=map.latLngToContainerPoint([a.lat,a.lng]),mob=innerWidth<=820;
  if(mob){const top=sz.y*.08+60,bot=sz.y*.42;if(pt.y<top||pt.y>bot||pt.x<30||pt.x>sz.x-30)map.panBy([pt.x-sz.x/2,pt.y-sz.y*.27],{animate:true});}
  else{const right=sz.x-440;if(pt.x>right-30||pt.x<40||pt.y<80||pt.y>sz.y-40)map.panBy([pt.x-(right/2),pt.y-sz.y/2],{animate:true});}}
// 고른 단지 강조: 깜빡이는 고리(목록의 '지도'·표식 누르기 모두). 단지 화면을 닫으면 지움
const gHL=L.layerGroup().addTo(map);let _hlI=null;
function hlApt(a){if(_hlI===a.i)return;_hlI=a.i;gHL.clearLayers();if(a.q===3)return;
  L.marker([a.lat,a.lng],{interactive:false,keyboard:false,zIndexOffset:9000,icon:L.divIcon({className:"",html:'<div class="hlring"><i></i><i></i></div>',iconSize:[0,0]})}).addTo(gHL);}
/** go: 화면에서 바로 보일 칸("cost"·"jeonse", 없으면 바로 열기 링크가 정해 둔 _go) */
function openApt(a,fa,keep,size,nofocus,go){if(!keep&&size!=="peek")go=go||_go;
  if(S.sel!==a.i)gPl.clearLayers();S.sel=a.i;hlApt(a);if(!keep&&!nofocus&&a.q!==3)setTimeout(()=>focusApt(a),80);const l=LEAF[a.li],{areas,keys}=areasOf(a);
  // 면적 탭 = 전용면적 타입(84.97㎡·84.95㎡ 등, 같은 84㎡형 안의 A·B·C 타입). 처음엔 지도 대표가를 낸 타입
  const rb=sk()!=="all"&&a.rep[sk()];
  if(fa!=null&&fa!=="all"&&!areas[fa])fa=null;
  if(fa==null)fa=defFa(a,sk());_fa=fa;
  const {ts,okA,ok,last,md,rp,big:bigP,js,jmd,jFew,jr}=aptVal(a,fa);
  const pk=okA.reduce((m,t)=>!m||t.p>m.p?t:m,null),drop=last&&pk?Math.round((last.p/pk.p-1)*100):null;
  const K=a.K,cm=S.work?commute(a):null;
  const b=budget(l.reg>0,!(l.m??1)),bm=budMax(l.reg>0,!(l.m??1)),fc=bigP!=null?fitCls(bigP,l,budSaved()):"na";
  const q=encodeURIComponent(`${l.f} ${a.umd} ${a.name} 매물`);
  const st=nearStn(a),jb=nearJobs(a)[0],dv=nearestDev(a),ap=a.q>1?"≈":"";
  const es=a.es||[];
  const nm=x=>x.replace(/\(주\)|주식회사|㈜/g,"").trim();
  const chips=[es.length?{ic:"초",t:es.slice(0,2).join("·")+(es.length>2?" 외":""),tip:`배정 초등학교 위치 보기 (통학구역: 한국교육시설안전원 ${SCH_DT})`,go:{school:es[0]}}:null,
    st?{ic:"역",t:`${st.n} ${ap}${dist(st.d)}`,tip:"역 위치 보기(직선거리)",go:{la:st.lat,lo:st.lng,n:st.n+"역"}}:null,
    jb?{ic:"회사",t:`${nm(jb.j[0]).slice(0,10)} ${dist(jb.d)}`,tip:"사업장 위치 보기 (10km 안 가장 큰 사업장)",go:{la:jb.j[5],lo:jb.j[6],n:nm(jb.j[0])}}:null,
    dv?{ic:dv.ic,t:`${dv.n.slice(0,10)} ${dist(dv.d)}`,tip:"위치 보기 (가까운 개발호재)",go:{la:dv.lat,lo:dv.lng,n:dv.n}}:null].filter(Boolean);
  const gap=bigP!=null?bigP/10000-bm:0;
  // 면적 탭: 거래 많은 8개 + 지도 대표가 타입 + 지금 고른 타입(8개 밖이어도 탭에 넣어 선택 표시·되돌아가기가 되게)
  const tabs=[...new Set([...keys.slice(0,8),rb&&areas[String(rb.a)]?String(rb.a):null,fa!=="all"?String(fa):null].filter(Boolean))];
  const bigOf=k=>{const v=aptVal(a,k).big;return v!=null?eokM(v):"-";};
  // 관심단지 새 소식: 처음 그릴 때 계산해 두고(면적 탭을 바꿔도 유지) 본 것으로 기록
  if(_nwI!==a.i){_nwI=a.i;_nwV=null;if(S.fav.has(a.key)){const nw=nDiff(trs(a),NEWS[a.key]);_nwV=nw&&(nw.n||nw.cx)?newsView(nw):null;NEWS[a.key]=nSnap(trs(a),today());newsSave();newsCount();}}
  // 화면은 React(web/src/AptSheet.tsx)가 그린다. 여기서는 보여 줄 값만 만들어 넘김
  showApt({i:a.i,name:a.name,grade:gTxt(l),f:l.f,umd:a.umd,age:a.age,reg:l.reg>0,per:perOf(l),approx:a.q>1,nopos:a.q===3,lead:a.lead?`${a.umd.split(" ").pop()} ㎡당 실거래가 1위 · ${a.lead.of}곳 중 · ㎡당 ${a.lead.v.toLocaleString()}만 원(최근 1년 중위 · 거래 ${a.lead.n}건)`:null,s:l.s,go:go||null,fav:S.fav.has(a.key),key:a.key,news:_nwV,sizes:tabs.sort((x,y)=>+x-+y).map(k=>({k,p:bigOf(k)})),pAll:bigOf("all"),fa:String(fa),
    big:bigP!=null?eokM(bigP):"-",sub:rp?(rp.n>1?`최근 ${rp.n}건 평균`:"최근 거래 1건")+(rp.ref?" · 저층·직거래 포함(참고)":""):last?`마지막 거래 ${dstr(last.d).slice(2,7)}`:"",rp:rp?repTxt(rp):"",
    last:last?`${eokM(last.p)} · ${last.fl}층 · ${dstr(last.d).slice(2)}${last.r?" · 직거래":""}`:"",med:eokM(md),cnt:ok.length,chart:chart(a.T,fa),hist:aptHist(a,fa),
    peak:pk&&last&&fa!=="all"?{v:drop===0?"최고가":drop+"%",t:!rp||okA.length<2?"":drop===0?"3년 최고가 수준":`최고가보다 ${-drop}% 낮음`,s:`최고 ${eokM(pk.p)} (${dstr(pk.d).slice(2,7)})`}:null,
    jr:jr!=null?jr+"%":"-",jSub:jTxt({js,jmd,jFew,ok}),
    K:K?{hh:K[0],dong:K[1],ym:K[2].slice(0,4)+"."+K[2].slice(4,6),fl:K[4],park:K[3],kind:K[5]||"-"}:null,
    work:S.work?{n:S.work.n.length>9?S.work.n.slice(0,8)+"…":S.work.n,cm,why:cm!=null?"":!stnNear(TRANSIT,a)?"근처에 역이 없어요":!stnNear(TRANSIT,S.work)?"직장 근처에 역이 없어요":"지하철로 이어지지 않아요"}:null,chips,
    bud:bigP!=null&&budSaved()?{fc,max:eok(bm),gap:eok(gap),strict:S.mpay>0,pr:bigP/10000,mx:bm}:null,q,
    // 진짜 필요한 돈(React CostBox가 costs.ts로 계산): 대표가(만 원), 규제·지방 여부, 고른 면적(전용㎡, 전체면 null)
    cost:bigP!=null?{p:bigP,reg:l.reg>0,jb:!(l.m??1),area:fa==="all"?null:+fa,pd:isPD(l.s,l.f)}:null,
    // 전세 위험 신호(React JeonseBox가 map/jeonse.ts로 계산)
    jeo:jeoOf(l,fa,ok,js),
    trades:ts.slice(0,40).map(t=>({d:dstr(t.d).slice(2),r:!!t.r,x:!!t.x,a:t.a,fl:t.fl,p:eokM(t.p)})),
    jeonse:js.slice().sort((x,y)=>y.d-x.d).slice(0,30).map(t=>({d:dstr(t.d).slice(2),a:t.a,p:eokM(t.p)})),
    region:indOf(l)},keep?sheet.className||"full":size||"full");
  drawA();
}// 택지지구·철도 화면은 React(web/src/MapSheets.tsx)가 그린다
function openTown(i){const d=TOWN[i];
  showR("town",{n:d.n,t:d.t,stage:d.stage,dates:d.dates,chg:d.chg||"",area:areaT(d.area),
    pop:d.pop||0,hh:d.hh||0,loc:d.loc,upd:d.upd,poly:!!d.poly,gosi:(META.town||{}).gosi||"",geom:(META.town||{}).geom||""});}
function openRail(i){const r=RAIL[i];
  showR("rail",{n:r.n,st:r.st,open:r.open||"",src:r.src||"",stations:stnsOf(RSTN,r.n).join(" · ")});}
// 내 예산 화면은 React(web/src/BudgetSheet.tsx)가 그린다. 값이 바뀌면 budChanged, 표시할 숫자는 budView
function budSheet(){showR("bud",true,"full");}
function budChanged(){localStorage.setItem("ynBud",JSON.stringify(Object.fromEntries(BUD_KEYS.map(k=>[k,S[k]]))));if(!S.bon)S.fit=false;renderBud();drawWork();redraw();}
// 내 예산 초기화(내 예산 화면의 '초기화'를 확인한 뒤): 모든 칸을 처음 값(state.ts BUD0)으로, 직장 위치·저장본(ynBud·ynWork)을 지우고 지도 색칠·지도 거르기의 예산·출퇴근을 끔
function budReset(){Object.assign(S,BUD0);S.fit=false;S.cm=0;S.work=null;try{localStorage.removeItem("ynBud");localStorage.removeItem("ynWork");}catch(e){}renderBud();drawWork();redraw();budSheet();}
register({budReset});
// 직장 검색: 브이월드 검색 API(장소·도로명 주소), 고른 위치는 이 기기에만 저장
let _wn=0;
function vwSearch(q,type){return new Promise(res=>{const cb="_vw"+(++_wn),sc=document.createElement("script");
  const to=setTimeout(()=>{delete window[cb];sc.remove();res([]);},6000);
  window[cb]=d=>{clearTimeout(to);delete window[cb];sc.remove();const r=d&&d.response;res(r&&r.status==="OK"?r.result.items:[]);};
  sc.src=`https://api.vworld.kr/req/search?service=search&request=search&version=2.0&size=8&format=json&errorformat=json&query=${encodeURIComponent(q)}&type=${type}${type==="address"?"&category=road":""}&key=${VK}&callback=${cb}`;
  sc.onerror=()=>{clearTimeout(to);delete window[cb];sc.remove();res([]);};document.body.appendChild(sc);});}
// 직장 찾기(브이월드 장소·주소, 전국). 출퇴근은 지하철·철도 그래프로만 계산하므로 수도권 상자 밖은 1.5km 안에 노선 역이 있는 곳만 고를 수 있고,
// 나머지는 이유(off)를 붙여 목록 아래쪽에 보여 줌(말없이 빼지 않음). 수도권 상자 안은 예전 그대로 모두 고를 수 있음
const inSdg=r=>r.lat>36.85&&r.lat<38.35&&r.lng>125.9&&r.lng<127.95;
const workOff=r=>inSdg(r)||stnNear(TRANSIT,r)?"":"수도권 밖은 지하철·철도역 1.5km 안만 직장으로 정할 수 있어요(출퇴근을 지하철로만 계산해요)";
async function workFind(q){
  const [pl,ad]=await Promise.all([vwSearch(q,"place"),vwSearch(q,"address")]);
  const rs=[...pl.map(it=>({n:it.title,sub:it.address.road||it.address.parcel,lat:+it.point.y,lng:+it.point.x})),
          ...ad.map(it=>({n:(it.address.bldnm||it.address.road).replace(/ \(.*\)$/,""),sub:it.address.road,lat:+it.point.y,lng:+it.point.x}))].filter((r,i,a)=>a.findIndex(o=>o.n===r.n&&o.sub===r.sub)===i);
  rs.forEach(r=>{const o=workOff(r);if(o)r.off=o;});
  return [...rs.filter(r=>!r.off),...rs.filter(r=>r.off)].slice(0,10);}
function setWork(w){if(w&&w.off)return;S.work=w?{n:w.n,lat:w.lat,lng:w.lng}:null;w?localStorage.setItem("ynWork",JSON.stringify(S.work)):localStorage.removeItem("ynWork");
  drawWork();redraw();budSheet();railState();if(w)map.setView([w.lat,w.lng],12);}
function drawWork(){gW.clearLayers();const l=workL();if(!l)return;[10,20].forEach(r=>L.circle([l.lat,l.lng],{radius:r*1000,color:"#2563eb",weight:1,fillOpacity:.03,dashArray:"4 4"}).addTo(gW));L.marker([l.lat,l.lng],{icon:L.divIcon({className:"",html:'<div class="wpin">직장</div>',iconSize:null}),zIndexOffset:9000}).addTo(gW);}
function setLayer(k){S.layer=k;railState();if(map.getZoom()>=AZ)map.setZoom(11);else redraw();}
function setZoneOn(on){S.zone=on;localStorage.ynZone=on?"1":"0";setZone();}
// 관심단지·비교 화면은 React(web/src/FavSheet.tsx)가 그린다. 여기서는 보여 줄 값만 만든다
/** 비교·단지 상세 그래프에 넘길 분기값(최근 3년, 직거래·해제 제외). 더 옛 분기는 화면이 cmpHist.ts로 받아 붙임 */
function histQ(A,k){const mm=a=>{const by={};a.T.filter(t=>!t.x&&!t.r&&band(t.a)===k).forEach(t=>{const e=new Date(T0.getTime()+t.d*864e5),q=qOf(e.getFullYear(),e.getMonth()+1);(by[q]=by[q]||[]).push(t.p);});return Object.entries(by).map(([q,v])=>[+q,med(v)]).sort((u,v)=>u[0]-v[0]);};
  const ym=s=>[+s.slice(0,4),+s.slice(4)];return {b:k,q0:qFull(...ym(META.hist)),q1:qOf(...ym(META.end)),as:A.map(a=>({c:LEAF[a.li].c,k:a.key.slice(LEAF[a.li].c.length+1)+"|"+a.by,r:mm(a)}))};}
/** 단지 상세의 긴 기간 그래프: 고른 타입의 면적대. 전체 면적이거나 크기가 많이 다른 타입이 섞인 면적대면 까닭만 */
function aptHist(a,fa){if(!a.T.length)return null;if(fa==="all")return {why:"면적을 고르면 3년보다 옛 시세도 볼 수 있어요"};const k=band(+fa);
  if(!sameSize([...new Set(a.T.filter(t=>band(t.a)===k).map(t=>t.a))]))return {why:"이 면적은 최근 3년만 보여요(옛 자료에는 크기가 다른 면적이 섞여 있음)"};
  const as=a.T.filter(t=>band(t.a)===k).map(t=>t.a);return {h:histQ([a],k),n:k==="L"||k==="etc"?`${Math.floor(Math.min(...as))}~${Math.ceil(Math.max(...as))}㎡`:k+"㎡형"};}
/** o(AI 대화): 면적대 size·대화에서 말한 직장 work로 보기(저장한 값은 그대로) */
function cmpSheet(ids,o){if(ids.length<2||ids.length>4){alertBox("2~4곳을 골라 주세요");return;}const A=ids.map(i=>AP[i]),k=(o&&o.size)||(S.size==="all"?"84":S.size),ow=S.work,C=["#4c6ef5","#f76707","#12b886","#ae3ec9"];
  const T=a=>a.T.filter(t=>!t.x&&band(t.a)===k),T1=a=>T(a).filter(t=>t.d>=0);
  // 그래프: 최근 분기값만 만들어 넘기고, 기간 늘리기·옛 자료 받기·그림은 화면(FavSheet.tsx)과 cmpHist.ts가 함
  const chart=histQ(A,k);
  const fmtJ=a=>{const r=bandVal(a,k).jr;return r!=null?r+"%":"-";};
  const drop=a=>{const t=T(a);if(!t.length)return "-";const pk=Math.max(...t.map(u=>u.p)),la=t.sort((u,v)=>v.d-u.d)[0].p;return la===pk?"최고가":Math.round((la/pk-1)*100)+"%";};
  // 칸 하나 = {l: 줄들, s: 아래 작은 글씨}
  const row=(t,f)=>({t,c:A.map(a=>{const v=f(a);return typeof v==="string"?{l:[v]}:v;})});
  if(o&&o.work)S.work=o.work;let rows;
  try{rows=[row("위치",a=>LEAF[a.li].n+" "+a.umd),row("최근 거래",a=>{const t=T(a)[0];return t?{l:[eokM(t.p)],s:dstr(t.d).slice(2)}:"-";}),row("1년 중위",a=>eokM(med(T1(a).map(t=>t.p)))),
    row("3년 최고가 대비",drop),row("전세가율",fmtJ),row("1년 거래",a=>T1(a).length+"건"),row("세대수",a=>a.K?a.K[0].toLocaleString():"-"),row("연차",a=>a.age?a.age+"년차":"-"),
    row("주차/세대",a=>a.K&&a.K[3]?(a.K[3]/a.K[0]).toFixed(2)+"대":"-"),row("가까운 역",a=>{const s=nearStn(a);return s?{l:[s.n],s:dist(s.d)}:"-";}),row("배정 초",a=>{const e=(a.es||[]).slice(0,2);return e.length?{l:e}:"-";}),
    ...(S.work?[row(o&&o.work?`출퇴근(${o.work.n.slice(0,8)})`:"출퇴근(추정)",a=>{const c=commute(a);return c!=null?"약 "+c+"분":"-";})]:[]),row("규제지역",a=>LEAF[a.li].reg?"예":"아니오"),row("급지",a=>LEAF[a.li].g?LEAF[a.li].g+"급지":"-")];}finally{S.work=ow;}
  showR("cmp",{size:k==="L"?"대형":k+"㎡형",names:A.map(a=>a.name),colors:C,chart,rows},"full");}
function alertBox(t){const d=document.createElement("div");d.className="toast";d.textContent=t;document.body.appendChild(d);setTimeout(()=>d.remove(),1800);}
async function favSheet(){
  const keys=[...S.fav],lis=[...new Set(keys.map(k=>LEAF.findIndex(l=>l.c===k.split("|")[0])).filter(i=>i>=0))];
  await Promise.all(lis.map(loadLeaf));
  const list=keys.map(k=>Object.values(AP).find(a=>a.key===k)).filter(Boolean);
  favRec();
  showR("fav",list.map(favRow),"full");
  newsCount();
}
const favRow=a=>{const nw=nDiff(trs(a),NEWS[a.key]);return {i:a.i,li:a.li,key:a.key,name:a.name,f:LEAF[a.li].f,p:eokM(a.rep.all&&a.rep.all.p),ar:a.rep.all?a.rep.all.a:null,news:nw&&(nw.n||nw.cx)?newsView(nw):null};};
/** 뒤로 가기로 관심단지 목록에 돌아올 때: 그사이 별을 빼거나 넣은 것·새 소식을 본 것을 반영(단지 자료는 이미 받아 둔 것만) */
const favNow=()=>[...S.fav].map(AP_KEY).filter(Boolean).map(favRow);
// ── 관심단지 새 소식(이 기기 localStorage "ynNews"에만 기록, 계산은 news.ts) ──
const today=()=>{const t=new Date();return `${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,"0")}-${String(t.getDate()).padStart(2,"0")}`;};
let NEWS=nRead(localStorage.getItem("ynNews")),_nwI=null,_nwV=null;
function newsSave(){try{localStorage.setItem("ynNews",JSON.stringify(NEWS));}catch(e){}}
const trs=a=>a.T.map(t=>({day:dstr(t.d),a:t.a,p:t.p,fl:t.fl,x:!!t.x}));
const newsView=nw=>({n:nw.n,cx:nw.cx,since:nw.since.slice(5).replace("-","."),items:nw.items.slice(0,10).map(t=>({d:t.day.slice(2),a:Math.floor(t.a),fl:t.fl,p:eokM(t.p),dp:dpTxt(t.dp)}))});
/** 새 거래가 있는 관심단지 수 → 관심단지 탭 표시(불러온 단지만 셈) */
function newsCount(){let n=0;S.fav.forEach(k=>{const a=AP_KEY(k);if(!a)return;const nw=nDiff(trs(a),NEWS[k]);if(nw&&nw.n)n++;});if(CHIP.news!==n){CHIP.news=n;railState();}}
const AP_KEY=k=>Object.values(AP).find(a=>a.key===k);
// ── 담은 날 대표가(이 기기 localStorage "ynFavP"): {열쇠:{t 적은 날, o:1 담은 날이 아니라 처음 본 날, p:{면적대:[대표가(만 원), 전용면적]}}} ──
let FP={};try{FP=readFavP(localStorage.getItem("ynFavP"));}catch(e){}
const FNEW=new Set(); // 본 기록이 없어 이번에 처음 적은 관심단지
const favLi=k=>LEAF.findIndex(l=>l.c===k.split("|")[0]),favA=k=>(LEAF[favLi(k)]||{apts:[]}).apts.find(a=>a.key===k);
const repsOf=a=>Object.fromEntries(["59","84","L","etc","all"].filter(b=>a.rep[b]).map(b=>[b,[a.rep[b].p,a.rep[b].a]]));
/** 관심단지 목록과 담은 날 값을 이 기기에 저장. 저장 칸을 못 쓰는 브라우저면 false(새로 고치기 전까지는 화면에 남음) */
function favSave(){try{localStorage.setItem("ynFav2",JSON.stringify([...S.fav]));localStorage.setItem("ynFavP",JSON.stringify(FP));return true;}catch(e){return false;}}
function favOff(k){S.fav.delete(k);delete NEWS[k];delete FP[k];FNEW.delete(k);}
/** 기록이 없는 관심단지(이 기능 전에 담은 것)만 지금 상태를 적음. 있는 기록은 고치지 않음 */
function favRec(){let n=0,p=0;S.fav.forEach(k=>{const a=favA(k);if(!a)return;if(!NEWS[k]){NEWS[k]=nSnap(trs(a),today());FNEW.add(k);n++;}if(!FP[k]){FP[k]={t:today(),o:1,p:repsOf(a)};p++;}});
  if(n)newsSave();if(p)favSave();}
/** 시작할 때 관심단지 자료를 받아 새 소식을 센다. 기록이 없는 단지(이 기능 전에 담은 것)는 지금 상태를 기록만 함 */
async function newsScan(){const keys=[...S.fav];if(!keys.length)return;
  await Promise.all([...new Set(keys.map(k=>LEAF.findIndex(l=>l.c===k.split("|")[0])).filter(i=>i>=0))].map(loadLeaf));
  favRec();
  Object.keys(NEWS).forEach(k=>{if(!S.fav.has(k))delete NEWS[k];});newsSave();newsCount();}
function newsSeenAll(){S.fav.forEach(k=>{const a=AP_KEY(k);if(a)NEWS[k]=nSnap(trs(a),today());});newsSave();newsCount();favSheet();}
/** 단지 열쇠(구코드|동|이름)로 단지 열기 — 임장 메모 목록·바로 열기 링크에서 씀 */
async function goKey(k,go){const li=LEAF.findIndex(l=>l.c===String(k).split("|")[0]);if(li<0)return alertBox("단지를 찾지 못했어요");if(!await loadLeaf(li))return alertBox("단지 자료를 불러오지 못했어요");const a=AP_KEY(k);if(!a)return alertBox("지금 자료에 없는 단지예요");goApt(a.i,li,go?{go}:undefined);}
// ── 조건 겹쳐 찾기: 화면은 React(web/src/FindSheet.tsx), 거르기는 find.ts. 여기서는 지금 지도 화면 안 단지의 값만 만든다 ──
// 한 번에 찾는 구·시는 지도 화면 FMAX곳·출퇴근 범위 CMAX곳까지: 구·시 단지 파일이 평균 약 180KB(큰 곳 약 730KB, 255곳 합계 약 45MB)이고
// 받은 뒤 단지마다 대표가·출퇴근·배정 학교를 계산해서, 휴대폰에서 한 번에 너무 많이 받지 않게 함
const FMAX=12,CMAX=20;let FLAST=null,SCHE=null;const gFind=L.layerGroup().addTo(map);
/** (bud에 함수를 넣으면 내 예산 대신 그 최대 집값으로 — AI 대화) 찾을 구·시 고르기(조건 겹쳐 찾기·내 조건으로 찾기). ls: 가까운 순 후보 · cap: 최대 곳 수 · bud: 예산 안 단지가 있는 곳만 · sz: 면적 · b: 이 지도 화면 안 단지만 셈.
 *  예산이면 고른 면적 중위가가 최대 집값의 2배를 넘는 곳은 받지 않고(그런 곳은 예산 안 단지가 거의 없음), 가까운 곳부터 받아 예산 안 단지가 1곳 이상인 곳만 cap곳까지
 *  (받는 곳은 모두 cap×2곳까지). lo: 최대 집값 → 추천할 가장 낮은 값(rank.ts budLo), 없으면 아래쪽은 보지 않음. 하나도 없으면 none: 예산 없이 가까운 cap곳 */
async function areaPick(ls,cap,bud,sz,b,lo){if(!bud)return {ls:ls.slice(0,cap),none:false};
  const k=sz||"84",mf=typeof bud==="function"?bud:budMax,mx=l=>mf(l.reg>0,!(l.m??1)),mn=l=>lo?lo(mx(l)):0,pre=ls.filter(l=>l.med&&l.med[k]!=null&&l.med[k]/10000<=mx(l)*2&&l.med[k]/10000>=mn(l)/3),out=[];
  for(let i=0;i<pre.length&&i<cap*2&&out.length<cap;){const bt=pre.slice(i,Math.min(i+cap-out.length,cap*2));i+=bt.length;await Promise.all(bt.map(l=>loadLeaf(l.i)));
    bt.forEach(l=>{if(out.length<cap&&(l.apts||[]).some(a=>{const r=a.rep[k];return r&&r.p/10000<=mx(l)&&r.p/10000>=mn(l)&&(!b||b.contains([a.lat,a.lng]));}))out.push(l);});}
  return out.length?{ls:out,none:false}:{ls:ls.slice(0,cap),none:true};}
function findSheet(){setTab("bud");closePop();showR("find",{last:FLAST},"full");}
/** 배정 초등학교 이름 → 학교 위치 후보(goSchool과 같은 이름 맞추기) */
function schNear(a){const e=(a.es||[])[0];if(!e||!SCHE)return null;const b=e.replace(/초$/,"");
  let c=SCHE.get(b);if(!c){c=SCHOOLS.filter(x=>x[1]==="e"&&(x[0]===b+"초등학교"||x[0].startsWith(b+"초")));SCHE.set(b,c);}
  let best=null;c.forEach(x=>{const d=km(a,{lat:x[2],lng:x[3]});if(!best||d<best.d)best={n:x[0].replace("초등학교","초"),d};});return best;}
/** o.cm·o.bud: 출퇴근 분·예산 안만(FindSheet 조건) — 지도 화면에 구·시가 FMAX곳 넘게 걸치면 이것으로 찾을 곳을 고름(pk). o.li: 그 구·시 하나 전체에서 찾고 지도를 그곳으로 */
async function findRun(o){o=o||{};if(S.szx)fdClear();const one=o.li!=null?LEAF[o.li]:null;if(one&&one.bounds)map.fitBounds(one.bounds,{animate:false});
  const b=one?null:map.getBounds();let ls=one?[one]:LEAF.filter(l=>l.bounds&&b.intersects(l.bounds)),pk=null;
  if(!ls.length)return {err:"지금 화면에 단지 자료가 있는 지역이 없어요"};
  // 화면이 넓으면: 출퇴근 조건이 있으면 직장에서 그 시간 거리(분×0.55km, 최대 45km) 안 구·시를 직장 가까운 순으로(없으면 화면 안 모두를 직장 가까운 순),
  // 없으면 지도 가운데 가까운 순으로 FMAX곳. 예산 안만이면 예산 안 단지가 있는 곳만(areaPick)
  if(ls.length>FMAX){const cm=S.work?+o.cm||0:0,bud=!!o.bud&&budSaved(),w=cm?S.work:null,c=map.getCenter(),of=ls.length;
    let cs=w?ls.map(l=>[l,km(w,{lat:l.lat,lng:l.lng})]).filter(x=>x[1]<=Math.min(45,cm*0.55)):[];
    if(!cs.length)cs=ls.map(l=>[l,w?km(w,{lat:l.lat,lng:l.lng}):c.distanceTo(l.bounds.getCenter())/1000]);
    const r=await areaPick(cs.sort((x,y)=>x[1]-y[1]).map(x=>x[0]),FMAX,bud,S.size,b);ls=r.ls;
    pk={of,n:ls.length,by:w?w.n.slice(0,12):"",cm,bud,none:r.none,names:ls.map(l=>l.f).join("·")};}
  await Promise.all(ls.map(l=>loadLeaf(l.i)));
  // 배정 초등학교 위치(goSchool과 같은 이름 맞추기, 이름별로 한 번만 찾음)
  if(!SCHE){if(!(SCHOOLS&&SCHOOLS.length))SCHOOLS=await getJ("data/school.json").catch(()=>[]);SCHE=new Map();}
  const rows=[];ls.forEach(l=>(l.apts||[]).forEach(a=>{if(b&&!b.contains([a.lat,a.lng]))return;const p=aptP(a),st=nearStn(a);
    rows.push({i:a.i,li:a.li,name:a.name,f:l.f,umd:a.umd,p,fit:p==null?"na":fitCls(p,l),reg:l.reg>0,jb:!(l.m??1),hh:a.K?a.K[0]:null,age:a.age,stn:st?{n:st.n,d:st.d}:null,sch:schNear(a),cm:S.work?commute(a):null,ap:a.q>1,cnt:a.cnt.all||0});}));
  FLAST={rows,area:ls.map(l=>l.f).slice(0,4).join("·")+(ls.length>4?` 외 ${ls.length-4}곳`:""),size:SIZES.find(x=>x[0]===S.size)[1],bon:S.bon,work:S.work?S.work.n.slice(0,12):"",at:Date.now(),pk,li:one?one.i:null};
  return FLAST;}
/** 찾은 단지를 지도에 보라색 고리로 표시(눌러서 단지 열기) */
function findMark(ids){if((ids||[]).length)unhide();fdClear();(ids||[]).slice(0,300).forEach(i=>{const a=AP[i];if(!a)return;
  L.circleMarker([a.lat,a.lng],{radius:15,color:"#7c4dff",weight:3,opacity:.9,fill:true,fillOpacity:0,bubblingMouseEvents:false}).bindTooltip(esc(a.name)).on("click",()=>openApt(a)).addTo(gFind);});}
function findClear(){fdClear();}
// ── 내 조건으로 찾기(참고용): 화면은 React(web/src/RankSheet.tsx), 거르기·점수는 rank.ts. 여기서는 단지 값만 만든다(조건 겹쳐 찾기와 같은 값 + 면적별 가격·전세가율, 가까운 큰 사업장·학원가, 구 통계) ──
let ACAQ=null;
/** pre: 채팅(AI로 찾기)에서 넘긴 조건·우선순위로 채워 열기 */
function rankSheet(from,pre){setTab("bud");closePop();showR("rank",{from:from||"",pre:pre||undefined},"full");}
/** 면적 묶음별 최근 매매가, 최근 1년 전세가율(매매·전세 각 3건 이상일 때만)과 전세 보증금 중위값(3건 이상일 때만)·건수 */
const rkBands=a=>{const o={};["59","84","L","all"].forEach(k=>{const t=a.rep[k],inB=x=>k==="all"||band(x.a)===k,j=a.J.filter(x=>x.d>=0&&inB(x)).map(x=>x.p);
  o[k]={p:t?t.p:null,jr:jrBand(a,k).jr,jm:j.length>=3?med(j):null,jn:j.length};});return o;};
const rkNear=(a,P,mx)=>{let best=null;P.forEach(p=>{if(Math.abs(p.lat-a.lat)>mx/111)return;const d=km(a,p);if(d<=mx&&(!best||d<best.d))best={n:p.n,d};});return best;};
/** o.lis: 지역 칩의 구·시 번호(없으면 지금 지도 화면) · o.cmw: 출퇴근 기준 장소(없으면 내 직장) · o.bm: 최대 집값 함수(AI 대화에서 말한 돈, 없으면 저장한 내 예산) */
async function rankRun(o){o=o||{};
  // 지역 없이 출퇴근 장소만 있으면: 지도 화면 대신 '직장에서 출퇴근 시간 거리 안'(분 × 0.55km, 최대 45km) 구·시를 가까운 순 CMAX곳.
  // 화면이 넓으면(구·시가 FMAX곳 넘음) 지도 가운데에서 가까운 FMAX곳. 예산 조건(o.bud, 내 예산 저장)이면 둘 다 예산 안 단지가 있는 구·시만(areaPick, o.sz 면적),
  // 화면이 넓을 때는 내 직장이 있으면 직장 가까운 순
  const byCm=!(o.lis&&o.lis.length)&&o.cmw,bud=!!o.bud&&(o.bm||budSaved());
  const inView=!(o.lis&&o.lis.length)&&!byCm,b=inView?map.getBounds():null;
  let ls,pk=null;
  if(byCm){const R=Math.min(45,(o.cmMin||60)*0.55),w={lat:o.cmw.lat,lng:o.cmw.lng};
    const cs=LEAF.filter(l=>l.bounds).map(l=>[l,km(w,{lat:l.lat,lng:l.lng})]).filter(x=>x[1]<=R).sort((x,y)=>x[1]-y[1]).map(x=>x[0]);
    const r=await areaPick(cs,CMAX,bud,o.sz||S.size,null,o.lo);ls=r.ls;if(cs.length>ls.length||r.none)pk={of:cs.length,n:ls.length,by:o.cmw.n,bud:!!bud,none:r.none};}
  else ls=inView?LEAF.filter(l=>l.bounds&&b.intersects(l.bounds)):[...new Set(o.lis)].map(i=>LEAF[i]).filter(Boolean);
  if(inView&&ls.length>FMAX){const w=bud?S.work:null,c=map.getCenter(),of=ls.length;
    const r=await areaPick(ls.map(l=>[l,w?km(w,{lat:l.lat,lng:l.lng}):c.distanceTo(l.bounds.getCenter())/1000]).sort((x,y)=>x[1]-y[1]).map(x=>x[0]),FMAX,bud,o.sz||S.size,b,o.lo);
    ls=r.ls;pk={of,n:ls.length,by:w?w.n.slice(0,12):"",bud:!!bud,none:r.none};}
  if(!ls.length)return {err:"지금 화면에 단지 자료가 있는 지역이 없어요"};
  if(ls.length>(byCm?CMAX:FMAX))return {err:inView?`지금 지도 화면에 구·시가 ${ls.length}곳 걸쳐 있어요. 지역 조건을 넣거나 지도를 더 확대해 주세요`:`지역이 ${ls.length}곳이에요. ${FMAX}곳 이하로 줄여 주세요`};
  await Promise.all(ls.map(l=>loadLeaf(l.i)));
  if(!SCHE){if(!(SCHOOLS&&SCHOOLS.length))SCHOOLS=await getJ("data/school.json").catch(()=>[]);SCHE=new Map();}
  if(!ACAQ)ACAQ=(await getJ("data/acad.json").catch(()=>[])).filter(x=>x[2]>=30).map(x=>({n:x[3],lat:x[0],lng:x[1]}));
  const JB=JOBS.map(j=>({n:j[0].replace(/\(주\)|주식회사|㈜/g,"").trim(),lat:j[5],lng:j[6]})),ow=S.work,rows=[];
  if(o.cmw)S.work={n:o.cmw.n,lat:o.cmw.lat,lng:o.cmw.lng};
  try{ls.forEach(l=>{const reg=l.reg>0,jb=!(l.m??1),mn=l.r&&l.r.main||[],rg=mn[2]&&mn[2].raw!=null?mn[2].raw:null,rl=mn[3]&&mn[3].raw!=null?mn[3].raw:null;
    (l.apts||[]).forEach(a=>{if(b&&!b.contains([a.lat,a.lng]))return;const st=nearStn(a);
      rows.push({i:a.i,li:a.li,name:a.name,f:l.f,umd:a.umd,hh:a.K?a.K[0]:null,age:a.age,stn:st?{n:st.n,d:st.d}:null,sch:schNear(a),cm:S.work?commute(a):null,ap:a.q>1,cnt:a.cnt.all||0,
        lat:a.lat,lng:a.lng,reg,jb,b:rkBands(a),job:rkNear(a,JB,20),aca:rkNear(a,ACAQ,10),rg,rl,q:encodeURIComponent(`${l.f} ${a.umd} ${a.name} 매물`)});});});}
  finally{S.work=ow;}
  return {rows,inView,area:ls.map(l=>l.f).slice(0,3).join("·")+(ls.length>3?` 외 ${ls.length-3}곳`:""),cm:o.cmw?o.cmw.n:S.work?S.work.n.slice(0,12):"",pk};}
/** 순위 단지를 지도에 번호 붙인 보라색 가격표·고리로. sz: 찾은 면적(지도 전체의 가격도 이 면적으로), js: 전세로 찾음. fit이면 모두 보이게 옮기고 시트를 내림 */
function rankMark(ids,fit,sz,js){if((ids||[]).length)unhide();const old=`${sk()}|${[...FD.keys()]}|${FDJ}`;gFind.clearLayers();FD.clear();FDM.clear();const pts=[];(ids||[]).slice(0,10).forEach((i,k)=>{const a=AP[i];if(!a)return;pts.push([a.lat,a.lng]);FD.set(i,k+1);
  L.marker([a.lat,a.lng],{icon:L.divIcon({className:"",html:'<div class="fdr"></div>',iconSize:[34,34],iconAnchor:[17,17]}),zIndexOffset:-500}).bindTooltip(`${k+1}위 ${esc(a.name)}`).on("click",()=>openApt(a,szFa(a,sz))).addTo(gFind);
  const nm=L.marker([a.lat,a.lng],{icon:L.divIcon({className:"",html:`<div class="rkn">${k+1}</div>`,iconSize:[20,20],iconAnchor:[-4,26]}),zIndexOffset:8000}).on("click",()=>openApt(a,szFa(a,sz))).addTo(gFind);FDM.set(i,nm);});
  FDJ=!!js&&FD.size>0;S.szx=FD.size&&sz&&sz!==S.size?sz:"";S.fdn=FD.size;
  if(old!==`${sk()}|${[...FD.keys()]}|${FDJ}`){redraw();railState();}else drawA();
  if(fit&&pts.length){const mob=innerWidth<=820;sheet.className="peek";map.fitBounds(L.latLngBounds(pts),{maxZoom:15,paddingTopLeft:[40,mob?110:90],paddingBottomRight:mob?[40,innerHeight*.45]:[440,40]});}}
/** 말로 쓴 조건의 장소 이름을 맞춰 볼 앱 목록: 구·시, 역, 큰 사업장 · rj: 구·시별 [규제지역, 지방, 단지 수] */
function rankPlaces(){return {lv:LEAF.map(l=>[l.i,l.s,l.n,l.f]),rj:LEAF.map(l=>[l.reg>0,!(l.m??1),l.napt||0,l.g||0,l.med["84"]??null]),st:TRANSIT.stations.map(s=>[s[0],s[1],s[2]]),jb:JOBS.map(j=>[j[0],j[5],j[6]])};}
// ── AI 대화의 단지 요약·비교: 이름 찾기 자료와 단지 값(글·판단은 aptName·aptDlg·aptAns). 값은 단지 상세(aptVal)·비교 화면(bandVal)과 같은 함수로 냄 ──
let AIX=null;
/** 검색 자료(search.json). 이름에 글자로 남은 &amp; 같은 표기를 풀어 둠 */
const srchJ=()=>getJ("data/search.json").then(x=>{x.forEach(r=>{r[1]=unEnt(r[1]);});return x;});
/** 검색 자료(search.json)를 받아 둠(지도 검색칸과 같이 씀). 실패하면 false */
async function aptIxLoad(){if(AIX)return true;
  if(!Array.isArray(SEARCH)){try{const x=await srchJ();SEARCH=x;}catch(e){console.error(e);return false;}}
  AIX=makeIx(SEARCH,LEAF.map(l=>[l.i,l.s,l.n,l.f]));return true;}
const aptIx=()=>AIX;
const aptRef=a=>({i:a.i,li:a.li,n:a.name,s:LEAF[a.li].s,f:LEAF[a.li].f,u:a.umd});
/** 지금 보고 있는 단지 상세(없으면 null) */
function aptView(){const e=NAV.L[NAV.i],a=e&&e.k==="apt"&&sheet.className?AP[S.sel]:null;return a?aptRef(a):null;}
/** 단지들의 값. rs: [{i,li}], o.size 면적대·o.hard 사용자가 고른 면적·o.work 대화에서 말한 직장·o.cmp 비교(같은 면적대) */
async function aptFacts(rs,o){await Promise.all([...new Set(rs.map(r=>r.li))].map(loadLeaf));
  const A=rs.map(r=>AP[r.i]);if(A.some(a=>!a))return {err:"단지 자료를 불러오지 못했어요. 잠시 뒤 다시 말해 주세요"};
  if(!SCHE){if(!(SCHOOLS&&SCHOOLS.length))SCHOOLS=await getJ("data/school.json").catch(()=>[]);SCHE=new Map();}
  const want=o.size==="all"?"84":o.size,k=o.cmp?pickBand(A,want,!!o.hard):null,ow=S.work;if(o.work)S.work=o.work;
  try{const fs=A.map(a=>{const l=LEAF[a.li],st=nearStn(a),sc=schNear(a),r=a.rep[want];let fa,v;
      if(k){const b=bandVal(a,k);fa=b.rp?String(b.rp.a):null;v={p:b.rp?b.rp.p:null,rp:b.rp,last:b.last,jr:b.jr,jmd:b.jmd};}
      else{fa=!o.cmp&&o.hard?(r?String(r.a):null):defFa(a,o.cmp?want:o.size);const x=fa!=null?aptVal(a,fa):null;v={p:x?x.big:null,rp:x&&x.rp,last:x&&x.last,jr:x?x.jr:null,jt:x?jTxt(x):"",jmd:x?x.jmd:null};}
      return {...aptRef(a),reg:l.reg>0,jb:!(l.m??1),pd:isPD(l.s,l.f),fa:fa??null,area:fa!=null?+fa:null,p:v.p,rep:v.rp?repTxt(v.rp):"",last:v.last?{p:v.last.p,d:dstr(v.last.d).slice(2),fl:v.last.fl,r:!!v.last.r}:null,jr:v.jr,jt:v.jt||"",jmd:v.jmd??null,
        hh:a.K?a.K[0]:null,park:a.K&&a.K[3]?a.K[3]:null,age:a.age,ap:a.q>1,stn:st?{n:st.n,d:st.d}:null,es:(a.es||[]).slice(0,2),esN:(a.es||[]).length,sch:sc?sc.d:null,
        cm:S.work?commute(a):null,why:!S.work?"":!stnNear(TRANSIT,a)?"근처에 역 없음":!stnNear(TRANSIT,S.work)?"직장 근처에 역 없음":"지하철로 안 이어짐"};});
    return {fs,k,want,work:S.work?S.work.n:null};}finally{S.work=ow;}}
/** 단지들의 전세 위험 신호 값. 보고 있는 단지는 그 화면에서 고른 면적, 대화에서 면적대(o.size)를 말했으면 그 대표 타입, 아니면 상세가 처음 고르는 면적 */
async function aptJeo(rs,o){await Promise.all([...new Set(rs.map(r=>r.li))].map(loadLeaf));const vw=aptView();
  const A=rs.map(r=>AP[r.i]);if(A.some(a=>!a))return {err:"단지 자료를 불러오지 못했어요. 잠시 뒤 다시 말해 주세요"};
  return {fs:A.map(a=>{const r=o.size?a.rep[o.size]:null,fa=r?String(r.a):!o.size&&vw&&vw.i===a.i&&_fa&&_fa!=="all"?String(_fa):defFa(a,S.size),v=aptVal(a,fa);
    return {n:a.name,...jeoOf(LEAF[a.li],fa,v.ok,v.js),miss:!!o.size&&!r};})};}
/** AI 대화의 GTX·개발계획 문답(devDlg.ts)에 넘기는 지도 자료(한 번만 만듦) */
let DEVD=null;
const devData=()=>DEVD??(RAIL.length||TOWN.length?DEVD={rail:RAIL,rstn:RSTN,plan5:PLAN5,town:TOWN,leaf:LEAF,run:TRANSIT.lines.map((l,i)=>({n:l.n,st:TRANSIT.stations.filter((_,k)=>(TRANSIT.sl[k]||[]).includes(i))})),built:META.built||META.t0,gosi:(META.town||{}).gosi||""}:null);
async function aptDev(r){await loadLeaf(r.li);const a=AP[r.i];return a?{near:nearDev(a),ap:a.q>1}:{err:"단지 자료를 불러오지 못했어요. 잠시 뒤 다시 말해 주세요"};}
/** 대화의 '지도에서 보기': 개발계획을 켜고 그 노선·택지가 다 보이게. 하나면 그 화면도 엶, 여럿이면 지도 한 칸(뒤로 가면 대화로) */
function devGo(k,is){const p=k==="rail"?is.flatMap(i=>RAIL[i].lines.flat()):is.map(i=>[TOWN[i].lat,TOWN[i].lng]);if(!p.length)return;
  navHold(()=>{setTab("map");setDev(true);map.fitBounds(L.latLngBounds(p),{maxZoom:14,padding:[40,40]});if(is.length===1)(k==="rail"?openRail:openTown)(is[0]);else navRec(null);});}
/** AI 대화의 동네(구·시) 비교 문답(hoodDlg.ts)에 넘기는 자료(한 번만 만듦). 학교 진학은 물을 때 schLoad로 받음 */
let HOODD=null;
const hoodData=()=>HOODD??(LEAF.length?HOODD={leaf:LEAF,ind:D,acad:ACAD,yr:(META.ind||{}).yr||[],start:META.start,end:META.end,migYm:META.migYm||[],sup:META.supAsOf||"",aca:META.acadAsOf||"",cr:String(META.careerYr||""),sch:null}:null);
async function schLoad(){const h=hoodData();if(!h||h.sch)return !!h;if(!(SCHOOLS&&SCHOOLS.length)){const x=await getJ("data/school.json").catch(()=>null);if(!x)return false;SCHOOLS=x;}
  h.sch=schOf(SCHOOLS,LEAF);return true;}
register({rankSheet,rankRun,rankMark,rankPlaces,aptIxLoad,aptIx,aptView,aptFacts,aptJeo,devData,aptDev,devGo,hoodData,schLoad});
// ── AI 대화의 관심단지(말 읽기·답은 favDlg.ts). 새 소식 본 기록(ynNews)은 대화로 봤다고 바꾸지 않음 ──
/** 담은 순서대로. 단지 자료를 받기 전이면 이름 자료의 번호, 그것도 없으면 음수 · 구·시가 지금 자료에 없으면 li -1 */
function favRefs(){return [...S.fav].filter(k=>typeof k==="string").map((k,n)=>{const li=favLi(k),l=LEAF[li],a=favA(k);if(a)return {...aptRef(a),key:k};
  const [,u="",...w]=k.split("|"),nm=unEnt(w.join("|")),r=AIX&&l?AIX.es.find(x=>x.r.li===li&&x.r.u===u&&x.r.n===nm):null;return {i:r?r.r.i:-1000-n,li,n:nm,s:l?l.s:"",f:l?l.f:"",u,key:k};});}
/** 담은 단지들의 값. o.cm 출퇴근까지 · o.w 대화에서 말한 곳(없으면 내 직장) */
async function favFacts(o){const lis=[...new Set([...S.fav].map(favLi).filter(i=>i>=0))],got=await Promise.all(lis.map(loadLeaf)),bad=lis.filter((_,n)=>!got[n]);
  favRec();newsCount();const ow=S.work;if(o.w)S.work=o.w;
  try{const fs=[],gone=[];let fail=0;for(const r of favRefs()){const a=favA(r.key);if(!a){if(bad.includes(r.li))fail++;else gone.push(r.n);continue;}
      const l=LEAF[a.li],la=a.T.find(t=>!t.x),cm=o.cm&&S.work?commute(a):null;
      fs.push({...r,reg:l.reg>0,jb:!(l.m??1),rep:repsOf(a),last:la?dstr(la.d):null,lt:la?{p:la.p,a:la.a,fl:la.fl,r:!!la.r}:null,news:nDiff(trs(a),NEWS[r.key]),first:FNEW.has(r.key),at:FP[r.key]||null,cm,why:cm!=null||!S.work?"":!stnNear(TRANSIT,a)?"근처에 역 없음":!stnNear(TRANSIT,S.work)?"직장 근처에 역 없음":"지하철로 안 이어짐"});}
    return {fs,gone,fail,work:S.work?S.work.n:null};}finally{S.work=ow;}}
/** 담거나 뺀 뒤 열려 있는 단지 상세의 별·관심단지 목록을 그 자리에서 다시 그림 */
function favDraw(){const e=NAV.L[NAV.i],y=SB.scrollTop,z=sheet.className;if(z&&e&&e.k==="apt"&&AP[S.sel])openApt(AP[S.sel],_fa,true);else if(z&&e&&e.k==="fav")showR("fav",favNow(),z,{ui:{...sheetMem.cur}});else{drawA();return;}SB.scrollTop=y;}
/** 담기. was 이미 담은 이름 · un 되돌릴 것 · saved 이 기기에 저장했는지 */
async function favPut(rs){await Promise.all([...new Set(rs.map(r=>r.li))].map(loadLeaf));const A=rs.map(r=>AP[r.i]);if(A.some(a=>!a))return {err:LOADF};
  const xs=[],was=[];let saved=true;A.forEach(a=>{if(S.fav.has(a.key)){was.push(a.name);return;}xs.push({key:a.key,i:a.i,li:a.li,n:a.name,at:S.fav.size});saved=toggleFav(a.i,1);});
  if(xs.length)favDraw();return {was,un:xs.length?{on:true,xs}:null,saved};}
/** 빼기. 되돌릴 때 쓸 자리·본 기록·담은 날 값을 함께 돌려줌 */
async function favDel(ks){const ls=[...S.fav],rs=favRefs().filter(r=>ks.includes(r.key));await Promise.all([...new Set(rs.map(r=>r.li).filter(i=>i>=0))].map(loadLeaf));
  const xs=rs.filter(r=>S.fav.has(r.key)).map(r=>({key:r.key,i:r.i,li:r.li,n:r.n,at:ls.indexOf(r.key),nw:NEWS[r.key],fp:FP[r.key],nf:FNEW.has(r.key)}));let saved=true;
  xs.forEach(x=>{const a=favA(x.key);if(a)saved=toggleFav(a.i,1);else{favOff(x.key);newsSave();saved=favSave();newsCount();}});
  if(xs.length)favDraw();return {was:[],un:xs.length?{on:false,xs}:null,saved};}
/** 되돌리기: 담은 것은 빼고, 뺀 것은 전 자리에 본 기록·담은 날 값까지 되살림. 그사이 별을 눌러 이미 그 상태인 것은 둠 */
function favBack(un){const xs=un.xs.filter(x=>S.fav.has(x.key)===un.on);let saved=true;
  if(un.on)xs.forEach(x=>{const a=favA(x.key);if(a)saved=toggleFav(a.i,1);});
  else if(xs.length){const ls=[...S.fav];[...xs].sort((a,b)=>a.at-b.at).forEach(x=>{ls.splice(Math.min(x.at,ls.length),0,x.key);if(x.nw)NEWS[x.key]=x.nw;if(x.fp)FP[x.key]=x.fp;if(x.nf)FNEW.add(x.key);});
    S.fav.clear();ls.forEach(k=>S.fav.add(k));newsSave();saved=favSave();newsCount();}
  if(xs.length)favDraw();return {n:xs.length,saved};}
/** 관심단지 목록의 휴지통: 바로 빼고 6초 동안 되돌리기를 보여 줌 */
async function favDrop(k){const r=await favDel([k]);if(!r.un)return;undoBox(`${r.un.xs[0].n} 삭제했어요`,()=>favBack(r.un));}
let _ub=null;
function undoBox(t,fn){if(_ub)_ub();const d=document.createElement("div"),b=document.createElement("button");d.className="toast undo";d.setAttribute("role","status");d.textContent=t;b.textContent="되돌리기";d.append(b);document.body.appendChild(d);
  const h=setTimeout(()=>_ub&&_ub(),6000);_ub=()=>{clearTimeout(h);d.remove();_ub=null;};b.onclick=()=>{_ub&&_ub();fn();};}
register({favRefs,favFacts,favPut,favDel,favBack,favDrop});
function blogSheet(){showR("blog",true,"full");}
// 하단 탭 화면은 React(web/src/TabBar.tsx)가 그린다. setTab은 선택 표시 신호만, goTab은 탭을 눌렀을 때 할 일
function setTab(t){dispatchEvent(new CustomEvent("yn:tab",{detail:t}));}
function goTab(t){setTab(t);if(t==="map")hideSheet();if(t==="bud")budSheet();if(t==="fav")favSheet();if(t==="blog")blogSheet();if(t==="info")showR("info",true,"full");}
function setDev(on){S.dev=on;drawDev();drawLU();railState();}
function cycleSize(){const n=next(SIZES,sk());S.size=n[0];S.szx="";redraw();railState();if(POP==="filter")openPop("filter");}
// 직장 입력: 예산 화면의 직장 검색칸으로(위쪽 '직장' 칩·처음 안내에서 부름)
function workSheet(){closePop();setTab("bud");budSheet();setTimeout(()=>{const q=$("#workq");if(q){q.scrollIntoView({block:"center"});q.focus();}},250);}
// 검색: 검색칸·결과 목록은 React(web/src/SearchBox.tsx). 검색 자료를 처음 받는 중이면 null을 주고, 다 받으면 again()을 부름
// SEARCH: null 안 받음 · "…" 받는 중 · "x" 실패 · 배열 받음. 실패면 {err:1}을 줘서 SearchBox가 '다시 시도'를 보여 줌
function searchFind(s,again){if(!Array.isArray(SEARCH)){if(SEARCH==="x")return {err:1};if(SEARCH!=="…"){SEARCH="…";srchJ().then(x=>{SEARCH=x;again();}).catch(e=>{console.error(e);SEARCH="x";again();});}return null;}
  return {ls:LEAF.filter(l=>l.f.includes(s)).slice(0,4).map(l=>({i:l.i,t:`${l.s} ${l.f}`})),
    as:SEARCH.filter(([gi,nm,li,umd])=>nm.includes(s)||umd.includes(s)).sort((x,y)=>y[4]-x[4]).slice(0,10).map(([gi,nm,li,umd])=>({gi,li,nm,sub:`${LEAF[li].f} ${umd}`}))};}
function searchRetry(){if(SEARCH==="x")SEARCH=null;}
function goLeaf(i){const l=LEAF[i];navHold(()=>{map.setView([l.lat,l.lng],12);openLeaf(l);});}
// 개선 제안에 함께 보낼 '보던 지역' 이름(구·시, 많이 축소했으면 시·도). 지도 좌표는 보내지 않음
function viewArea(){if(!LEAF.length)return "";const c=map.getCenter(),z=map.getZoom(),cs=Math.cos(c.lat*Math.PI/180),d=l=>(l.lat-c.lat)**2+((l.lng-c.lng)*cs)**2;
  const ls=LEAF.filter(l=>l.lat!=null),inb=ls.filter(l=>l.bounds&&l.bounds.contains(c)),l=(inb.length?inb:ls).reduce((a,b)=>d(b)<d(a)?b:a,(inb.length?inb:ls)[0]);
  return l?(z<SZ?l.s:`${l.s} ${l.f}`):"";}

// 첫 화면: 주소에 지도 위치가 있으면 그곳, 없으면 기본 화면(서울 일대). 위치 권한은 '내 위치'를 누를 때만 물음
getJ("data/core.json").then(c=>{initCore(c);grade();{const m=location.hash.match(/^#(3[3-8]\.\d+),(12[4-9]\.\d+|13[01]\.\d+),(\d+)(,dev)?/);if(m){if(m[4])S.dev=true;map.setView([+m[1],+m[2]],+m[3]);}}initSub();renderBud();drawWork();setSub(false);redraw();railState();setTimeout(newsScan,1500);navInit();
  const ft=$("#foot");if(ft)ft.textContent=`실거래 ${META.start.slice(0,4)}.${META.start.slice(4)}~${META.end.slice(0,4)}.${META.end.slice(4)} · 사이트 갱신 ${META.built}`;
  // 규제지역 목록 글(index.html #regsrc)은 policy.ts reg에서 만듦(지도 자료 reg 표시와 같은 목록인지는 policy.check.ts가 확인)
  const rg=$("#regsrc");if(rg){const R=polVal("reg"),by={};for(const [s,f,d] of R.areas){const a=by[s]=by[s]||{all:"",L:[],d:[]};a.d.push(d);if(f==="*")a.all=d;else a.L.push(...f.split("|"));}
    rg.textContent=`규제지역(투기과열지구·조정대상지역): ${Object.entries(by).map(([s,a])=>a.all?`${s} 전역(${a.all}부터)`:`${s} ${a.L.length}곳(${a.L.join("·")}, ${[...new Set(a.d)].join("·")} 지정)`).join(", ")}. 국토교통부 발표 기준(${R.asOf} 확인).`;}
  setTimeout(linkGo,0);})
 .catch(e=>{console.error(e);$("#app").classList.add("nocore");failNote("core","지도 자료를 불러오지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요",()=>location.reload());});

// React 부품이 call("이름")으로 부르는 함수
register({fLead,navBack,navFwd,navBackN,chatLeave,srchLeave,ovClear,linkUi,admSheet,alertBox,aplGo,aplSheet,budChanged,budSheet,closePop,cmpSheet,cycleSize,fAge,fCM,fFit,fHH,fReset,fSize,favSheet,goApt,goLeaf,goMe,
  goPlace,goSchool,goTab,hideApts,hideSheet,flowHold,ideaSheet,openAptI,openApt,openPop,openTown,openRail,openApl,railState,redraw,searchFind,searchRetry,selName,setDev,setGrade,setTab,setWork,viewArea,
  tAca,tApl,tPoi,tZone,tg,th,tn,toggleFav,tp,workFind,openLeaf,openJob,schPop,loadLeaf,setLayer,setBase,setZoneOn,newsSeenAll,newsScan,goKey,findSheet,findRun,findMark,findClear,workSheet});

