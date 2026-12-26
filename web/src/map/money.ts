// 글 속 돈 읽기와 '외부 AI로 나가는 글' 만들기(순수 함수, 화면 없음)
// - 연봉·월급·모은 돈·빚은 앱만 읽는다. 외부로 나가는 글은 safeOut()만 거치고, 금액은 종류를 가리지 않고 모두 뺀다
// - 가족·건강 이야기나 청약·전세·규제지역·용어 물음이 있으면 나머지 말도 보내지 않는다(keepIn). 낱말만 빼면 사정이 남기 때문
// - 안전한 쪽으로 실패: 못 읽은 금액이나 뜻을 모르는 숫자가 남아 있으면 null(보내지 않음). 남은 말도 집 조건 낱말만 보낸다(homeOnly)
// 단위: 모두 만 원

/** inc 연봉 · minc 월급 · cash 모은 돈 · mpay 매달 갚을 돈 · debt 기존 빚 · loan 받을 대출 · jeonse 전세 · price 집값 · unk 모름(되묻기) */
export type AmtK = "inc" | "minc" | "cash" | "mpay" | "debt" | "loan" | "jeonse" | "price" | "unk";
export interface Amt {
  k: AmtK; v: number;
  /** 글 속 자리(앞뒤 낱말까지) */ s: number; e: number;
  /** 세전 true · 세후 false · 말 안 함 null */ gross: boolean | null;
  /** 더(+1)·덜(-1), 아니면 0 */ d: -1 | 0 | 1;
  /** 매달 받거나 내는 돈인데 어느 쪽인지 모름 */ m?: boolean;
  /** '5억 이상'(최저 가격) */ lo?: boolean;
  /** 전세로 찾을 보증금(say.ts가 조건으로 씀). 내 돈이 아님 */ j?: boolean;
}

/** 전각 숫자·쉼표·빈칸 정리 */
export const norm = (t: string) => t.split("㎡").map((x) => x.normalize("NFKC")).join("㎡").replace(/(\d)\s*m2(?![a-z0-9])/gi, "$1㎡").replace(/(\d),(?=\d{3})/g, "$1").replace(/\s+/g, " ").trim();

const HD: Record<string, number> = { 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 륙: 6, 칠: 7, 팔: 8, 구: 9 };
const MUL: Record<string, number> = { 십: 10, 백: 100, 천: 1000 };
/** 숫자 뒤에 오면 돈이 아닌 단위 */
const NOT = /^\s*(년|분|시간|시(?![가-힣])|km|킬로|키로|cm|m|미터|㎡|제곱|평|세대|가구|%|프로|퍼센트|층|호|개|명|살|세(?![전후])|인(?!데|\s*데)|월|일|동|단지|차|형|위|번|곳|대\b)/i;
/** 단위와 글자가 같은 지역 이름: '4억5천 분당'의 '분', '7억3천 동탄'의 '동' */
const NOT_U = /^\s*(분[당천평]|호[평암반근수원매탄남구포계산]|개[봉운화포금나롱]|명[장륜일지승동서품천봉촌보진정곡학인성덕]|세[종류경교마곡검]|인[천제덕창하현계왕사]|월[곡곶계성배드미평송피산롱]|일[산원광도직영봉]|동([탄작래해백춘구명암선교막삼천빙촌묘]|대문|대구|대신|두천|인천|안구|소문)|차암|평[택창내거화촌강동안리릉해광산]|위례|형[곡제])/;
interface Raw { s: number; e: number; v: number; unit: "억" | "만" | "천" | "원" | "" ; han: boolean }

/** i번째 글자부터 금액 하나를 읽음(1억 5천·일억오천·350만원·7천5백·70000000원). 금액이 아니면 null */
function amtAt(s: string, i: number): Raw | null {
  let j = i, tot = 0, sec = 0, cur: number | null = null, eok = false, man = false, any = false, won = false, han = false;
  for (;;) {
    const sp = /^\s*/.exec(s.slice(j))![0].length, r = s.slice(j + sp), c = r[0], n = r[1] || "";
    const m = /^\d+(?:\.\d+)?/.exec(r);
    if (m) {
      const af = r.slice(m[0].length);
      if (cur != null || man || NOT.test(af)) break;
      if (any && !eok && !/^[백십]/.test(af)) break;             // 7천 | 2억
      if (eok && /^\s*억/.test(af)) break;                        // 1억 | 2억
      if (eok && sp && !/^\s*[천백십만]/.test(af) && m[0].length < 3 && !(m[0].length === 1 && /^\s*($|[^\d가-힣]|원|정도|쯤|있|모)/.test(af))) break;
      cur = +m[0]; j += sp + m[0].length; continue;
    }
    if (c in HD && cur == null && !man && (j === i || !sp || (eok && /[천백]/.test(n))) && /[천백십억만]/.test(n) && !(n === "만" && sec === 0 && r[2] !== "원")) { cur = HD[c]; han = true; j += sp + 1; continue; }
    if (c in MUL && !man) {
      if (cur == null) {                                          // 천만·백만·(1억) 천
        if (j !== i && !eok && !(sec > 0 && !sp)) break;
        if (n !== "만" && !(n in MUL) && !(eok && /^.(\s|$|원|정|쯤|이|있|모)/.test(r + " "))) break;
        if (j === i) han = true;
      } else if (NOT.test(r.slice(1)) && !NOT_U.test(r.slice(1))) return null;               // 2천 세대
      if (sp && han && j !== i && cur != null) break;
      sec += (cur ?? 1) * MUL[c]; cur = null; any = true; j += sp + 1; continue;
    }
    if (c === "여" && /[만억]/.test(n)) { j += sp + 1; continue; }
    if (c === "만" && !man) {
      if ((sec === 0 && cur == null) || (sp && han && !/^만\s*원/.test(r))) break;
      tot += sec + (cur ?? 0); sec = 0; cur = null; man = any = true; j += sp + 1; continue;
    }
    if (c === "억" && !eok && !man) {
      if ((sec === 0 && cur == null) || (sp && han)) break;
      tot += (sec + (cur ?? 0)) * 1e4; sec = 0; cur = null; eok = any = true; j += sp + 1; continue;
    }
    if (c === "반" && eok && !sec && cur == null && !/^반[가-힣]/.test(r.replace(/^반(정도|쯤|이하|있|모|까지|짜리)/, "반"))) { tot += 5000; j += sp + 1; break; }
    if (c === "원" && j > i && !/^원(룸|하|래|주|미|당|흥)/.test(r)) { won = true; j += sp + 1; break; }
    break;
  }
  if (j === i || (!any && cur == null)) return null;
  const x = sec + (cur ?? 0);
  if (eok && !man) tot += x < 10 ? x * 1000 : x;                  // 1억5 = 1억 5천
  else if (!eok && !man) tot = won ? (any && x >= 1e5 ? x / 1e4 : any ? x : x / 1e4) : x;
  return { s: i, e: j, v: Math.round(tot * 100) / 100, unit: eok ? "억" : man ? "만" : any ? "천" : won ? "원" : "", han };
}

const PT = String.raw`(?:은|는|이|가|을|를|도|만|로|으로|에|의|이고|이랑|랑|하고)?`;
/** 금액 앞에서 찾는 말(가장 가까운 것이 이김) */
const KEYS: [AmtK | "hh", RegExp][] = [
  ["debt", /신용\s*대출|마이너스\s*통장|마통|빚|부채|기존\s*대출|남은\s*대출|학자금|카드론|할부/g],
  ["minc", /월급|월\s*소득|월\s*수입|급여|봉급|월봉/g],
  ["inc", /연봉|연\s*소득|연\s*수입|소득|수입|벌이|원천징수|성과급|상여|실\s*수령|세전|세후/g],
  ["cash", /모은|모아|모인|현금|자금|자산|재산|저축|저금|예금|적금|목돈|종잣돈|종자돈|시드|가진|보유|여윳돈|수중|통장|자기\s*자본|퇴직금|증여|지원|(?:내|제|우리|있는)\s*돈|주식|코인|전세금|비상금|잔고/g],
  ["mpay", /매달|매월|한\s*달|달에|월(?=\s*$)|상환|원리금/g],
  ["loan", /대출/g],
  ["jeonse", /전세|월세|보증금|반전세/g],
  ["price", /집값|매매가?|가격|시세|목표|최대|최고|분양가|비싸도/g],
  ["hh", /합쳐서?|합산|합해서?|합치면|부부|둘이|맞벌이|와이프|남편|아내|배우자|신랑|신부/g],
];
const FILL = String.raw`\s*(?:정도|쯤|가량|안팎|내외|언저리)?\s*(?:은|는|이|가|을|를|도|만|밖에|까지|으로|로|이나|씩)?\s*(?:지금|현재|좀|겨우|이미|다|딱|더|덜)?\s*`;
const F_LIMIT = /^\s*(정도|대|선)?\s*(이하|이내|미만|아래|밑|안쪽|안(?=[\s에으의인]|$)|짜리|언더|넘지|넘는|이상|초과)/;
const F_SOFT = /^\s*(정도|까지|선|대|내외|쯤|안팎|근처|언저리)/;
const F_HOUSE = /^\s*(정도|대|쯤|선)?\s*(의|에|인)?\s*(집|아파트|단지|매물|주택|구축|신축|역세권)/;
const F_BUY = new RegExp("^" + FILL + "(살\\s|사면|사려|살려|구매|매수|구입)");
const F_OWN = new RegExp("^" + FILL + "(있|모았|모아|모은|모이|모였|모을|저축|저금|가지고|가진|갖고|들고|보유|쥐고|마련|준비|생기|생겼|생긴|보태|물려|받았|받기로)");
const F_EARN = new RegExp("^" + FILL + "(벌|받아|받는|받고|받습|받음|버는|버니|법니|들어와|들어오|찍혀|찍히)");
const F_PAY = new RegExp("^" + FILL + "(갚|상환|낼\\s*수|내면|내는|부담|감당)");
const F_GET = new RegExp("^" + FILL + "(받|빼면|빼서|빼고|돌려)");
const F_BORROW = new RegExp("^" + FILL + "(대출|빌리|빌려|빌릴|융자)");
const F_KEY: [AmtK, RegExp][] = [["minc", /^\s*(짜리\s*)?(월급|급여)/], ["inc", /^\s*(의\s*)?(연봉|연소득|소득|수입)/], ["cash", /^\s*(의\s*)?(현금|저축|자금|자산|예금|적금|종잣돈|시드|목돈)/], ["jeonse", /^\s*(에\s*)?(전세|보증금|월세)/], ["price", /^\s*(에\s*)?(매매|집값|시세)/]];
/** 뒤 낱말이 다음 금액의 앞말('아내 4천 현금 2억'의 현금) */
const F_NEXT = /^\s*[가-힣]{2,4}\s*(은|는|이|가|도|만)?\s*(약|한|총|대략)?\s*\d[\d.,]*\s*(억|천|만|백)/;
const NET = /세후|실\s*수령|손에\s*쥐|통장에\s*(찍|들어)/, GROSS = /세전/;
const UP = /^\s*(원)?\s*(정도|쯤|만)?\s*(을|를)?\s*(더|추가|보태|올려|올리|늘려|늘리|늘면|높여|얹)/, DOWN = /^\s*(원)?\s*(정도|쯤|만)?\s*(을|를)?\s*(덜|적으면|적다면|줄이|줄여|줄면|낮추|낮춰|깎|내려|모자라|부족|빼면|빠지)/;
/** 사람 이름 붙은 가구 소득(더함) */
const FAMILY = /남편|아내|와이프|배우자|신랑|신부|맞벌이|부부/;

export interface MoneyOpt {
  /** 방금 물어본 값: 단위·앞말 없는 금액도 이 뜻으로 읽음 */ expect?: "cash" | "inc" | "price" | "mpay";
  /** 지역·집 말이 있어 '5억 정도'를 집값으로 볼 수 있음 */ home?: boolean;
  /** 전세로 찾는 말: '보증금 5천 더'를 더하기로, '2억~3억'은 큰 쪽으로 */ j?: boolean;
}

/** 글(norm한 것) 속 금액을 모두 찾아 종류를 붙임 */
export function readMoney(s: string, o: MoneyOpt = {}): Amt[] {
  const out: Amt[] = [];
  let pe = 0; // 앞 금액의 끝
  for (let i = 0; i < s.length;) {
    const c = s[i], p = s[i - 1] || " ";
    const dig = /\d/.test(c) && !/[\d.a-zA-Z]/.test(p), hs = (c in HD || c in MUL);
    const r = dig || hs ? amtAt(s, i) : null;
    if (!r) { i++; continue; }
    const cut = s.slice(pe, i), b0 = cut.slice(Math.max(cut.lastIndexOf(","), cut.lastIndexOf("."), cut.lastIndexOf("?"), cut.lastIndexOf("!"), cut.lastIndexOf(";")) + 1), b = b0.slice(-22), f = s.slice(r.e);
    // 앞말 찾기: 금액에 가장 가까운 것
    let key: AmtK | "hh" | null = null, ke = -1, ks = -1, fam = false;
    for (const [k, re] of KEYS) for (const m of b.matchAll(re)) {
      if (k === "hh") { fam = true; if (key) continue; }
      if (m.index! + m[0].length > ke || key === "hh") { key = k; ke = m.index! + m[0].length; ks = m.index!; }
    }
    const adj = key != null && b.length - ke <= 7;
    // 한글로만 쓴 '이천'(이천시)·'사천'·단위 없는 숫자는 바로 앞말·뒷말이 돈일 때만
    if (r.unit === "" || (r.han && r.unit === "천")) {
      const own = F_OWN.test(f) || F_EARN.test(f) || /^\s*원/.test(f) || UP.test(f);
      const near = adj && key !== "price" && key !== "jeonse" && !(key === "hh" && r.unit === "" && !/^(inc|minc)$/.test(out[out.length - 1]?.k ?? "")) && !(key === "loan" && r.han);
      const ex = !!o.expect && (r.unit === "" ? !NOT.test(f) : /^\s*($|이요|요|이에요|예요|정도|쯤|만|원|있)/.test(f)) && (r.han ? i === 0 || p === " " : true);
      if ((!near && !own && !ex) || (r.han && r.unit === "천" && /^\s*시(?![가-힣])|^(시|안)/.test(f))) { i = r.e; continue; }
    }
    if (hs && /[가-힣]/.test(p) && r.unit === "천" && !adj) { i = r.e; continue; }
    if (hs && /[가-힣]/.test(p) && !adj && !/(은|는|이|가|을|를|돈|도|서|데|고)$/.test(s.slice(0, i))) { i++; continue; }
    const near8 = b.slice(-9) + " " + f.slice(0, 9);
    const gross = GROSS.test(near8) || (GROSS.test(b) && !NET.test(near8)) ? true : NET.test(b) || NET.test(f.slice(0, 12)) ? false : null;
    const d = !o.j && /(전세금|보증금)\s*(이|을|은)?\s*$/.test(b) ? 0 : UP.test(f) || /(더|추가로)\s*$/.test(b) ? 1 : DOWN.test(f) ? -1 : 0;
    const back = /(전세금|보증금)\s*(이|을|은)?\s*$/.test(b) && /^\s*(원)?\s*(을|를)?\s*(빼|돌려|받)/.test(f); // 전세금을 빼면 = 모은 돈
    const month = /월(?!세)|매달|한\s*달|달에/.test(b);
    let k: AmtK, v = r.v, mon = false;
    if (back) k = "cash";
    else if (r.unit === "" && o.expect && (!adj)) k = o.expect;
    else if (F_LIMIT.test(f) && !(adj && (key === "cash" || key === "inc" || key === "minc" || key === "jeonse" || key === "loan" || key === "debt" || key === "mpay"))) k = "price";
    else if (F_HOUSE.test(f) && !(adj && key !== "price" && key !== "hh" && key !== "jeonse")) k = key === "jeonse" && adj ? "jeonse" : "price";
    else if (F_BORROW.test(f) && !(adj && (key === "cash" || key === "inc" || key === "minc"))) k = "loan";
    else if (F_PAY.test(f)) k = "mpay";
    else if (F_EARN.test(f)) k = key === "loan" || key === "debt" ? key : key === "cash" && adj ? "cash" : month || v < 1000 ? "minc" : "inc";
    else if (F_OWN.test(f)) k = adj && (key === "debt" || key === "loan" || key === "inc" || key === "minc") ? key : /전세\s*$/.test(b) ? "jeonse" : "cash";
    else if (adj && key && key !== "hh") k = key;
    else {
      const fk = F_NEXT.test(f) ? undefined : F_KEY.find(([, re]) => re.test(f));
      if (fk) k = fk[0];
      else if (F_BUY.test(f)) k = "price";
      else if (fam || key === "hh") k = v >= 3000 && v < 2e4 ? "inc" : v < 1000 ? "minc" : "unk";
      else if (key && key !== "price" && key !== "loan" && key !== "mpay") k = key;
      else if (F_SOFT.test(f) && o.home) k = "price";
      else if (o.expect) k = o.expect;
      else k = "unk";
    }
    // 매달 낱말만 있고 받는지 내는지 모름
    if (k === "mpay" && adj && key === "mpay" && !F_PAY.test(f) && !/상환|원리금|갚/.test(b)) { k = o.expect === "mpay" ? "mpay" : "unk"; mon = true; }
    // 단위 없는 숫자: 연봉·월급은 만 원, 모은 돈·집값은 100 미만이면 억(큰 숫자는 원)
    if (r.unit === "" || r.unit === "원") {
      if (r.unit === "") {
        if (v >= 1e6) v /= 1e4;
        else if ((k === "cash" || k === "price" || k === "loan") && v < 100) v *= 1e4;
      }
      if (v < 1 && v !== 0) { i = r.e; pe = r.e; continue; }
    }
    if (k === "minc" && v > 1e4) k = "unk";
    if (k === "inc" && v < 1000 && r.unit !== "억") k = "minc";
    if (k === "minc" && v >= 3000 && !/월급|월\s*소득|월\s*수입/.test(b)) k = "inc";
    if ((k === "price" || (o.j && k === "jeonse")) && r.unit === "억" && v % 1e4 === 0 && /^\s*대(?=[\s의로인에이]|$)/.test(f)) v += 1e4; // 5억대 = 6억 아래
    v = Math.round(v * 100) / 100;
    // 지울 자리: 앞말(가까울 때)부터 뒷말까지
    const se = r.e + (new RegExp("^(?:\\s*원)?(?:\\s*(?:정도|쯤|가량|대|선|내외|안팎))?(?:\\s*(?:이하|이내|미만|아래|밑|안쪽|안(?=[\\s에으의인]|$)|짜리|까지|이상|초과))?" + PT).exec(f)?.[0].length ?? 0);
    const o1 = [F_OWN, F_EARN, F_PAY, F_GET].map((re) => re.exec(f)).find(Boolean), own = o1 && [o1[0] + /^[가-힣]*/.exec(f.slice(o1[0].length))![0]];
    const st = adj && ks >= 0 ? i - (b.length - ks) : i;
    // '6천~7천': 내 돈은 작은 쪽, 집값은 큰 쪽
    const prev = out[out.length - 1];
    if (prev && /^\s*(~|-|에서|부터)\s*$/.test(s.slice(pe, i)) && !d) {
      if (k === "price" || prev.k === "price") { prev.k = "price"; prev.v = v; }
      else if (prev.k === "unk" && k === "unk") { prev.k = "price"; prev.v = v; }
      else if (prev.k === "unk") prev.k = k;
      else if (o.j && prev.k === "jeonse") prev.v = v;
      prev.e = own ? r.e + own[0].length : se; pe = r.e; i = r.e; continue;
    }
    out.push({ k, v, s: st, e: own ? r.e + own[0].length : se, gross, d, ...(mon ? { m: true } : {}), ...((k === "price" || k === "jeonse") && /^\s*(원)?\s*(정도|대)?\s*(이상|초과|넘는)/.test(f) ? { lo: true } : {}) });
    pe = r.e; i = r.e;
  }
  return out;
}
export const isFamily = (s: string) => FAMILY.test(s);

/** 금액이 있던 자리를 비움 */
export function blank(s: string, as: { s: number; e: number }[]): string {
  let r = s;
  for (const a of as) r = r.slice(0, a.s) + " ".repeat(Math.max(0, a.e - a.s)) + r.slice(a.e);
  return r;
}

declare const safe: unique symbol;
/** 외부로 보내도 되는 글(safeOut만 만들 수 있음) */
export type SafeText = string & { [safe]: true };
/** 숫자 뒤에 이 단위가 있을 때만 보냄(집 조건). 나이·가족 수·날짜·비율은 내 얘기일 수 있어 안 보냄 */
const OKU = /^\s*(년(?!\s*생)|분|시간|km|킬로|키로|m(?![a-z])|미터|㎡|제곱|평|세대|층|호선|단지)/i;
const PRIV = /(연봉|월급|급여|소득|수입|벌이|상여|성과급|실\s*수령|세전|세후|신용\s*등급|신용\s*점수|신용\s*대출|마통|빚|부채|재산|자산|저축|저금|예금|적금|통장|현금|종잣돈|시드|모은\s*돈|대출)[가-힣]*/g;
/** 한글로 말한 나이(숫자 나이는 아래 OKU에서 막힘) */
const AGE = /(스물|서른|마흔|쉰|예순|일흔)[가-힣]*/g;
/** 가족 이야기(부르는 말 · 혼인 · 출산). '아이파크'·'직장인'·'애매한'·'찾아내'처럼 글자만 같은 말은 뺌 */
const KIN = new RegExp([
  "(^|[^티앤케엘씨비디지와])아이(?!파크|폰|템|디|스|오|티|씨|엠|비|유|엔|앤|피|아|에스|케이|콘|패드|지(?!만)|돌(?!봄|보))", "(^|[^가-힣])애(들|기)?(?=(이랑|한테|하고|까지|때문에?|[이가는은도를만랑의])?(\\s|$|[^가-힣])|\\s*(하나|둘|셋|있|없|낳|키|데리))", "아기(?!자기)|신생아|(^|[^가-힣])태아|쌍둥이|외동|막내|(둘|셋)째(가|는|도|를|\\s*(임신|계획|아이|있|낳))", "자녀|자식|손주|손자|손녀|조카|학생(이|도)?\\s*있",
  "(^|[^가-힣]|[큰은외동째내리])(아들|딸)(?!기|린|림|려)", "배우자|남편|신랑|와이프|집사람|부부|(^|[^가-힣]|우리|[내제])아내|(^|[^가-힣]|새)신부(?!동|터)", "부모(?!임)|어머[니님]|아버[지님]|엄마|아빠|할머[니님]|할아버[지님]|어르신|노인(?!\\s*(정|복지|회관|대))", "(^|[^가-힣])(장인|장모|시댁|친정|처가|노모|삼촌|이모(?!저모|티콘)|고모(?!역|동|령)|누나|언니|오빠|형님)", "(^|[^한])형제|자매|친척|(^|[^가-힣]|[남여친])동생(?!활|각)",
  "가족|식구|결혼|혼인|[신미기이재약파비]혼|사별|(^|[^가-힣])동거|별거\\s*(중|하|해)|돌싱|싱글(?!벙글)|독신|[맞외홑]벌이", "임신|임산부|난임|출산|(^|[^가-힣])육아(?!\\s*하기\\s*좋)",
].join("|"));
/** 건강 이야기. '상암'·'종암'·'아파트'·'장애물'·'교통원활'은 뺌 */
const ILL = new RegExp([
  "(^|[^가-힣])((유방|위|폐|간|대장|갑상선|췌장|자궁(경부)?|전립선|혈액|피부|방광|신장|뇌|소아|말기)?암|(지|불치|난치|희귀|심장|신장|폐|간|정신|백혈|중|큰|속)?병)(이|에|으로|을|은|도|인|(이라|이어|환자|투병|수술|치료|진단|판정|때문|걸)[가-힣]*|이에요|이야|인데)?(?![가-힣])", "장애(?!물)|투병|투석|항암|치매|수술|치료|재활(?!용)|간병|간호(?!사|대)|요양|(^|[^수])입원|통원(?!활)|퇴원|환자|우울|공황|불면증|질병|질환|난치|당뇨|혈압|백혈병|파킨슨|뇌(졸중|경색|출혈|병변|전증)|중풍|마비|골절|디스크|관절|거동|휠체어|목발|보행기|자폐|정신과|아토피|천식|알레르기",
  "아프(?!리카)|아파(?!트)|아팠", "(몸|건강|다리|허리|무릎|눈|귀|심장|보행|걷기)(이|가|도)?\\s*(안\\s*(좋|보|들)|나쁘|나빠|불편|약하|약해|어렵|어려|힘[들든]|문제|때문)",
].join("|"));
/** 청약·전세·규제지역·용어 물음은 앱 안에서만 답함(askDlg.ts) */
const TOPIC = /청약|분양|특공|특별\s*공급|가점|추첨제|당첨|예치금|통장|[1일]\s*순위|생애\s*최초|희망\s*타운|[무유다일이삼]주택|\d\s*주택|세대(주(?!차)|원)|등본|부양\s*가족|전매|모집|공고|접수|발표|입주자|(국민|영구|공공|매입|민간)\s*임대|임대\s*(주택|아파트)|행복\s*주택|청년\s*(안심\s*)?주택|실거주\s*의무|전세(?!\s*가율)|전셋|월세|보증금|보증\s*보험|버팀목|깡통|근저당|(^|[^우])선순위|확정\s*일자|대항력|전입\s*신고|등기부|임대차|특약|잔금|계약(?!금)|규제\s*지역|투기\s*과열|조정\s*대상|공시\s*가격|DSR|LTV|DTI|디에스알|엘티브이|HUG|허그/i;
/** 나머지 말도 보내지 않을 글인가. 앱이 읽고 남은 조각이 아니라 말한 문장 전체로 본다(조각에는 가족 낱말이 이미 빠져 있음). '아이 키우기 좋은'은 집 조건이라 둠 */
export function keepIn(t: string): boolean {
  const s = norm(t), x = s.replace(/(아이|애)(들)?(을|를)?\s*키우기\s*(에\s*)?(좋|편|괜찮)[가-힣]*/g, " ");
  return KIN.test(x) || ILL.test(x) || /\d\s*년\s*생/.test(x) || TOPIC.test(blank(s, readMoney(s, { home: true })));
}
/** 외부로 보내도 되는 낱말: 집 조건을 말하는 것만. 여기 없는 말(이름·직업·사정·회사·주소·단지)은 무엇이든 나가지 않는다.
 *  HOME_N 이름말(뒤에 토씨만) · HOME_V 모양말(뒤에 세 글자까지) · HOME_F 꾸미는 말(위 둘이 하나도 없으면 아무것도 보내지 않음) */
const HOME_N = "햇살|햇빛|햇볕|볕|채광|일조|통풍|환기|공기|바람|소음|층간소음|냄새|뷰|경치|조망|강|바다|호수|하천|천변|숲|공원|산책|산책로|녹지|나무|꽃|벚꽃|정원|놀이터|분수|분수대|마트|시장|백화점|쇼핑|편의점|편의|생활|인프라|상가|상권|카페|맛집|식당|병원|약국|도서관|영화관|수영장|헬스장|체육관|커뮤니티|운동|자전거|유모차|끌기|키우기|학교|학군|학군지|학원|학원가|유치원|어린이집|초등|초등학교|초딩|중학교|고등학교|통학|역|역세권|전철|지하철|버스|정류장|교통|환승|급행|도로|고속도로|주차|주차장|도보|출퇴근|출근|퇴근|통근|직주근접|일자리|신축|구축|준신축|재건축|재개발|리모델링|대단지|브랜드|연식|입주|고층|저층|중층|탑층|꼭대기|복층|테라스|베란다|발코니|확장|방|거실|주방|부엌|화장실|욕실|드레스룸|팬트리|창|창문|남향|동향|서향|북향|판상형|타워형|계단식|복도식|엘리베이터|엘베|승강기|경비|경비실|보안|관리비|난방|단열|구조|평수|면적|층|세대|세대수|동간|대형|소형|중형|국평|가성비|가격|집값|시세|급매|매물|거래|거래량|인기|평지|언덕|경사|오르막|치안|[가-힣]{1,2}세권";
const HOME_V = "조용|시끄|시끌|따뜻|포근|시원|깨끗|깔끔|쾌적|환한|밝은|밝고|밝아|넓은|넓고|넓어|넓직|널찍|좁은|좁고|넉넉|아늑|세련|고급|예쁜|예쁘|이쁜|한적|활기|번화|안전|친절|저렴|비싼|싸고|싼|싸게|걸어|걷기|붙어|지은|오래된|오래|낡은|새로|최근";
const HOME_F = "좋[은고아]|좋으면|좋았으면|좋겠어|가까[운워이]|가까우면|가깝[고게]|멀[지고]|먼|많[은고아이]|많으면|적[은고어]|없[는고이]|있[는고어]|있으면|편[한하해]|편하[게고]|편리한|잘|안|안된|덜|더|제일|가장|너무|아주|꽤|좀|조금|꼭|정도|느낌|느낌이|분위기|분위기가|동네|곳|데|지역|집|아파트|단지|근처|옆|앞|뒤|뒤에|주변|인근|쪽|위주|위주로|중심|이내|이하|이상|안에|안쪽|한|두|세|네|개|개는|이|그|및|얼마|다닐|되는|하는|나오는|보이는|보이고|언더|아이|애";
const EN = "(이|가|은|는|을|를|도|에|의|과|와|랑|이랑|하고|로|으로|만|까지|에서|이나|나|이면|면|인|이고|고|하기|한|하는|하게|하면|된|되는|될|옆|앞|근처|쪽)?";
const W_HOME = new RegExp("^((" + HOME_N + ")" + EN + "|(" + HOME_V + ")[가-힣]{0,3}|\\d+(\\.\\d+)?(년|분|시간|km|킬로|키로|m|미터|㎡|제곱|평|세대|층|호선|단지)(이|에|은|는|만|도|로|으로|안|안에|이내|이하|이상|미만|차|거리)?)$", "i"), W_FILL = new RegExp("^(" + HOME_F + ")$");
/** 집 조건을 말하는 낱말인가('마트'·'도보'·'편한'). 단지 이름 조각으로 읽지 않으려고 aptDlg.ts도 씀 */
export const homeWord = (w: string) => W_HOME.test(w) || W_FILL.test(w);
export function homeOnly(t: string): string {
  const ws = t.replace(/(\d)\s+(?=(년|분|시간|km|킬로|키로|m|미터|㎡|제곱|평|세대|층|호선|단지))/gi, "$1").split(/[\s,.?!~·:;"'()]+/).filter(Boolean), ok = ws.filter(homeWord);
  return ok.some((w) => W_HOME.test(w)) ? ok.join(" ") : "";
}
/** 외부 AI로 나가는 글은 모두 이 함수를 거친다. 금액·내 이야기를 빼고, 그래도 금액이나 모르는 숫자가 남거나 가족·건강·청약·전세 이야기면 null. 마지막에 집 조건 낱말만 남긴다(homeOnly) */
export function safeOut(t: string): SafeText | null {
  const s = norm(t);
  const as = readMoney(s, { home: true });
  if (as.some((a) => a.k === "unk")) return null; // 내 돈인지 집값인지 모르면 되묻기가 먼저
  if (keepIn(s)) return null;
  let r = blank(s, as).replace(PRIV, " ").replace(AGE, " ");
  // 남은 금액: 억·만 원·천만, 한글 숫자, 모르는 숫자
  r = r.replace(/(몇|수)\s*(십|백|천)?\s*(억|천만|백만|만)\s*원?/g, " ").replace(/억대/g, " ");
  if (readMoney(r).length) return null;
  if (/(^|[^기추가-힣])억|[일이삼사오육칠팔구십백천]\s*억|만\s*원|천\s*만|백\s*만|[일이삼사오육칠팔구][천백]\s*(만|원)/.test(r)) return null;
  if (/(^|\s)(?=\S*[천백십])[일이삼사오육륙칠팔구천백십만억]{2,}/.test(r)) return null; // 한글로 쓴 오천·구백
  if (/(^|[^가-힣])(한|두|세|네|서너|두세|다섯|여섯|일곱|여덟|아홉|열|몇)\s*(장|개)(?=\s|$|반|정|쯤|이|은|을|모|있|들|으로)/.test(r.replace(/(방|욕실|화장실)\s*[가-힣]{1,2}\s*개/g, "$1")) || /큰\s*거/.test(r)) return null; // 은어 금액: 두 장(=2억)
  for (const m of r.matchAll(/\d+(?:\.\d+)?/g)) if (!OKU.test(r.slice(m.index! + m[0].length))) return null;
  r = homeOnly(r).slice(0, 200);
  return r ? (r as SafeText) : null;
}
