/* Annual WDI comparison. Private imports stay in memory. Open the published snapshot on first Macro use. */
// The report builder inlines this module into a shared non-strict script.
// A bare block can leak function declarations (Annex B) into the dashboard scope.
let graphiteGeography;
function energyAssets(packet,through) {
  const day=s=>typeof s==="string" && /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s;
  const text=s=>typeof s==="string" && s.trim()===s && s.length>0 && s.length<=160;
  const point=p=>Array.isArray(p) && p.length===2 && p.every(Number.isFinite) && Math.abs(p[0])<=180 && Math.abs(p[1])<=90;
  if (!day(through) || !Array.isArray(packet?.assets) || !Array.isArray(packet.links) ||
      !packet.assets.length || packet.assets.length+packet.links.length>10000)
    throw Error("Use a dated extract up to 10,000 asset and link versions.");
  function snapshot(rows) {
    const groups=new Map(),seen=new Set();
    for(const r of rows) {
      if (!day(r?.known)) throw Error("Check release dates.");
      if (r.known>through) continue;
      if (!text(r.id) || !text(r.source) || !day(r.start) || (r.end!==null && (!day(r.end)||r.end<=r.start)))
        throw Error("Check identifier, effective interval and source.");
      const key=JSON.stringify([r.id,r.known]);
      if (seen.has(key)) throw Error("Duplicate record and release date.");
      seen.add(key);
      if (!groups.has(r.id)||groups.get(r.id).known<r.known) groups.set(r.id,r);
    }
    return [...groups.values()].filter(r=>r.start<=through && (!r.end || through<r.end));
  }
  const assets=new Map(),names=new Map();
  for (const a of snapshot(packet.assets)) {
    if (!["Refinery","Pipeline","Offshore"].includes(a.kind) || !text(a.name) ||
        !Array.isArray(a.aliases) || a.aliases.length>20 || !a.aliases.every(text) ||
        !Array.isArray(a.coordinates) || (a.kind==="Pipeline"?a.coordinates.length<2 || a.coordinates.length>2000:a.coordinates.length!==1) ||
        !a.coordinates.every(point)) throw Error("Check asset name, aliases, type and WGS84 geometry.");
    for (const alias of [a.name,...a.aliases]) {
      const norm=alias.toLowerCase();
      if (!names.has(norm)) names.set(norm,new Set());
      names.get(norm).add(a.id);
    }
    assets.set(a.id,{...a,relationships:[]});
  }
  let unmatched=0;
  const observed=new Set();
  for (const r of snapshot(packet.links)) {
    if (!text(r.asset) || !text(r.company) || !text(r.cik) || !/^\d{10}$/.test(r.cik) || !Number(r.cik) ||
        !["Owner","Operator"].includes(r.role)) throw Error("Check stable asset ID, company, CIK and link role.");
    const key=JSON.stringify([r.asset,r.cik,r.role]);
    if (observed.has(key)) throw Error("Repeated active issuer relationship.");
    observed.add(key);
    if (!assets.has(r.asset)) {unmatched++;continue;}
    assets.get(r.asset).relationships.push(r);
  }
  const list=[...assets.values()].sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
  for(const a of list) a.ambiguous=[a.name,...a.aliases].some(v=>names.get(v.toLowerCase()).size>1);
  return {list,unmatched};
}


const countryFundamentals={
  "GC.DOD.TOTL.GD.ZS":["Central government debt","% of GDP"],
  "GC.BAL.CASH.GD.ZS":["Cash surplus or deficit","% of GDP"],
  "BX.KLT.DINV.WD.GD.ZS":["Net inward FDI","% of GDP"],
  "SL.GDP.PCAP.EM.KD":["GDP per employed person","constant 2021 PPP $"],
  "FI.RES.TOTL.MO":["Total reserves","months of imports"]
};

const cohortDay=s=>typeof s==="string" && /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s;

const publishedCohortIds=["NY.GDP.MKTP.KD.ZG","FP.CPI.TOTL.ZG","SL.UEM.TOTL.ZS","SP.POP.TOTL","BN.CAB.XOKA.GD.ZS"];

// Mirror the published domains in scripts/world_indicators.py before a
// batch is visible to Macro, Atlas, chart studies, or any country export.
function validWdiObservation(id,value) {
  if(value===null) return true;
  if(!Number.isFinite(value)) return false;
  switch(id) {
    case "SP.POP.TOTL": return Number.isSafeInteger(value) && value>=0;
    case "SL.UEM.TOTL.ZS": return value>=0 && value<=100;
    case "NY.GDP.MKTP.KD.ZG": case "FP.CPI.TOTL.ZG": case "BN.CAB.XOKA.GD.ZS":
      return Math.abs(value)<=1e6;
    case "NE.TRD.GNFS.ZS": case "TX.VAL.MRCH.CD.WT": case "TM.VAL.MRCH.CD.WT":
    case "NY.GDP.MKTP.CD": case "NY.GDP.PCAP.CD":
      return value>=0 && value<=1e17;
    default: return Object.hasOwn(countryFundamentals,id); // Private domains checked separately.
  }
}

function checkCohortDates(year,known,cutoff) {
  if (!cohortDay(known) || !cohortDay(cutoff) || known>cutoff || typeof year!=="string" ||
      !/^\d{4}$/.test(year) || Number(year)<1900 || Number(year)>2100 || year>=known.slice(0,4))
    throw Error("Use a completed year and cohort date no later than the report.");
}

function checkCountryCohort(codes,year,known,cutoff,allowed) {
  checkCohortDates(year,known,cutoff);
  if (!Array.isArray(codes) || !codes.length || codes.length>allowed.size || new Set(codes).size!==codes.length ||
      [...codes].some(c=>typeof c!=="string" || !/^[A-Z]{3}$/.test(c) || !allowed.has(c)))
    throw Error("Use unique, supported three-letter economy codes. Regional and income aggregates are excluded.");
}

function publishedCohort(records,codes,year,known,cutoff,allowed) {
  const all=codes==="all";
  if (all) checkCohortDates(year,known,cutoff);
  else checkCountryCohort(codes,year,known,cutoff,allowed);
  const requested=all?allowed:new Set(codes), previous=String(Number(year)-1);
  const values=new Map(), labels=new Map();
  for (const r of records) {
    if (!requested.has(r?.code) || !publishedCohortIds.includes(r.id) || (r.period!==year && r.period!==previous)) continue;
    // Apply the source-date cutoff before deriving both membership and labels.
    if (!cohortDay(r.updated) || r.updated>known || r.updated.slice(0,4)<=r.period) continue;
    // Bound source magnitudes at ingestion. Direct arithmetic callers can
    // still report an out-of-range difference between finite signed values.
    if (r.value!==null && (!Number.isFinite(r.value) ||
        (["SP.POP.TOTL","SL.UEM.TOTL.ZS"].includes(r.id) && !validWdiObservation(r.id,r.value))))
      throw Error("Invalid annual observation.");
    const key=r.code+"/"+r.id+"/"+r.period;
    if (values.has(key)) throw Error("Duplicate annual measure.");
    values.set(key,r);
    const old=labels.get(r.code);
    if (!old || r.period>old.period || (r.period===old.period && (r.updated>old.updated ||
        (r.updated===old.updated && r.id<old.id)))) labels.set(r.code,r);
  }
  const selected=all?[...labels.keys()].sort():codes;
  return selected.flatMap(code=>publishedCohortIds.map(id=>{
    const cur=values.get(code+"/"+id+"/"+year), prior=values.get(code+"/"+id+"/"+previous);
    const current=cur?.value??null, before=prior?.value??null;
    const state=r=>!r?"Absent":r.value===null?"Unreported":"Reported";
    const start=state(prior),end=state(cur);
    let difference=null,status;
    if (start!=="Reported" || end!=="Reported") status=[start!=="Reported"?previous+" "+start.toLowerCase():"",
      end!=="Reported"?year+" "+end.toLowerCase():""].filter(Boolean).join(" · ");
    else if (cur.updated!==prior.updated) status="Different updates";
    else {
      // All five changes are absolute differences, including population in persons.
      const [delta,den]=wdiChangeFraction(before,current,true);
      const value=Number(String(delta)+"e-"+(String(den).length-1));
      if (Number.isFinite(value)) { difference=value; status="Comparable"; }
      else status="Outside numeric range";
    }
    return {code,name:labels.get(code)?.name??null,id,current,before,difference,start,end,status,
      changeUnit:id==="SP.POP.TOTL"?"persons":"pp",updated:cur?.updated,priorUpdate:prior?.updated,
      url:"https://data.worldbank.org/indicator/"+id};
  }));
}

function publishedCohortCSV(rows,indicators,year,known,cutoff,scope) {
  return [["ISO3","Economy","Series","Indicator","Unit","Start year","Start value","Start status","Start WDI update",
    "End year","End value","End status","End WDI update","Change","Change unit","Comparison","Scope",
    "Updates through","Report date","Source","Source ID","Indicator URL"],
    ...rows.map(r=>[r.code,r.name,r.id,...indicators[r.id],String(Number(year)-1),r.before,r.start,r.priorUpdate,
      year,r.current,r.end,r.updated,r.difference,r.changeUnit,r.status,scope,known,cutoff,
      "World Bank WDI · current revisions","2",r.url])];
}

function scoreCountryCohort(records,codes,year,known,cutoff,allowed) {
  checkCountryCohort(codes,year,known,cutoff,allowed);
  const ids=Object.keys(countryFundamentals), updates=new Set(), byKey=new Map(), requested=new Set(codes);
  for (const r of records) {
    if (!requested.has(r.code) || r.period!==year || !ids.includes(r.id)) continue;
    if (!cohortDay(r.updated) || r.updated>known || r.updated.slice(0,4)<=year)
      throw Error("Check WDI update and cohort dates.");
    const key=r.code+"/"+r.id;
    if (byKey.has(key)) throw Error("Duplicate annual measure.");
    byKey.set(key,r.value);
    updates.add(r.updated);
  }
  const rows=codes.map(code=>({code,values:ids.map(id=>byKey.get(code+"/"+id)??null),score:null}));
  const complete=rows.filter(r=>r.values.every(Number.isFinite));
  if (updates.size===1 && complete.length>=3) {
    for (const r of complete) {
      let total=0;
      r.values.forEach((v,i)=>{
        for (const other of complete) if (r!==other) {
          const diff=(v-other.values[i])*(i===0?-1:1);
          total+=diff>0?1:diff===0?.5:0;
        }
      });
      r.score=100*total/(ids.length*(complete.length-1));
    }
  }
  rows.sort((a,b)=>(b.score??-1)-(a.score??-1) || a.code.localeCompare(b.code));
  return {rows,complete:complete.length,updates:[...updates].sort()};
}

// Public Census Schedule D code-sorted tables, observed 2026-12-20.
// Preserve labels and leading zeroes. Navigation links are not data rows.
const scheduleDObserved="2026-12-20";
const scheduleDSource="https://www.census.gov/foreign-trade/schedules/d/distcode.html";
const scheduleDText=`01|PORTLAND, ME
0101|PORTLAND, ME
0102|BANGOR, ME
0103|EASTPORT, ME
0104|JACKMAN, ME
0105|VANCEBORO, ME
0106|HOULTON, ME
0107|FORT FAIRFIELD, ME
0108|VAN BUREN, ME
0109|MADAWASKA, ME
0110|FORT KENT, ME
0111|BATH, ME
0112|BAR HARBOR, ME
0115|CALAIS, ME
0118|LIMESTONE, ME
0121|ROCKLAND, ME
0122|JONESPORT, ME
0127|BRIDGEWATER, ME
0131|PORTSMOUTH, NH
0152|SEARSPORT, ME
0182|MANCHESTER USER FEE AIRPORT, NH
02|ST. ALBANS, VT
0201|ST. ALBANS, VT
0203|RICHFORD, VT
0206|BEECHER FALLS, VT
0207|BURLINGTON, VT
0209|DERBY LINE, VT
0211|NORTON, VT
0212|HIGHGATE SPRINGS/ALBURG, VT
04|BOSTON, MA
0401|BOSTON, MA
0402|SPRINGFIELD, MA
0403|WORCESTER, MA
0404|GLOUCESTER, MA
0405|NEW BEDFORD, MA
0406|PLYMOUTH, MA
0407|FALL RIVER, MA
0408|SALEM, MA
0410|BRIDGEPORT,CT
0411|HARTFORD. CT
0412|NEW HAVEN,CT
0413|NEW LONDON, CT
0416|LAWRENCE, MA
0417|LOGAN AIRPORT, MA
0481|L.G. HANSCOM FIELD, MA
05|PROVIDENCE, RI
0501|NEWPORT, RI
0502|PROVIDENCE, RI
0503|MELLVILLE, RI
07|OGDENSBURG, NY
0701|OGDENSBURG, NY
0704|MASSENA, NY
0706|CAPE VINCENT, NY
0708|ALEXANDRIA BAY, NY
0712|CHAMPLAIN-ROUSES POINT, NY
0714|CLAYTON, NY
0715|TROUT RIVER, NY
09|BUFFALO, NY
0901|BUFFALO-NIAGARA FALLS, NY
0903|ROCHESTER, NY
0904|OSWEGO, NY
0905|SODUS POINT, NY
0906|SYRACUSE, NY
0981|BINGHAMTON REGIONAL AIRPORT, NY
0983|ITHICA TOMPKINS INTL AIR, ITHACA, NY
10|NEW YORK CITY, NY
1001|NEW YORK, NY
1002|ALBANY, NY
1003|NEWARK, NJ
1004|PERTH AMBOY, NJ
1012|JOHN F KENNEDY INTL AIRPORT, NY
1068|NEWARK FEDEX ECCF, NJ
1069|UPS, NEWARK, NJ
1071|NYACC, JAMAICA, NY
1072|DHL, JAMAICA, NY
1073|EMERY WORLDWIDE, JAMAICA, NY
1074|AIR FRANCE (MACH PLUS), JAMAICA, NY
1078|TNT SKYPAK, JAMAICA, NY
1081|MORRISTOWN AIRPORT, NJ
11|PHILADELPHIA, PA
1101|PHILADELPHIA, PA
1102|CHESTER, PA
1103|WILMINGTON, DE
1104|PITTSBURGH, PA
1106|WILKES-BARRE/SCRANTON, PA
1108|PHILA. INTL. AIRPORT, PA
1109|HARRISBURG, PA
1113|GLOUCESTER CITY, NJ
1119|ALLENTOWN, PA (LEHIGH VALLEY INTL AIRPT)
1182|ATLANTIC CITY REGIONAL AIRPORT, NJ
1183|TRENTON/MERCER COUNTY AIRPORT, NJ
1195|UPS, PHILADELPHIA, PA
13|BALTIMORE, MD
1301|ANNAPOLIS, MD
1302|CAMBRIDGE, MD
1303|BALTIMORE, MD
1304|CRISFIELD, MD
1305|BALTIMORE-WASHINGTON INTL AIRPORT, MD
14|NORFOLK, VA
1401|NORFOLK-NEWPORT NEWS, VA
1404|RICHMOND-PETERSBURG, VA
1409|CHARLESTON, WV
1410|FRONT ROYAL, VA
1412|NEW RIVER VALLEY AIRPORT, VA
15|WILMINGTON, NC
1501|WILMINGTON, NC
1502|WINSTON-SALEM, NC
1503|DURHAM, NC
1511|BEAUFORT-MOREHEAD CITY,NC
1512|CHARLOTTE, NC
16|CHARLESTON, SC
1601|CHARLESTON, SC
1602|GEORGETOWN, SC
1603|GREENVILLE-SPARTANBRG, SC
1604|COLUMBIA, SC
1681|MYRTLE BEACH INTL AIRPORT, SC
17|SAVANNAH, GA
1701|BRUNSWICK, GA
1703|SAVANNAH, GA
1704|ATLANTA, GA
18|TAMPA, FL
1801|TAMPA, FL
1803|JACKSONVILLE, FL
1805|FERNANDINA BEACH, FL
1807|BOCA GRANDE, FL
1808|ORLANDO, FL
1809|ORLANDO-SANFORD AIRPORT, FL
1814|ST. PETERSBURG, FL
1816|PORT CANAVERAL, FL
1818|PANAMA CITY, FL
1819|PENSACOLA, FL
1821|PORT MANATEE, FL
1822|FORT MYERS AIRPORT, FL
1880|NAPLES MUNICIPAL USER FEE AIRP, FL
1883|SARASOTA BRADENTON ARPT, FL
1884|DAYTONA BEACH INT'L ARPT, FL
1885|MELBOURNE REGIONAL AIRPORT, FL
1887|LEESBURG REGIONAL AIRP, LEESBURG, FL
1888|ORLANDO EXECUTIVE AIRPORT, FL
1889|ST. AUGUSTINE AIRPORT, FL
19|MOBILE, AL
1901|MOBILE, AL
1902|GULFPORT, MS
1903|PASCAGOULA, MS
1904|BIRMINGHAM, AL
1910|HUNTSVILLE, AL
20|NEW ORLEANS, LA
2001|MORGAN CITY, LA
2002|NEW ORLEANS, LA
2003|LITTLE ROCK, AR
2004|BATON ROUGE, LA
2006|MEMPHIS, TN
2007|NASHVILLE, TN
2008|CHATTANOOGA, TN
2010|GRAMERCY, LA
2011|GREENVILLE, MS
2015|VICKSBURG, MS
2016|KNOXVILLE, TN
2017|LAKE CHARLES, LA
2018|SHREVEPORT/BOSSIER CITY, LA
2027|TRI-CITIES AIRPORT, TN
2095|FEDEX, MEMPHIS, TN
21|PORT ARTHUR, TX
2101|PORT ARTHUR, TX
2102|SABINE, TX
2103|ORANGE, TX
2104|BEAUMONT, TX
23|LAREDO, TX
2301|BROWNSVILLE, TX
2302|DEL RIO, TX
2303|EAGLE PASS, TX
2304|LAREDO, TX
2305|HIDALGO, PHARR, TX
2307|RIO GRANDE CITY, TX
2309|PROGRESO, TX
2310|ROMA, TX
2383|VALLEY INTL AIRPORT, HARLINGEN, TX
24|EL PASO, TX
2401|YSLETA, TX
2402|EL PASO, TX
2403|PRESIDIO, TX
2404|FABENS, TX
2406|COLUMBUS, NM
2407|ALBUQUERQUE, NM
2408|SANTA TERESA, NM
2481|SANTA TERESA AIRPORT, NM
25|SAN DIEGO, CA
2501|SAN DIEGO, CA
2502|ANDRADE, CA
2503|CALEXICO, CA
2504|SAN YSIDRO
2505|TECATE, CA
2506|OTAY MESA
2507|CALEXICO-EAST
26|NOGALES, AZ
2601|DOUGLAS, AZ
2602|LUKEVILLE, AZ
2603|NACO, AZ
2604|NOGALES, AZ
2605|PHOENIX, AZ
2606|SASABE, AZ
2608|SAN LUIS, AZ
2609|TUCSON, AZ
27|LOS ANGELES, CA
2704|LOS ANGELES, CA
2709|LONG BEACH, CA
2712|VENTURA, CA
2713|PORT HUENEME, CA
2715|CAPITAN, CA
2719|MORRO BAY, CA
2720|LOS ANGELES INTL AIRPORT, CA
2721|ONTARIO INTL AIRPORT, CA
2722|LAS VEGAS, NV
2775|TNT EXPRESS, LAX, CA
2776|IBC PACIFIC
2786|MEADOWS FIELD AIRPORT, CA
2791|DHL-HUB, LOS ANGELES, CA
2795|UPS-ONTARIO, CA
28|SAN FRANCISCO, CA
2801|SAN FRANCISCO INTL ARPT, CA
2802|EUREKA, CA
2803|FRESNO, CA
2805|MONTEREY, CA
2809|SAN FRANCISCO, CA
2810|STOCKTON, CA
2811|OAKLAND, CA
2812|RICHMOND,CA
2815|CROCKETT,CA
2820|MARTINEZ,CA
2821|REDWOOD CITY,CA
2827|SELBY,CA
2828|SAN JUAQUIN RIVER,CA
2829|SAN PABLO BAY,CA
2830|CARQUINEZ STRAIT,CA
2833|RENO, NV
2834|SAN JOSE INTL AIRPORT, CA
2835|SACRAMENTO INT'L AIRPORT, CA
2895|FEDEX, OAKLAND, CA
29|COLUMBIA-SNAKE, OR
2901|ASTORIA, OR
2902|NEWPORT, OR
2903|COOS BAY, OR
2904|PORTLAND, OR
2905|LONGVIEW, WA
2907|BOISE, ID
2908|VANCOUVER, WA
2909|KALAMA, WA
2910|PORTLAND INTL AIRPORT, OR
30|SEATTLE, WA
3001|SEATTLE, WA
3002|TACOMA, WA
3003|ABERDEEN-HOQUIAM, WA
3004|BLAINE, WA
3005|BELLINGHAM, WA
3006|EVERETT, WA
3007|PORT ANGELES, WA
3008|PORT TOWNSEND, WA
3009|SUMAS, WA
3010|ANACORTES, WA
3011|NIGHTHAWK, WA
3012|DANVILLE, WA
3013|FERRY, WA
3014|FRIDAY HARBOR, WA
3015|BOUNDARY, WA
3016|LAURIER, WA
3017|POINT ROBERTS, WA
3018|KENMORE AIR HARBOR, WA
3019|OROVILLE, WA
3020|FRONTIER, WA
3022|SPOKANE, WA
3023|LYNDEN, WA
3025|METALINE FALLS
3026|OLYMPIA, WA
3029|SEATTLE-TACOMA INTL ARPT
3071|UPS, SEATTLE, WA
3072|AVION BROKERS, SEATTLE, WA
3073|DHL, SEATTLE, WA
3074|AIRBORNE EXPRESS, SEATTLE, WA
3082|GRANT COUNTY AIRPORT
3095|UPS, SEATTLE, WA
31|ANCHORAGE, AK
3101|JUNEAU, AK
3102|KETCHIKAN, AK
3103|SKAGWAY, AK
3104|ALCAN, AK
3105|WRANGELL, AK
3106|DALTON CACHE, AK
3111|FAIRBANKS, AK
3115|SITKA, AK
3126|ANCHORAGE, AK
3195|FEDEX, ANCHORAGE, AK
3196|UPS, ANCHORAGE, AK
32|HONOLULU, HI
3201|HONOLULU, HI
3202|HILO, HI
3203|KAHULUI, HI
3204|NAWILIWILI-PORT ALLEN,HI
3205|HONOLULU INTL AIRPRT, HI
3206|KONA, HI
33|GREAT FALLS, MT
3301|RAYMOND, MT
3302|EASTPORT, ID
3303|SALT LAKE CITY, UT
3304|GREAT FALLS, MT
3305|BUTTE, MT
3306|TURNER, MT
3307|DENVER, CO
3308|PORTHILL, ID
3309|SCOBY, MT
3310|SWEETGRASS, MT
3316|PIEGAN, MT
3317|OPHEIM, MT
3318|ROOSVILLE, MT
3319|MORGAN, MT
3321|WHITLASH, MT
3322|DEL BONITA, MT
3323|WILDHORSE, MT
3324|KALISPELL AIRPORT
3325|HAVRE, MT
3384|CENTENNIAL AIRPORT, CO
3385|EAGLE COUNTY REGIONAL AIRPORT
3386|BOZEMAN YELLOWSTONE USER FEE AIRPORT, BELGRADE, MT
34|PEMBINA, ND
3401|PEMBINA, ND
3403|PORTAL, ND
3404|NECHE, ND
3405|ST JOHN, ND
3406|NORTHGATE, ND
3407|WALHALLA, ND
3408|HANNAH, ND
3409|SARLES, ND
3410|AMBROSE, ND
3411|FARGO,ND
3413|ANTLER, ND
3414|SHERWOOD, ND
3415|HANSBORO, ND
3416|MAIDA, ND
3417|FORTUNA, ND
3419|WESTHOPE, ND
3420|NOONAN, ND
3421|CARBURY, ND
3422|DUNSEITH, ND
3423|WARROAD, MN
3424|BAUDETTE, MN
3425|PINECREEK, MN
3426|ROSEAU, MN
3427|GRAND FORKS, ND
3430|LANCASTER, MN
3433|WILLISTON AIRPORT, ND
3434|MINOT AIRPORT, ND
35|MINNEAPOLIS, MN
3501|MINNEAPOLIS-ST. PAUL, MN
3502|SIOUX FALLS, S.D.
3510|DULUTH, MN-SUPERIOR, WI
3511|ASHLAND, WI
3512|OMAHA, NE
3513|DES MOINES, IA
3581|ROCHESTER USER FEE AIRP, ROCHESTER, MN
36|DULUTH, MN
3604|INTERNATIONAL FALLS-RANIER, MN
3613|GRAND PORTAGE, MN
37|MILWAUKEE, WI
3701|MILWAUKEE, WI
3702|MARINETTE, WI
3703|GREEN BAY, WI
3706|MANITOWOC, WI
3708|RACINE, WI
38|DETROIT, MI
3801|DETROIT, MI
3802|PORT HURON, MI
3803|SAULT STE. MARIE, MI
3804|SAGINAW/BAY CITY, MI
3805|BATTLE CREEK, MI
3806|GRAND RAPIDS, MI
3807|DETROIT METRO AIRPORT, DETROIT, MI
3808|ESCANABA, MI
3809|MARQUETTE, MI
3814|ALGONAC, MI
3815|MUSKEGON, MI
3816|GRAND HAVEN, MI
3818|ROGERS CITY, MI
3819|DETOUR, MI
3842|PRESQUE ISLE, MI
3843|ALPENA, MI
3881|OAKLAND/PONTIAC AIRPORT
3882|WILLOW RUN AIRPORT, YPSILANTI, MI
3883|CAPITAL REGION INTL AIRPORT, LANSING, MI
39|CHICAGO, IL
3901|CHICAGO, IL
3902|PEORIA, IL
3905|GARY, IN
3908|DAVENPORT, IA-ROCK ISLAND, IL
3909|ROCKFORD AIRPORT, IL
3910|CHICAGO MIDWAY INT'L AIRPORT, IL
3971|TNT EXPRESS CONSIGNMENT, CHICAGO, IL
3983|CHICAGO EXECUTIVE AIRPORT, IL
3987|UFA UI WILLARD AIRPORT, SAVOY, IL
41|CLEVELAND, OH
4101|CLEVELAND, OH
4102|CINCINNATI, OH
4103|COLUMBUS, OH
4104|DAYTON, OH
4105|TOLEDO-SNADUSKY, OH
4106|ERIE, PA
4110|INDIANAPOLIS, IN
4115|LOUISVILLE, KY
4116|OWENSBORO-EVANSVILLE, KY
4121|LORAIN, OH
4122|ASHTABULA/CONNEAUT, OH
4183|FORT WAYNE AIRPORT
4184|BLUE GRASS AIRPORT
4196|UPS COURIER
4197|DHL CINCINNATI, OH
4198|FEDEX, INDIANAPOLIS, IN
45|ST LOUIS, MO
4501|KANSAS CITY, MO
4502|ST JOSEPH, MO
4503|ST LOUIS, MO
4504|WICHITA, KS
4505|SPRINGFIELD, MO
4581|MIDAMERICAN AIRPORT, IL
49|SAN JUAN, PR
4901|AGUADILLA, PR
4904|FAJARDO, PR
4907|MAYAGUEZ, PR
4908|PONCE, PR
4909|SAN JUAN, PR
4913|SAN JUAN INTL AIRPORT, PR
51|VIRGIN ISLANDS OF THE UNITED STATES
5101|CHARLOTTE AMALIE, VI
5102|CRUZ BAY, VI
5104|CHRISTIANSTED, VI
5105|FREDERIKSTED, VI
52|MIAMI, FL
5201|MIAMI, FL
5202|KEY WEST, FL
5203|PORT EVERGLADES, FL
5204|WEST PALM BEACH, FL
5205|FORT PIERCE, FL
5206|MIAMI INTL AIRPORT, FL
5210|FT. LAUDERDALE INTL AIRP, FL
5295|UPS, MIAMI, FL
5296|DHL, MIAMI, FL
5297|FEDEX, MIAMI, FL
5298|IBC COURIER HUB, FL
53|HOUSTON-GALVESTON, TX
5301|HOUSTON, TX
5306|TEXAS CITY, TX
5309|HOUSTON INTERCONTL AIRP, TX
5310|GALVESTON, TX
5311|FREEPORT, TX
5312|CORPUS CHRISTI, TX
5313|PORT LAVACA, TX
5381|SUGAR LAND REG AIRP, SUGAR LAND, TX
54|WASHINGTON, DC
5401|WASHINGTON, DC
5402|ALEXANDRIA, VA
55|DALLAS/FT. WORTH, TX
5501|DALLAS/FT. WORTH, TX
5502|AMARILLO, TX
5503|LUBBOCK, TX
5504|OKLAHOMA CITY, OK
5505|TULSA, OK
5506|AUSTIN, TX
5507|SAN ANTONIO, TX
5582|MIDLAND INTL AIRPORT, MIDLAND, TX
5583|FORTH WORTH ALLIANCE AIRP, TX
5584|ADDISON AIRPORT, ADDISON, TX
59|NORFOLK/MOBILE/CHARLESTON
5901|NORFOLK/MOBILE/CHARLESTON
60|VESSELS UNDER THEIR OWN POWER (IMPORTS AND EXPORTS)
70|LOW-VALUED IMPORTS AND EXPORTS
7000|LOW VALUE
7010|CANADIAN LATE RECEIPTS ESTIMATE
80|MAIL SHIPMENTS (EXPORT ONLY)`;

function scheduleDirectory(through,term="",kind="",district="") {
  if(typeof through!=="string" || !/^\d{4}-\d\d-\d\d$/.test(through) ||
      !Number.isFinite(Date.parse(through)) || new Date(through).toISOString().slice(0,10)!==through)
    throw Error("Check the Atlas date.");
  if(typeof term!=="string" || term.length>100 || !["","District","Port"].includes(kind) ||
      typeof district!=="string" || (district && !/^\d{2}$/.test(district)))
    throw Error("Choose a district and a valid type or code.");
  if(through<scheduleDObserved) return [];
  let header="";
  const query=term.trim().toUpperCase(), rows=[];
  for(const entry of scheduleDText.split("\n")) {
    const [code,name]=entry.split("|"), type=code.length===2?"District":"Port";
    if(type==="District") header=code;
    if((!kind||type===kind) && (!district||header===district) && (code.startsWith(query)||name.includes(query)))
      rows.push({code,name,type,district:header});
  }
  return rows;
}

function customsDistricts(packet, through, countries) {
  const valid = s => typeof s==="string" && /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s;
  const text = s => typeof s==="string" && s.trim() && s.length<=200;
  if (!valid(through) || packet?.source!=="USITC DataWeb" || packet.unit!=="USD" ||
      (Object.hasOwn(packet,"currency") && packet.currency!=="USD") ||
      !["general imports","imports for consumption","domestic exports","total exports"].includes(packet.flow) ||
      !text(packet.basis) || !text(packet.edition) || !Array.isArray(packet.rows) ||
      !packet.rows.length || packet.rows.length>20000)
    throw Error("Check source, flow, valuation basis, product edition, USD and monthly rows.");
  const identity=["source","unit","flow","basis","edition","district","product","partner"];
  const latest=new Map(), seen=new Set();
  for (const row of packet.rows) {
    if (!valid(row?.known)) throw Error("Each observation requires a publication date.");
    if (row.known>through) continue;
    // Retain one consistent definition for every eligible vintage. A source
    // can repeat packet fields per row or limit the packet to a single slice.
    if ((Object.hasOwn(row,"currency") && row.currency!=="USD") ||
        identity.some(key=>Object.hasOwn(packet,key) && Object.hasOwn(row,key) && packet[key]!==row[key]))
      throw Error("Trade row conflicts with the extract source, units, flow, basis, edition or scope.");
    if (typeof row.month!=="string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(row.month) ||
        row.month>=row.known.slice(0,7) || typeof row.district!=="string" ||
        !/^\d{2}$/.test(row.district) || ["00","99"].includes(row.district) ||
        typeof row.product!=="string" || !/^\d{6}$/.test(row.product) || row.product.startsWith("00") ||
        !countries.has(row.partner) || row.partner==="USA" || !text(row.citation) ||
        !(row.value===null || (Number.isSafeInteger(row.value) && row.value>=0)))
      throw Error("Check completed month, two-digit district, HS6, partner, citation and whole USD or null.");
    const key=[row.month,row.district,row.product,row.partner].join("/");
    const release=key+"/"+row.known;
    if (seen.has(release)) throw Error("Duplicate observation at one publication date.");
    seen.add(release);
    // Derive both vintages from eligible rows, independent of input order.
    const {month,district,product,partner,known,value,citation}=row;
    const current=latest.get(key);
    const receipt={known,value,citation};
    if(!current || current.known<known) {
      const prior=current ? {known:current.known,value:current.value,citation:current.citation} : null;
      latest.set(key,{month,district,product,partner,...receipt,prior});
    } else if(!current.prior || current.prior.known<known) current.prior=receipt;
  }
  return [...latest.values()];
}

function customsRevision(row) {
  return row?.prior?.value==null || row.value==null ? null : row.value-row.prior.value;
}

function customsCSV(packet,through,first,last,list) {
  const fields=["Month","USD","Publication","Citation","Prior USD","Prior publication","Prior citation","Revision USD"];
  const amount=r=>!r?"Absent":r.value===null?"Withheld":r.value;
  const detail=(month,r)=>[month,amount(r),r?.known,r?.citation,amount(r?.prior),r?.prior?.known,
    r?.prior?.citation,customsRevision(r)];
  // Remove control characters and protect untrusted text even after leading whitespace.
  const safe=cell=>{
    if(typeof cell!=="string") return cell;
    const text=cell.replace(/[\u0000-\u001f\u007f]/g," ");
    return /^\s*[=+@-]/.test(text)?"'"+text:text;
  };
  return [["Source","Flow","Basis","Edition","Known through","District","HS6","Partner",
    ...fields.map(k=>"Earlier "+k),...fields.map(k=>"Later "+k),"Change USD","Change %"],
    ...list.map(p=>[packet.source,packet.flow,packet.basis,packet.edition,through,p.district,p.product,p.partner,
      ...detail(first,p.earlier),...detail(last,p.later),p.change,p.percent].map(safe))];
}

function customsComparison(rows, first, last, filters) {
  const month=s=>typeof s==="string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
  if (!month(first) || !month(last) || first>=last) throw Error("Choose an earlier and later month.");
  const pairs = new Map();
  for (const row of rows) {
    if (![first,last].includes(row.month) ||
        ["district","partner","product"].some(k=>filters[k] && filters[k]!==row[k])) continue;
    const key=[row.district,row.product,row.partner].join("/");
    if (!pairs.has(key)) pairs.set(key,{district:row.district,product:row.product,partner:row.partner});
    pairs.get(key)[row.month===first?"earlier":"later"]=row;
  }
  const list=[...pairs.values()];
  let before=0, after=0, complete=0;
  for (const pair of list) {
    const a=pair.earlier?.value,b=pair.later?.value;
    if (a==null || b==null) continue;
    pair.change=b-a;
    pair.percent=a===0 ? null : 100*pair.change/a;
    before+=a; after+=b; complete++;
    if (!Number.isSafeInteger(before)||!Number.isSafeInteger(after))
      throw Error("USD total exceeds exact integer range. Narrow the selection.");
  }
  list.sort((a,b)=>a.district.localeCompare(b.district) || a.product.localeCompare(b.product) ||
    a.partner.localeCompare(b.partner));
  return {list,complete,before:complete?before:null,after:complete?after:null};
}

// US services. FT900 adjusts by geography or by service, independently.
// Only the older International Services table reports the joint breakdown.
const serviceViews={
  partner:["Countries and areas","Exhibit 20b","By country and area"],
  category:["National service categories","Exhibits 3 and 4","By service"],
  detail:["Historical services by partner","Table 2.2","Annual only"]
};

// Only checksums and release days live in the UI. The build omits future
// editions, including their links, observations and revised historical values.
const serviceReceipts=[
  ["2019-10-15","c4c0cfb61edd29df79d11236d77e4ca18c9bff3fd9ef22fbd0ed05f18edd2ed1"],
  ["2026-03-12","697ce37bd704fb897962693b7347210f92a041df39d59dac47d6d6440dbad8fc"],
  ["2026-04-02","7a138be03c64ebb326c0582ccd0220dba206db98b4ed0ae0522857c7608070c3"],
  ["2026-05-05","1e00b5fb57161feb08374c894f30f8dd6d34a193ee8012ae0f14e95b998ed995"],
  ["2026-06-09","631f6e190e04c30abe6b6e4dddd873398406a060930f6713ca5e226de859c98e"],
  ["2026-07-07","019aa8fb38b4bdd2d479bd676a38a100b12a96ac902d2d4e45d3147f0f7130ff"],
  ["2026-08-04","6f6525d09e023b2e7e0201830463827e0de1d25e77336a2ec54af378d1a5bd19"],
  ["2026-09-03","567dcf729040f9cb47e06ed08be517b051dffb5b89b8c94224fa8766770f4652"],
  ["2026-10-06","114049554bdd0b9e6784a2db20056479259756b492db42881b5849ae22983ac5"],
  ["2026-11-04","1e5b75c7220d9d3d5ea73fb965f6c7c69455b4dff5ce57398bcb3440ca089726"],
  ["2026-12-08","01d7f6100f2543ea73083b2a90365174eae9f09b8a1825c51b1c176f392f259b"]
];

function serviceDay(day) {
  return typeof day==="string" && /^[1-9]\d{3}-\d\d-\d\d$/.test(day) &&
    Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0,10)===day;
}

async function reviewedServiceReleases(raw,asOf) {
  const invalid=()=>{throw Error("Check the reviewed US service releases and their publication dates.");};
  const expected=serviceReceipts.filter(([day])=>day<asOf);
  if(!serviceDay(asOf) || !Array.isArray(raw) || raw.length!==expected.length) invalid();
  const book=structuredClone(raw);
  const ordered=x=>Array.isArray(x)?x.map(ordered):x && typeof x==="object"?
    Object.fromEntries(Object.keys(x).sort().map(k=>[k,ordered(x[k])])):x;
  // Bind each full matrix to its headers, suppression codes and source.
  for(const [i,edition] of book.entries()) {
    if(edition?.published?.slice(0,10)!==expected[i][0]) invalid();
    const bytes=new TextEncoder().encode(JSON.stringify(ordered(edition)));
    const hash=new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
    if(Array.from(hash,n=>n.toString(16).padStart(2,"0")).join("")!==expected[i][1]) invalid();
  }
  return book;
}

function availableServiceReleases(book,asOf,through) {
  if(!serviceDay(asOf) || typeof through!=="string" || !serviceDay(through.slice(0,10)) ||
     !/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d$/.test(through) || through>asOf+"T00:00")
    throw Error("Choose an Eastern time through the report cutoff at midnight.");
  // During the spring transition there is no 02:xx Eastern wall time.
  if(through.slice(11,13)==="02") {
    const clock=new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",hour:"2-digit",hourCycle:"h23"});
    if(!["-04:00","-05:00"].some(zone=>clock.format(Date.parse(through+zone))==="02"))
      throw Error("Choose an existing Eastern time outside the daylight saving gap.");
  }
  // At midnight, date-only publications from the previous day become eligible.
  // Release days themselves stay strictly before the report's calendar date.
  return book.filter(({published:p})=>p.slice(0,10)<asOf &&
    (p.length===10?p<through.slice(0,10):p.slice(0,16)<=through));
}

function serviceCadence(period) {
  return period.includes("YTD")?"Year to date":period.includes(" Q")?"Quarter":
    period.includes("-")?"Month":"Year";
}

function serviceDifference(current,prior) {
  return Number.isSafeInteger(current) && Number.isSafeInteger(prior)?current-prior:null;
}

function serviceTradeStudy(book,selection) {
  const {asOf,through,kind,published,product,period,series,view}=selection;
  const editions=availableServiceReleases(book,asOf,through);
  const blocks=editions.filter(e=>e.published<=published).map(issue=>({
    issue,table:issue.tables.find(t=>t.kind===kind && t.product===product)
  })).filter(b=>b.table);
  const selected=blocks.at(-1);
  if(!selected || selected.issue.published!==published || !selected.table.periods.includes(period) ||
     !["current","history","revisions"].includes(view) || (view!=="current" && !series) ||
     (series!=="" && !selected.table.rows.some(r=>r.name===series)))
    throw Error("Choose an available service trade edition, period and series.");
  const cadence=serviceCadence(period);
  const periods=table=>table.periods.filter(p=>serviceCadence(p)===cadence);
  function point({issue,table},name,p) {
    const i=table.periods.indexOf(p);
    const row=table.rows.find(r=>r.name===name);
    if(i<0 || !row) return null;
    const exports=row.exports[i], imports=row.imports[i];
    const net=serviceDifference(exports,imports);
    const balance=row.balances?row.balances[i]:net;
    const role=kind==="category"?(name==="Total services"?"National total":"Service category"):
      name==="All countries"?"World total":name==="All other countries"?"Residual":
      ["CAFTA-DR","South/Central America","European Union"].includes(name)?"Area":"Named partner";
    const pages=table.pages;
    const link=page=>issue.source+"#page="+page;
    const exportsSource=link(row.line>57?pages[1]:pages[0]);
    return {name,role,period:p,issue:issue.issue,published:issue.published,line:row.line,
      service:kind==="category"?name:product,partner:kind==="category"?"All countries":name,
      exportsSource,importsSource:kind==="category"?link(pages[1]):exportsSource,
      exports,imports,balance,net,rounding:row.balances?serviceDifference(balance,net):null,
      flagged:table.revised.includes(p)};
  }
  function record(block,name,p) {
    const now=point(block,name,p), sequence=periods(block.table);
    const k=sequence.indexOf(p);
    const last=k>0?point(block,name,sequence[k-1]):null;
    // Find the previous publication for this exact observation. Never join
    // different adjustments, products, country definitions or YTD windows.
    const prior=blocks.slice(0,blocks.indexOf(block)).reverse().find(b=>b.table.periods.includes(p));
    const earlier=prior?point(prior,name,p):null;
    return {...now,last,earlier,change:serviceDifference(now.balance,last?.balance),
      revision:serviceDifference(now.balance,earlier?.balance)};
  }
  let rows;
  if(view==="history") rows=periods(selected.table).filter(p=>p<=period).map(p=>record(selected,series,p));
  else if(view==="revisions") rows=blocks.filter(b=>b.table.periods.includes(period))
    .map(b=>record(b,series,period));
  else rows=selected.table.rows.filter(r=>!series || r.name===series).map(r=>record(selected,r.name,period));
  return {asOf,through,kind,published,period,view,cadence,rows,
    publisher:kind==="detail"?"U.S. Bureau of Economic Analysis":"US Census Bureau and U.S. Bureau of Economic Analysis",
    adjustment:cadence==="Year"?"Annual":serviceViews[kind][2]+" · seasonally adjusted",
    balanceBasis:kind==="partner"?"Published":"Calculated from rounded exports less imports"};
}

function serviceTradeCSV(study) {
  const s=study;
  const amounts=["exports","imports","balance"];
  const cells=r=>amounts.flatMap(key=>{
    const value=r?.[key];
    return [Number.isSafeInteger(value)?value:null,typeof value==="string"?value:null];
  });
  const heads=prefix=>amounts.flatMap(a=>[prefix+a,prefix+a+"_mark"]);
  return [["report_before","public_through_et","view","selected_release","selected_period",
    "publisher","exhibit","issue","published","exports_source","imports_source","line","reporter","scope",
    "partner","service","period","frequency","adjustment","unit","revised_flag","balance_basis",
    ...heads(""),"exports_less_imports","printed_less_calculated","previous_period",...heads("previous_"),
    "balance_change","earlier_issue","earlier_publication","earlier_exports_source","earlier_imports_source",
    ...heads("earlier_"),"balance_revision"],
    ...s.rows.map(r=>[s.asOf,s.through,s.view,s.published,s.period,s.publisher,serviceViews[s.kind][1],
      r.issue,r.published,r.exportsSource,r.importsSource,r.line,"USA",r.role,r.partner,r.service,
      r.period,s.cadence,s.adjustment,"USD millions",r.flagged?"(R)":"",s.balanceBasis,...cells(r),
      r.net,r.rounding,r.last?.period,...cells(r.last),r.change,r.earlier?.issue,r.earlier?.published,
      r.earlier?.exportsSource,r.earlier?.importsSource,...cells(r.earlier),r.revision])];
}

// Read-only country flows. Each model keeps the denominator printed for its
// own direction, product, period, currency basis and release. The private
// partner ledger and reviewed company relationships are never inputs.
const publicTradeScopes=[
  ["goods","All goods · Census"],
  ["motor","Motor vehicles and parts · Census"],
  ["service","Historical services · BEA"]
];

async function publicTradeDigest(record) {
  const ordered=x=>Array.isArray(x)?x.map(ordered):x && typeof x==="object"?
    Object.fromEntries(Object.keys(x).sort().map(k=>[k,ordered(x[k])])):x;
  const text=JSON.stringify(ordered(record));
  const hash=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text)));
  return Array.from(hash,n=>n.toString(16).padStart(2,"0")).join("");
}

async function reviewedTradeNetwork(raw,asOf) {
  if(!serviceDay(asOf)) throw Error("Check the report cutoff.");
  const book={asOf,withheld:[]};
  for(const [kind,title] of publicTradeScopes) {
    if(raw[kind]===undefined) continue;
    try {
      if(kind==="goods") {
        const data=structuredClone(raw.goods);
        if(asOf<data?.release || !censusGoodsRows(data,asOf,"2026","oct"))
          throw Error("Check the Census edition.");
        // The two annual grids include individually rounded values and timing
        // adjustments. A sum of the named rows cannot validate these cells.
        if(await publicTradeDigest(data)!==
            "d8b8d884c0ac8b7b5ab458741b3b0c4c4699aa99116d9d9fda627fb03442bc8b")
          throw Error("Check the Census tables and source.");
        book.goods=data;
      } else if(kind==="service") book.service=await reviewedServiceReleases(raw.service,asOf);
      else if(asOf>="2026-03-12" || raw.motor?.editions)
        book.motor=await reviewedMotorTrade(raw.motor,asOf);
    } catch {
      book.withheld.push(title);
    }
  }
  return book;
}

function tradeNetworkEditions(book,through) {
  const choices=[];
  if(book.goods) choices.push({kind:"goods",published:book.goods.release+"T08:30-05:00",
    label:book.goods.edition,products:["All goods"],periods:["2026-10","2026 YTD 10","2025-10","2025 YTD 10"]});
  for(const r of book.motor?.editions.slice().reverse()||[]) {
    const m=Number(r.month.slice(5));
    const periods=[r.month,new Date(Date.UTC(2026,m-1,0)).toISOString().slice(0,7)];
    if(m>1) periods.push("2026 YTD "+r.month.slice(5));
    choices.push({kind:"motor",published:r.published,label:r.month+" report",month:r.month,
      products:motorClasses,periods});
  }
  for(const r of book.service||[]) {
    // Only the direct joint table has country, service and matching World
    // totals. Never join the national monthly and quarterly geographic tables.
    const tables=r.tables.filter(t=>t.kind==="detail");
    if(tables.length) choices.push({kind:"service",published:r.published,label:"Annual tables",
      products:tables.map(t=>t.product),periods:tables[0].periods.slice().reverse()});
  }
  return availableServiceReleases(choices,book.asOf,through);
}

function tradeNetworkStudy(book,{through,kind,published,period,product,flow,query=""}) {
  const edition=tradeNetworkEditions(book,through).find(e=>e.kind===kind && e.published===published);
  if(!edition || !edition.periods.includes(period) || !edition.products.includes(product) ||
     !["imports","exports"].includes(flow) || typeof query!=="string" || query.length>120)
    throw Error("Choose a published trade table, period, product and direction.");
  const asOf=book.asOf, year=period.slice(0,4), month=period.length===4?"12":period.slice(-2);
  const start=year+"-"+(period.length===7?month:"01")+"-01";
  const end=new Date(Date.UTC(Number(year),Number(month),0)).toISOString().slice(0,10);
  const basis=direction=>kind==="service"?(direction==="imports"?"Services imports":"Services exports"):
    direction==="imports"?"Imports · customs value":"Exports · F.A.S. including re-exports";
  const precision=kind==="goods"?1:0;
  const publisher=kind==="service"?"U.S. Bureau of Economic Analysis":"U.S. Census Bureau and BEA";
  const scope=kind==="service"?"Direct annual table":"Unadjusted Census basis";
  const scale=precision?10:1;
  function directionData(direction) {
    let issue,world,worldSource,items;
    if(kind==="goods") {
      const t=censusGoodsRows(book.goods,through.slice(0,10),year,period.includes("YTD")?"ytd":"oct");
      issue=book.goods.edition+" · Exhibit "+t.exhibit;
      world=t.world[direction];
      worldSource=t.source+"#page="+t.world.page;
      items=t.rows.map(r=>[r.name,"",r[direction],t.source+"#page="+r.page]);
    } else if(kind==="motor") {
      const t=motorFlows(book.motor,through.slice(0,10),edition.month,direction,
        edition.products.indexOf(product),edition.periods.indexOf(period));
      issue=t.issue.issue;
      world=t.total;
      worldSource=t.issue.source;
      items=t.rows.map(r=>[r.name,r.partner,r.value,t.issue.source]);
    } else {
      const t=serviceTradeStudy(book.service,{asOf,through,kind:"detail",published,product,period,
        series:"",view:"current"});
      const total=t.rows.find(r=>r.role==="World total"),source=direction+"Source";
      issue=total.issue+" · Table 2.2";
      world=total[direction];
      worldSource=total[source];
      items=t.rows.filter(r=>r.role==="Named partner").map(r=>[r.name,"",r[direction],r[source],r.line]);
    }
    if(!Number.isFinite(world) || world<=0) throw Error("No verified World denominator.");
    const rows=items.map(([name,code,reported,source,line])=>{
      const value=Number.isFinite(reported)?reported:null;
      const mark=value===null?(reported??"(-)"):"";
      const confidence=mark==="(D)"?"Suppressed":mark==="(*)"?"Small amount":
        mark==="(-)"?(precision?"Zero or below $50,000":"Zero or below $500,000"):
        value===0?"Reported zero":"Published · rounded";
      const weight=value===null?null:100*Math.round(value*scale)/Math.round(world*scale);
      const [from,to]=direction==="imports"?[name,"United States"]:["United States",name];
      return {name,code,line,from,to,value,mark,weight,source,confidence};
    });
    return {rows,world,worldSource,issue,basis:basis(direction),flow:direction};
  }
  const main=directionData(flow), other=directionData(flow==="imports"?"exports":"imports");
  const opposite=new Map(other.rows.map(r=>[r.code||r.name,r]));
  const match=query.trim().toLowerCase();
  const rows=main.rows.filter(r=>r.name.toLowerCase().includes(match) ||
    r.code.toLowerCase().includes(match)).map(r=>({...r,reverse:opposite.get(r.code||r.name)??null}));
  rows.sort((a,b)=>(b.value??-1)-(a.value??-1) || a.name.localeCompare(b.name));
  return {asOf,through,kind,published,period,product,flow,start,end,publisher,scope,precision,
    issue:main.issue,basis:main.basis,world:main.world,worldSource:main.worldSource,
    oppositeBasis:other.basis,oppositeWorld:other.world,oppositeSource:other.worldSource,
    totalRows:main.rows.length,rows};
}

function tradeNetworkCSV(s) {
  return [["Report before","Known through ET","US publisher","Issue","Published","Scope","Product","Period",
    "Start","End","Unit","US flow","Partner","Partner code if supplied","From","To","Basis",
    "Value","Source mark","World","Weight percent","Confidence","Value source","Source line","World source",
    "Opposite US flow","Opposite US basis","Opposite value","Opposite mark","Opposite world","Opposite weight percent",
    "Opposite confidence","Opposite value source","Opposite world source"],
    ...s.rows.map(r=>[s.asOf,s.through,s.publisher,s.issue,s.published,s.scope,s.product,s.period,
      s.start,s.end,"USD millions",s.flow,r.name,r.code,r.from,r.to,s.basis,r.value,r.mark,s.world,r.weight,
      r.confidence,r.source,r.line,s.worldSource,s.flow==="imports"?"exports":"imports",
      s.oppositeBasis,r.reverse?.value,r.reverse?.mark,
      s.oppositeWorld,r.reverse?.weight,r.reverse?.confidence??"Outside named list",
      r.reverse?.source,s.oppositeSource])];
}

// US crude imports only. A country can supply different shares of quantity,
// customs value and CIF value. Never borrow a denominator across columns.
const crudeMeasures=[
  ["barrels","Quantity","thousand barrels"],
  ["customs","Customs value","USD thousands"],
  ["cif","CIF value","USD thousands"]
];
const crudeReceipts=[
  ["2026-03-12","7216f9a016496406e652824c3085cf361c847dd3aa55f3daa5af94df480e5ea7"],
  ["2026-04-02","afab8d4288b7b9ef6743eee478a1fe50ecf3034212176c4bfa636189cdfa4901"],
  ["2026-05-05","deabf8dfe0f72c9ac5fc7b6d6a43a562506e3231b7a52f70a199a0ddd4cb395e"],
  ["2026-06-09","1228e42e2e7e1610cac99b43fab260a539e41a51f102d312fed3e8db20128a23"],
  ["2026-07-07","0416ed067bee6626dd095c0874a0c693d320f8ecdfdae150fa6c01667f577b2b"],
  ["2026-08-04","b7374e023f22051de2bd409dfea6cc0209f86915cf4d499f1a0e0116e3471d30"],
  ["2026-09-03","894fc1052ba9b20f8727aaf4313da7595a2fdcdd6abd70168da813637bf587c2"],
  ["2026-10-06","a77cfab9dd9917b0643d3e3fb406a85c0b19abfbe7ab722d86735423e6f57793"],
  ["2026-11-04","ea931a235df1fdd146e66e124eeca52fc0ab8b23b7724388bd45509106bbbe14"],
  ["2026-12-08","d82fd57ed164ac95645f92e9f6b0ffab938a240b88ff79e860a82f507a4712fb"]
];

async function reviewedCrudeTrade(raw,asOf) {
  const expected=crudeReceipts.filter(([day])=>day<asOf);
  const invalid=()=>{throw Error("Could not verify the published crude import tables and source pages.");};
  if(!serviceDay(asOf) || !Array.isArray(raw) || raw.length!==expected.length) invalid();
  const book=structuredClone(raw);
  for(const [i,issue] of book.entries()) {
    if(issue?.published?.slice(0,10)!==expected[i][0] ||
       await publicTradeDigest(issue)!==expected[i][1]) invalid();
  }
  return book;
}

function crudeImportStudy(book,selection) {
  const {asOf,through,published,period,measure,role="",query=""}=selection;
  const edition=availableServiceReleases(book,asOf,through).find(r=>r.published===published);
  const i=edition?.periods.indexOf(period);
  if(!edition || i<0 || !crudeMeasures.some(([key])=>measure===key) ||
     !["","Country","Area","Residual","US total"].includes(role) || typeof query!=="string" || query.length>120)
    throw Error("Choose a published crude trade issue, period, measure and geography.");
  const [world,...details]=edition.rows;
  const columns=crudeMeasures.map(([key,label,unit])=>{
    const total=world[key][i];
    if(!Number.isSafeInteger(total) || total<=0) throw Error("No verified US import denominator.");
    const countries=details.filter(r=>r.role==="Country");
    const stated=countries.map(r=>r[key][i]).filter(Number.isSafeInteger);
    const sum=stated.reduce((a,b)=>a+b,0);
    return {key,label,unit,total,sum,share:stated.length?100*sum/total:null,
      named:countries.length,quantified:stated.length};
  });
  const active=columns.find(column=>column.key===measure);
  const match=query.trim().toLowerCase();
  const rows=edition.rows.filter(r=>(!role || r.role===role) &&
    (r.name.toLowerCase().includes(match) || r.area.toLowerCase().includes(match))).map(r=>{
      const cells=columns.map(c=>{
        const printed=r[c.key][i],value=Number.isSafeInteger(printed)?printed:null;
        return {key:c.key,value,mark:value===null?printed:"",weight:value===null?null:100*value/c.total};
      });
      const {value,weight}=cells.find(cell=>cell.key===measure);
      const country=r.role==="Country";
      return {name:r.name,area:r.area,role:r.role,cells,value,weight,
        from:country?r.name:"",to:country?"United States":"",
        confidence:value===null?"Zero or below half the displayed unit":"Published · rounded"};
    });
  const year=period.slice(0,4),month=period.slice(-2);
  return {asOf,through,published,period,measure,role,columns,active,rows,issue:edition.issue,source:edition.source,
    start:year+"-"+(period.includes("YTD")?"01":month)+"-01",
    end:new Date(Date.UTC(Number(year),Number(month),0)).toISOString().slice(0,10)};
}

function crudeImportCSV(study) {
  const s=study;
  return [["Report before","Known through ET","Published","US publisher","Issue","Exhibit","US flow","Product",
    "Period","Start","End","Basis","Area","Row","Role","From","To","Chart measure","Chart confidence",
    "Denominator","Coverage basis","Source",
    ...s.columns.flatMap(({label})=>["Unit","Value","Mark","US total","Weight percent","Named countries",
      "Quantified countries","Named sum","Named coverage percent"].map(key=>label+" · "+key))],
    ...s.rows.map(r=>[s.asOf,s.through,s.published,"US Census Bureau and BEA",s.issue,"17a","Imports","Crude oil",
      s.period,s.start,s.end,"Unadjusted Census basis",r.area,r.name,r.role,r.from,r.to,s.active.label,r.confidence,
      "Total US crude imports by measure","All quantified named countries before filters",s.source,
      ...s.columns.flatMap((c,i)=>[c.unit,r.cells[i].value,r.cells[i].mark,c.total,r.cells[i].weight,
        c.named,c.quantified,c.sum,c.share])])];
}

// Taiwan MOF March country-product tables and later all-goods summaries.
// Date-only issues use the next day. Both timed releases were at 16:00
// in Taipei, 03:00 Eastern Standard Time on those specific dates.
const taiwanReceipts=[
  ["2026-04-16","2026-04-16","a9b61c8f4b4dfed1fc41fcb4692be9bc3beded23be8cfd0abaafcecb816e2b36"],
  ["2026-11-09T16:00+08:00","2026-11-09T03:00-05:00","9c48dc778e274dfd281ff757c5f92196e6716433656d0bad982bdd1169a69da5"],
  ["2026-12-09T16:00+08:00","2026-12-09T03:00-05:00","c1f50061e6ac46f437c4b030f91c625563be87dee8e8cbce6293d8c8a868e991"]
];
async function reviewedTaiwanTrade(raw,asOf,goods) {
  const expected=taiwanReceipts.filter(([day])=>day.slice(0,10)<asOf);
  const invalid=()=>{throw Error("Check the Taiwan trade editions, country labels and official sources.");};
  if(!serviceDay(asOf) || !Array.isArray(raw) || raw.length!==expected.length) invalid();
  const editions=structuredClone(raw);
  for(const [i,issue] of editions.entries()) {
    if(issue?.published!==expected[i][0] || await publicTradeDigest(issue)!==expected[i][2]) invalid();
  }
  const mirror=await reviewedTradeNetwork({goods},asOf);
  return {editions,asOf,goods:mirror.goods};
}

function taiwanTradeIssues(book,through) {
  const issues=book.editions.map((r,i)=>({published:taiwanReceipts[i][1],issue:r}));
  return availableServiceReleases(issues,book.asOf,through).map(x=>x.issue);
}

function taiwanConcentration(named,total) {
  if(!Number.isSafeInteger(total) || total<=0) throw Error("Missing Taiwan product denominator.");
  const values=named.map(r=>r.value).filter(Number.isSafeInteger);
  const sum=values.reduce((a,b)=>a+b,0);
  if(!values.length || sum>total) throw Error("Cannot reconcile named partner coverage.");
  const squares=list=>list.reduce((a,b)=>a+b*b,0);
  // Every rounded value and the total can differ from the observation by
  // half a displayed unit. All omitted shares together are at most the
  // complement of the minimum named shares. Squaring that combined mass
  // gives an upper bound irrespective of its distribution among partners.
  const low=values.map(v=>Math.max(0,2*v-1)/(2*total+1));
  const high=values.map(v=>Math.min(1,(2*v+1)/(2*total-1)));
  const remaining=Math.max(0,1-low.reduce((a,b)=>a+b,0));
  return {count:named.length,stated:values.length,sum,coverage:100*sum/total,unassigned:total-sum,
    namedHHI:squares(values.map(v=>100*v/total)),
    lower:Math.floor(10000*squares(low)),upper:Math.min(10000,Math.ceil(10000*(squares(high)+remaining**2)))};
}

function taiwanMirror(book,through,edition,period,flow,row) {
  if(!book.goods || edition.month!=="2026-10" || row.name!=="U.S.A." || row.value===null ||
     !availableServiceReleases([{published:"2026-12-08T08:30-05:00"}],book.asOf,through).length) return null;
  const us=censusGoodsRows(book.goods,through.slice(0,10),"2026",period.includes("YTD")?"ytd":"oct");
  const taiwan=us?.rows.find(r=>r.name==="Taiwan"), outbound=flow==="exports";
  const value=outbound?taiwan?.imports:taiwan?.exports;
  if(!Number.isFinite(value)) return null;
  return {value,basis:outbound?"US customs imports":"US F.A.S. exports including re-exports",
    gap:(outbound?1:-1)*(row.value*10-Math.round(value*10))/10,
    issue:book.goods.edition+" · Exhibit "+us.exhibit,published:"2026-12-08T08:30-05:00",
    source:us.source+"#page="+taiwan.page};
}

function taiwanTradeStudy(book,{through,published,period,flow,product,query=""}) {
  const edition=taiwanTradeIssues(book,through).find(r=>r.published===published);
  if(!edition || !["exports","imports"].includes(flow) || typeof query!=="string" || query.length>120 ||
     !edition.periods.includes(period)) throw Error("Choose an eligible Taiwan report, direction and period.");
  const grid=edition[flow], col=grid.products.find(p=>p.name===product);
  if(!col) throw Error("Choose an available product from this Taiwan release.");
  const i=edition.periods.indexOf(period), values=col.values[i], total=values[0], outbound=flow==="exports";
  // The final import page changes both India/UK and Belgium/Papua New Guinea.
  const names=col.partners??grid.partners, chinese=col.chinese??grid.chinese;
  const detail=grid.table===8 || grid.table===9;
  const rows=names.map((name,j)=>{
    const role=j===0?"Total":name==="Other Countries"?"Residual":
      ["ASEAN","Mainland China & Hong Kong","Europe","Middle East"].includes(name)?"Group":"Country or territory";
    const value=Number.isSafeInteger(values[j])?values[j]:null;
    const printed=col.shareTenths?.[i][j];
    const [from,to]=role!=="Country or territory"?["",""]:outbound?["Taiwan",name]:[name,"Taiwan"];
    const row={name,role,from,to,original:chinese?.[j],value,mark:value===null?values[j]:"",
      weight:value===null?null:100*value/total,reported:printed==null?null:printed/10,
      confidence:value===null?"Zero or unavailable":"Published · rounded"};
    return {...row,mirror:taiwanMirror(book,through,edition,period,flow,row)};
  });
  const match=query.trim().toLowerCase();
  const stats=taiwanConcentration(rows.filter(r=>r.role==="Country or territory"),total);
  const residual=rows.find(r=>r.role==="Residual");
  const month=Number(edition.month.slice(5));
  return {asOf:book.asOf,through,published,period,product,flow,detail,stats,residual,total,unit:edition.unit,
    source:edition.source,title:edition.title,table:grid.table,pair:col.pair,
    attribution:edition.attribution,license:edition.license,notice:edition.notice,terms:edition.licenseUrl,
    page:grid.pdf+"#page="+col.page,control:grid.control+"#page="+col.totalPage,
    totalTable:detail?grid.table-2:1,
    start:(period.includes("YTD")?"2026-01":edition.month)+"-01",
    end:new Date(Date.UTC(2026,month,0)).toISOString().slice(0,10),
    basis:outbound?"FOB · destination · includes re-exports":"CIF · origin · includes re-imports",
    count:rows.length,rows:rows.filter(r=>r.name.toLowerCase().includes(match) || r.original?.includes(match))};
}

function taiwanTradeCSV(study) {
  const s=study,c=s.stats;
  return [["Report before","Known through ET","Published","Publisher","Edition","License","Notice","License URL",
    "Period","Start","End","Reporter","Flow","Product","Basis","Unit","Geography","Chinese label","Role","From","To",
    "Value","Mark","Confidence","Taiwan total","Weight percent","Published share percent",
    "Named economies","Quantified","Named sum","Coverage percent","Printed other","Other mark","Total less named sum",
    "Named HHI contribution","Country HHI lower bound","Country HHI upper bound","HHI method",
    "Table","Column pair","Value source","Total table","Total source","Publication source",
    "US mirror issue","US mirror published","US basis","US mirror USD millions","Exporter less importer USD millions",
    "US mirror source"],
    ...s.rows.map(r=>[s.asOf,s.through,s.published,s.attribution,s.title,s.license,s.notice,s.terms,
      s.period,s.start,s.end,"Taiwan",s.flow,s.product,s.basis,s.unit,r.name,r.original,r.role,r.from,r.to,
      r.value,r.mark,r.confidence,s.total,r.weight,r.reported,c.count,c.stated,c.sum,c.coverage,
      s.residual?.value,s.residual?.mark,c.unassigned,c.namedHHI,c.lower,c.upper,
      "All quantified named economies before filtering · rounding and undistributed remainder bounds",
      !s.detail && r.role==="Total"?1:s.table,s.pair,!s.detail && r.role==="Total"?s.control:s.page,
      s.totalTable,s.control,s.source,r.mirror?.issue,r.mirror?.published,r.mirror?.basis,
      r.mirror?.value,r.mirror?.gap,r.mirror?.source])];
}

// Country evidence only. Select one product edition, period and reporting basis per file.
// FT900 Exhibit 18 has a different country set in each direction.
// A dash represents zero OR less than half the published unit. Keep it
// separate from missing partners, the World denominator and the Other row.
const motorClasses=["All vehicles and parts","Passenger cars",
  "Trucks, Buses, Special Purpose Vehicles","Parts"];
const motorPeriods=["Month","Previous month","Year to date"];
const motorIssues=[
  ["03-12",38,43,14],["04-02",37,58,18],["05-05",37,72,23],["06-09",37,87,26],
  ["07-07",36,111,32],["08-04",36,125,37],["09-03",37,142,40],["10-06",36,160,44],
  ["11-04",36,178,47],["12-08",38,196,53]
];

// Bind each received grid and its ISO3 map to the reviewed release. This
// guards against corrupted data with internally consistent subtotals. It does
// not authenticate a replacement of the application and data together.
const motorReceipts=[
  "260f96b875ca669a455e9b463b404703957bf9e3949868d0b54392810f8a1793",
  "79079e4586672eff4324e7372b33281a5b2c3497e4c4d779ab9b394741368ab6",
  "e41897cddb8b2c0624408637388edf9b09d2006eb837333c400208ea48540ae2",
  "e6d141c71786919f54a849cfbbe3e4b9f10ba54584300b5ab3089374d94c3bef",
  "cd4fd796fb5d1a75c356aedcbd307146979554dc7f802cd6cd9a80fc9d435b44",
  "86aceed39c062a238deb3b5d74bba9f8d6e7173e2b7d90180c70f83219683656",
  "fab5fd07984728c8c3b4f7f5f8a677e060cf889a7ee80d1e67716319e11bcd0f",
  "e9e7f42cb707876d7a87069d32fbf1ffebc96b23a740fdbff71b499452eaceca",
  "faf6edca7d26ead5c9f76583ff4d6af507074ab55a02aee61c28340b84971ca3",
  "9bd1ef50709a829f1f46c3a8d2152dab3cec7974ab3be8ff5118777ed266b9c6"
];

async function reviewedMotorTrade(raw,asOf) {
  const invalid=()=>{throw Error("Trade values withheld. Check the reviewed Exhibit 18 release and partner labels.");};
  const book=structuredClone(raw);
  const editions=motorPublications(book,asOf);
  if (editions.length!==book.editions.length ||
      editions.length!==motorIssues.filter(([d])=>"2026-"+d<=asOf).length) invalid();
  const encode=new TextEncoder();
  const ordered=x=>Array.isArray(x)?x.map(ordered):x && typeof x==="object"?
    Object.fromEntries(Object.keys(x).sort().map(k=>[k,ordered(x[k])])):x;
  await Promise.all(book.editions.map(async (issue,i)=>{
    const bytes=encode.encode(JSON.stringify(ordered([book.partners,issue])));
    const hash=new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
    if(Array.from(hash,n=>n.toString(16).padStart(2,"0")).join("")!==motorReceipts[i]) invalid();
  }));
  return book;
}

function motorPublications(book,through) {
  const invalid=()=>{throw Error("Check Census Exhibit 18 receipts, date and country coverage.");};
  if (typeof through!=="string" || !/^\d{4}-\d\d-\d\d$/.test(through) ||
      !Number.isFinite(Date.parse(through)) || new Date(through).toISOString().slice(0,10)!==through) invalid();
  if (!book || !Array.isArray(book.editions) || !book.editions.length ||
      book.editions.length>motorIssues.length || !book.partners) invalid();
  const result=[];
  for (const [i,r] of book.editions.entries()) {
    const [day,page,cb,bea]=motorIssues[i];
    const month="2026-"+String(i+1).padStart(2,"0");
    const published="2026-"+day+"T08:30-"+(i<8?"04":"05")+":00";
    if (r?.month!==month || r.published!==published || r.page!==page || r.cb!==cb || r.bea!==bea) invalid();
    if (published.slice(0,10)>through) continue;
    const stride=i===0?2:3;
    for (const [flow,ids] of [
      ["imports","World AUT BRA CAN CHN DEU ITA JPN KOR MEX ZAF SWE TWN THA GBR Other"],
      ["exports","World AUS BEL BRA CAN CHL CHN COL FRA DEU HKG JPN KOR KWT MEX NGA RUS SAU SGP ZAF ARE GBR VEN Other"]
    ]) {
      const rows=r[flow], keys=ids.split(" ");
      if (!rows || Object.keys(rows).length!==keys.length) invalid();
      for (const code of keys) {
        const v=rows[code];
        if (code!=="World" && code!=="Other" && (typeof book.partners[code]!=="string" ||
            !/^[A-Za-z][A-Za-z, ]{1,35}$/.test(book.partners[code]))) invalid();
        if (!Array.isArray(v) || v.length!==stride*4) invalid();
        for (const n of v) if (n!==null && (!Number.isSafeInteger(n) || n<=0 || n>=1e7)) invalid();
        // Rounding check only. Never reconstruct an omitted or rounded cell.
        for (let k=0;k<stride;k++)
          if (Math.abs((v[k]??0)-(v[k+stride]??0)-(v[k+2*stride]??0)-(v[k+3*stride]??0))>2) invalid();
      }
      for(let j=0;j<stride*4;j++) {
        const total=rows.World[j], sum=keys.slice(1).reduce((a,k)=>a+(rows[k][j]??0),0);
        if (!(total>0) || 2*Math.abs(sum-total)>keys.length) invalid();
      }
    }
    const source="https://www.bea.gov/sites/default/files/"+published.slice(0,7)+
      "/trad"+month.slice(-2)+"26.pdf#page="+page;
    result.push({...r,source,stride,issue:"CB 26-"+cb+" / BEA 26-"+bea+" · Exhibit 18"});
  }
  return result;
}

function motorFlows(book,through,month,flow,group,period) {
  const available=motorPublications(book,through);
  const issue=available.find(e=>e.month===month);
  if (!issue) return null;
  if (!["imports","exports"].includes(flow) || !Number.isInteger(group) || group<0 || group>=4 ||
      !Number.isInteger(period) || period<0 || period>=issue.stride)
    throw Error("Choose an available product, flow and reporting period.");
  const basis=flow==="exports"?"F.A.S. incl. re-exports":"Customs value";
  const index=group*issue.stride+period, product=motorClasses[group];
  const end=new Date(Date.UTC(2026,Number(month.slice(-2))-(period===1?1:0),0)).toISOString().slice(0,10);
  const start=period===2?"2026-01-01":end.slice(0,7)+"-01";
  const known=issue.published.slice(0,10);
  const records=issue[flow],total=records.World[index];
  const keys=Object.keys(records).filter(code=>code!=="World" && code!=="Other");
  const evidence=issue.issue, confidence="Reported · rounded";
  const summary=countryEdges({reporter:"USA",product,edition:issue.issue,unit:"USD",start,end,
    flow:flow==="exports"?"export":"import",total:{known,evidence,value:total*1e6},
    edges:keys.filter(k=>records[k][index]!==null).map(partner=>({partner,known,evidence,confidence,
      value:records[partner][index]*1e6,basis}))},through,new Set(["USA",...keys]));
  const weights=new Map(summary.edges.map(r=>[r.partner,r.weight]));
  const rows=keys.map(partner=>{
    const [from,to]=flow==="exports"?["USA",partner]:[partner,"USA"];
    return {partner,name:book.partners[partner],from,to,value:records[partner][index],
      weight:weights.get(partner)??null};
  });
  rows.sort((a,b)=>(b.value??-1)-(a.value??-1) || a.partner.localeCompare(b.partner));
  return {issue,flow,product,start,end,period:motorPeriods[period],through,basis,confidence,
    total,other:records.Other[index],rows,quantified:summary.edges.length,
    coverage:summary.coverage.partnerSharePct,known};
}

function motorFlowCSV(result,rows) {
  const a=result;
  return [["Reporter","Direction","Partner","Partner name","Origin","Destination","Product","Period",
    "Start","End","Census basis","Unit","Partner value","Printed mark","World","Other aggregate",
    "Other mark","Partner weight (%)","Coverage","Publisher","Release","Published","Source",
    "Public through","Review day","Seasonal adjustment"],
    ...rows.map(r=>["USA",a.flow,r.partner,r.name,r.from,r.to,a.product,a.period,a.start,a.end,
      a.basis,"USD millions",r.value,r.value==null?"(-)":"",a.total,a.other,a.other==null?"(-)":"",
      r.weight,a.confidence,"US Census Bureau and BEA",a.issue.issue,a.issue.published,
      a.issue.source,a.through,"2026-12-26","Unadjusted"])];
}

function countryEdges(batch,cutoff,countries) {
  function check(ok) {if (!ok) throw Error("Check codes, dates, duplicate partners, units and reported totals.");}
  const day=s=>typeof s==="string" && /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s;
  const text=s=>typeof s==="string" && s.trim() && s.length<=180;
  const usd=n=>Number.isSafeInteger(n) && n>=0;
  check(day(cutoff) && batch && typeof batch.reporter==="string" && countries.has(batch.reporter) && text(batch.product) && text(batch.edition)
    && batch.unit==="USD" && day(batch.end) && day(batch.start) && batch.start<=batch.end
    && ["import","export"].includes(batch.flow) && Array.isArray(batch.edges) && batch.edges.length<=250);
  const edges=[], seen=new Set();
  let sum=0, datedOut=0, mirrorCompared=0, mirrorDatedOut=0, mirrorDifference=0;
  for(const r of batch.edges) {
    check(r && day(r.known) && r.known>=batch.end);
    if (r.known>cutoff) { datedOut++; continue; }
    check(countries.has(r.partner) && r.partner!==batch.reporter && !seen.has(r.partner) &&
      usd(r.value) && text(r.evidence) && text(r.confidence) && text(r.basis));
    seen.add(r.partner);
    sum+=r.value;
    check(usd(sum));
    let mirror=null;
    if (r.mirror!=null) {
      const m=r.mirror;
      check(day(m.known) && m.known>=batch.end);
      if(m.known<=cutoff) {
        check(text(m.basis) && text(m.evidence) && usd(m.value));
        mirror=m;
        mirrorCompared++;
        mirrorDifference += (batch.flow==="export"?1:-1)*(r.value-m.value);
        check(Number.isSafeInteger(mirrorDifference));
      } else mirrorDatedOut++;
    }
    const [from,to]=batch.flow==="export"?[batch.reporter,r.partner]:[r.partner,batch.reporter];
    edges.push({from,to,partner:r.partner,known:r.known,value:r.value,basis:r.basis,
      evidence:r.evidence,confidence:r.confidence,mirror,
      difference:mirror ? (batch.flow==="export"?1:-1)*(r.value-mirror.value) : null});
  }
  let total=null;
  if (batch.total!=null) {
    check(day(batch.total.known) && batch.total.known>=batch.end);
    if(batch.total.known<=cutoff) {
      check(usd(batch.total.value) && batch.total.value>=sum && text(batch.total.evidence));
      total=batch.total.value;
    }
  }
  for(const edge of edges) edge.weight=total?100*edge.value/total:null;
  edges.sort((a,b)=>b.value-a.value || a.partner.localeCompare(b.partner));
  return {edges,sum,total,hhi:total && sum===total?edges.reduce((s,e)=>s+e.weight**2,0):null,
    coverage:{eligible:edges.length,datedOut,partnerSharePct:total?100*sum/total:null,
      mirrorCompared,mirrorDatedOut,mirrorMissing:edges.length-mirrorCompared,
      mirrorDifference:mirrorCompared?mirrorDifference:null}};
}
// Trade in goods only. Never infer the destination, origin or bilateral balance.
function merchandiseComparison(index,code,year,through) {
  const date=s=>typeof s==="string" && /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s;
  const get=(id,y)=>{
    if (!date(through) || typeof year!=="string" || !/^\d{4}$/.test(year) ||
        typeof code!=="string" || !/^[A-Z]{3}$/.test(code) || !index?.get) return null;
    const r=index.get(JSON.stringify([code,id,y]));
    if (!r || r.code!==code || r.id!==id || r.period!==y ||
        !date(r.updated) || !r.updated.startsWith("20") || r.updated>through || r.updated.slice(0,4)<=y ||
        !Number.isFinite(r.value) || r.value<0) return null;
    return r;
  };
  const at=y=>{
    const x=get("TX.VAL.MRCH.CD.WT",y),m=get("TM.VAL.MRCH.CD.WT",y);
    const paired=x && m && x.updated===m.updated;
    return {exports:x?.value??null,imports:m?.value??null,balance:paired?x.value-m.value:null,
      update:paired?x.updated:null,dates:[x?.updated,m?.updated]};
  };
  const now=at(year), prior=at(String(Number(year)-1));
  const difference=now.balance!==null && prior.balance!==null && now.update===prior.update?
    now.balance-prior.balance:null;
  return {...now,change:Number.isFinite(difference)?difference:null};
}

// Compare only accepted WDI responses from this tab. A source update is
// metadata about an edition, never a point-in-time release timestamp.
function wdiUpdates(before,after,id,period,include) {
  const rows=data=>new Map(data.filter(r=>r.id===id && r.period===period).map(r=>[r.code,r]));
  const prior=rows(before), current=rows(after), changes=[];
  let compared=0;
  for(const code of [...new Set([...prior.keys(),...current.keys()])].sort()) {
    const a=prior.get(code), b=current.get(code);
    if(!include(b||a)) continue;
    if(a && b && a.value!==null && b.value!==null) compared++;
    if(a && b && a.value===b.value) continue;
    const kind=!a?"Row added":!b?"Row absent":a.value===null?"Newly reported":
      b.value===null?"Now unreported":a.updated===b.updated?"Same-date difference":"Value changed";
    changes.push({code,a,b,kind});
  }
  return {changes,compared,from:prior.values().next().value?.updated,to:current.values().next().value?.updated};
}

// Published WDI endpoint comparisons. Rates and shares move in percentage
// points. For levels the denominator is the reported positive starting value.
function wdiChangeUnit(id) {
  if (["NY.GDP.MKTP.KD.ZG","FP.CPI.TOTL.ZG","SL.UEM.TOTL.ZS","NE.TRD.GNFS.ZS","BN.CAB.XOKA.GD.ZS"].includes(id)) return "pp";
  if (["NY.GDP.MKTP.CD","NY.GDP.PCAP.CD","SP.POP.TOTL","TX.VAL.MRCH.CD.WT","TM.VAL.MRCH.CD.WT"].includes(id)) return "%";
  throw Error("Unsupported WDI change series.");
}
// Compare published decimal endpoints before rounding for presentation.
// Working in a common decimal scale keeps inclusive screens exact even when
// binary subtraction would turn 12.006 - 10.116 into 1.8900000000000006.
function wdiChangeFraction(start,end,points) {
  function decimal(value) {
    const [digits,exponent="0"]=String(value).split("e");
    return [BigInt(digits.replace(".","")),Number(exponent)-(digits.split(".")[1]?.length || 0)];
  }
  const [base,a]=decimal(start), [current,b]=decimal(end);
  const scale=Math.min(0,a,b);
  const first=base*10n**BigInt(a-scale), delta=current*10n**BigInt(b-scale)-first;
  return points ? [delta,10n**BigInt(-scale)] : [100n*delta,first];
}

function wdiEndpoint(index,code,id,period,span) {
  if (![0,1,3,5].includes(span)) throw Error("Invalid WDI comparison window.");
  const read=y=>index.get(JSON.stringify([code,id,y]));
  const current=read(period), base=span?read(String(Number(period)-span)):null;
  const result={id,updated:current?.updated??null,baseUpdated:base?.updated??null,
    current:current?.value??null,base:base?.value??null,value:null};
  const fail=reason=>({...result,reason});
  if (!Number.isFinite(result.current)) return fail(current?"End unreported":"End absent");
  if (!span) return {...result,value:result.current};
  if (!Number.isFinite(result.base)) return fail(base?"Start unreported":"Start absent");
  if (!result.updated || result.updated!==result.baseUpdated) return fail("Different updates");
  const points=wdiChangeUnit(id)==="pp";
  if (!points && result.base<=0) return fail("Nonpositive start");
  const [numerator,denominator]=wdiChangeFraction(result.base,result.current,points);
  // Preserve sufficient decimal digits for conversion, including tiny changes.
  const places=denominator.toString().length+20;
  const digits=numerator*10n**BigInt(places)/denominator;
  const value=Number(String(digits)+"e-"+places);
  return Number.isFinite(value)?{...result,value}:fail("Outside numeric range");
}

// Source dates are edition dates. A historical comparison uses today's
// published revisions and does not reconstruct a vintage at the start year.
function wdiProfileReceipts(index,codes,indicators,period,span) {
  if (![1,3,5].includes(span)) throw Error("Choose a profile comparison window.");
  const start=String(Number(period)-span), rows=[];
  for (const [id,[title,unit]] of Object.entries(indicators)) {
    if (Object.hasOwn(countryFundamentals,id)) continue;
    for (const code of codes) {
      const point=wdiEndpoint(index,code,id,period,span);
      rows.push([code,id,title,unit,start,point.base,point.baseUpdated,period,point.current,point.updated,
        point.value,wdiChangeUnit(id),point.reason||"Comparable","World Bank WDI · current revisions",
        "https://data.worldbank.org/indicator/"+id]);
    }
  }
  return rows;
}

function wdiMembership(rows,filters) {
  if(rows.some(r=>r?.value==null)) return "Missing";
  return filters.every((f,i)=>{
    const row=rows[i];
    if(row.base==null) return f.dir==="min"?row.value>=f.value:row.value<=f.value;
    const [n,d]=wdiChangeFraction(row.base,row.current,wdiChangeUnit(row.id)==="pp");
    const [threshold,scale]=wdiChangeFraction(0,f.value,true);
    return f.dir==="min"?n*scale>=threshold*d:n*scale<=threshold*d;
  })?"Match":"Outside";
}

// Pair only comparable editions. Keep gaps visible between observed years,
// including the tenth year used by the oldest baseline comparison.
function merchandiseHistory(index,code,year,through) {
  const rows=[];
  for(let y=Number(year);y>=Math.max(1900,Number(year)-9);y--) {
    const r=merchandiseComparison(index,code,String(y),through);
    if(r.exports===null && r.imports===null && !rows.length) continue;
    const total=r.update && Number.isFinite(r.exports+r.imports)?r.exports+r.imports:null;
    const status=r.exports===null && r.imports===null?"No eligible data":
      r.exports===null?"No eligible exports":r.imports===null?"No eligible imports":
      !r.update?"Different updates":total===null?"Outside numeric range":"Matched";
    rows.push({year:y,...r,total,status});
  }
  while(rows.length && rows.at(-1).status==="No eligible data") rows.pop();
  return rows;
}

// The no-change baseline uses only the immediately preceding calendar year.
function tradeBaseline(index,code,year,through) {
  const rows=[];
  for(let y=Number(year);y>=Math.max(1901,Number(year)-8);y--){
    const actual=merchandiseComparison(index,code,String(y),through);
    const previous=merchandiseComparison(index,code,String(y-1),through);
    const sum=r=>r.update && Number.isFinite(r.exports+r.imports)?r.exports+r.imports:null;
    const total=sum(actual), baseline=sum(previous);
    if(total===null || baseline===null || actual.update!==previous.update) continue;
    rows.push({year:y,total,baseline,error:total-baseline,updated:actual.update});
  }
  const mean=fn=>rows.length?rows.reduce((t,r)=>t+fn(r)/rows.length,0):null;
  return {rows,mae:mean(r=>Math.abs(r.error)),bias:mean(r=>r.error)};
}

// BEA International Transactions historical comparisons. Monetary values
// are seasonally adjusted USD billions. Deficit magnitudes are stored negative.
const beaBalanceFields="current gdpPct trade goods services primary secondary receipts exports goodsOut servicesOut primaryIn secondaryIn payments imports goodsIn servicesIn primaryOut secondaryOut capital financial assets liabilities derivatives discrepancy".split(" ");
function beaBalanceHistory(editions,cutoff,through) {
  const date=s=>typeof s==="string" && /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s;
  if(!date(cutoff)||typeof through!=="string"||!date(through.slice(0,10))||
     !/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d$/.test(through)||through>cutoff+"T23:59")
    throw Error("Choose a valid Eastern time through the report date.");
  const schedule=["2023-12-20","2024-03-21","2024-06-20","2024-09-19","2024-12-18","2025-03-20","2025-06-24","2025-09-23","2026-01-14","2026-03-25","2026-06-24","2026-09-24","2026-12-18"];
  const seen=new Set(),history=new Map();
  const quarter=n=>(2023+Math.floor(n/4))+"-Q"+(1+n%4);
  const invalid=()=>{throw Error("Check the BEA publication, quarters and signed balances.");};
  if(!Array.isArray(editions)||editions.length>schedule.length) invalid();
  for(const edition of editions) {
    const i=schedule.indexOf(edition?.known);
    if(i<0||seen.has(i)) invalid();
    seen.add(i);
    const {known,issued,at,release,source,rows}=edition;
    const period=quarter(i+2);
    const url="https://www.bea.gov/sites/default/files/"+known.slice(0,7)+"/"+
      (i>=9?"ita-iip":"trans")+period.at(-1)+period.slice(2,4);
    const offset=["12","01"].includes(known.slice(5,7))?"05":"04";
    if(issued!==known||at!==known+"T08:30:00-"+offset+":00"||release!==url+".pdf"||source!==url+"-hist.pdf") invalid();
    if(at.slice(0,16)>through) continue;
    if(!Array.isArray(rows)||rows.length!==2) invalid();
    for(const [j,r] of rows.entries()) {
      if(!r||r.period!==quarter(i+2-j)||beaBalanceFields.some(k=>!Number.isFinite(r[k])||
        Math.abs(r[k])>1e6||Math.round(r[k]*1000)/1000!==r[k])||
        beaBalanceFields.slice(7,19).some(k=>r[k]<0) || Math.abs(r.gdpPct)>100 ||
        Math.sign(r.current)!==Math.sign(r.gdpPct)) invalid();
      const errors=[
        r.current-r.trade-r.primary-r.secondary,r.trade-r.goods-r.services,
        r.trade-r.exports+r.imports,r.goods-r.goodsOut+r.goodsIn,r.services-r.servicesOut+r.servicesIn,
        r.primary-r.primaryIn+r.primaryOut,r.secondary-r.secondaryIn+r.secondaryOut,
        r.current-r.receipts+r.payments,r.financial-r.assets+r.liabilities-r.derivatives,
        r.financial-r.current-r.capital-r.discrepancy,
        r.receipts-r.exports-r.primaryIn-r.secondaryIn,r.payments-r.imports-r.primaryOut-r.secondaryOut,
        r.exports-r.goodsOut-r.servicesOut,r.imports-r.goodsIn-r.servicesIn];
      // The historical sheets publish to $1 million. Round only the residuals.
      if(errors.some(n=>Math.abs(n)>0.0010001)) invalid();
      const record={...r,at,known,release,source,kind:j?"Revised comparison":"First release",
        residual:Math.round(errors[9]*1000),lending:Math.round(1000*(r.current+r.capital))/1000};
      if(!history.has(r.period)) history.set(r.period,[]);
      history.get(r.period).push(record);
    }
  }
  if(!history.size) throw Error("No BEA edition available by that time.");
  const results=[],lastPeriod=Array.from(history.keys()).sort().at(-1);
  for(let i=1;i<=schedule.length+1;i++) {
    const period=quarter(i), versions=history.get(period)||[];
    versions.sort((a,b)=>b.at.localeCompare(a.at));
    if(!versions.length && period>lastPeriod) break;
    const [latest,prior]=versions;
    results.push({period,versions,latest,prior,
      revision:prior?Math.round(1000*(latest.current-prior.current))/1000:null});
  }
  return results.reverse();
}

function beaBalanceCSV(history,through) {
  return [["through_et","period","release_time_et","edition","units","adjustment",...beaBalanceFields,
    "current_plus_capital","rounding_residual_usd_m","current_revision_vs_prior","historical_comparisons","publication"],
    ...history.flatMap(h=>h.versions.length?h.versions.map(v=>[through,h.period,v.at,v.kind,
      "USD billions except gdpPct (%)","Seasonally adjusted",...beaBalanceFields.map(k=>v[k]),
      v.lending,v.residual,v===h.latest?h.revision:null,v.source,v.release]):
      [[through,h.period,null,"Missing edition",...Array(beaBalanceFields.length+7).fill(null)]])];
}

function initInternationalAccounts() {
  const host=$("global-economy");
  if(!host || !report.payments_releases?.length) return;
  const box=tn("details",undefined,"health-section"), controls=tn("div",undefined,"monitor-controls");
  box.id="bea-payments";box.style.gridColumn="1 / -1";box.style.minWidth="0";
  const field=(title,type)=>{
    const label=tn("label",title+" "),el=tn(type?"input":"select");
    if(type) el.type=type;
    el.setAttribute("aria-label",title);label.append(el);controls.append(label);return el;
  };
  const time=field("BEA known through ET","datetime-local"),period=field("Payments quarter");
  const view=field("Payments detail"),direction=field("Trade direction"),status=tn("p","","val-note");
  const output=tn("div");
  time.max=time.value=report.as_of+"T23:59";
  for(const title of ["Balances","Goods and services","Financial account"]) view.add(new Option(title,title));
  for(const title of ["Exports first","Imports first"]) direction.add(new Option(title,title));
  direction.parentElement.hidden=true;status.setAttribute("role","status");
  const amount=n=>Number.isFinite(n)?n.toLocaleString("en-US",{maximumFractionDigits:3,minimumFractionDigits:3}):"—";
  function tableLink(v,release=false) {
    const a=tn("a",release?"Release ↗":v.known+" ↗");
    a.href=release?v.release:v.source;a.target="_blank";a.rel="noopener noreferrer";return a;
  }
  function draw(reset) {
    output.replaceChildren();status.textContent="";
    if(reset) period.replaceChildren();
    const trade=view.selectedIndex===1, reverse=direction.selectedIndex===1;
    direction.parentElement.hidden=!trade;
    try {
      const through=time.value, history=beaBalanceHistory(report.payments_releases,report.as_of,through);
      if(!period.options.length) for(const h of history) period.add(new Option(h.period,h.period));
      const focus=history.find(h=>h.period===period.value);
      if(!focus) throw Error("Select an available payments quarter.");
      const stamp=history.find(h=>h.latest)?.latest;
      status.textContent="BEA · United States · USD billions · seasonally adjusted · Latest eligible release "+stamp.known+
        " at 08:30 ET · "+history.filter(h=>h.latest).length+" quarters";
      const fields=trade?(reverse?["imports","exports","trade","goods","services"]:["exports","imports","trade","goods","services"]):
        view.selectedIndex===2?["assets","liabilities","derivatives","financial","discrepancy"]:["current","capital","lending","financial","discrepancy"];
      const labels={imports:"Imports",exports:"Exports",goods:"Goods net",services:"Services net",trade:"Exports − imports",
        assets:"Assets",liabilities:"Liabilities",derivatives:"Derivatives",financial:"Financial net",current:"Current",
        capital:"Capital",lending:"Current + capital",discrepancy:"Discrepancy"};
      const first=focus.latest;
      if(first) {
        const detail=tn("div");
        detail.append(tn("h3",focus.period+" · Release comparison"),
          terminalTable(["BEA table","Edition",...fields.map(k=>labels[k]),"Current / GDP","Publication"],
            focus.versions.map(v=>[tableLink(v),v.kind,...fields.map(k=>amount(v[k])),amount(v.gdpPct)+"%",tableLink(v,true)])));
        const values=trade?
          [["Goods","goodsOut","goodsIn","goods"],["Services","servicesOut","servicesIn","services"],["Total","exports","imports","trade"]]:
          [["Goods and services","exports","imports","trade"],["Primary income","primaryIn","primaryOut","primary"],
            ["Secondary income","secondaryIn","secondaryOut","secondary"],["Current account","receipts","payments","current"]];
        detail.append(terminalTable([trade?"Trade component":"Current account",...(trade&&reverse?["Imports","Exports"]:["Receipts","Payments"]),"Signed net"],
          values.map(([label,x,y,k])=>[label,amount(first[trade&&reverse?y:x]),amount(first[trade&&reverse?x:y]),amount(first[k])])),
          tn("p","Financial net = assets − liabilities + derivatives. Financial net − (current + capital) − statistical discrepancy = "+
            first.residual+" USD million from published rounding. Negative lending indicates net borrowing.","val-note"));
        if(focus.prior) detail.append(tn("p","Revision in current balance "+amount(focus.revision)+" · Financial net "+
          amount(first.financial-focus.prior.financial)+" · Trade "+amount(first.trade-focus.prior.trade)+" USD billion","val-note"));
        else detail.append(tn("p","Only one eligible estimate in this archive for "+focus.period+".","val-note"));
        output.append(detail);
      } else output.append(tn("p","No source edition available for "+focus.period+".","val-note"));
      output.append(tn("h3","Latest covered estimate per quarter"),
        tb("Export BEA editions",()=>terminalCSV(beaBalanceCSV(history,through),"bea-payments-"+through.slice(0,10)+".csv")),
        terminalTable(["Quarter",...fields.map(k=>labels[k]),"Current revision","Known"],
          history.map(({period:p,latest:v,revision})=>[p,...fields.map(k=>amount(v?.[k])),amount(revision),v?tableLink(v):"Missing"])));
    } catch(error){status.textContent=error.message;}
  }
  time.oninput=()=>draw(true);
  period.onchange=view.onchange=direction.onchange=()=>draw(false);
  controls.append(tb("Latest release",()=>{time.value=time.max;draw(true);}));
  box.append(tn("summary","US balance of payments · BEA releases and revisions"),controls,status,
    tn("p","US perspective. Receipts and payments are positive flows. Balances have their economic sign. Direction changes column order only. Each publication covers its headline quarter and the prior comparison. Later benchmark revisions outside those pairs are excluded. — means no covered estimate or revision.","val-note"),output);
  host.before(box);draw(true);
}

;(() => {
  "use strict";
  const byId = id => document.getElementById(id);
  const indicators = {
    "TX.VAL.MRCH.CD.WT": ["Merchandise exports · WTO", "current US$"],
    "TM.VAL.MRCH.CD.WT": ["Merchandise imports · WTO", "current US$"],
    "NY.GDP.MKTP.CD": ["Nominal GDP", "current US$"],
    "NY.GDP.MKTP.KD.ZG": ["Real GDP growth", "% annual"],
    "NY.GDP.PCAP.CD": ["Nominal GDP per capita", "current US$ per person"],
    "FP.CPI.TOTL.ZG": ["Consumer price inflation", "% annual"],
    "SL.UEM.TOTL.ZS": ["Unemployment (modeled ILO estimate)", "% of labor force"],
    "SP.POP.TOTL": ["Population", "persons"],
    "NE.TRD.GNFS.ZS": ["Trade in goods and services", "% of GDP"],
    "BN.CAB.XOKA.GD.ZS": ["Current account balance", "% of GDP"],
    ...countryFundamentals
  };
  // ISO 3166-1 alpha-3 country/territory codes and World Bank's XKX.
  // Exclude World Bank regional/income aggregates; no sovereignty inference.
  const economies = new Set(("AFG ALA ALB DZA ASM AND AGO AIA ATA ATG ARG ARM ABW AUS AUT AZE BHS BHR BGD BRB BLR BEL BLZ BEN BMU BTN BOL BES BIH BWA BVT BRA IOT BRN BGR BFA BDI CPV KHM CMR CAN CYM CAF TCD CHL CHN CXR CCK COL COM COG COD COK CRI CIV HRV CUB CUW CYP CZE DNK DJI DMA DOM ECU EGY SLV GNQ ERI EST SWZ ETH FLK FRO FJI FIN FRA GUF PYF ATF GAB GMB GEO DEU GHA GIB GRC GRL GRD GLP GUM GTM GGY GIN GNB GUY HTI HMD VAT HND HKG HUN ISL IND IDN IRN IRQ IRL IMN ISR ITA JAM JPN JEY JOR KAZ KEN KIR PRK KOR KWT KGZ LAO LVA LBN LSO LBR LBY LIE LTU LUX MAC MDG MWI MYS MDV MLI MLT MHL MTQ MRT MUS MYT MEX FSM MDA MCO MNG MNE MSR MAR MOZ MMR NAM NRU NPL NLD NCL NZL NIC NER NGA NIU NFK MKD MNP NOR OMN PAK PLW PSE PAN PNG PRY PER PHL PCN POL PRT PRI QAT REU ROU RUS RWA BLM SHN KNA LCA MAF SPM VCT WSM SMR STP SAU SEN SRB SYC SLE SGP SXM SVK SVN SLB SOM ZAF SGS SSD ESP LKA SDN SUR SJM SWE CHE SYR TWN TJK TZA THA TLS TGO TKL TON TTO TUN TUR TKM TCA TUV UGA UKR ARE GBR USA UMI URY UZB VUT VEN VNM VGB VIR WLF ESH YEM ZMB ZWE XKX").split(" "));
  const maxFiles = 40, maxBytes = 2_000_000, maxRows = 100_000;
  let records = [], revision = 0, loading = false;
  const indicator = byId("economy-indicator"), year = byId("economy-year");
  const search = byId("economy-search"), sort = byId("economy-sort");
  const input = byId("economy-import"), rights = byId("economy-rights");
  const official = byId("economy-official");
  let published = false, attempted = false, automatic = false;
  const guidance="Open the published World Bank snapshot to begin.";
  const status = byId("economy-status"), results = byId("economy-results");
  const coverage = byId("economy-coverage");
  status.textContent="World Bank data loads when you open Macro. Private files are optional.";
  const node = (tag, text) => {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = text;
    return el;
  };
  const updates=node("section");
  updates.id="economy-updates";
  updates.style.overflowX="auto";
  updates.hidden=true;
  results.before(updates);
  let previousPublic=null;
  function renderUpdates(include) {
    updates.replaceChildren();
    updates.hidden=!previousPublic;
    if(!previousPublic) return;
    const {changes,compared,from,to}=wdiUpdates(previousPublic,records,indicator.value,year.value,include);
    const note=node("p","World Bank WDI · "+indicatorLabel(indicator.value)+" · "+year.value+
      " · source updates "+(from||"—")+" → "+(to||"—")+" · "+compared+" reported pair"+(compared===1?"":"s")+" · "+
      changes.length+" difference"+(changes.length===1?"":"s")+" since the previous load in this tab. Update dates do not establish historical availability.");
    note.className="val-note";
    updates.append(note);
    const display=row=>!row?"Absent":row.value===null?"Unreported":String(row.value);
    if(changes.length) appendTable(updates,"WDI changes since previous load",
      ["ISO3","Previous","Current","Observation"],changes.map(r=>[r.code,display(r.a),display(r.b),r.kind]));
  }

  // Keep the extended research tools in the same private, strict module.
  const profile = node("section");
  profile.id = "economy-profile";
  profile.append(node("h3","Country research & comparison"));
  const profileNote = node("p","Choose two economies for a same-year profile and an annual trend. Missing observations are never interpolated.");
  profileNote.className = "val-note";
  profile.append(profileNote);
  const controls = node("div"); controls.className = "economy-profile-controls";
  function profileControl(id, label, kind = "select") {
    const field = node("label",label); field.className = "field";
    const control = node(kind); control.id = id; control.disabled = true;
    field.append(control); controls.append(field); return control;
  }
  const countryA = profileControl("economy-country-a","Primary economy");
  const countryB = profileControl("economy-country-b","Comparison economy");
  const trendIndicator = profileControl("economy-trend-indicator","Historical indicator");
  const profileYear = profileControl("economy-profile-year","Profile year");
  const profileSpan=profileControl("economy-profile-span","Compare with");
  for(const n of [1,3,5]) profileSpan.append(new Option(n===1?"Previous year":n+" years earlier",n));
  graphiteGeography = {
    current: () => ({code: countryA.value, published, year: year.value, id: indicator.value,
      label: indicators[indicator.value]?.join(" · "), rows: records.filter(r => r.id === indicator.value && r.period === year.value)}),
    focus(code) {
      if (![...countryA.options].some(o => o.value === code)) return false;
      countryA.value = code;
      if (countryB.value === code) countryB.value = "";
      invalidate();
      renderCountryProfile();
      return true;
    }
  };
  profile.append(controls);
  const profileSummary = node("p"); profileSummary.id = "economy-profile-coverage";
  profileSummary.className = "val-note"; profileSummary.setAttribute("role","status");
  const profileTable = node("div"); profileTable.id = "economy-profile-table"; profileTable.style.overflowX = "auto";
  const trendHost = node("div"); trendHost.id = "economy-trend";
  const trade=node("section");
  trade.id="merchandise-balances";
  trade.setAttribute("aria-label","Published merchandise balances");
  trade.tabIndex=-1;
  const baseline=node("div");
  const receipts=node("details");
  receipts.id="economy-profile-receipts";
  receipts.hidden=true;
  profile.append(profileSummary,trade,baseline,profileTable,receipts,trendHost);
  results.after(profile);
  const cohort=node("section"), form=node("div"), date=node("input"), members=node("input");
  const cohortYear=node("select"), ranking=node("div"), hint=node("p");
  cohort.id="country-fundamentals";
  cohort.style.minWidth="0";
  Object.assign(form.style,{display:"flex",flexWrap:"wrap",gap:"6px",alignItems:"center",marginBlock:"4px"});
  form.className="monitor-controls";
  date.type="date"; date.max=date.value=report.as_of;
  members.placeholder="BRA, IND, ZAF";
  const invalidate=()=>ranking.replaceChildren();
  // Only normalize ASCII codes. Full Unicode uppercasing can turn ßD into SSD.
  const typedCodes=()=>members.value.trim().split(/[\s,]+/).map(code=>/^[A-Za-z]{3}$/.test(code)?code.toUpperCase():code);
  for (const [text,input] of [["Comparison year",cohortYear],["Universe date",date],["Economy codes",members]]) {
    const label=node("label",text+" ");
    input.setAttribute("aria-label",text); label.append(input);form.append(label);
    input.oninput=invalidate;
  }
  function comparePublished(all) {
    invalidate();
    if (!published) return;
    try {
      const year=cohortYear.value, known=date.value;
      const custom=!!members.value.trim();
      const codes=all?"all":custom?typedCodes():[...new Set([countryA.value,countryB.value].filter(Boolean))];
      const scope=all?"All eligible economies":custom?"Custom economy codes":"Profile economies";
      const rows=publishedCohort(records,codes,year,known,report.as_of,economies);
      if (!rows.some(r=>r.updated || r.priorUpdate)) {
        ranking.append(node("p","No eligible WDI observations. Check the year, economy codes and universe date."));
        return;
      }
      const summary=node("p"), status=node("p"), tools=node("div"), output=node("div"), links=node("p","World Bank indicators · ");
      summary.className=status.className=links.className="val-note";
      status.setAttribute("role","status");
      tools.className="monitor-controls";
      Object.assign(output.style,{overflow:"auto",maxHeight:"380px"});
      const choose=node("select"), coverage=node("select");
      choose.append(new Option("All five indicators",""));
      for (const id of publishedCohortIds) choose.append(new Option(indicators[id][0],id));
      coverage.append(new Option("All observations",""),new Option("Comparable only","paired"),new Option("Unavailable changes","gaps"));
      for (const [label,select] of [["Cohort indicator",choose],["Pair coverage",coverage]]) {
        const field=node("label",label+" ");
        field.append(select); tools.append(field);
      }
      const matched=rows.filter(r=>r.difference!==null).length;
      const updates=[...new Set(rows.flatMap(r=>[r.updated,r.priorUpdate]).filter(Boolean))].sort();
      summary.textContent="Published World Bank WDI · "+scope+" · "+new Set(rows.map(r=>r.code)).size+
        " economies · "+matched+"/"+rows.length+" comparable pairs · "+(Number(year)-1)+" → "+year+
        " · source updates through "+known+" · WDI update "+updates.join(", ")+
        ". Changes are percentage points (pp) or persons. Absent means no eligible record. Unreported means a blank source value.";
      const selected=()=>rows.filter(r=>(!choose.value || r.id===choose.value) &&
        (!coverage.value || (r.difference!==null)===(coverage.value==="paired")));
      const save=tb("Export cohort CSV",()=>{
        if (!published || !tools.isConnected) return;
        const visible=selected();
        if (visible.length) terminalCSV(publishedCohortCSV(visible,indicators,year,known,report.as_of,scope),
          "wdi-cohort-"+year+"-"+known+".csv");
      });
      tools.append(save);
      const display=signed=>new Intl.NumberFormat("en-US",{maximumFractionDigits:3,signDisplay:signed?"exceptZero":"auto"});
      const level=display(false), change=display(true);
      const fmt=(v,delta=false)=>v===null?"—":v!==0 && Math.abs(v)<0.0005?String(v):(delta?change:level).format(v);
      function draw() {
        const visible=selected();
        save.disabled=!visible.length;
        output.replaceChildren();
        output.scrollTop=output.scrollLeft=0;
        links.replaceChildren("World Bank indicators · ");
        links.hidden=!visible.length;
        for (const id of new Set(visible.map(r=>r.id))) {
          const link=node("a",id);
          link.href="https://data.worldbank.org/indicator/"+id;
          link.target="_blank"; link.rel="noopener noreferrer";
          link.title=indicators[id][0];
          links.append(link," ");
        }
        status.textContent=visible.length?visible.length+" rows shown · CSV includes these rows and both source dates.":
          "No rows match these filters.";
        if (!visible.length) return;
        appendTable(output,"Annual WDI changes",["ISO3","Indicator","Unit",String(Number(year)-1),year,"Change",
          "Economy","Status","Start update","End update","WDI series"],
          visible.map(r=>[r.code,indicators[r.id][0],indicators[r.id][1],fmt(r.before),fmt(r.current),
            fmt(r.difference,true)+(r.difference===null?"":" "+r.changeUnit),
            r.name||"—",r.status,r.priorUpdate||"—",r.updated||"—",r.id]));
        // Keep the row identity in view while reading the two updates or series ID.
        for (const cell of output.querySelectorAll("tr > :first-child")) {
          Object.assign(cell.style,{position:"sticky",left:"0",background:"var(--surface)"});
          if(cell.tagName==="TH") cell.style.zIndex="2";
        }
        if (output.scrollWidth>output.clientWidth) status.append(" Scroll across for dates and source IDs.");
      }
      choose.onchange=coverage.onchange=draw;
      ranking.append(summary,tools,status,output,links);
      draw();
    } catch(e) {ranking.replaceChildren(node("p",e.message));}
  }
  const compare=tb("Compare published indicators",()=>comparePublished(false));
  const compareAll=tb("Compare all eligible economies",()=>comparePublished(true));
  const score=tb("Compare investment conditions",()=>{
    invalidate();
    if (published || score.hidden) return;
    try {
      const study=scoreCountryCohort(records,typedCodes(),cohortYear.value,date.value,report.as_of,economies);
      ranking.append(node("p","Private WDI file · "+cohortYear.value+" · "+study.complete+"/"+study.rows.length+" complete · WDI updates "+
        (study.updates.join(", ")||"unavailable")+(study.rows[0].score===null?" · Scores require one vintage and three complete economies.":"")));
      const fmt=v=>v===null?"—":v.toLocaleString("en-US",{maximumFractionDigits:2});
      ranking.append(terminalTable(["ISO3","Debt / GDP %","Cash balance / GDP %","FDI / GDP %","Output / worker PPP $","Import months","Score / 100"],
        study.rows.map(r=>[r.code,...r.values.map(fmt),fmt(r.score)])));
    } catch(e) {ranking.append(node("p",e.message));}
  });
  form.append(compare,compareAll,score);
  for (const control of [countryA,countryB]) control.addEventListener("change",invalidate);
  profileYear.addEventListener("change",()=>{cohortYear.value=profileYear.value;invalidate();});
  hint.className="val-note";
  cohort.append(node("h3","Annual economy comparison"),hint,form,ranking);
  profile.after(cohort);
  const screen = node("section"); screen.id = "economy-screen";
  screen.append(node("h3","Economic threshold screen"),node("p","Filter the selected calendar year across loaded economies. Every selected criterion must have a reported value. Results are research matches, not sovereign credit ratings."));
  const screenControls = node("div"); screenControls.className = "economy-screen-controls";
  const screenFields = [];
  for (let i=0;i<2;i++) {
    const field = node("label","Criterion "+(i+1)); field.className = "field";
    const series = node("select"); series.id = "economy-screen-series-"+i;
    const direction = node("select"); direction.id = "economy-screen-direction-"+i;
    direction.append(new Option("At least","min"),new Option("At most","max"));
    direction.setAttribute("aria-label","Criterion "+(i+1)+" comparison");
    const threshold = node("input"); threshold.id = "economy-screen-value-"+i;
    threshold.type = "number"; threshold.step = "any";
    threshold.setAttribute("aria-label","Criterion "+(i+1)+" threshold");
    const criterion = node("div"); criterion.className = "economy-screen-criterion";
    const comparisonLabel = node("label","Comparison"); comparisonLabel.className = "field"; comparisonLabel.append(direction);
    const thresholdLabel = node("label","Threshold"); thresholdLabel.className = "field"; thresholdLabel.append(threshold);
    field.append(series); criterion.append(field,comparisonLabel,thresholdLabel); screenControls.append(criterion);
    screenFields.push({series,direction,threshold});
  }
  const screenRun = node("button","Run economic screen"); screenRun.type = "button"; screenRun.id = "economy-screen-run"; screenRun.className = "btn secondary";
  const screenTools=node("div"), screenSpan=node("select"), screenBasis=node("label","Screen on ");
  screenTools.className="monitor-controls";
  screenSpan.id="economy-screen-span";
  screenSpan.append(new Option("Reported values","0"));
  for (const n of [1,3,5]) screenSpan.append(new Option(n+"-year change",n));
  screenBasis.append(screenSpan);
  const screenNote=node("span");
  screenTools.append(screenBasis,screenRun,screenNote);
  screenControls.append(screenTools); screen.append(screenControls);
  const screenStatus = node("p"); screenStatus.id = "economy-screen-status"; screenStatus.setAttribute("role","status");
  const screenResults = node("div"); screenResults.id = "economy-screen-results"; screenResults.style.overflowX = "auto";
  screen.append(screenStatus,screenResults); profile.after(screen);
  initCountryEdges(screen,economies,()=>{
    if (published) {
      trade.focus();
      profile.scrollIntoView({block:"start"});
    } else if (records.length || rights.checked) {
      status.textContent="Private selection preserved. Use Load world indicators to replace it with published totals.";
      official.focus();
    } else {
      if (!loading) official.click();
      profile.scrollIntoView({block:"start"});
    }
  });
  initCustomsDistricts(economies);
  initEnergyAssets();
  initGlobalReleases(economies);
  queueMicrotask(initInternationalAccounts);
  const formatter = new Intl.NumberFormat("en-US",{maximumFractionDigits:4});
  const valueText = row => row == null ? "Not imported" : row.value === null ? "Not reported" : formatter.format(row.value);
  const indicatorLabel = id => indicators[id][0] + " (" + indicators[id][1] + ")";
  const observedIndex = (rows=records) => new Map(rows.map(r=>[JSON.stringify([r.code,r.id,r.period]),r]));
  const lookup = (index,code,id,period) => index.get(JSON.stringify([code,id,period]));
  function mountObservationTable(host, table, title) {
    table.classList.add("wdi-observations");
    table.setAttribute("aria-label", title);
    // Keep the existing scrollport, including the native details disclosure.
    // A keyboard user can pan without moving focus into individual values.
    if (host.tagName!=="DETAILS") {
      host.tabIndex=0;
      if (!host.hasAttribute("aria-label")) host.setAttribute("aria-label",title);
      if (host.tagName==="DIV") host.setAttribute("role","group");
    }
    host.append(table);
  }
  function appendTable(host, title, headers, rows) {
    const table = node("table"), head = node("thead"), hr = node("tr"), body = node("tbody");
    for (const title of headers) { const th=node("th",title); th.scope="col"; hr.append(th); }
    head.append(hr); table.append(head,body);
    const descriptions=headers.map(label=>["Indicator","Unit","Economy","Status","Observation"].includes(label));
    for (const values of rows) {
      const tr=node("tr");
      for (const [index,value] of values.entries()) {
        const cell=node("td",String(value));
        if (descriptions[index]) cell.className="wdi-description";
        tr.append(cell);
      }
      body.append(tr);
    }
    mountObservationTable(host,table,title);
  }
  function importedCountries() {
    const map = new Map();
    // Use latest available annual label, not an inferred legal name.
    for (const row of records) {
      const previous=map.get(row.code);
      if (!previous || row.period>previous.period ||
          (row.period===previous.period && row.name.localeCompare(previous.name)<0)) map.set(row.code,row);
    }
    return [...map.values()].sort((a,b)=>a.name.localeCompare(b.name)||a.code.localeCompare(b.code));
  }
  function clearScreen(message="Choose criteria and run the screen.") {
    screenStatus.textContent=message; screenResults.replaceChildren();
  }
  function describeScreen() {
    screenNote.textContent=published?(screenSpan.value==="0"?"Year "+year.value:
      (Number(year.value)-Number(screenSpan.value))+" → "+year.value+" · pp for rates and shares, % change for levels"):"";
    for(const f of screenFields) {
      for(const option of f.series.options) {
        if (!option.value) continue;
        option.textContent=published && screenSpan.value!=="0" ?
          indicators[option.value][0]+" (Δ "+wdiChangeUnit(option.value)+")":indicatorLabel(option.value);
      }
    }
    clearScreen("Screen period changed. Run the screen.");
  }
  screenSpan.addEventListener("change",describeScreen);
  function syncResearchControls(reset=false) {
    invalidate();
    if (!records.length) { members.value=""; date.value=report.as_of; }
    compare.disabled=compareAll.disabled=!published;
    cohortYear.disabled=date.disabled=members.disabled=!records.length;
    screenBasis.hidden=profileSpan.parentElement.hidden=!published;
    profileSpan.disabled=screenSpan.disabled=!published;
    if (reset) { screenSpan.value="0"; profileSpan.value="1"; }
    score.hidden=published || !records.some(r=>Object.hasOwn(countryFundamentals,r.id));
    hint.textContent=published?
      "Published WDI · Compare profile economies or enter three-letter codes separated by spaces or commas. All eligible ignores the list and includes every economy with a record in either year, even a blank value. The universe date filters source updates in this snapshot. It cannot recover earlier revisions or establish index membership.":
      !records.length?guidance:score.hidden?
      "Private WDI file · Published comparisons require Load world indicators. No investment measures in this file.":
      "Private WDI scoring · Enter economy codes. Equal-weight peer percentiles favor lower debt and higher fiscal balance, net FDI, labor productivity and reserves. No index membership, credit rating or investment recommendation. Required series · "+Object.keys(countryFundamentals).join(", ")+".";
    const list=importedCountries(), ids=[...new Set(records.map(r=>r.id))].sort();
    const years=[...new Set(records.map(r=>r.period))].sort().reverse();
    const options=list.map(r=>[r.code,r.name+" ("+r.code+")"]);
    const a=countryA.value,b=countryB.value;
    setOptions(countryA,options,a);
    setOptions(countryB,[["","No comparison"],...options],b);
    if (!b && reset && list.length>1) countryB.value=list.find(r=>r.code!==countryA.value)?.code||"";
    setOptions(trendIndicator,ids.map(id=>[id,indicatorLabel(id)]),trendIndicator.value||indicator.value);
    setOptions(profileYear,years.map(y=>[y,y]),profileYear.value||year.value);
    setOptions(cohortYear,years.map(y=>[y,y]),profileYear.value);
    for (const c of [countryA,countryB,trendIndicator,profileYear,screenRun]) c.disabled=!records.length;
    for (const [i,f] of screenFields.entries()) {
      setOptions(f.series,[["","No criterion"],...ids.map(id=>[id,indicatorLabel(id)])],reset?"":f.series.value);
      if (reset) { f.threshold.value=""; f.direction.value="min"; }
      for (const c of Object.values(f)) c.disabled=!records.length;
    }
    describeScreen(); renderCountryProfile(); clearScreen(records.length?"Choose criteria and run the screen.":guidance);
  }
  function svgNode(tag, attrs, text) {
    const el=document.createElementNS("http://www.w3.org/2000/svg",tag);
    for (const [key,val] of Object.entries(attrs)) el.setAttribute(key,String(val));
    if (text!==undefined) el.textContent=text;
    return el;
  }
  function displayProfileReceipts(index,codes,period,span) {
    const rows=wdiProfileReceipts(index,codes,indicators,period,span);
    const headers=["economy","indicator","name","unit","start_year","start_value","start_updated",
      "end_year","end_value","end_updated","change","change_unit","status","source","url"];
    const exportButton=tb("Export comparison CSV",()=>terminalCSV([headers,...rows],
      "wdi-"+codes.join("-")+"-"+period+"-"+span+"y.csv"));
    exportButton.id="economy-profile-export";
    const table=node("div");
    table.style.overflowX="auto";
    const shown=n=>n==null?"—":String(n);
    appendTable(table,"Country comparison inputs and sources",
      ["ISO3","WDI series","Unit",String(Number(period)-span),"Updated",period,"Updated","Change","Status"],
      rows.map(r=>[r[0],r[1],r[3],shown(r[5]),shown(r[6]),shown(r[8]),shown(r[9]),
        r[10]==null?"—":r[10].toLocaleString("en-US",{maximumFractionDigits:4})+" "+r[11],r[12]]));
    for (const [i,row] of [...table.querySelectorAll("tbody tr")].entries()) {
      const link=node("a",rows[i][1]);
      link.href=rows[i][14];
      link.target="_blank";
      link.rel="noopener noreferrer";
      link.title=rows[i][2]+" · World Bank";
      row.cells[1].replaceChildren(link);
    }
    const available=rows.filter(r=>r[10]!=null).length;
    receipts.append(node("summary","Review inputs and sources · "+available+"/"+rows.length+" comparable"),
      node("p","World Bank WDI · Current revisions. Updated dates identify the source edition. "+
        "An absent record differs from a record with no reported value. CSV retains both and leaves missing numbers blank."),
      exportButton,table);
    receipts.hidden=false;
  }
  function renderCountryProfile() {
    receipts.replaceChildren();
    receipts.hidden=true;
    profileTable.replaceChildren(); trendHost.replaceChildren(); trade.replaceChildren(); baseline.replaceChildren();
    if (!records.length || !countryA.value) { profileSummary.textContent=guidance; return; }
    const codes=[countryA.value,...(countryB.value && countryB.value!==countryA.value?[countryB.value]:[])];
    const names=new Map(importedCountries().map(r=>[r.code,r.name]));
    const index=observedIndex(), ids=Object.keys(indicators).filter(id=>!(id in countryFundamentals)||records.some(r=>r.id===id));
    const span=Number(profileSpan.value);
    const start=Number(profileYear.value)-span;
    const signedChange=(n,id)=>n==null?"—":n.toLocaleString("en-US",{maximumFractionDigits:4,signDisplay:"exceptZero"})+" "+wdiChangeUnit(id);
    const rows=ids.map(id=>{
      const values=codes.map(code=>lookup(index,code,id,profileYear.value));
      if (published) {
        const compared=codes.map(code=>wdiEndpoint(index,code,id,profileYear.value,span));
        const updates=new Set(compared.flatMap(r=>[r.baseUpdated,r.updated]).filter(Boolean));
        return [indicatorLabel(id),...values.map(r=>r?valueText(r):"Absent"),
          ...compared.map(r=>signedChange(r.value,id)),[...updates].join(" / ")||"—"];
      }
      const update=values.find(Boolean)?.updated||"Not imported";
      return [indicatorLabel(id),...values.map(valueText),update];
    });
    const available=codes.map(code=>ids.filter(id=>lookup(index,code,id,profileYear.value)?.value!=null).length);
    profileSummary.textContent=profileYear.value+" · "+codes.map((c,i)=>c+": "+available[i]+"/"+ids.length+" reported indicators").join(" · ")+(published?" · Published WDI snapshot.":" · Imported coverage only.");
    if (published) {
      const end=profileYear.value;
      const balances=codes.map(code=>merchandiseComparison(index,code,end,report.as_of));
      const number=value=>value===null?"—":formatter.format(value);
      const signed=value=>value>0?"+"+number(value):number(value);
      const title="Merchandise trade · "+end+" · current USD";
      trade.append(node("h4",title));
      const box=node("div");
      box.style.overflowX="auto";
      appendTable(box,title,["ISO3","Exports","Imports","Balance","Δ vs "+(Number(end)-1)],
        balances.map((r,i)=>[codes[i],number(r.exports),number(r.imports),signed(r.balance),signed(r.change)]));
      for (const cell of box.querySelectorAll("tr > :not(:first-child)")) cell.style.textAlign="right";
      const update=balances.map((r,i)=>codes[i]+" "+(r.update||
        "exports "+(r.dates[0]||"—")+" / imports "+(r.dates[1]||"—"))).join(" · ");
      const note=node("p","WTO via World Bank WDI · "+update+
        ". These are reporter totals with the world. Exports flow from the reporting economy to the world, "+
        "and imports flow from the world to the reporting economy. No bilateral partner flow is inferred. "+
        "Balance = exports − imports to/from the world. Changes use adjacent years. "+
        "Missing values or different edition dates are withheld.");
      note.className="val-note";
      for(const [id,label] of [["TX.VAL.MRCH.CD.WT","Exports"],["TM.VAL.MRCH.CD.WT","Imports"]]) {
        const a=node("a",label+" ↗");
        a.href="https://data.worldbank.org/indicator/"+id;
        a.target="_blank";a.rel="noopener noreferrer";
        note.append(" ",a);
      }
      trade.append(box,note);
      const series=codes.map(code=>[code,tradeBaseline(index,code,end,report.as_of)]);
      const history=series.flatMap(([code,study])=>{
        const errors=new Map(study.rows.map(r=>[r.year,r]));
        return merchandiseHistory(index,code,end,report.as_of).map(r=>({
          ...r,code,baseline:errors.get(r.year)?.baseline??null,error:errors.get(r.year)?.error??null
        }));
      });
      if(history.length) {
        const detail=node("details"),table=node("div");
        detail.id="merchandise-history";
        table.style.overflowX="auto";
        appendTable(table,"Annual merchandise trade · current USD",
          ["ISO3","Year","Exports","Imports","Balance","Total","Export update","Import update","Pairing"],
          history.map(r=>[r.code,r.year,number(r.exports),number(r.imports),signed(r.balance),number(r.total),
            r.dates[0]||"—",r.dates[1]||"—",r.status]));
        const headers=["economy","year","exports_usd","imports_usd","balance_usd","total_usd","export_updated",
          "import_updated","pairing","prior_total_usd","total_error_usd","report_cutoff","source","exports_url","imports_url"];
        const exportRows=history.map(r=>[r.code,r.year,r.exports,r.imports,r.balance,r.total,...r.dates,r.status,
          r.baseline,r.error,report.as_of,"WTO via World Bank WDI",
          "https://data.worldbank.org/indicator/TX.VAL.MRCH.CD.WT","https://data.worldbank.org/indicator/TM.VAL.MRCH.CD.WT"]);
        const download=tb("Export trade history CSV",()=>terminalCSV([headers,...exportRows],
          "merchandise-"+codes.join("-")+"-"+end+".csv"));
        download.id="merchandise-export";
        detail.append(node("summary","Trade history and baseline inputs · through "+end),
          node("p","Up to ten years of goods trade with the world in current USD. Current WDI revisions only. "+
            "CSV includes the prior annual total and signed error when both years share an update. "+
            "Blank values indicate missing or incompatible inputs."),download,table);
        baseline.append(detail);
      }
      if(series.some(([,s])=>s.rows.length)) {
        const review=node("details"), text=node("p","Annual merchandise exports + imports, current USD. Baseline = previous calendar year. Error = reported − baseline. Only adjacent years with the same WDI update qualify. Current revisions cannot establish historical forecasts, volumes or supply pressure.");
        review.id="trade-baseline";
        text.className="val-note";
        review.append(node("summary","Annual trade baseline and errors"),text);
        for(const [code,study] of series){
          const area=node("div");
          area.style.overflowX="auto";
          area.append(node("p",code+" · "+study.rows.length+" paired years · mean absolute error "+number(study.mae)+" · mean signed error "+signed(study.bias)));
          if(study.rows.length) appendTable(area,code+" annual trade baseline",
            ["Year","Reported USD","Prior year baseline","Error USD","WDI update"],
            study.rows.map(r=>[r.year,number(r.total),number(r.baseline),signed(r.error),r.updated]));
          review.append(area);
        }
        baseline.append(review);
      }
    }
    if (published) {
      const note=node("p",start+" → "+profileYear.value+" · Endpoint changes in percentage points (pp) for rates and shares, percent for levels. A dash indicates missing endpoints or an invalid base. Current WDI revisions only.");
      note.className="val-note";
      profileTable.append(note);
      displayProfileReceipts(index,codes,profileYear.value,span);
    }
    appendTable(profileTable,"Same-year economy profiles",["Indicator",...codes.map(c=>names.get(c)),
      ...(published?codes.map(c=>c+" Δ "+span+"Y"):[]),"Source update"],rows);
    const id=trendIndicator.value;
    if (!id) return;
    const observed=records.filter(r=>codes.includes(r.code)&&r.id===id);
    if (!observed.length) { trendHost.append(node("p","No imported history for this selection.")); return; }
    const periods=observed.map(r=>Number(r.period));
    const first=Math.min(...periods),last=Math.max(...periods);
    const years=Array.from({length:last-first+1},(_,i)=>String(first+i));
    trendHost.append(node("h4",indicatorLabel(id)+" · annual history"));
    const points=observed.filter(r=>r.value!==null);
    if (points.length) {
      const vals=points.map(r=>r.value), min=Math.min(...vals), max=Math.max(...vals);
      // Scale before subtraction to keep extreme finite inputs from overflowing.
      const scale=Math.max(Math.abs(min),Math.abs(max),1);
      const lo=min/scale,hi=max/scale;
      const x=y=>85+(Number(y)-first)/Math.max(1,last-first)*520;
      const y=v=>40+(hi===lo?.5:(hi-v/scale)/(hi-lo))*175;
      const svg=svgNode("svg",{viewBox:"0 0 640 260",width:"100%",role:"img","aria-label":"Annual comparison of "+indicatorLabel(id)+" for "+codes.join(" and ")});
      svg.append(svgNode("title",{},"Annual historical comparison; gaps are not interpolated"));
      svg.append(svgNode("line",{x1:85,y1:215,x2:605,y2:215,stroke:"currentColor","stroke-opacity":.35}));
      for (const v of [...new Set([min,max])]) svg.append(svgNode("text",{x:80,y:y(v)+4,"text-anchor":"end",fill:"currentColor","font-size":10},new Intl.NumberFormat("en-US",{notation:"compact",maximumFractionDigits:2}).format(v)));
      for(const p of [...new Set([first,last])]) svg.append(svgNode("text",{x:x(p),y:238,"text-anchor":"middle",fill:"currentColor","font-size":11},p));
      for (const [i,code] of codes.entries()) {
        const color=i===0?"#3b82c4":"#d19a39";
        let path="", pen=false;
        for (const p of years) {
          const v=lookup(index,code,id,p)?.value;
          if (v==null) { pen=false; continue; }
          path+=(pen?" L ":" M ")+x(p)+" "+y(v); pen=true;
          svg.append(svgNode("circle",{cx:x(p),cy:y(v),r:3,fill:color,"data-country":code}));
        }
        svg.append(svgNode("path",{d:path.trim(),fill:"none",stroke:color,"stroke-width":2,"data-country":code,"stroke-dasharray":i===0?"none":"6 4"}));
      }
      trendHost.append(svg,node("p",codes.map((c,i)=>c+(i===0?" — solid blue":" — dashed gold")).join(" · ")+" · Shared units; gaps break lines."));
    } else trendHost.append(node("p","No reported numeric observations for this history."));
    const detail=node("details"); detail.append(node("summary","View annual observations and source update"));
    appendTable(detail,"Annual history",["Year",...codes,...codes.map(c=>c+" update")],years.map(p=>[
      p,...codes.map(c=>valueText(lookup(index,c,id,p))),...codes.map(c=>lookup(index,c,id,p)?.updated||"—")
    ]));
    trendHost.append(detail);
  }
  function runEconomicScreen() {
    clearScreen();
    const filters=[];
    for (const f of screenFields) {
      if (!f.series.value) {
        if (f.threshold.value!=="" || f.threshold.validity.badInput) { clearScreen("Select an indicator for each entered threshold."); return; }
        continue;
      }
      if (f.threshold.value.trim()==="" || !Number.isFinite(f.threshold.valueAsNumber)) { clearScreen("Enter a finite threshold for each selected indicator."); return; }
      filters.push({id:f.series.value,dir:f.direction.value,value:f.threshold.valueAsNumber});
    }
    if (!filters.length) { clearScreen("Select at least one indicator and threshold."); return; }
    const index=observedIndex(), list=importedCountries();
    const span=published?Number(screenSpan.value):0;
    const series=(idx,code)=>filters.map(f=>wdiEndpoint(idx,code,f.id,year.value,span));
    const matches=[], audited=[]; let missing=0,failed=0;
    for (const c of list) {
      const rows=series(index,c.code);
      const state=wdiMembership(rows,filters);
      if (published) audited.push({code:c.code,name:c.name,state,observations:rows});
      if (state==="Missing") { missing++; continue; }
      if (state==="Outside") { failed++; continue; }
      matches.push([c.name,c.code,...rows.map(valueText)]);
    }
    screenStatus.textContent=year.value+" · "+matches.length+" matches / "+list.length+(published?" published economies · ":" imported economies · ")+missing+" missing required observations · "+failed+" below/above criteria.";
    if(previousPublic) {
      const prior=observedIndex(previousPublic), changes=[];
      const codes=new Set([...previousPublic,...records].map(r=>r.code));
      for(const code of [...codes].sort()) {
        const a=series(prior,code), b=series(index,code);
        const from=wdiMembership(a,filters), to=wdiMembership(b,filters);
        if(from===to || (from!=="Match" && to!=="Match")) continue;
        const cells=rows=>rows.map(r=>r?.value==null?"—":String(r.value)+" · "+r.updated).join(" / ");
        changes.push([code,from,to,cells(a),cells(b)]);
      }
      screenStatus.textContent+=" "+changes.length+" changes in matches since the previous public load using these criteria.";
      if(changes.length) appendTable(screenResults,"WDI threshold transitions",
        ["ISO3","Previous","Current","Previous values · update","Current values · update"],changes);
    }

    const labels=filters.map(f=>(span?indicators[f.id][0]+" (Δ "+wdiChangeUnit(f.id)+")":indicatorLabel(f.id))+
      (f.dir==="min"?" ≥ ":" ≤ ")+f.value);
    appendTable(screenResults,"Economic screen results",["Economy","Code",...labels],matches);
    if (!published) return;
    const criteria=filters.map(f=>({...f,label:indicators[f.id][0],sourceUnit:indicators[f.id][1],
      unit:span?wdiChangeUnit(f.id):indicators[f.id][1],source:"https://data.worldbank.org/indicator/"+f.id}));
    const audit={source:"World Bank WDI · current revisions",reportDate:report.as_of,
      start:span?String(Number(year.value)-span):null,end:year.value,criteria,economies:audited};
    const updates=[...new Set(audited.flatMap(r=>r.observations.map(o=>o.updated)).filter(Boolean))].sort();
    screenStatus.append(" WDI update "+(updates.join(", ")||"unavailable")+". ");
    const download=tb("Export screen JSON",()=>saveDownload(JSON.stringify(audit,null,2),
      "wdi-screen-"+audit.end+".json","application/json"));
    download.id="economy-screen-export";
    screenStatus.append(download);
    for (const tr of screenResults.lastElementChild.tBodies[0].rows) {
      const code=tr.cells[1].textContent;
      const open=tb(code,()=>{
        countryA.value=code;
        if(countryB.value===code) countryB.value="";
        cohortYear.value=profileYear.value=audit.end;
        trendIndicator.value=filters[0].id;
        if (span) profileSpan.value=String(span);
        invalidate();
        renderCountryProfile();
        countryA.focus();
        profile.scrollIntoView({block:"start"});
      });
      open.title="Open "+code+" profile";
      tr.cells[1].replaceChildren(open);
    }
    if (missing) {
      const gaps=node("details");
      gaps.append(node("summary","Review "+missing+" economies with unavailable inputs"));
      appendTable(gaps,"Unavailable screen inputs",["ISO3",...labels],audited.filter(r=>r.state==="Missing")
        .map(r=>[r.code,...r.observations.map(o=>o.reason||valueText(o))]));
      screenResults.append(gaps);
    }
  }
  for (const c of [countryA,countryB,trendIndicator,profileYear,profileSpan]) c.addEventListener("change",renderCountryProfile);
  for (const f of screenFields) for (const c of Object.values(f)) c.addEventListener("input",()=>clearScreen("Criteria changed. Run the screen."));
  screenRun.addEventListener("click",runEconomicScreen);
  syncResearchControls(true);
  function validDate(value) {
    return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
  }
  function parseFiles(payloads,publicData=false) {
    function count(n) {
      if(typeof n==="string" && /^[1-9]\d{0,3}$/.test(n)) n=Number(n);
      return Number.isInteger(n) && n>=1 && n<=5000?n:NaN;
    }
    const byKey = new Map(), vintages = new Map();
    let skipped = 0, read = 0;
    for (const payload of payloads) {
      if (!Array.isArray(payload) || payload.length !== 2 ||
          !payload[0] || !Array.isArray(payload[1])) throw Error("Invalid WDI response format");
      const [meta, rows] = payload;
      if (publicData) {
        const perPage=Object.hasOwn(meta,"per_page")?count(meta.per_page):rows.length;
        if (count(meta.page)!==1 || count(meta.pages)!==1 || count(meta.total)!==rows.length ||
            !Number.isInteger(perPage) || perPage<rows.length || meta.lastupdated>report.as_of)
          throw Error("Invalid published WDI page");
      }
      if ((meta.sourceid!==2 && meta.sourceid!=="2") || !validDate(meta.lastupdated))
        throw Error("WDI source ID 2 and a valid source update date are required");
      const page = Number(meta.page), pages = Number(meta.pages), total = Number(meta.total);
      if (!Number.isSafeInteger(page) || !Number.isSafeInteger(pages) || page < 1 ||
          page > pages || !Number.isSafeInteger(total) || total < rows.length)
        throw Error("Invalid WDI pagination metadata");
      read += rows.length;
      if (read > maxRows) throw Error("Observation limit exceeded");
      for (const raw of rows) {
        const code = raw?.countryiso3code, id = raw?.indicator?.id;
        if (typeof id !== "string" || !Object.prototype.hasOwnProperty.call(indicators, id))
          throw Error("Unsupported indicator: use a documented WDI series");
        // Use the report clock, even when replaying a prior edition after January.
        // Private uploads may intentionally contain a longer history.
        if (publicData && (id!==rows[0].indicator.id || Object.hasOwn(countryFundamentals,id) ||
            typeof code!=="string" || !/^[A-Z]{3}$/.test(code) ||
            typeof raw.date!=="string" || !/^20\d{2}$/.test(raw.date) ||
            Number(raw.date)<Number(report.as_of.slice(0,4))-10 || raw.date>=meta.lastupdated.slice(0,4)))
          throw Error("Inconsistent published WDI series");
        if (!publicData && !economies.has(code)) { skipped++; continue; }
        const name = raw.country?.value, period = raw.date, value = raw.value;
        if (typeof name !== "string" || !name.trim() || name.length > 200 ||
            typeof period !== "string" || !/^\d{4}$/.test(period) ||
            Number(period) < 1900 || Number(period) > 2100 ||
            !Object.prototype.hasOwnProperty.call(raw, "value") ||
            !validWdiObservation(id,value))
          throw Error("Invalid annual observation");
        if (Object.hasOwn(countryFundamentals,id) && (meta.lastupdated>report.as_of ||
            period>=meta.lastupdated.slice(0,4) || (value!==null && (Math.abs(value)>1e15 ||
            (["GC.DOD.TOTL.GD.ZS","SL.GDP.PCAP.EM.KD","FI.RES.TOTL.MO"].includes(id) && value<0)))))
          throw Error("Invalid fundamental measure or update date");
        if (vintages.has(id) && vintages.get(id) !== meta.lastupdated)
          throw Error("Mixed source update dates for one indicator; import a consistent batch");
        vintages.set(id, meta.lastupdated);
        const key = JSON.stringify([code,id,period]);
        const row = {code, name:name.trim(), id, period, value, updated:meta.lastupdated};
        const previous = byKey.get(key);
        if (previous && (publicData || JSON.stringify(previous) !== JSON.stringify(row)))
          throw Error("Conflicting duplicate observation");
        byKey.set(key, row);
      }
    }
    // Validate public aggregates too, then exclude them from the country universe.
    const rows=[...byKey.values()].filter(row=>economies.has(row.code));
    if (!rows.length) throw Error("No supported economy observations found");
    return {rows, skipped:skipped+byKey.size-rows.length};
  }
  function setOptions(select, options, preferred) {
    select.replaceChildren(...options.map(([v,l]) => new Option(l,v)));
    if (options.some(([v]) => v === preferred)) select.value = preferred;
  }
  function updateYears() {
    const periods = [...new Set(records.filter(r => r.id === indicator.value).map(r => r.period))].sort().reverse();
    setOptions(year, periods.map(p => [p,p]), year.value);
  }
  function renderEconomyComparison() {
    const selected = records.filter(r => r.id === indicator.value && r.period === year.value);
    const query = search.value.trim().toLowerCase();
    const iso = query.toUpperCase();
    const include = r => economies.has(iso) ? r.code===iso : (r.code+" "+r.name).toLowerCase().includes(query);
    const visible = selected.filter(include);
    renderUpdates(include);
    visible.sort((a,b) => {
      if (sort.value === "name") return a.name.localeCompare(b.name) || a.code.localeCompare(b.code);
      if (a.value === null || b.value === null)
        return a.value === b.value ? a.code.localeCompare(b.code) : a.value === null ? 1 : -1;
      return (sort.value === "asc" ? a.value-b.value : b.value-a.value) || a.code.localeCompare(b.code);
    });
    results.replaceChildren();
    if (!selected.length) { coverage.textContent = ""; return; }
    const unit = indicators[indicator.value][1];
    const available = selected.filter(r => r.value !== null).length;
    coverage.textContent = available + " reported values / " + selected.length +
      (published ? " economies in the snapshot for " : " imported economies for ") + year.value + " · " + visible.length +
      " shown · WDI source update " + selected[0].updated + " · " + unit +
      (published ? ". Latest revisions, separate from historical equity screens." : ". Coverage is limited to the selected files.");
    const table = node("table"), head = node("thead"), hr = node("tr"), body = node("tbody");
    for (const label of ["Economy","ISO code","Reported value (" + unit + ")","Year"]) {
      const th = node("th",label); th.scope = "col"; hr.append(th);
    }
    head.append(hr); table.append(head, body);
    const formatter = new Intl.NumberFormat("en-US",{maximumFractionDigits:2});
    for (const row of visible) {
      const tr = node("tr");
      for (const value of [row.name,row.code,row.value === null ? "Not reported" : formatter.format(row.value),row.period])
        tr.append(node("td",value));
      tr.cells[0].className="wdi-description";
      body.append(tr);
    }
    mountObservationTable(results,table,"Annual economy comparison");
    if (!visible.length) results.append(node("p","No loaded economies match this search."));
  }
  function clear() {
    attempted=true; automatic=false; official.textContent="Load world indicators";
    revision++; previousPublic=null; records = []; loading = false; published = false; official.disabled = false;
    input.value = ""; rights.checked = false; input.disabled = true;
    for (const control of [indicator,year,search,sort]) control.disabled = true;
    indicator.replaceChildren(); year.replaceChildren(); search.value = ""; sort.value = "desc";
    status.textContent = guidance;
    renderEconomyComparison();
    syncResearchControls(true);
    refreshCountryViews();
  }
  rights.addEventListener("change",() => {
    if (!rights.checked) {clear();return;}
    // Giving a local file precedence invalidates a slow automatic response.
    attempted=true;
    if (automatic) {
      revision++; automatic=false; loading=false; official.disabled=false;
      status.textContent="Select a permitted file or load the published snapshot.";
    }
    input.disabled=loading;
  });
  byId("economy-clear").addEventListener("click",clear);
  indicator.addEventListener("change",() => { updateYears(); renderEconomyComparison(); describeScreen(); clearScreen("Comparison changed. Run the screen."); });
  year.addEventListener("change",()=>{ renderEconomyComparison(); describeScreen(); clearScreen("Year changed. Run the screen."); });
  search.addEventListener("input",renderEconomyComparison);
  sort.addEventListener("change",renderEconomyComparison);
  function applyBatch(parsed,publicData) {
    if (published!==publicData) {members.value=""; date.value=report.as_of;}
    previousPublic=published && publicData ? records : null;
    records = parsed.rows;
    published = publicData;
    const ids = [...new Set(records.map(r => r.id))].sort();
    setOptions(indicator,ids.map(id => [id,indicators[id][0]]),publicData && !previousPublic ? "TX.VAL.MRCH.CD.WT" : indicator.value);
    if (publicData && !previousPublic) { year.replaceChildren(); search.value = ""; sort.value = "desc"; }
    updateYears();
    for (const control of [indicator,year,search,sort]) control.disabled = false;
    const absent = Object.keys(indicators).filter(id => !ids.includes(id) && !(id in countryFundamentals)).map(id=>indicators[id][0]);
    status.textContent = (publicData ? "World Bank WDI · " : "Imported ") + records.length + " unique annual observations across " +
      new Set(records.map(r => r.code)).size + " economies and " + ids.length +
      " indicators. Excluded " + parsed.skipped + " aggregate or non-country rows." +
      (publicData ? (absent.length ? " Unavailable: " + absent.join(", ") : "") : " Local only.");
    renderEconomyComparison();
    syncResearchControls(true);
    refreshCountryViews();
  }
  // Reuse the same validated batch across direct Atlas and GP visits. A
  // region picked during the request takes precedence over the default.
  const atlasView=byId("view-atlas"), plotMode=byId("gp-mode");
  function refreshCountryViews() {
    if(atlasView && !atlasView.hidden) {
      const place=byId("atlas-place").value;
      if(place) graphiteGeography.focus(place);
      renderAtlas();
    }
    if(plotMode?.value==="Economics") refreshGraphitePlots();
  }
  if(atlasView) {
    new MutationObserver(()=>{
      if(!atlasView.hidden) openPublished();
    }).observe(atlasView,{attributes:true,attributeFilter:["hidden"]});
  }
  plotMode?.addEventListener("change",()=>{
    if(plotMode.value==="Economics") openPublished();
  });
  function openPublished() {
    if (attempted || loading || rights.checked || records.length || input.files.length) return;
    loadPublished(true);
  }
  // The existing Macro action starts #load-series. Also cover keyboard and
  // in-page navigation when the World Bank panel itself enters the viewport.
  document.addEventListener("click",event=>{
    if (event.target?.id==="load-series") openPublished();
  });
  if ("IntersectionObserver" in window) {
    const observer=new IntersectionObserver(entries=>{
      if (!entries.some(entry=>entry.isIntersecting)) return;
      observer.disconnect();
      openPublished();
    });
    observer.observe(official);
  }
  official.addEventListener("click",()=>loadPublished(false));
  async function loadPublished(auto) {
    if (loading) return;
    attempted=true;automatic=auto;
    const token=++revision;
    loading = true; official.disabled = input.disabled = true;
    status.textContent = "Loading the published World Bank snapshot…";
    try {
      const response=await fetch("./world-indicators.json",{cache:"no-cache",credentials:"omit",redirect:"error",
        referrerPolicy:"no-referrer",mode:"same-origin",signal:AbortSignal.timeout(30000)});
      if(!response.ok || !response.headers.get("Content-Type")?.startsWith("application/json")) throw Error();
      const body=await response.text();
      if (token !== revision) return;
      if (body.length>10000000) throw Error();
      const pages=JSON.parse(body);
      if(!Array.isArray(pages)||pages.length>Object.keys(indicators).length) throw Error();
      const batch=parseFiles(pages,true);
      if(published) {
        const dates=new Map(records.map(r=>[r.id,r.updated]));
        if(batch.rows.some(r=>dates.has(r.id) && r.updated<dates.get(r.id))) throw Error();
      }
      applyBatch(batch,true);
      const dates=[...new Set(batch.rows.map(r=>r.updated))].sort();
      status.textContent+=" Source updated "+dates.join(", ")+".";
      official.textContent="Reload world indicators";
    } catch {
      if(token===revision) status.textContent = "World Bank snapshot unavailable." +
        (records.length ? " Previous valid batch retained." : " Retry with Load world indicators.");
    } finally {
      if(token===revision) { automatic=false; loading = false; official.disabled = false; input.disabled = !rights.checked; }
    }
  }
  input.addEventListener("change",async () => {
    const files = [...input.files], token = ++revision;
    if (!files.length || !rights.checked) return;
    loading = true; official.disabled = input.disabled = true;
    try {
      if (files.length > maxFiles || files.some(f => f.size > maxBytes))
        throw Error("Choose at most 40 JSON files, each up to 2 MB");
      const parsed = parseFiles(await Promise.all(files.map(async f => JSON.parse(await f.text()))));
      if (token !== revision || !rights.checked) return;
      applyBatch(parsed,false);
      official.textContent="Load world indicators";
    } catch (error) {
      if (token === revision) status.textContent = "Import rejected: " + error.message +
        (records.length ? ". Previous valid batch retained." : ".");
    } finally {
      if (token === revision) { loading = false; official.disabled = false; input.disabled = !rights.checked; input.value = ""; }
    }
  });
})();

// Census FT900, Oct 2026. The prior-year comparison was printed in this
// edition too. A null represents the publisher's (-) mark, never an exact 0.
function censusGoodsRows(edition, through, year, period) {
  const invalid = () => {throw Error("Check Census goods edition, period and source values.");};
  const url="https://www.census.gov/foreign-trade/Press-Release/ft900/ft900_2610.pdf";
  const layout=["partner","pdf_page","oct_exports_fas","oct_imports_customs","oct_balance","oct_imports_cif",
    "ytd_exports_fas","ytd_imports_customs","ytd_balance","ytd_imports_cif"];
  if (!edition || edition.source!==url || edition.release!=="2026-12-08" || edition.time!=="13:30 UTC" ||
      edition.scope!=="U.S. Census basis goods, not seasonally adjusted" ||
      edition.exhibits?.["2026"]!=="4" || edition.exhibits?.["2025"]!=="4a" ||
      JSON.stringify(edition.periods)!==JSON.stringify(["October","January–October"]) ||
      JSON.stringify(edition.columns)!==JSON.stringify(layout) ||
      edition.edition!=="CB 26-196 / BEA 26-53" || edition.units!=="USD millions" ||
      !["2025","2026"].includes(year) || !["oct","ytd"].includes(period) ||
      typeof through!=="string" || !/^\d{4}-\d\d-\d\d$/.test(through) ||
      !Number.isFinite(Date.parse(through)) || new Date(through).toISOString().slice(0,10)!==through)
    invalid();
  if (through<edition.release) return null;
  const read=stamp=>{
    const table=edition.tables?.[stamp], partners=new Map();
    const offset=period==="oct" ? 2 : 6, firstPage=stamp==="2026"?55:60;
    if (!Array.isArray(table) || table.length!==234 || table[0]?.[0]!=="TOTAL") invalid();
    for (const entry of table) {
      if (!Array.isArray(entry) || entry.length!==10) invalid();
      const [name,page]=entry;
      if (typeof name!=="string" || !name.trim() || name!==name.trim() || name.length>100 || partners.has(name) ||
          !Number.isInteger(page) || page<firstPage || page>firstPage+3) invalid();
      for (const index of [2,6]) {
        const [x,m,b,c]=entry.slice(index,index+4);
        if ([x,m,b,c].some(v=>v!==null && (!Number.isFinite(v) || !Number.isSafeInteger(v*10))) ||
            [x,m,c].some(v=>v!==null && v<0) || (x!==null && m!==null && b!==null &&
              Math.abs(Math.round(x*10)-Math.round(m*10)-Math.round(b*10))>1)) invalid();
      }
      const [exports,imports,balance,cif]=entry.slice(offset,offset+4);
      partners.set(name,{name,page,exports,imports,balance,cif});
    }
    const world=partners.get("TOTAL");
    if ([...partners.values()].some(row=>row.exports>world.exports || row.imports>world.imports ||
        row.cif>world.cif || (row.cif!==null && row.imports!==null && row.cif<row.imports))) invalid();
    if (!(world?.exports>0 && world.imports>0 && world.cif>0 && Number.isFinite(world.balance))) invalid();
    partners.delete("TOTAL");
    return {partners,world};
  };
  const {partners,world}=read(year);
  const prior=year==="2026"?read("2025"):null;
  const share=(amount,total)=>amount===null?null:100*amount/total;
  const change=(a,b)=>Number.isFinite(a) && Number.isFinite(b)?(Math.round(a*10)-Math.round(b*10))/10:null;
  const compare=row=>{
    const old=row.name==="TOTAL"?prior?.world:prior?.partners.get(row.name);
    return {...row,exportShare:share(row.exports,world.exports),importShare:share(row.imports,world.imports),
      deltaExports:change(row.exports,old?.exports),deltaImports:change(row.imports,old?.imports),
      deltaBalance:change(row.balance,old?.balance),priorPage:old?.page??null};
  };
  return {world:compare(world),rows:Array.from(partners.values(),compare),source:url,release:edition.release,
    year,period,exhibit:year==="2026"?"4":"4a"};
}

// Taiwan MOF Statistics Department, October releases, page 3, tables 4 and 5.
// US$ millions rounded by MOF. The Census comparison for both years is from
// the later Dec 2026 release and is gated by censusGoodsRows before pairing.
function taiwanGoodsMirror(year,period,outbound,usValue) {
  const editions={
    "2025":{id:"11410",known:"2025-11-07",oct:[21135,3799],ytd:[151621,39718]},
    "2026":{id:"11510",known:"2026-11-09",oct:[32933,5358],ytd:[240708,49746]}
  };
  if(!Object.hasOwn(editions,year) || !["oct","ytd"].includes(period) || typeof outbound!=="boolean") return null;
  const item=editions[year],value=item[period][outbound?1:0];
  const source="https://service.mof.gov.tw/public/Data/statistic/trade/news/"+item.id+"/"+item.id+
    "_%E8%8B%B1%E6%96%87%E6%96%B0%E8%81%9E%E7%A8%BF.pdf#page=3";
  // Exporter minus importer in BOTH directions. Subtract in tenths to avoid
  // showing a floating-point residual when the two published values agree.
  const difference=Number.isFinite(usValue) && usValue>=0?
    (outbound?1:-1)*(Math.round(usValue*10)-value*10)/10:null;
  return {source,known:item.known,value,difference,table:outbound?5:4,
    basis:outbound?"Taiwan imports C.I.F.":"Taiwan exports F.O.B."};
}

// Both directions come from the US report. The reverse edge is a different flow,
// never the partner's mirror observation of the selected flow.
function censusBilateralFlow(data,partner,first="exports") {
  if(!data || !Array.isArray(data.rows) || typeof partner!=="string" || !partner.trim() ||
      !["exports","imports"].includes(first)) throw Error("Choose a Census partner and direction.");
  const row=data.rows.find(item=>item.name===partner);
  if(!row) return null;
  const edge=outbound=>{
    const key=outbound?"exports":"imports";
    return {key,from:outbound?"United States":partner,to:outbound?partner:"United States",
      basis:outbound?"Exports F.A.S.":"Imports, customs",
      value:row[key],total:data.world[key],percent:outbound?row.exportShare:row.importShare,
      known:data.release,page:row.page,source:data.source+"#page="+row.page,
      mirror:partner==="Taiwan"?taiwanGoodsMirror(data.year,data.period,outbound,row[key]):null};
  };
  return {focal:"United States",partner,release:data.release,year:data.year,period:data.period,
    exhibit:data.exhibit,worldPage:data.world.page,flows:[edge(first==="exports"),edge(first!=="exports")]};
}

function appendCensusGoodsRelease(host,edition,through) {
  if (!edition) return;
  const body=tn("details"), controls=tn("div",undefined,"monitor-controls");
  body.id="us-census-goods";
  const summary=tn("summary","US goods by partner · Census");
  const output=tn("div"), status=tn("p","","val-note");
  status.setAttribute("role","status");
  const choose=(title,entries)=>{
    const select=tn("select"),label=tn("label",title+" ");
    for (const [value,text] of entries) select.add(new Option(text,value));
    select.setAttribute("aria-label",title);
    label.append(select);controls.append(label);
    return select;
  };
  const year=choose("Trade year",[["2026","2026"],["2025","2025"]]);
  const period=choose("Trade period",[["oct","October"],["ytd","January–October"]]);
  const sort=choose("Order partners by",[["imports","Largest imports"],["exports","Largest exports"],
    ["deficit","Largest deficit"],["surplus","Largest surplus"],["name","Partner A–Z"]]);
  const field=(title,type)=>{
    const el=tn("input"),label=tn("label",title+" ");
    el.type=type; el.setAttribute("aria-label",title);
    label.append(el); controls.append(label);
    return el;
  };
  const find=field("Find partner","search"), day=field("Census publication cutoff","date");
  day.value=day.max=through;
  const pageSize=12;
  let start=0;
  const bilateral=tn("section"), bilateralControls=tn("div",undefined,"monitor-controls");
  bilateral.id="us-census-bilateral-graph";
  bilateral.hidden=true;
  const bilateralStatus=tn("p","","val-note"), bilateralOutput=tn("div");
  bilateralStatus.setAttribute("role","status");
  const partners=tn("select"), label=tn("label","Focal partner ");
  partners.setAttribute("aria-label","Focal partner");
  label.append(partners);
  let first="exports", selected="";
  const toggle=tb("Inspect bilateral flows",()=>{
    bilateral.hidden=!bilateral.hidden;
    toggle.setAttribute("aria-expanded",String(!bilateral.hidden));
    draw();
    if(!bilateral.hidden) partners.focus();
  });
  toggle.setAttribute("aria-controls",bilateral.id);
  toggle.setAttribute("aria-expanded","false");
  const reverse=tb("Reverse direction",()=>{
    first=first==="exports"?"imports":"exports";
    draw();
  });
  partners.onchange=()=>{selected=partners.value;draw();};
  const back=tb("Return to United States",()=>{
    selected="";
    first="exports";
    toggle.click();
    toggle.focus();
  });
  controls.append(toggle,tb("Compare Taiwan reports",()=>{
    find.value="";
    start=0;
    selected="Taiwan";
    first="exports";
    if(bilateral.hidden) toggle.click();
    else draw();
    if(!partners.disabled) partners.focus();
  }));
  bilateralControls.append(label,reverse,back);
  bilateral.append(bilateralControls,bilateralStatus,bilateralOutput);

  function renderBilateral(data,rows,link) {
    if(bilateral.hidden) return;
    if(!rows.length) {
      bilateralStatus.textContent="No partner matches this filter.";
      return;
    }
    if(!rows.some(r=>r.name===selected)) selected=rows[start].name;
    for(const item of rows) partners.add(new Option(item.name,item.name));
    partners.value=selected;
    const flow=censusBilateralFlow(data,selected,first);
    const [focus]=flow.flows;
    reverse.disabled=partners.disabled=false;
    bilateralStatus.textContent=focus.from+" → "+focus.to+" · "+
      (flow.period==="oct"?"October ":"January–October ")+flow.year+
      " · published "+flow.release+" · USD millions";
    // Keep the labels and keyboard controls outside the SVG. Partner names
    // may be long, and a missing observation must not draw a zero-width flow.
    const graph=tn("div",undefined,"monitor-controls");
    const paths=document.createElementNS("http://www.w3.org/2000/svg","svg");
    paths.setAttribute("viewBox","0 0 140 42");
    paths.setAttribute("width","140");
    paths.setAttribute("height","42");
    paths.setAttribute("role","img");
    paths.setAttribute("aria-label",flow.flows.map(e=>e.from+" → "+e.to+" "+
      (e.value===null?"below reporting precision":number(e.value)+" USD million")).join(". "));
    for(const edge of flow.flows) {
      if(edge.value===null) continue;
      const arrow=document.createElementNS(paths.namespaceURI,"path");
      arrow.setAttribute("d",edge.key==="exports"?"M4 12 H135 M127 6 L135 12 L127 18":
        "M136 30 H5 M13 24 L5 30 L13 36");
      arrow.setAttribute("stroke","currentColor");
      arrow.setAttribute("stroke-width",edge===focus?"2":"1");
      if(edge!==focus) arrow.setAttribute("stroke-dasharray","4 3");
      arrow.setAttribute("fill","none");
      paths.append(arrow);
    }
    graph.append(tn("strong",flow.focal),paths,tn("strong",flow.partner));
    bilateralOutput.append(graph,
      tn("p","Solid arrow marks the selected direction. The reverse flow is a separate US measure. "+
        "The US report alone cannot establish a mirror discrepancy.","val-note"),
      terminalTable(["Origin → destination","US basis","Amount","World total","Share","Partner receipt"],
        flow.flows.map(item=>[item.from+" → "+item.to,item.basis,number(item.value),
          number(item.total),pct(item.percent),link("Ex. "+flow.exhibit+" · p. "+item.page,item.page)])),
      link("World denominators · Exhibit "+flow.exhibit,flow.worldPage));
    if(focus.mirror) {
      const ref=(name,url)=>{
        const a=tn("a",name+" ↗");
        a.href=url;a.target="_blank";a.rel="noopener noreferrer";return a;
      };
      const note=tn("p","Taiwan Ministry of Finance · Trade Figures for October "+flow.year+
        " · published "+focus.mirror.known+" at 16:00 UTC+8 · ","val-note");
      note.append(ref("OGDL-Taiwan-1.0","https://www.mof.gov.tw/Eng/singlehtml/1471?cntId=70037")," · ",
        ref("Valuation basis","https://portal.sw.nat.gov.tw/APGA/GA32E"));
      bilateralOutput.append(tn("h4","Same flow reported by both sides · USD millions"),
        terminalTable(["Direction","US report","Taiwan basis","Taiwan report","Exporter − importer","Taiwan source"],
          flow.flows.map(item=>[item.from+" → "+item.to,number(item.value),item.mirror.basis,
            item.mirror.value.toLocaleString("en-US"),delta(item.mirror.difference),
            ref("Table "+item.mirror.table+" · p. 3",item.mirror.source)])),note,
        tn("p","Taiwan figures are rounded to whole millions. Differences use the published amounts and "+
          "can reflect valuation, transit, timing, attribution and revisions. These gaps do not establish misreporting.","val-note"));
    } else {
      bilateralOutput.append(tn("p","No paired report for this partner. Taiwan has paired October and year-to-date reports.","val-note"));
    }
  }

  const prev=tb("Previous partners",()=>{start=Math.max(0,start-pageSize);draw();});
  const next=tb("Next partners",()=>{start+=pageSize;draw();});
  controls.append(prev,next);
  const number=value=>value===null?"(–)":value.toLocaleString("en-US",{minimumFractionDigits:1,maximumFractionDigits:1});
  const delta=value=>value===null?"—":(value>0?"+":"")+number(value);
  const pct=value=>value===null?"—":value>0 && value<0.005?"<0.01%":value.toFixed(2)+"%";
  function draw() {
    output.replaceChildren();
    bilateralOutput.replaceChildren();
    bilateralStatus.textContent="";
    partners.replaceChildren();
    reverse.disabled=partners.disabled=true;
    status.textContent="";
    prev.disabled=next.disabled=true;
    if (!day.value || !day.validity.valid || day.value>through) {
      status.textContent="Choose a Census cutoff through "+through+".";
      return;
    }
    let data;
    try {data=censusGoodsRows(edition,day.value,year.value,period.value);}
    catch {status.textContent="Census edition failed validation. No amounts shown.";return;}
    if (!data) {
      status.textContent="No eligible Census edition at this cutoff.";
      return;
    }
    const other=year.value==="2026", needle=find.value.trim().toLowerCase();
    const key=sort.value==="deficit" || sort.value==="surplus"?"balance":sort.value;
    const rows=data.rows.filter(r=>r.name.toLowerCase().includes(needle)).sort((a,b)=>{
      if (key!=="name") {
        if ((a[key]===null)!==(b[key]===null)) return a[key]===null?1:-1;
        if (a[key]!==b[key]) return (sort.value==="deficit"?1:-1)*(a[key]-b[key]);
      }
      return a.name.localeCompare(b.name,"en");
    });
    if(start>=rows.length) start=0;
    prev.disabled=start===0;
    next.disabled=start+pageSize>=rows.length;
    status.textContent=(period.value==="oct"?"October ":"January–October ")+year.value+
      " · USD millions · Census basis · not seasonally adjusted · "+
      (rows.length?(start+1)+"–"+Math.min(start+pageSize,rows.length)+" of "+rows.length+" partners":
        "No partner matches")+" · published "+data.release+" at 13:30 UTC";
    const link=(label,page)=>{
      const el=tn("a",label+" ↗");
      el.href=data.source+"#page="+page;el.target="_blank";el.rel="noopener noreferrer";return el;
    };
    renderBilateral(data,rows,link);
    const record=r=>[r.name==="TOTAL"?"World":r.name,number(r.exports),pct(r.exportShare),number(r.imports),
      pct(r.importShare),number(r.balance),number(r.cif),
      ...(other?[delta(r.deltaExports),delta(r.deltaImports),delta(r.deltaBalance)]:[]),
      link("Ex. "+data.exhibit+" · p. "+r.page,r.page)];
    output.append(terminalTable(["US partner","Exports F.A.S.","% of exports","Imports, customs","% of imports",
      "Reported balance","Imports C.I.F.",...(other?["Δ exports","Δ imports","Δ balance"]:[]),"Source"],
      [record(data.world),...rows.slice(start,start+pageSize).map(record)]),
      tn("p","US Census Bureau and BEA · CB 26-196 / BEA 26-53 · exports from the US include re-exports. "+
        "The published balance uses customs imports. Directional shares use the corresponding world total. "+
        "Reported figures can differ due to rounding and timing adjustments. (–) means zero or less than half the displayed unit. "+
        "No mirror reports or country concentration are inferred.","val-note"));
    if (other) {
      const note=tn("p","Changes compare the same period in 2025 in this edition, matching exact partner labels only. "+
        "A dash means the comparison is unavailable. ","val-note");
      note.append(link("2025 comparison · Exhibit 4a",60));
      output.append(note);
    }
  }
  const reset=()=>{start=0;draw();};
  for (const select of [year,period,sort]) select.onchange=reset;
  day.oninput=find.oninput=reset;
  body.ontoggle=()=>{if (body.open) draw();};
  body.append(summary,controls,status,bilateral,output);
  host.append(body);
}

async function appendMotorTrade(host,raw,asOf) {
  if (raw===undefined || (asOf<"2026-03-12" && !raw?.editions)) return;
  const section=tn("details"), controls=tn("div",undefined,"monitor-controls");
  const state=tn("p","Checking Census Exhibit 18 values…","val-note");
  state.setAttribute("role","status");
  host.append(state);
  let book;
  try {
    book=await reviewedMotorTrade(raw,asOf);
  } catch {
    state.textContent="Motor trade withheld. Release, labels or amounts could not be verified. "+
      "Use a secure connection and reload the report.";
    return;
  }
  section.id="census-motors";
  const output=tn("div"), note=tn("p","","val-note"), detail=tn("div");
  note.setAttribute("role","status");
  const add=(name,input)=>{
    const label=tn("label",name+" ");
    input.setAttribute("aria-label",name);
    label.append(input);controls.append(label);
    return input;
  };
  function choose(name,options) {
    const element=add(name,tn("select"));
    for (const [value,text] of options) element.add(new Option(text,value));
    return element;
  }
  const day=add("Public through",tn("input"));
  day.type="date";day.max=day.value=asOf;
  const issue=choose("Report month",[]);
  const flow=choose("US flow",[["imports","Imports"],["exports","Exports"]]);
  const group=choose("Product",motorClasses.map((text,i)=>[String(i),text]));
  const period=choose("Period",motorPeriods.map((text,i)=>[String(i),text]));
  const order=choose("Order",[["value","Largest value"],["name","Country A–Z"]]);
  const search=add("Partner",tn("input"));search.type="search";search.placeholder="ISO3 or name";
  const number=n=>n==null?"<0.5":n.toLocaleString("en-US");
  const pct=n=>n==null?"—":n.toFixed(3)+"%";
  let data=null, shown=[], picked="";
  const csv=tb("Export flows",()=>{
    if (data && shown.length) terminalCSV(motorFlowCSV(data,shown),
      "us-motor-"+data.issue.month+"-"+data.flow+".csv");
  });
  controls.append(csv);
  function tableRegion(label,table) {
    table.tabIndex=0;
    table.setAttribute("role","region");
    table.setAttribute("aria-label",label);
    return table;
  }
  function inspect(r) {
    if (!data) return;
    picked=r.partner;
    const route=r.from+" → "+r.to;
    const share=r.value==null?"No exact amount or weight.":number(r.value)+" / "+number(data.total)+
      " = "+pct(r.weight)+" of the US "+data.flow+" total.";
    detail.replaceChildren(tn("p",route+" · "+r.name+" · "+share,"val-note"));
    const history=[];
    for(const old of motorPublications(book,day.value)) {
      for(const col of (period.value==="2"?[2]:[0,1])) {
        if (col>=old.stride) continue;
        const current=new Date(Date.UTC(2026,Number(old.month.slice(-2))-(col===1?1:0),0)).toISOString().slice(0,10);
        if (current!==data.end) continue;
        const i=Number(group.value)*old.stride+col, v=old[flow.value][r.partner][i];
        history.push([connectedLink(old.issue+" ↗",old.source),old.published,motorPeriods[col],number(v),
          number(old[flow.value].World[i]),v==null?"—":pct(100*v/old[flow.value].World[i])]);
      }
    }
    detail.append(tableRegion("Published partner history",terminalTable(
      ["Same period · release","Published ET","Column","USD m","World","Share"],history)));
  }
  function draw(reset=false) {
    note.textContent="";output.replaceChildren();detail.replaceChildren();
    csv.disabled=true;data=null;shown=[];
    try {
      if (!day.value || day.value>asOf || !day.validity.valid) throw Error("Choose a public date through "+asOf+".");
      const editions=motorPublications(book,day.value);
      if(reset) {
        issue.replaceChildren();
        for(const e of editions.slice().reverse()) issue.add(new Option(e.month,e.month));
      }
      if (!editions.length) {note.textContent="No Exhibit 18 edition available by this date.";return;}
      const ytd=issue.value!=="2026-01";
      if (!ytd && period.value==="2") period.value="0";
      period.options[2].disabled=!ytd;
      data=motorFlows(book,day.value,issue.value,flow.value,Number(group.value),Number(period.value));
      if (!data) throw Error("Choose an eligible report month.");
      const q=search.value.trim().toLowerCase();
      shown=data.rows.filter(r=>!q || (r.partner+" "+r.name).toLowerCase().includes(q));
      if(order.value==="name") shown.sort((a,b)=>a.name.localeCompare(b.name,"en"));
      note.textContent=data.start+" – "+data.end+" · "+data.basis+" · USD millions · World "+number(data.total)+
        " · Other "+number(data.other)+" · "+data.quantified+" quantified of "+data.rows.length+" named partners ("+
        pct(data.coverage)+" of World) · "+shown.length+" shown";
      output.append(connectedLink(data.issue.issue+" ↗",data.issue.source),
        tn("span"," · "+data.issue.published+" · US Census Bureau and BEA · Unadjusted","val-note"));
      if(!shown.length) {output.append(tn("p","No matching partner."));return;}
      csv.disabled=false;
      const table=terminalTable(["Direction · inspect","Partner","USD m","Share of World","Weight · 0–100%"],shown.map(r=>{
        const line=tn("span",r.value==null?"<0.5m · no weight":"","motor-weight");
        if(r.weight!=null) {
          const bar=tn("span");
          bar.style.width=r.weight+"%";line.append(bar);
          line.setAttribute("aria-hidden","true");
        }
        return [tb(r.from+" → "+r.to,()=>inspect(r)),r.name,number(r.value),pct(r.weight),line];
      }));
      output.append(tableRegion("US trade by partner",table));
      inspect(shown.find(r=>r.partner===picked)||shown[0]);
    } catch(e) {
      data=null;shown=[];csv.disabled=true;
      issue.replaceChildren();output.replaceChildren();detail.replaceChildren();
      note.textContent=e.message;
    }
  }
  section.append(tn("summary","Motor vehicles and parts · US trade by partner"),controls,note,output,detail,
    tn("p","Published figures are rounded. <0.5 denotes zero or less than half a million. Other is an aggregate. "+
      "Weights use the published world total, including unnamed partners. No HHI, mirror flow or firm relationship is inferred. "+
      "Public cutoff uses the release day. Reviewed 26 Dec 2026.","val-note"));
  section.ontoggle=()=>{if(section.open) draw(!issue.options.length);};
  day.oninput=()=>draw(true);search.oninput=()=>draw();
  for (const control of [issue,flow,group,period,order]) control.onchange=()=>draw();
  state.replaceWith(section);
}

async function appendServiceReleases(host,raw,asOf) {
  if(raw===undefined) return;
  const section=tn("details"), controls=tn("div",undefined,"monitor-controls");
  const state=tn("p","Checking US service trade releases…","val-note"), output=tn("div");
  section.id="service-releases";
  state.setAttribute("role","status");
  section.append(tn("summary","US services trade · partners, categories and revisions"),controls,state,output);
  host.append(section);
  let book;
  try {
    book=await reviewedServiceReleases(raw,asOf);
  } catch {
    state.textContent="Services withheld. Could not verify the release dates, observations and sources. Use a secure connection and reload.";
    return;
  }
  function field(title,tag="select") {
    const label=tn("label",title+" "), input=tn(tag);
    input.setAttribute("aria-label",title);
    label.append(input);
    controls.append(label);
    return input;
  }
  function options(input,items) {
    input.replaceChildren(...items.map(([key,label])=>new Option(label,key)));
  }
  const time=field("Services known through ET","input"), type=field("Breakdown"), edition=field("Publication");
  const product=field("Historical service"), period=field("Service period"), series=field("Review row");
  const view=field("Service view");
  time.type="datetime-local";
  time.max=time.value=asOf+"T00:00";
  const exportButton=tb("Export services CSV",()=>draw("export"));
  controls.append(exportButton,tb("Latest services",()=>{
    time.value=time.max;
    draw("reset");
  }));
  const amount=n=>Number.isSafeInteger(n)?n.toLocaleString("en-US"):n??"—";
  function evidence(row) {
    const cell=tn("div");
    const both=row.exportsSource===row.importsSource;
    for(const [label,url] of both?[["Source",row.exportsSource]]:
        [["Exports",row.exportsSource],["Imports",row.importsSource]]) {
      const link=tn("a",label+" ↗");
      link.href=url;
      link.target="_blank";
      link.rel="noopener noreferrer";
      cell.append(link," ");
    }
    if(row.line) cell.append("Line "+row.line);
    return cell;
  }
  function clear() {
    for(const input of [type,edition,product,period,series,view]) input.replaceChildren();
    product.parentElement.hidden=true;
    view.disabled=true;
  }
  function draw(action) {
    const reset=action==="reset";
    const pick=action==="type" || reset;
    const next=action==="edition" || pick;
    const focus=action==="product" || next;
    output.replaceChildren();
    exportButton.disabled=true;
    try {
      if(report.as_of!==asOf) throw Error("Reopen this report before reviewing services.");
      const through=time.value, eligible=availableServiceReleases(book,asOf,through);
      if(!eligible.length) {
        clear();
        state.textContent="No service trade release is available by this time.";
        return;
      }
      if(reset) options(type,Object.entries(serviceViews)
        .filter(([key])=>eligible.some(e=>e.tables.some(t=>t.kind===key)))
        .map(([key,[label]])=>[key,label]));
      const kind=type.value, editions=eligible.filter(e=>e.tables.some(t=>t.kind===kind));
      if(pick) options(edition,editions.slice().reverse().map(e=>[e.published,
        e.published.slice(0,10)+(e.month?" · "+e.month+" report":" · Annual tables")]));
      const issue=editions.find(e=>e.published===edition.value);
      if(!issue) throw Error("Select an eligible service publication.");
      const tables=issue.tables.filter(t=>t.kind===kind);
      if(next) options(product,tables.map(t=>[t.product,t.product]));
      product.parentElement.hidden=kind!=="detail";
      const table=tables.find(t=>t.product===product.value);
      if(!table) throw Error("Select an available service.");
      if(focus) {
        const previous=[period.value,series.value,view.value];
        const list=table.periods.slice().reverse();
        if(kind==="partner") list.sort((a,b)=>Number(b.includes(" Q"))-Number(a.includes(" Q")));
        options(period,list.map(p=>[p,p+(table.revised.includes(p)?" (R)":"")]));
        options(series,[["","All rows"],...table.rows.map(r=>[r.name,r.name])]);
        options(view,[["current","Selected period"],["history","Period history"],["revisions","Edition history"]]);
        if(action==="product") [period.value,series.value,view.value]=previous;
      }
      view.disabled=!series.value;
      if(view.disabled && action==="series") view.value="current";
      const study=serviceTradeStudy(book,{asOf,through,kind,published:edition.value,
        product:product.value,period:period.value,series:series.value,view:view.value});
      const printed=kind==="partner";
      state.textContent=study.rows.length+(study.rows.length===1?" row":" rows")+" · USA · USD millions · "+
        study.adjustment+" · "+study.publisher+" · "+issue.issue+" · "+serviceViews[kind][1]+" · "+
        issue.published+(issue.month?"":" · Release time unavailable");
      const scope=kind==="detail"?
        "Historical country and service pairs directly reported under the classifications of this edition. All countries and 72 named partners. Date-only publications enter the next day.":
        printed?"Total services for 23 named partners, a residual and overlapping areas. Quarterly updates omit unchanged reprints. Separate seasonal adjustment means country figures need not add to national totals.":
        "US totals and 11 service categories across all partners. Category totals are independently rounded and adjusted. Travel covers all purposes. YTD uses January through the indicated month.";
      output.append(tn("p",scope+" No import required. Select a row to examine periods or earlier editions through the selection.","val-note"));
      const rows=study.rows.map(r=>{
        const title=tn("div");
        title.append(tn("strong",r.name),tn("br"),r.role);
        const publication=tn("div",r.published.slice(0,10));
        publication.append(tn("br"),evidence(r));
        const previous=tn("div",amount(r.change));
        if(r.last) previous.append(tn("br"),"vs "+r.last.period);
        const revision=tn("div",amount(r.revision));
        if(r.earlier) revision.append(tn("br"),"vs "+r.earlier.published.slice(0,10),evidence(r.earlier));
        return [title,r.period+(r.flagged?" (R)":""),amount(r.exports),amount(r.imports),amount(r.balance),
          ...(printed?[amount(r.rounding)]:[]),previous,revision,publication];
      });
      const grid=terminalTable([kind==="category"?"Service":"Partner", "Period","US exports","US imports",
        printed?"Published balance":"Calculated balance",...(printed?["Rounding gap"]:[]),
        "Balance change","Balance revision","Published"],rows);
      grid.tabIndex=0;
      grid.setAttribute("role","region");
      grid.setAttribute("aria-label","US services evidence");
      // Reuse the economy table's local scrolling and unsplit numeric cells.
      grid.querySelector("table").classList.add("wdi-observations");
      grid.querySelectorAll("tbody td:first-child").forEach(cell=>cell.classList.add("wdi-description"));
      output.append(grid,tn("p",printed?
        "Rounding gap = published balance − (rounded exports − rounded imports). n.a. means unavailable. Areas overlap and cannot be added.":
        "Calculated balances subtract rounded imports from rounded exports. Totals come from the source. n.i.e. means not included elsewhere.","val-note"));
      if(kind==="detail") output.append(tn("p","(D) suppressed · (*) between zero and ±$500,000 · 0 reported zero. No net is calculated from a marked value.","val-note"));
      output.append(tn("p","Change compares the preceding period in this edition. Revision compares the same period with its previous available edition. (R) is a printed revision flag. — means no valid comparison. Separate tables cannot identify a country’s share of a national category.","val-note"));
      exportButton.disabled=false;
      if(action==="export") terminalCSV(serviceTradeCSV(study),"us-services-"+kind+"-"+edition.value.slice(0,10)+".csv");
    } catch(error) {
      clear();
      output.replaceChildren();
      exportButton.disabled=true;
      state.textContent=error.message;
    }
  }
  time.oninput=()=>draw("reset");
  for(const [input,event] of [[type,"type"],[edition,"edition"],[product,"product"],[period,"period"],
      [series,"series"],[view,"view"]]) input.onchange=()=>draw(event);
  section.ontoggle=()=>{if(section.open) draw(!type.options.length?"reset":"open");};
  if(section.open) draw("reset");
}

// Only the open graph owns a resize observer. Native controls supply the
// keyboard-accessible names, direction, amounts and selected edge.
function tradeNetworkGraph(host,study,amount,share,inspect) {
  const positive=study.rows.filter(r=>r.weight>0), inbound=study.flow==="imports";
  if(!positive.length) {
    host.append(tn("p","No positive published weights to draw. See the ledger for reported zeros and marks.","val-note"));
    inspect(study.rows[0]);
    return;
  }
  const chart=tn("div"), partners=tn("div"), hub=tn("div"), routes=tn("div");
  chart.setAttribute("role","group");
  const reporter=study.reporter??"United States";
  chart.setAttribute("aria-label",inbound?"Partners to "+reporter:reporter+" to partners");
  const outer="minmax(0,1.5fr)", inner="minmax(0,1fr)";
  Object.assign(chart.style,{display:"grid",alignItems:"center",marginBlock:"12px",
    gridTemplateColumns:(inbound?outer:inner)+" clamp(36px,18%,160px) "+(inbound?inner:outer)});
  Object.assign(partners.style,{display:"grid",gap:"6px",minWidth:"0"});
  Object.assign(hub.style,{padding:"8px 4px",border:"1px solid var(--accent)",borderRadius:"6px",
    textAlign:"center",overflowWrap:"anywhere"});
  hub.append(tn("strong",reporter),tn("br"),study.flow);
  Object.assign(routes.style,{position:"relative",alignSelf:"stretch"});
  chart.append(inbound?partners:hub,routes,inbound?hub:partners);
  const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg");
  svg.setAttribute("aria-hidden","true");
  Object.assign(svg.style,{position:"absolute",inset:"0",width:"100%",height:"100%",pointerEvents:"none"});
  routes.append(svg);
  const controls=tn("div",undefined,"monitor-controls"), range=tn("p",undefined,"val-note");
  range.setAttribute("aria-live","polite");
  const size=6, previous=tb("Previous links",()=>show(first-size)), next=tb("Next links",()=>show(first+size));
  controls.append(previous,next);
  if(positive.length<=size) controls.style.display="none";
  host.append(range,chart,controls);
  let first=0, active, page=[];
  function connect() {
    const box=routes.getBoundingClientRect(), h=hub.getBoundingClientRect(), w=box.width;
    if(!w || !box.height) return;
    svg.setAttribute("viewBox","0 0 "+w+" "+box.height);
    svg.replaceChildren();
    for(const [i,r] of page.entries()) {
      const node=partners.children[i].getBoundingClientRect();
      const a=node.top+node.height/2-box.top, b=h.top+h.height*(i+1)/(page.length+1)-box.top;
      const [start,end]=inbound?[a,b]:[b,a];
      const path=document.createElementNS(ns,"path"), tip=document.createElementNS(ns,"polygon");
      const color=r===active?"var(--text)":"var(--steel)";
      path.setAttribute("fill","none");
      path.setAttribute("stroke",color);
      path.setAttribute("stroke-width",String(0.8+Math.sqrt(r.weight)));
      path.setAttribute("d","M0 "+start+" C"+w*.48+" "+start+" "+w*.52+" "+end+" "+(w-6)+" "+end);
      tip.setAttribute("fill",color);
      tip.setAttribute("points",[(w-7)+","+(end-4),w+","+end,(w-7)+","+(end+4)].join(" "));
      svg.append(path,tip);
    }
  }
  function pick(row) {
    active=row;
    for(const [i,button] of Array.from(partners.children).entries()) {
      button.setAttribute("aria-pressed",String(page[i]===row));
      button.style.borderColor=page[i]===row?"var(--accent)":"";
    }
    connect();
    inspect(row);
  }
  function show(offset,row) {
    first=offset;
    page=positive.slice(first,first+size);
    previous.disabled=first===0;
    next.disabled=first+size>=positive.length;
    range.textContent="Positive links "+(first+1)+"–"+(first+page.length)+" of "+positive.length+
      " · Width follows the square root of the World share. "+
      (study.graphHint??"Choose a partner to see both US flows.");
    partners.replaceChildren(...page.map(r=>{
      const button=tb(r.name,()=>pick(r));
      Object.assign(button.style,{display:"block",padding:"7px",whiteSpace:"normal",
        overflowWrap:"anywhere",width:"100%",minWidth:"0",minHeight:"44px"});
      button.append(tn("br"),tn("strong",share(r.weight))," · "+amount(r.value)+(study.unitSuffix??"m"));
      return button;
    }));
    pick(row??page[0]);
  }
  show(0);
  const observer=new ResizeObserver(connect);
  for(const node of [routes,partners,hub]) observer.observe(node);
  return {disconnect:()=>observer.disconnect(),select(row) {
    const index=positive.indexOf(row);
    if(index<0 || page.includes(row)) pick(row);
    else show(size*Math.floor(index/size),row);
  }};
}

function appendPublishedTradeNetwork(host) {
  const asOf=report.as_of;
  if(!report.census_goods && !report.motor_trade && !report.service_releases?.length) return;
  const section=tn("details"), controls=tn("div",undefined,"monitor-controls");
  const state=tn("p","Reviewing US trade sources…","val-note"), output=tn("div");
  section.id="published-trade-network";
  state.setAttribute("role","status");
  section.append(tn("summary","US trade network · follow a product by partner"),state);
  host.append(section);
  let book,observer,loading=false;
  section.ontoggle=async()=>{
    observer?.disconnect();
    if(!section.open || loading) return;
    if(!book) {
      loading=true;
      try {
        book=await reviewedTradeNetwork({goods:report.census_goods,motor:report.motor_trade,
          service:report.service_releases},asOf);
      } catch(error) {
        state.textContent=error.message;
        return;
      } finally { loading=false; }
      setup();
    }
    if(section.open) draw(source.value?"open":"reset");
  };
  let time,source,issue,product,period,flow,query,download;
  function options(input,items) {
    input.replaceChildren(...items.map(([key,label])=>new Option(label,key)));
  }
  function setup() {
    const field=(title,tag="select")=>{
      const label=tn("label",title+" "),input=tn(tag);
      input.setAttribute("aria-label",title);
      label.append(input);
      controls.append(label);
      return input;
    };
    time=field("Network known through ET","input");
    time.type="datetime-local";
    time.value=time.max=asOf+"T00:00";
    source=field("Trade source");
    issue=field("Source issue");
    product=field("Trade product");
    period=field("Trade window");
    flow=field("Direction of US trade");
    query=field("Find a trade partner","input");
    query.type="search";
    query.maxLength=120;
    download=tb("Export network CSV",()=>draw("export"));
    controls.append(download,tb("Latest network",()=>{time.value=time.max;draw("reset");}));
    time.oninput=()=>draw("reset");
    source.onchange=()=>draw("source");
    issue.onchange=()=>draw("issue");
    product.onchange=period.onchange=flow.onchange=query.oninput=()=>draw("filter");
    if(book.withheld.length) section.append(tn("p","Could not verify these tables. Withheld "+
      book.withheld.join(", ")+". Reopen the original report over a secure connection.","val-note"));
    section.insertBefore(controls,state);
    section.append(output);
  }
  function link(title,url) {
    const a=tn("a",title+" ↗");
    a.href=url;
    a.target="_blank";
    a.rel="noopener noreferrer";
    return a;
  }
  function render(study) {
    const s=study, n=s.rows.length;
    const amount=value=>value.toLocaleString("en-US",{minimumFractionDigits:s.precision,maximumFractionDigits:s.precision});
    const price=r=>r.value===null?r.mark:amount(r.value);
    const share=w=>w===null?"—":w>0 && w<.001?"<0.001%":w.toFixed(3)+"%";
    const reverse=s.flow==="imports"?"exports":"imports";
    state.textContent=n+" of "+s.totalRows+" named partners · "+s.publisher+" · "+s.issue+
      " · Published "+s.published+(s.published.length===10?" · Release time unavailable":"");
    const summary=tn("p");
    summary.append(tn("strong",s.product+" · US "+s.flow+" · "+amount(s.world)+"m USD"),
      " · ",link("World total",s.worldSource),tn("br"),s.start+" – "+s.end+" · "+s.scope+" · "+s.basis);
    output.append(summary,tn("p","Weights divide by the published US total for the same direction, product and period. "+
      "Filtering leaves this denominator unchanged. Figures are rounded. Country and territory flows provide no evidence of firm relationships.","val-note"));
    const detail=s.kind==="service"?
      "Annual country and service pairs only. The day-only issue enters the following day. (D) suppressed · (*) between zero and ±$500,000 · 0 reported zero.":
      s.kind==="motor"?
      "Motor products are part of all goods. Named partner lists differ by direction. World includes Other. (-) means zero or below $500,000.":
      "All goods include motor products. Timing adjustments and rounding can separate World from named partners. (-) means zero or below $50,000.";
    output.append(tn("p",detail+" Keep overlapping products, geographies and reporting windows separate. No import required.","val-note"));
    if(!n) {
      output.append(tn("p","No partner matches this search and direction."));
      return;
    }
    const graph=tn("div"), focus=tn("div");
    focus.setAttribute("aria-live","polite");
    output.append(graph,focus);
    function inspect(row) {
      focus.replaceChildren();
      const explain=(r,world,basis,source)=>{
        const p=tn("p");
        if(!r) p.append("US "+reverse+" · Outside named list. No partner amount or weight.");
        else p.append(tn("strong",r.from+" → "+r.to)," · ",r.value===null?r.mark:
          amount(r.value)+" / "+amount(world)+" = "+share(r.weight)," · "+r.confidence+" · ",
          link(r.line?"Line "+r.line:"Partner",r.source));
        p.append(" · "+basis+" · ",link("World "+amount(world)+"m USD",source));
        return p;
      };
      focus.append(explain(row,s.world,s.basis,s.worldSource),
        explain(row.reverse,s.oppositeWorld,s.oppositeBasis,s.oppositeSource));
    }
    observer=tradeNetworkGraph(graph,s,amount,share,inspect);
    const ledger=terminalTable(["Partner","US "+s.flow+" · USD m","World share","Confidence","US "+reverse+" · USD m",
      "Reverse share","Evidence"],s.rows.map(r=>{
      const button=tb(r.name+(r.code?" · "+r.code:""),()=>{
        if(observer) observer.select(r);
        else inspect(r);
        focus.scrollIntoView({block:"nearest"});
      });
      Object.assign(button.style,{whiteSpace:"normal",textAlign:"left"});
      return [button,price(r),share(r.weight),r.confidence,r.reverse?price(r.reverse):"Outside named list",
        r.reverse?share(r.reverse.weight):"—",link(r.line?"Line "+r.line:"Source",r.source)];
    }));
    ledger.style.maxHeight="28rem";
    ledger.tabIndex=0;
    ledger.setAttribute("role","region");
    ledger.setAttribute("aria-label","Trade network ledger");
    ledger.querySelector("table").classList.add("wdi-observations");
    ledger.querySelectorAll("tbody td:first-child").forEach(cell=>cell.classList.add("wdi-description"));
    output.append(tn("p","Both directions use US reports. A reverse flow is a separate transaction direction. "+
      "A mirror report would require evidence from the other reporter. The CSV includes every matching ledger row.","val-note"),ledger);
    download.disabled=false;
  }
  function draw(action) {
    observer?.disconnect();
    output.replaceChildren();
    download.disabled=true;
    const clear=()=>{for(const input of [source,issue,product,period,flow]) input.replaceChildren();};
    try {
      if(report.as_of!==asOf) throw Error("Reopen this report before reviewing trade.");
      const through=time.value, editions=tradeNetworkEditions(book,through);
      if(!editions.length) {
        clear();
        state.textContent="No eligible published trade network at this time.";
        return;
      }
      const reset=action==="reset", select=reset || action==="source";
      if(reset) {
        options(source,publicTradeScopes.filter(([key])=>editions.some(e=>e.kind===key)));
        options(flow,[["imports","Imports to US"],["exports","Exports from US"]]);
      }
      const kind=source.value, available=editions.filter(e=>e.kind===kind);
      if(select) {
        query.value="";
        options(issue,available.map(e=>[e.published,e.published.slice(0,10)+" · "+e.label]));
      }
      const edition=available.find(e=>e.published===issue.value);
      if(!edition) throw Error("Select an eligible trade issue.");
      if(select || action==="issue") {
        const prior=product.value;
        options(product,edition.products.map(p=>[p,p]));
        if(!select && edition.products.includes(prior)) product.value=prior;
        options(period,edition.periods.map(p=>[p,p]));
      }
      const result=tradeNetworkStudy(book,{through,kind,published:issue.value,
        product:product.value,period:period.value,flow:flow.value,query:query.value});
      render(result);
      if(action==="export" && result.rows.length) terminalCSV(tradeNetworkCSV(result),
        "us-network-"+kind+"-"+result.flow+"-"+result.published.slice(0,10)+".csv");
    } catch(error) {
      observer?.disconnect();
      output.replaceChildren();
      clear();
      state.textContent=error.message;
    }
  }
}

function appendCrudeImports(host,raw,asOf) {
  if(raw===undefined || (Array.isArray(raw) && !raw.length && asOf<="2026-03-12")) return;
  const section=tn("details"), controls=tn("div",undefined,"monitor-controls");
  const state=tn("p","Reviewing crude import sources…","val-note"), output=tn("div");
  section.id="published-crude-imports";
  state.setAttribute("role","status");
  section.append(tn("summary","US crude oil imports · supplier shares by volume and value"),state);
  host.append(section);
  let book,observer,loading=false;
  section.ontoggle=async()=>{
    observer?.disconnect();
    if(!section.open || loading) return;
    if(!book) {
      loading=true;
      try {
        book=await reviewedCrudeTrade(raw,asOf);
      } catch {
        state.textContent="Crude trade withheld. Verify the original Exhibit 17a editions in a secure report.";
        return;
      } finally { loading=false; }
      section.insertBefore(controls,state);
      section.append(output);
    }
    if(section.open) draw(issue.value?"open":"reset");
  };
  function field(title,tag="select") {
    const label=tn("label",title+" "),input=tn(tag);
    input.setAttribute("aria-label",title);
    label.append(input);
    controls.append(label);
    return input;
  }
  const time=field("Crude known through ET","input"), issue=field("Crude issue"), period=field("Crude period");
  const measure=field("Crude chart measure"), role=field("Crude geography"), query=field("Find a crude supplier or area","input");
  time.type="datetime-local";
  time.value=time.max=asOf+"T00:00";
  query.type="search";
  query.maxLength=120;
  const download=tb("Export crude CSV",()=>draw("export"));
  controls.append(download,tb("Latest crude imports",()=>{time.value=time.max;draw("reset");}));
  time.oninput=()=>draw("reset");
  issue.onchange=()=>draw("issue");
  period.onchange=measure.onchange=role.onchange=query.oninput=()=>draw("filter");
  const amount=value=>value.toLocaleString("en-US");
  const share=w=>w===null?"—":w>0 && w<.001?"<0.001%":w.toFixed(3)+"%";
  function panelTable(title,heads,rows) {
    const grid=terminalTable(heads,rows);
    grid.tabIndex=0;
    grid.setAttribute("role","region");
    grid.setAttribute("aria-label",title);
    grid.querySelector("table").classList.add("wdi-observations");
    grid.querySelectorAll("tbody td:first-child").forEach(cell=>cell.classList.add("wdi-description"));
    output.append(grid);
    return grid;
  }
  function render(s) {
    const n=s.rows.length;
    state.textContent=n+" of 31 source rows · "+s.start+" – "+s.end+" · US Census Bureau and BEA · "+
      s.issue+" · Published "+s.published;
    const headline=tn("p"), link=tn("a","Exhibit 17a · p. "+s.source.split("#page=")[1]+" ↗");
    link.href=s.source;
    link.target="_blank";
    link.rel="noopener noreferrer";
    headline.append(tn("strong","US crude oil imports · "+s.active.label+" · "+
      amount(s.active.total)+" "+s.active.unit)," · ",link);
    output.append(headline,tn("p","Unadjusted Census basis. Each percentage divides by total US crude imports "+
      "for that measure in the selected period and edition. Coverage sums only quantified named countries before filters. "+
      "It measures their share of imports. Domestic consumption and company exposure are outside this table.","val-note"));
    panelTable("US crude import coverage",["Measure","Unit","US total","Countries quantified","Named sum","Coverage"],
      s.columns.map(c=>[c.label,c.unit,amount(c.total),c.quantified+" of "+c.named,amount(c.sum),share(c.share)]));
    output.append(tn("p","CIF includes cost, insurance and freight. Values are rounded. (-) means zero or below "+
      "500 barrels or $500, according to the unit. A mark receives no calculated weight. Areas overlap countries. "+
      "Each Other row belongs to its printed area. All Other Countries is a separate residual.","val-note"));
    if(!n) {
      output.append(tn("p","No published row matches these filters."));
      return;
    }
    const graph=tn("div"), focus=tn("p"), countries=s.rows.filter(r=>r.role==="Country")
      .sort((a,b)=>(b.value??-1)-(a.value??-1) || a.name.localeCompare(b.name));
    focus.setAttribute("aria-live","polite");
    output.append(graph,focus);
    function inspect(r) {
      const x=r.value===null?"(-) · No weight":amount(r.value)+" / "+amount(s.active.total)+" = "+share(r.weight);
      focus.replaceChildren(tn("strong",r.name+" → United States")," · "+s.active.label+" · "+
        s.active.unit+" · "+x+" · "+r.confidence);
    }
    if(countries.length) observer=tradeNetworkGraph(graph,{rows:countries,flow:"imports",
      graphHint:"Choose a supplier to see its import weight.",unitSuffix:" "+s.active.unit},amount,share,inspect);
    else graph.append(tn("p","Only named suppliers have country links. Totals and residuals stay in the ledger.","val-note"));
    const grid=panelTable("Crude import ledger",["Geography",
      ...s.columns.flatMap(c=>[c.label+" · "+c.unit,"% of "+c.label.toLowerCase()])],s.rows.map(r=>{
      const title=tn("div");
      if(r.role==="Country") {
        const button=tb(r.name,()=>{
          if(observer) observer.select(r);
          else inspect(r);
          focus.scrollIntoView({block:"nearest"});
        });
        button.style.whiteSpace="normal";
        title.append(button);
      } else title.append(tn("strong",r.name));
      title.append(tn("br"),r.role+(r.area && r.area!==r.name?" · "+r.area:""));
      return [title,...r.cells.flatMap(cell=>[cell.value===null?cell.mark:amount(cell.value),share(cell.weight)])];
    }));
    grid.style.maxHeight="28rem";
    output.append(tn("p","The CSV includes all matching rows and all three measures with their denominators, "+
      "country coverage and original source. Filters preserve the totals. The release does not identify specific firms, "+
      "shipments or reverse exports. No import file required.","val-note"));
    download.disabled=false;
  }
  function draw(action) {
    observer?.disconnect();
    observer=null;
    output.replaceChildren();
    download.disabled=true;
    const clear=()=>{for(const input of [issue,period,measure,role]) input.replaceChildren();};
    try {
      if(report.as_of!==asOf) throw Error("Reopen this report before reviewing crude trade.");
      const through=time.value, eligible=availableServiceReleases(book,asOf,through);
      if(!eligible.length) {
        clear();
        state.textContent="No crude import release is available by this time.";
        return;
      }
      if(action==="reset") {
        query.value="";
        issue.replaceChildren(...eligible.slice().reverse().map(r=>
          new Option(r.published.slice(0,10)+" · "+r.month+" report",r.published)));
        measure.replaceChildren(...crudeMeasures.map(([key,label])=>new Option(label,key)));
        role.replaceChildren(new Option("All reported rows",""),new Option("Named suppliers","Country"),
          new Option("Area totals","Area"),new Option("Residuals","Residual"),new Option("US total","US total"));
      }
      const edition=eligible.find(r=>r.published===issue.value);
      if(!edition) throw Error("Select an eligible crude publication.");
      if(action==="issue" || action==="reset") period.replaceChildren(...edition.periods.map(p=>new Option(p,p)));
      const s=crudeImportStudy(book,{asOf,through,published:issue.value,period:period.value,
        measure:measure.value,role:role.value,query:query.value});
      render(s);
      if(action==="export" && s.rows.length) terminalCSV(crudeImportCSV(s),
        "us-crude-imports-"+s.published.slice(0,10)+".csv");
    } catch(error) {
      observer?.disconnect();
      output.replaceChildren();
      clear();
      state.textContent=error.message;
    }
  }
}

function appendTaiwanTrade(host,raw,asOf) {
  if(raw===undefined || (Array.isArray(raw) && !raw.length && asOf<="2026-04-16")) return;
  const section=tn("details"), controls=tn("div",undefined,"monitor-controls");
  const state=tn("p","Checking Taiwan trade releases…","val-note"), output=tn("div");
  section.id="taiwan-trade";
  state.setAttribute("role","status");
  section.append(tn("summary","Taiwan trade · products, partners and concentration"),state);
  host.append(section);
  let book,observer,loading=false;
  section.ontoggle=async()=>{
    observer?.disconnect();
    if(!section.open || loading) return;
    if(!book) {
      loading=true;
      try {
        book=await reviewedTaiwanTrade(raw,asOf,report.census_goods);
      } catch {
        state.textContent="Taiwan figures withheld. Check the release dates, values and source labels in a secure report.";
        return;
      } finally { loading=false; }
      section.insertBefore(controls,state);
      section.append(output);
    }
    if(section.open) draw(issue.value?"open":"reset");
  };
  function field(title,tag="select") {
    const label=tn("label",title+" "),input=tn(tag);
    input.setAttribute("aria-label",title);
    input.style.maxWidth=label.style.maxWidth="100%";
    input.style.minWidth=label.style.minWidth="0";
    label.append(input);
    controls.append(label);
    return input;
  }
  const time=field("Taiwan known through ET","input"), issue=field("Taiwan publication");
  const flow=field("Taiwan direction"), product=field("Taiwan product"), period=field("Taiwan period");
  const query=field("Taiwan partner or group","input");
  time.type="datetime-local";
  time.value=time.max=asOf+"T00:00";
  query.type="search";
  query.maxLength=120;
  const download=tb("Export Taiwan CSV",()=>draw("export"));
  controls.append(download,tb("Latest Taiwan trade",()=>{time.value=time.max;draw("reset");}));
  time.oninput=()=>draw("reset");
  issue.onchange=()=>draw("issue");
  flow.onchange=()=>draw("flow");
  period.onchange=product.onchange=query.oninput=()=>draw("filter");
  const amount=n=>n.toLocaleString("en-US");
  const share=w=>w===null?"—":w>0 && w<.001?"<0.001%":w.toFixed(3)+"%";
  const price=r=>r.value===null?r.mark:amount(r.value);
  function link(title,url) {
    const a=tn("a",title+" ↗");
    a.href=url;
    a.target="_blank";
    a.rel="noopener noreferrer";
    return a;
  }
  function render(s) {
    const c=s.stats;
    state.textContent=s.rows.length+" of "+s.count+" reported rows · "+s.title+" · Released "+s.published+
      (s.detail?" · Day only. Available from the following day.":" · 03:00 ET on the release date.");
    const head=tn("p"), credit=tn("p",undefined,"val-note");
    head.append(tn("strong","Taiwan "+s.flow+" · "+s.product+" · "+amount(s.total)+" "+s.unit),
      tn("br"),s.start+" – "+s.end+" · "+s.basis,tn("br"),
      link("Table "+s.table+(s.pair?" · pair "+s.pair:""),s.page)," · ",
      link("Total · Table "+s.totalTable,s.control)," · ",link("Publication",s.source));
    credit.append(s.attribution," · ",link(s.license,s.terms),tn("br"),s.notice);
    output.append(head,tn("p",s.detail?
      "Detailed monthly tables. The 40 named partners differ by direction. Product definitions can overlap. "+
      "The full-width dash － means zero or unavailable and receives no calculated weight.":
      "All-goods summary. The ministry lists three individual partners alongside groups. Groups can overlap other breakdowns and are excluded from country concentration.","val-note"));
    const coverage=tn("p");
    coverage.append(tn("strong","Named coverage "+share(c.coverage)),
      " · "+c.stated+" of "+c.count+" named economies quantified · "+amount(c.sum)+" / "+amount(s.total)+
      " "+s.unit,tn("br"),"Total less quantified countries "+amount(c.unassigned)+
      " · Other Countries "+(s.residual?price(s.residual):"not separately reported"));
    const bounds=tn("p");
    bounds.append(tn("strong","Country HHI range "+amount(c.lower)+"–"+amount(c.upper)),
      " · Named contribution "+c.namedHHI.toFixed(2)+" points");
    output.append(coverage,bounds,tn("p","Weights use the full Taiwan total for this product, flow and period. "+
      "Filters preserve the denominator and concentration. The Herfindahl–Hirschman Index sums squared percentage shares. "+
      "The lower bound uses the smallest named shares allowed by rounding. The upper bound allows all remaining trade to sit with one economy. "+
      "Neither a company relationship nor consumption dependence can be inferred.","val-note"));
    if(!s.rows.length) {
      output.append(tn("p","No geography matches in this table."),credit);
      return;
    }
    const graph=tn("div"), focus=tn("p");
    focus.setAttribute("aria-live","polite");
    output.append(graph,focus);
    const countries=s.rows.filter(r=>r.role==="Country or territory")
      .sort((a,b)=>(b.value??-1)-(a.value??-1) || a.name.localeCompare(b.name));
    function inspect(row) {
      focus.replaceChildren(tn("strong",row.from+" → "+row.to)," · ",
        row.value===null?row.mark+" · No weight":price(row)+" / "+amount(s.total)+" = "+share(row.weight),
        " · "+s.unit+" · "+row.confidence);
    }
    if(countries.length) observer=tradeNetworkGraph(graph,{rows:countries,flow:s.flow,reporter:"Taiwan",
      graphHint:"Choose a partner to see its share.",unitSuffix:" "+s.unit},amount,share,inspect);
    else graph.append(tn("p","Aggregates stay in the ledger. Only individual partners have links.","val-note"));
    const us=countries.find(r=>r.mirror);
    if(us) {
      const x=us.mirror, mirror=tn("p");
      mirror.append(tn("strong","U.S.A. · same direction from two reporters"),tn("br"),
        "Taiwan "+s.basis+" "+price(us)+" · "+x.basis+" "+amount(x.value)+gapLabel(x.gap),tn("br"),
        link("US Census Bureau and BEA · "+x.issue,x.source)," · Published "+x.published);
      output.append(mirror,tn("p","Valuation, origin, final destination, transit, re-exports, timing and rounding can explain differences. "+
        "A gap alone cannot establish misreporting.","val-note"));
    } else output.append(tn("p","No eligible matching foreign report for these rows. Opposite-direction trade is a different flow.","val-note"));
    const grid=terminalTable(["Partner or group",s.unit,"Share of total",...(s.detail?[]:["Published share"]),"Evidence"],s.rows.map(r=>{
      const title=tn("div");
      if(r.from) {
        const button=tb(r.name,()=>{
          if(observer) observer.select(r);
          else inspect(r);
          focus.scrollIntoView({block:"nearest"});
        });
        button.style.whiteSpace="normal";
        title.append(button);
      } else title.append(tn("strong",r.name));
      if(r.original) title.append(tn("br"),r.original);
      title.append(tn("br"),r.role);
      return [title,price(r),share(r.weight),...(s.detail?[]:[r.reported===null?"—":r.reported.toFixed(1)+"%"]),
        link("Table "+(!s.detail && r.role==="Total"?1:s.table),!s.detail && r.role==="Total"?s.control:s.page)];
    }));
    grid.tabIndex=0;
    grid.style.maxHeight="28rem";
    grid.setAttribute("role","region");
    grid.setAttribute("aria-label","Taiwan partner ledger");
    grid.querySelector("table").classList.add("wdi-observations");
    grid.querySelectorAll("tbody td:first-child").forEach(cell=>cell.classList.add("wdi-description"));
    output.append(grid,tn("p","The CSV includes all matching rows, public cutoffs, source receipts and unfiltered weights. "+
      "These dated releases may be revised. No private import required.","val-note"),credit);
    download.disabled=false;
    function gapLabel(gap) {
      return " · Exporter less importer "+(gap>0?"+":"")+gap.toLocaleString("en-US",
        {minimumFractionDigits:1,maximumFractionDigits:1})+" USD millions";
    }
  }
  function draw(action) {
    observer?.disconnect();
    observer=null;
    output.replaceChildren();
    download.disabled=true;
    const clear=()=>{for(const field of [issue,period,product,flow]) field.replaceChildren();};
    try {
      if(report.as_of!==asOf) throw Error("Reopen this report before reviewing Taiwan trade.");
      const through=time.value, choices=taiwanTradeIssues(book,through);
      if(!choices.length) {
        clear();
        state.textContent="No eligible Taiwan edition by this time.";
        return;
      }
      const reset=action==="reset";
      if(reset) {
        issue.replaceChildren(...choices.slice().reverse().map(r=>new Option(r.month+
          (r.published.length===10?" · Products by country":" · All-goods summary"),r.published)));
        flow.replaceChildren(new Option("Exports from Taiwan","exports"),new Option("Imports to Taiwan","imports"));
      }
      const selected=choices.find(r=>r.published===issue.value);
      if(!selected) throw Error("Choose a public Taiwan edition.");
      if(reset || action==="issue") {
        query.value="";
        period.replaceChildren(...selected.periods.map(p=>new Option(p,p)));
      }
      if(reset || action==="issue" || action==="flow") {
        const old=product.value, names=selected[flow.value].products.map(p=>p.name);
        product.replaceChildren(...names.map(v=>new Option(v,v)));
        if(action==="flow") {
          if(names.includes(old)) product.value=old;
          else {
            product.prepend(new Option("Select another product",""));
            product.value="";
          }
        }
      }
      if(!product.value) {
        state.textContent="The previous product is absent from this direction. Choose a reported product.";
        return;
      }
      const result=taiwanTradeStudy(book,{through,published:issue.value,period:period.value,
        flow:flow.value,product:product.value,query:query.value});
      render(result);
      if(action==="export" && result.rows.length) terminalCSV(taiwanTradeCSV(result),
        "taiwan-"+result.flow+"-"+result.published.slice(0,10)+".csv");
    } catch(error) {
      observer?.disconnect();
      output.replaceChildren();
      clear();
      state.textContent=error.message;
    }
  }
}

function initCountryEdges(anchor,countries,viewTotals) {
  const panel=tn("section",undefined,"health-section"), controls=tn("div",undefined,"monitor-controls");
  panel.id="country-edges";
  const file=tn("input"), day=tn("input"), status=tn("p"), host=tn("div");
  status.setAttribute("role","status");
  file.type="file";
  file.accept=".json";
  day.type="date";
  day.max=day.value=report.as_of;
  for(const [label,input] of [["Trade JSON ",file],["Known through ",day]]) {
    const group=tn("label",label);
    group.append(input);
    controls.append(group);
  }
  const number=v=>Number.isFinite(v)?v.toLocaleString("en-US",{maximumFractionDigits:3}):"—";
  let data=null,version=0;
  function draw() {
    host.replaceChildren();
    status.textContent="";
    if (!data) return;
    try {
      if (!day.validity.valid) throw Error("Choose a day through "+report.as_of+".");
      const {edges,sum,total,hhi,coverage}=countryEdges(data,day.value,countries);
      if (!edges.length) {status.textContent="No reported partners known by this date.";return;}
      status.textContent=[data.reporter,data.flow,data.edition,data.product,data.start+" to "+data.end,
        "USD "+number(sum)+" reported / "+(total===null?"no documented denominator":number(total)+" total"),
        "Partner coverage "+(coverage.partnerSharePct===null?"unavailable":number(coverage.partnerSharePct)+"%"),
        "Partner HHI "+number(hhi), edges.length+" eligible partners", coverage.datedOut+" excluded by cutoff",
        "mirrors "+coverage.mirrorCompared+"/"+edges.length,
        "Matched exports − imports (USD) "+number(coverage.mirrorDifference)].join(" · ");
      if(total!==null) host.append(tn("p","Total source · "+data.total.evidence+" · "+data.total.known));
      const route=e=>e.from+" → "+e.to;
      const shown=edges.slice(0,8), height=shown.length*26, mid=height/2;
      const graph=document.createElementNS("http://www.w3.org/2000/svg","svg");
      graph.setAttribute("viewBox","0 0 460 "+height);
      graph.setAttribute("width","460");
      graph.style.maxWidth="100%";
      graph.style.height="auto";
      graph.setAttribute("height",height);
      graph.setAttribute("role","img");
      graph.setAttribute("aria-label","Largest "+shown.length+" reported country flows by value. Exact figures follow.");
      function glyph(tag,attrs,text) {
        const el=document.createElementNS(graph.namespaceURI,tag);
        for (const [key,value] of Object.entries(attrs)) el.setAttribute(key,value);
        if (text) el.textContent=text;
        graph.append(el);
      }
      const incoming=data.flow==="import";
      const label=(x,y,t)=>glyph("text",{x,y:y+4,fill:"currentColor","font-size":13},t);
      label(incoming?410:4,mid,data.reporter);
      for (const [i,e] of shown.entries()) {
        const y=13+26*i, start=incoming?y:mid, end=incoming?mid:y;
        const x=incoming?108:45;
        label(incoming?4:346,y,e.partner+"  "+(e.weight===null?"—":number(e.weight)+"%"));
        glyph("path",{d:"M"+x+" "+start+" C216 "+start+" 216 "+end+" "+(x+275)+" "+end,
          stroke:"currentColor","stroke-width":1,fill:"none"});
        if(!incoming || !i) glyph("path",{d:"M"+(x+275)+" "+(end-4)+" l8 4 -8 4Z",fill:"currentColor"});
      }
      host.append(graph);
      const weights=edges.map(e=>[route(e),e.weight===null?"—":number(e.weight)+"%",
        number(e.value),e.basis,e.confidence,e.evidence+" · "+e.known]);
      host.append(terminalTable(["Country flow","Partner weight","USD","Basis","Confidence","Evidence · known"],weights));
      const mirrors=edges.filter(e=>e.mirror).map(e=>[route(e),number(e.mirror.value),number(e.difference),
        e.mirror.basis,e.mirror.evidence+" · "+e.mirror.known]);
      if (mirrors.length) host.append(terminalTable(
        ["Country flow","Mirror USD","Exports − imports","Basis","Mirror evidence · known"],mirrors),
        tn("p","Matched rows only. Differences may reflect freight, insurance, timing or reporting basis.","val-note"));
      else host.append(tn("p","No eligible mirror reports."));
    } catch(e) {status.textContent=e.message;}
  }
  function clear() {
    version++;
    data=null;
    file.value="";
    draw();
  }
  file.onchange=async()=>{
    const f=file.files[0];
    clear();
    const id=version;
    if (!f) return;
    try {
      if(f.size>1048576) throw Error();
      const parsed=JSON.parse(await f.text());
      if (id!==version) return;
      if (!parsed) throw Error();
      data=parsed;
      draw();
    } catch { if (id===version) status.textContent="Choose a trade JSON file up to 1 MiB."; }
  };
  day.oninput=draw;
  controls.append(tb("Clear trade",clear));
  function disclosure(label,content) {
    const toggle=tb(label,()=>{
      content.hidden=!content.hidden;
      toggle.setAttribute("aria-expanded",String(!content.hidden));
    });
    content.hidden=true;
    toggle.setAttribute("aria-expanded","false");
    return toggle;
  }
  const help=tn("div"), body=tn("div");
  help.append(
    tn("p","Local JSON fields are reporter (ISO3), flow (import or export), start and end (YYYY-MM-DD), product, edition, unit (USD) and edges (up to 250). Each edge needs partner (ISO3), value (whole USD), known (date), basis, confidence and evidence. Optional mirror requires value, known, basis and evidence for the opposite report of the same flow. Optional total requires value, known and evidence for the same universe."),
    tn("p","Weights divide by the documented total. HHI sums squared percentage shares only when observed values reconcile to a positive total. Confidence comes from the file. Timing, CIF/FOB, reexports and classification can explain discrepancies. No inference about evasion, firms or domestic consumption."));
  panel.append(disclosure("Trade dependencies · Partner weights and mirror reports",body),body);
  const local=tn("div"), toggle=disclosure("Optional private partner evidence",local);
  local.setAttribute("role","group");
  local.setAttribute("aria-label","Private trade comparison");
  local.append(
    tn("p","Open permitted local figures for one country, product, classification and period. Keep imports and exports separate.","val-note"),
    controls,disclosure("Trade file fields and calculation basis",help),help,status,host);
  file.addEventListener("change",()=>{if(local.hidden) toggle.click();});
  body.append(tb("View published trade totals",viewTotals),
    tn("p","Compare World Bank country totals or inspect the dated US partner tables. Mirror reports require separate evidence.","val-note"));
  appendPublishedTradeNetwork(body);
  appendCrudeImports(body,report.crude_trade,report.as_of);
  appendTaiwanTrade(body,report.taiwan_trade,report.as_of);
  if(typeof appendUKTrade==="function") appendUKTrade(body,report.uk_trade,report.as_of);
  appendCensusGoodsRelease(body,report.census_goods,report.as_of);
  appendMotorTrade(body,report.motor_trade,report.as_of);
  appendServiceReleases(body,report.service_releases,report.as_of);
  body.append(toggle,local);
  anchor.after(panel);
}

function initScheduleDirectory(anchor,cutoff) {
  // The directory can render before Atlas first initializes its shared date.
  // Only default on mount. Later blanks and historical dates remain explicit.
  if (!cutoff.value) cutoff.value=report.as_of;
  const box=tn("details"), controls=tn("div",undefined,"monitor-controls"), query=tn("input");
  const kind=tn("select"), district=tn("select"), status=tn("p","","val-note"), output=tn("div");
  box.id="customs-codebook";
  status.setAttribute("role","status");
  function field(label,control) {
    const wrap=tn("label",label);
    control.setAttribute("aria-label",label);
    wrap.append(control);
    controls.append(wrap);
  }
  query.type="search";
  query.maxLength=100;
  field("Code or place",query);
  field("Entry type",kind);
  field("District table",district);
  kind.add(new Option("All types",""));
  for(const type of ["District","Port"]) kind.add(new Option(type,type));
  let offset=0;
  function draw() {
    output.replaceChildren();
    const date=cutoff.value;
    try {
      if(!date || date>report.as_of) throw Error("Check the Atlas Through date.");
      const rows=scheduleDirectory(date,query.value,kind.value,district.value);
      if(date<scheduleDObserved) {
        status.textContent="No directory observed by this date.";
        return;
      }
      status.textContent=rows.length+" matching entries · Census Schedule D observed "+scheduleDObserved+
        ". Code-sorted tables only. Historical assignments and shipment volumes are outside this directory.";
      output.append(connectedLink("Census code tables ↗",scheduleDSource));
      if(!rows.length) return;
      output.append(terminalTable(["Code","Type","Census description","District table"],
        rows.slice(offset,offset+20).map(r=>[r.code,r.type,r.name,r.district])));
      if(offset) output.append(tb("Previous codes",()=>{offset-=20;draw();}));
      if(offset+20<rows.length) output.append(tb("Next codes",()=>{offset+=20;draw();}));
    } catch(e) {status.textContent=e.message;}
  }
  function reset() {
    district.replaceChildren(new Option("All tables",""));
    if(cutoff.value && cutoff.value<=report.as_of && cutoff.value>=scheduleDObserved)
      for(const row of scheduleDirectory(cutoff.value,"","District")) district.add(new Option(row.code,row.code));
    offset=0;
    draw();
  }
  query.oninput=kind.onchange=district.onchange=()=>{offset=0;draw();};
  cutoff.addEventListener("input",reset);
  $("atlas-clear").addEventListener("click",()=>{query.value=kind.value="";reset();});
  box.append(tn("summary","US districts and ports · Schedule D lookup"),controls,status,output);
  anchor.before(box);
  reset();
}

function initCustomsDistricts(countries) {
  const panel=tn("details"), controls=tn("div",undefined,"scan-grid"), file=tn("input");
  const cutoff=$("atlas-through"), body=tn("div"), message=tn("p","","val-note");
  if (!cutoff || !$("atlas-detail")) return;
  panel.id="customs-districts";
  message.setAttribute("role","status");
  file.type="file"; file.accept=".json";
  const fields={};
  function field(name, control) {
    const label=tn("label",name);
    control.setAttribute("aria-label",name);
    label.append(control); controls.append(label);
    return control;
  }
  field("District trade JSON",file);
  for (const [key,name] of Object.entries({first:"Earlier month",last:"Later month",district:"Customs district",product:"HS6",partner:"Partner economy"}))
    fields[key]=field(name,tn("select"));
  let packet=null, rows=[], offset=0, generation=0;
  const amount=n=>n==null?"Unavailable":n.toLocaleString("en-US");
  const value=r=>!r?"Absent":r.value===null?"Withheld":amount(r.value);
  const cite=r=>{
    if(!r) return "—";
    const prior=r.prior;
    return r.known+" · "+r.citation+(prior?" · prior "+prior.known+" · "+prior.citation+
      " · USD "+value(prior)+" · revision USD "+amount(customsRevision(r)):"");
  };
  function show() {
    body.replaceChildren();
    if (!packet || !rows.length) return;
    try {
      const f=Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.value]));
      const {list,complete,before,after}=customsComparison(rows,f.first,f.last,f);
      message.textContent=[packet.source,packet.flow,packet.basis,packet.edition,"Known through "+cutoff.value,
        complete+" / "+list.length+" matched pairs","Matched USD "+amount(before)+" → "+amount(after)].join(" · ");
      if (!list.length) return;
      const asOf=cutoff.value, version=generation;
      const save=tb("Export selected district pairs",()=>{
        if(version!==generation || !body.contains(save) || cutoff.value!==asOf ||
            Object.keys(fields).some(k=>fields[k].value!==f[k])) return;
        terminalCSV(customsCSV(packet,asOf,f.first,f.last,list),"district-pairs-"+asOf+".csv");
      });
      body.append(save);
      const cells=list.slice(offset,offset+20).map(p=>[p.district,p.product,p.partner,value(p.earlier),value(p.later),
        amount(p.change),p.percent==null?"—":p.percent.toFixed(2)+"%",cite(p.earlier),cite(p.later)]);
      body.append(terminalTable(["District","HS6","Partner",f.first+" USD",f.last+" USD","Change USD","Change %","Earlier source","Later source"],cells));
      if (offset) body.append(tb("Previous districts",()=>{offset-=20;show();}));
      if (offset+20<list.length) body.append(tb("Next districts",()=>{offset+=20;show();}));
    } catch(e) { message.textContent=e.message; }
  }
  function rebuild() {
    body.replaceChildren(); message.textContent=""; rows=[]; offset=0;
    for (const menu of Object.values(fields)) { menu.replaceChildren(); menu.disabled=true; }
    if (!packet) return;
    try {
      if (!cutoff.value || cutoff.value>report.as_of) throw Error("Check the Atlas Through date.");
      rows=customsDistricts(packet,cutoff.value,countries);
      if (!rows.length) throw Error("No observations published through the Atlas date.");
      const months=[...new Set(rows.map(r=>r.month))].sort();
      for (const [key,menu] of Object.entries(fields)) {
        const period=["first","last"].includes(key);
        const values=period?months:[...new Set(rows.map(r=>r[key]))].sort();
        if (!period) menu.add(new Option("All",""));
        for (const val of values) menu.add(new Option(val,val));
        menu.disabled=false;
      }
      fields.first.value=months.at(-2)||months[0];
      fields.last.value=months.at(-1);
      show();
    } catch(e) { message.textContent=e.message; }
  }
  for (const menu of Object.values(fields)) menu.onchange=()=>{offset=0;show();};
  function clear() { generation++; file.value=""; packet=null; rebuild(); }
  file.onchange=async()=>{
    const current=++generation, item=file.files[0];
    packet=null;rebuild();
    if (!item) return;
    try {
      if (item.size>5000000) throw Error("Use a file up to 5 MB.");
      const source=await item.text();
      if (current!==generation) return;
      packet=JSON.parse(source);
      rebuild();
    } catch(e) { if (current===generation) message.textContent=e instanceof SyntaxError?"Invalid trade JSON.":e.message; }
  };
  cutoff.addEventListener("input",rebuild);
  $("atlas-clear").addEventListener("click",clear);
  panel.append(tn("summary","US customs districts · monthly merchandise trade"),
    tn("p","Local USITC DataWeb extracts. Atlas Through selects the latest known release per cell. Customs districts do not identify ports or vessels. Totals cover only pairs with both amounts reported.","val-note"),
    controls,tb("Clear district trade",clear),message,body);
  const help=tn("details");
  help.append(tn("summary","District data fields"),tn("p","File fields are source (USITC DataWeb), flow (general imports, imports for consumption, domestic exports or total exports), edition, basis, unit (USD), and rows. Each row needs month (YYYY-MM), district (two digits), product (HS6), partner (ISO3), value (whole dollars or null), known (YYYY-MM-DD), and citation. Up to 20,000 rows. Use one basis and product edition.","val-note"));
  panel.append(help);
  $("atlas-detail").before(panel);
  initScheduleDirectory(panel,cutoff);
  rebuild();
}

function initEnergyAssets() {
  const map=$("atlas-map"), cutoff=$("atlas-through");
  if (!map || !cutoff) return;
  const panel=tn("details"), controls=tn("div",undefined,"monitor-controls"), file=tn("input"), query=tn("input");
  panel.id="energy-assets";
  const status=tn("p","","val-note"), results=tn("div"), detail=tn("div");
  status.setAttribute("role","status");
  file.type="file";file.accept=".json";query.type="search";
  file.setAttribute("aria-label","Energy assets JSON");query.setAttribute("aria-label","Filter assets or CIK");
  query.placeholder="Asset, alias, company or CIK";
  let token=0, packet, selected, offset=0;
  function overlay() {
    const previous=$("atlas-energy-selection");
    if (!selected || $("atlas-layer").value!=="World" || !panel.open) {previous?.remove();return;}
    if (previous) return;
    const node=(tag,attrs)=>{
      const el=document.createElementNS(map.namespaceURI,tag);
      for(const [k,v] of Object.entries(attrs)) el.setAttribute(k,v);
      return el;
    };
    const group=node("g",{id:"atlas-energy-selection","pointer-events":"none"});
    const label=node("title",{});label.textContent=selected.kind+" · "+selected.name;group.append(label);
    let last;
    for(const [lon,lat] of selected.coordinates) {
      if (last) {
        const delta=((lon-last[0]+540)%360)-180;
        const shifts=Math.abs(lon-last[0])>180?[-360,0,360]:[0];
        for(const shift of shifts) group.append(node("line",{x1:180+last[0]+shift,y1:90-last[1],
          x2:180+last[0]+delta+shift,y2:90-lat,stroke:"var(--focus)","stroke-width":.55}));
      } else group.append(node("circle",{cx:180+lon,cy:90-lat,r:1.3,fill:"var(--focus)"}));
      last=[lon,lat];
    }
    map.append(group);
  }
  new MutationObserver(overlay).observe(map,{childList:true});
  panel.ontoggle=overlay;
  function inspect(a) {
    selected=a;$("atlas-energy-selection")?.remove();overlay();
    detail.replaceChildren(tn("p",[a.id,a.name,a.kind,a.start+" → "+(a.end||"open"),"Known "+a.known,a.source,
      a.aliases.join(", "),a.ambiguous?"Shared name · check ID":"",a.coordinates.length+" vertices",
      "First lon/lat "+a.coordinates[0].join(", ")].filter(Boolean).join(" · ")));
    if (!a.relationships.length) detail.append(tn("p","No active sourced link."));
    else detail.append(terminalTable(["Company","CIK","Role","From","Until exclusive","Known","Source"],
      a.relationships.map(r=>[r.company,r.cik,r.role,r.start,r.end||"Open",r.known,r.source])));
  }
  function draw() {
    selected=null;overlay();results.replaceChildren();detail.replaceChildren();status.textContent="";
    if (!packet) return;
    try {
      if (!cutoff.value || cutoff.value>report.as_of) throw Error("Check Atlas Through date.");
      const {list,unmatched}=energyAssets(packet,cutoff.value);
      const term=query.value.toLowerCase().trim();
      const visible=list.filter(a=>[a.name,a.kind,a.id,...a.aliases,...a.relationships.flatMap(r=>[r.company,r.cik])]
        .some(s=>s.toLowerCase().includes(term)));
      status.textContent=visible.length+" / "+list.length+" assets · "+unmatched+" unmatched relationships · Through "+cutoff.value;
      if (!visible.length) return;
      results.append(terminalTable(["Inspect","Asset ID","Type","Links","Known","Source"],
        visible.slice(offset,offset+15).map(a=>[tb(a.name,()=>inspect(a)),a.id,a.kind,a.relationships.length,a.known,a.source])));
      if (offset) results.append(tb("Previous assets",()=>{offset-=15;draw();}));
      if (offset+15<visible.length) results.append(tb("More assets",()=>{offset+=15;draw();}));
    } catch(e){status.textContent=e.message;}
  }
  function refresh(){offset=0;draw();}
  function clear(){token++;packet=null;file.value=query.value="";refresh();}
  file.onchange=async()=>{
    const seq=++token,item=file.files[0];packet=null;query.value="";refresh();
    if (!item) return;
    try {
      if (item.size>5000000) throw Error("Use an extract up to 5 MB.");
      const raw=await item.text();
      if (seq!==token) return;
      packet=JSON.parse(raw);
      if (!packet) throw Error("Empty extract.");
      refresh();
    } catch(e){if (seq===token) status.textContent=e instanceof SyntaxError?"Invalid energy asset JSON.":e.message;}
  };
  cutoff.addEventListener("input",refresh);query.oninput=refresh;
  $("atlas-clear").addEventListener("click",clear);
  controls.append(file,query,tb("Clear facilities",clear));
  const help=tn("details");
  help.append(tn("summary","Energy record fields"),tn("p","Local assets and links arrays. Both require id, known, start, end (exclusive or null) and source. Assets require kind (Refinery, Offshore or Pipeline), name, aliases and WGS84 coordinates as [longitude, latitude] pairs. Links require asset (ID), company, cik and role (Owner or Operator). Version the same record ID when correcting or closing a record.","val-note"));
  panel.append(tn("summary","Energy facilities and issuer relationships"),controls,
    tn("p","Select a facility to mark it on World. Shapes follow supplied coordinates. Names never establish ownership. Check individual sources and effective dates.","val-note"),
    status,results,detail,help);
  $("atlas-detail").before(panel);
}

// Private aggregate tables only. No implicit joins between geographic series.
function globalRelease(packet,through,countries) {
  const text=s=>typeof s==="string" && s.trim()===s && s.length>0 && s.length<=140;
  const day=s=>text(s) && /^\d{4}-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0,10)===s;
  const utc=s=>text(s) && /^\d{4}-\d\d-\d\dT\d\d:\d\dZ$/.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString()===s.slice(0,-1)+":00.000Z";
  const numeric=v=>Number.isFinite(v) && Math.abs(v)<=1e15;
  const cell=v=>v===null || numeric(v);
  const year=v=>typeof v==="string" && /^\d{4}$/.test(v);
  function check(ok,msg) {if(!ok) throw Error(msg);}
  check(packet && day(through) && text(packet.source) && text(packet.basis) && text(packet.unit) &&
    Array.isArray(packet.rows) && packet.rows.length>0 && packet.rows.length<=20000,
    "Supply source, basis, unit and 1–20,000 rows.");
  const {mode,unit,basis,source}=packet;
  const label=[mode,source,basis,unit].join(" · ");
  function latest(key) {
    const map=new Map(), seen=new Set();
    for (const r of packet.rows) {
      check(day(r?.known),"Check release knowledge dates.");
      if (r.known>through) continue;
      check(day(r.published) && r.published<=r.known && text(r.citation),"Supply publication date and citation.");
      for(const name of ["unit","basis","source","edition","market","location","minutes","kind","variable","level","reference"]) {
        if(Object.hasOwn(r,name)) check(r[name]===packet[name],"Mixed "+name+" in one release.");
      }
      const id=JSON.stringify(key(r)), rev=id+"/"+r.known;
      check(!seen.has(rev),"Duplicate observation and knowledge date.");
      seen.add(rev);
      const before=map.get(id);
      if(!before || r.published>before.published || r.published===before.published && r.known>before.known) map.set(id,r);
    }
    return [...map.values()];
  }
  const cite=r=>r?[r.published,r.known,r.citation].join(" / "):null;
  function table(headers,rows,note) {return {headers,rows,note:label+" · "+note};}
  if(mode==="Commercial fleet" || mode==="Flight archive") {
    check(packet.permitted===true && packet.commercialOnly===true && text(packet.edition),
      "Use permitted historical commercial-only records with a register edition.");
    const imo=s=>text(s) && /^[1-9]\d{6}$/.test(s) &&
      [...s.slice(0,6)].reduce((sum,v,i)=>sum+Number(v)*(7-i),0)%10===Number(s[6]);
    const roles=["Registered owner","Disclosed beneficial owner","Operator","Manager","Charterer","Cargo party"];
    const aviation=mode==="Flight archive";
    const data=latest(r=>{
      check(text(r.id) && day(r.date) && r.date<r.published && r.public===true,
        "Use dated public commercial reports published after the observation day.");
      if(aviation) {
        check(text(r.registration) && text(r.aircraftType) && text(r.carrier) && utc(r.observed) &&
          r.observed.startsWith(r.date+"T") && ["Barometric","Geometric"].includes(r.altitudeBasis) &&
          unit==="ft / kt / deg" && cell(r.altitudeFt) && cell(r.speedKt) && cell(r.trackDeg) &&
          (r.speedKt===null || r.speedKt>=0) && (r.trackDeg===null || r.trackDeg>=0 && r.trackDeg<360),
          "Check commercial registration, observation, altitude basis, knots and true track.");
        return [r.registration,r.observed];
      }
      check(imo(r.imo) && text(r.flag) && /^[A-Z]{2}$/.test(r.flag) && text(r.registry) &&
        ["tonnes","TEU","m³"].includes(unit) && cell(r.capacity) && (r.capacity===null || r.capacity>=0) &&
        text(r.capacityBasis) && Array.isArray(r.parties) && r.parties.length<=24 &&
        r.parties.every(x=>roles.includes(x?.role) && x.organization===true && text(x.name) && text(x.evidence) &&
          day(x.start) && x.start<=r.date && (x.end===null || day(x.end) && x.end>=r.date)),
        "Check IMO checksum, flag, capacity basis and effective public organization roles.");
      check((r.cargoClass===null || text(r.cargoClass)) && (r.low===null && r.high===null ||
        r.cargoClass!==null && numeric(r.low) && numeric(r.high) && r.low>=0 && r.high>=r.low &&
        ["tonnes","TEU","m³"].includes(r.cargoUnit) && text(r.cargoMethod)),
        "Check disclosed cargo class, units and supplied quantity bounds.");
      check(r.notice===null || r.notice.imo===r.imo && text(r.notice.authority) && text(r.notice.listVersion) &&
        text(r.notice.reference) && text(r.notice.status) && day(r.notice.date) && r.notice.date<=r.date,
        "Require a dated notice on the exact IMO number.");
      return [r.imo,r.date];
    });
    if(aviation) return table(["Observed UTC","Registration","Aircraft type","Carrier","Altitude ft","Basis","Speed kt","Track ° true","Published / known / source"],
      data.map(r=>[r.observed,r.registration,r.aircraftType,r.carrier,r.altitudeFt,r.altitudeBasis,r.speedKt,r.trackDeg,cite(r)]),
      packet.edition+" · Historical commercial aircraft only. Ground track and heading differ. No locations or live trajectories.");
    const entries=[];
    for(const r of data) {
      const n=r.notice;
      for(const role of r.parties.length?r.parties:[null]) {
        check(entries.length<30000,"Narrow the fleet sample.");
        entries.push([r.date,r.imo,r.flag,r.registry,role?.role??null,role?.name??null,
          role?[role.start,role.end??"open",role.evidence].join(" · "):null,cite(r),r.capacity,r.capacityBasis,
          r.cargoClass,r.low,r.high,r.low===null?null:r.cargoUnit+" · "+r.cargoMethod,
          n?[n.authority,n.reference,n.date,n.listVersion,n.status].join(" · "):"No evidence supplied"]);
      }
    }
    return table(["As of","IMO","Flag","Registry","Role","Organization","Interval / evidence","Published / known / source",
      "Capacity","Basis","Cargo","Low","High","Cargo unit / method","Notice evidence"],entries,
      packet.edition+" · One row per role. Capacity repeats. No cargo inference, legal determination or clearance.");
  }
  if(["Ports","Corridors","Fleet","Liner","Air routes","Air operations","Visitors","Transport fuel",
      "Airline costs","Freight rates","Mode shift","Fishing effort","Seafood","Sourcing"].includes(mode)) {
    check(packet.permitted===true && packet.aggregate===true && text(packet.edition),
      "Use permitted public aggregates and specify the method edition.");
    const amount=v=>numeric(v) && v>=0;
    const optional=v=>v===null || amount(v);
    const count=v=>Number.isSafeInteger(v) && v>=0 && v<=1e12;
    const ratio=(a,b)=>a!==null && b>0?100*a/b:null;
    const bounds=r=>amount(r.low) && amount(r.estimate) && amount(r.high) && r.low<=r.estimate && r.estimate<=r.high;
    const evidence="Published / known / source";
    function monthly(fields,validate) {
      return latest(r=>{
        const keys=fields.split(" ").map(name=>r[name]);
        check(keys.every(text) && text(r.month) && day(r.month+"-01") && r.month<r.published.slice(0,7),
          "Check group identifiers and completed YYYY-MM before publication.");
        check(validate(r),"Check "+mode+" units, bounds and coverage.");
        return [r.month,...keys];
      }).sort((a,b)=>b.month.localeCompare(a.month));
    }
    const note=packet.edition+" · Completed months · ";
    const currency=s=>text(s) && /^[A-Z]{3}$/.test(s);
    if(mode==="Airline costs") {
      const data=monthly("carrier scope",r=>currency(unit) && amount(r.asm) && amount(r.rpm) && r.rpm<=r.asm &&
        amount(r.revenue) && amount(r.passenger) && r.passenger<=r.revenue && amount(r.cost) &&
        optional(r.fuel) && optional(r.labor) && (r.fuel??0)+(r.labor??0)<=r.cost);
      return table(["Month","Carrier","Scope",evidence,"ASM","RPM","Yield / RPM","RASM","CASM","Fuel","Labor","Other"],
        data.map(r=>[r.month,r.carrier,r.scope,cite(r),r.asm,r.rpm,r.rpm?r.passenger/r.rpm:null,
          r.asm?r.revenue/r.asm:null,r.asm?r.cost/r.asm:null,r.fuel,r.labor,
          r.fuel===null || r.labor===null?null:r.cost-r.fuel-r.labor]),
        note+"Currency units per mile of passenger or seat capacity. Match accounts and service scope.");
    }
    if(mode==="Freight rates") {
      const data=monthly("route routeClass container pricing",r=>currency(unit) &&
        ["Spot","Contract"].includes(r.pricing) && ["TEU","FEU"].includes(r.container) && optional(r.rate));
      const index=new Map();
      const key=(r,m)=>JSON.stringify([r.route,r.routeClass,r.container,r.pricing,m]);
      for(const r of data) index.set(key(r,r.month),r);
      return table(["Month","Route","Class","Container","Pricing",evidence,"Rate","Prior rate","Change %","Prior evidence"],
        data.map(r=>{
          const month=new Date(Date.parse(r.month+"-01")-86400000).toISOString().slice(0,7);
          const prior=index.get(key(r,month));
          return [r.month,r.route,r.routeClass,r.container,r.pricing,cite(r),r.rate,prior?.rate??null,
            prior?.rate>0 && r.rate!==null?100*(r.rate/prior.rate-1):null,cite(prior)];
        }),note+"Month-on-month per container with identical route, class and pricing basis. No conversion.");
    }
    if(mode==="Mode shift") {
      const modes=["Sea","Rail","Road","Air"];
      const data=monthly("route fromMode toMode",r=>currency(unit) && modes.includes(r.fromMode) &&
        modes.includes(r.toMode) && r.fromMode!==r.toMode && amount(r.tonnes) && amount(r.fromPct) &&
        amount(r.toPct) && r.fromPct+r.toPct<=100 && amount(r.requestPct) && r.requestPct<=100 &&
        amount(r.freeTonnes) && amount(r.fromCost) && amount(r.toCost));
      return table(["Month","Route","From","To",evidence,"Requested t","Shift t","Unfilled t","New from %","New to %","Cost change"],
        data.map(r=>{
          const requested=r.tonnes*(r.fromPct/100)*(r.requestPct/100);
          const moved=Math.min(requested,r.freeTonnes), share=ratio(moved,r.tonnes);
          return [r.month,r.route,r.fromMode,r.toMode,cite(r),requested,moved,requested-moved,
            share===null?null:Math.max(0,r.fromPct-share),share===null?null:r.toPct+share,moved*(r.toCost-r.fromCost)];
        }),note+"Independent hypothetical shifts capped at spare tonnes, cost per tonne held fixed. No execution.");
    }
    if(mode==="Fishing effort") {
      const data=monthly("jurisdiction zone zoneVersion flag gear",r=>unit==="hours" && r.coarse===true &&
        text(r.method) && bounds(r) && amount(r.areaKm2) && r.areaKm2>0 && typeof r.protected==="boolean" &&
        (r.authorizations===null || count(r.authorizations)) && text(r.authority));
      const grouped=new Map(), key=r=>JSON.stringify([r.month,r.jurisdiction,r.zone,r.zoneVersion,r.flag]);
      for(const r of data) {
        const g=grouped.get(key(r))??{total:0,area:r.areaKm2,protected:r.protected,method:r.method};
        check(g.area===r.areaKm2 && g.protected===r.protected && g.method===r.method,"Verify matching zone and effort method.");
        g.total+=r.estimate;
        grouped.set(key(r),g);
      }
      return table(["Month","Jurisdiction","Zone / edition","Flag","Gear",evidence,"Hours low","Model h","High","Gear %","Protected h/km²","Authority","Authorizations","Method"],
        data.map(r=>[r.month,r.jurisdiction,r.zone+" / "+r.zoneVersion,r.flag,r.gear,cite(r),r.low,r.estimate,r.high,
          ratio(r.estimate,grouped.get(key(r)).total),r.protected?r.estimate/r.areaKm2:null,r.authority,r.authorizations,r.method]),
        note+"Modeled effort by zone and flag. Authority counts are separate aggregate statistics. No catch or violation inference.");
    }
    if(mode==="Seafood") {
      const data=latest(r=>{
        check(year(r.year) && r.year<r.published.slice(0,4) && countries.has(r.country) && text(r.species) &&
          ["Capture","Aquaculture","Landings"].includes(r.series) && ["Live","Processed","Landed"].includes(r.weight) &&
          (r.series==="Landings")===(r.weight==="Landed") && unit==="tonnes" && typeof r.suppressed==="boolean" &&
          (r.suppressed?r.tonnes===null && r.value===null:amount(r.tonnes) && optional(r.value)) &&
          (r.series==="Landings"?currency(r.currency):r.value===null),"Check species, annual production basis, value and suppression.");
        return [r.year,r.country,r.species,r.series,r.weight];
      });
      return table(["Year","Country","Species","Series","Weight",evidence,"Tonnes","Currency","Ex-vessel value","Per tonne","Disclosure"],
        data.map(r=>[r.year,r.country,r.species,r.series,r.weight,cite(r),r.tonnes,r.series==="Landings"?r.currency:null,r.value,
          r.tonnes>0 && r.value!==null?r.value/r.tonnes:null,r.suppressed?"Suppressed":"Published"]),
        packet.edition+" · Separate annual live, processed and landed weight. Suppression excludes both value and quantity.");
    }
    if(mode==="Sourcing") {
      const data=monthly("issuer region species",r=>unit==="tonnes" && text(r.disclosure) &&
        day(r.disclosed) && r.disclosed<=r.published && amount(r.regionTonnes) && amount(r.issuerTonnes) &&
        r.regionTonnes<=r.issuerTonnes && optional(r.production) && text(r.productionBasis));
      const series=new Map();
      for(const r of data) {
        const id=JSON.stringify([r.issuer,r.species,r.month]);
        const group=series.get(id)??{total:r.issuerTonnes,sum:0};
        group.sum+=r.regionTonnes;
        check(group.total===r.issuerTonnes && group.sum<=group.total,"Reconcile supplier regions to disclosed total.");
        series.set(id,group);
      }
      return table(["Month","Issuer","Region","Species",evidence,"Disclosed","Filing","Sourced t","Issuer share %","Regional production t","Basis"],
        data.map(r=>[r.month,r.issuer,r.region,r.species,cite(r),r.disclosed,r.disclosure,r.regionTonnes,
          ratio(r.regionTonnes,r.issuerTonnes),r.production,r.productionBasis]),
        note+"Company share by disclosed region and species. Aggregate production is context only. No supplier or vessel attribution.");
    }
    if(mode==="Ports") {
      const data=monthly("port terminal cargo",r=>["tonnes","TEU"].includes(unit) &&
        ["Oil","LNG","Container","Bulk","Other"].includes(r.cargo) && (unit!=="TEU" || r.cargo==="Container") &&
        text(r.infrastructure) && (r.owner===null || text(r.owner)) &&
        count(r.arrivals) && count(r.departures) && count(r.sample) && r.sample<=r.arrivals &&
        (r.sample?amount(r.waitHours) && count(r.queued) && r.queued<=r.sample:r.waitHours===null && r.queued===null) &&
        optional(r.throughput) && optional(r.capacity) && optional(r.portTotal) &&
        (r.portTotal===null || r.throughput===null || r.portTotal>=r.throughput));
      const denominators=new Map();
      for(const r of data) {
        const key=JSON.stringify([r.port,r.cargo,r.month]);
        const group=denominators.get(key)??{total:r.portTotal,sum:0};
        group.sum+=r.throughput??0;
        check(group.total===r.portTotal && (group.total===null || group.sum<=group.total),
          "Reconcile terminal coverage to one port total per cargo and month.");
        denominators.set(key,group);
      }
      return table(["Month","Port","Terminal","Cargo",evidence,"In","Out","Sample","Queued %","Mean wait h",
        "Throughput","Port share %","Monthly capacity","Use %","Reported owner","Infrastructure"],
        data.map(r=>[r.month,r.port,r.terminal,r.cargo,cite(r),r.arrivals,r.departures,r.sample,ratio(r.queued,r.sample),
          r.sample?r.waitHours/r.sample:null,r.throughput,ratio(r.throughput,r.portTotal),r.capacity,
          ratio(r.throughput,r.capacity),r.owner,r.infrastructure]),
        note+"Queues and wait times use sampled arrivals only. Port share uses matching cargo. Capacity is monthly nameplate.");
    }
    if(mode==="Corridors" || mode==="Fleet") {
      if(mode==="Corridors") {
        const data=monthly("origin destination commodity",r=>unit==="tonnes" && r.origin!==r.destination &&
          bounds(r) && text(r.method) && optional(r.observed));
        return table(["Month","From","To","Commodity",evidence,"Reported","Low","Estimate","High","Method"],
          data.map(r=>[r.month,r.origin,r.destination,r.commodity,cite(r),r.observed,r.low,r.estimate,r.high,r.method]),
          note+"Directional intervals from supplied models. Keep estimates separate from reported flows.");
      }
      const data=monthly("region fleet commodity",r=>unit==="vessel-days" && count(r.available) && count(r.operating) &&
        r.operating<=r.available && count(r.eligibleDays) && r.eligibleDays>0 && text(r.method) &&
        bounds(r) && r.high<=r.available && count(r.covered) && r.covered<=r.available);
      return table(["Month","Region","Fleet","Commodity",evidence,"Available","Operating","Use %","Covered %","Min days",
        "Storage low","Estimate","High","Method"],
        data.map(r=>[r.month,r.region,r.fleet,r.commodity,cite(r),r.available,r.operating,ratio(r.operating,r.available),
          ratio(r.covered,r.available),r.eligibleDays,r.low,r.estimate,r.high,r.method]),
        note+"Storage ranges in vessel-days are supplied estimates. Idle time alone cannot establish storage or cargo quantity.");
    }
    if(mode==="Liner") {
      const data=monthly("scope origin partner",r=>unit==="index points" && optional(r.value) &&
        (r.scope==="Bilateral"?r.partner!=="World" && r.origin!==r.partner:
          ["Country","Port"].includes(r.scope) && r.partner==="World"));
      const index=new Map();
      const key=(r,m)=>JSON.stringify([r.scope,r.origin,r.partner,m]);
      for(const r of data) index.set(key(r,r.month),r);
      return table(["Month","Scope","From","Partner",evidence,"Index","Prior year","Change (pt)","Prior evidence"],
        data.map(r=>{
          const prior=index.get(key(r,(Number(r.month.slice(0,4))-1)+r.month.slice(4)));
          const earlier=prior?.value??null;
          return [r.month,r.scope,r.origin,r.partner,cite(r),r.value,earlier,
            earlier!==null && r.value!==null?r.value-earlier:null,cite(prior)];
        }),note+"Same month last year within the selected edition. Index points do not measure tonnage.");
    }
    if(mode==="Air routes") {
      const data=monthly("origin destination carrier",r=>unit==="miles" && r.origin!==r.destination && count(r.flights) &&
        count(r.cargoFlights) && r.cargoFlights<=r.flights && count(r.seats) &&
        amount(r.asm) && amount(r.rpm) && r.rpm<=r.asm && (r.flights>0 || r.seats===0 && r.asm===0));
      const groups=new Map(), unique=r=>JSON.stringify([r.month,r.origin]);
      for(const r of data) {
        const group=groups.get(unique(r))??{total:0,dest:new Map(),hhi:0};
        group.total+=r.flights;
        check(Number.isSafeInteger(group.total),"Service count exceeds supported precision.");
        if(r.flights) group.dest.set(r.destination,(group.dest.get(r.destination)??0)+r.flights);
        groups.set(unique(r),group);
      }
      for(const g of groups.values()) for(const flights of g.dest.values()) g.hhi+=10000*(flights/g.total)**2;
      return table(["Month","From","To","Carrier",evidence,"Flights","Cargo flights","Seats","ASM","RPM","Load %","Destinations","Origin HHI"],
        data.map(r=>{
          const g=groups.get(unique(r));
          return [r.month,r.origin,r.destination,r.carrier,cite(r),r.flights,r.cargoFlights,r.seats,r.asm,r.rpm,
            ratio(r.rpm,r.asm),g.dest.size,g.total?g.hhi:null];
        }),note+"RPM / available seat miles. HHI sums squared destination flight shares × 10,000 across supplied carriers for each origin and month.");
    }
    if(mode==="Air operations") {
      const data=monthly("airport carrier",r=>unit==="flights" &&
        ["scheduled","cancelled","diverted","late","weather","carrierDelay","other"].every(k=>count(r[k])) &&
        r.cancelled+r.diverted+r.late<=r.scheduled && r.weather+r.carrierDelay+r.other===r.late);
      return table(["Month","Airport","Carrier",evidence,"Scheduled","Cancelled %","Diverted %","On time %","Late","Weather","Carrier cause","Other"],
        data.map(r=>{
          const eligible=r.scheduled-r.cancelled-r.diverted;
          return [r.month,r.airport,r.carrier,cite(r),r.scheduled,ratio(r.cancelled,r.scheduled),ratio(r.diverted,r.scheduled),
            ratio(eligible-r.late,eligible),r.late,r.weather,r.carrierDelay,r.other];
        }),note+"On time excludes cancellations and diversions. Late counts use one primary cause per flight and the supplied threshold.");
    }
    if(mode==="Visitors") {
      const data=monthly("region origin",r=>unit==="visits" && count(r.visits) &&
        count(r.overnight) && r.overnight<=r.visits && count(r.nights) && r.nights>=r.overnight &&
        (r.overnight>0 || !r.nights));
      return table(["Month","Region","Origin",evidence,"Visits","Overnight %","Nights","Mean stay (nights)"],
        data.map(r=>[r.month,r.region,r.origin,cite(r),r.visits,ratio(r.overnight,r.visits),r.nights,
          r.overnight?r.nights/r.overnight:null]),note+"Published visitor series only. Passenger traffic does not establish tourism.");
    }
    const data=monthly("transport region fuel boundary",r=>["tonne-km","passenger-km"].includes(unit) &&
      ["Aviation","Shipping"].includes(r.transport) && amount(r.activity) && bounds(r) &&
      text(r.factorSource) && day(r.factorPublished) && r.factorPublished<=r.published && amount(r.kgCO2ePerKg) &&
      text(r.assumption) && text(r.interval));
    return table(["Month","Mode","Region","Fuel",evidence,"Boundary","Activity","Low kg","Fuel kg","High kg",
      "kg CO₂e/kg","g CO₂e/unit low","Estimate","High","Interval","Factor date and source","Assumption"],
      data.map(r=>[r.month,r.transport,r.region,r.fuel,cite(r),r.boundary,r.activity,r.low,r.estimate,r.high,
        r.kgCO2ePerKg,...[r.low,r.estimate,r.high].map(v=>r.activity?v*r.kgCO2ePerKg*1000/r.activity:null),
        r.interval,r.factorPublished+" · "+r.factorSource,r.assumption]),
      note+"Fuel in kg from the supplied demand model. Intensity range holds the emission factor fixed. No conversion between freight and passenger activity.");
  }
  if(mode==="Services") {
    check(text(packet.edition) && Array.isArray(packet.classes) && packet.classes.length &&
      packet.classes.length<=500 && packet.classes.every(text),"Supply the EBOPS edition and allowed classes.");
    const data=latest(r=>{
      check(countries.has(r.reporter) && (countries.has(r.partner) || r.partner==="World") &&
        r.reporter!==r.partner && year(r.year) && r.year<r.published.slice(0,4) &&
        ["Imports","Exports"].includes(r.flow) && packet.classes.includes(r.code) && cell(r.value),
        "Check country pair, EBOPS class, flow, completed year and value.");
      return [r.reporter,r.partner,r.flow,r.code,r.year];
    });
    const index=new Map(), key=(r,y)=>JSON.stringify([r.reporter,r.partner,r.flow,r.code,y]);
    for(const r of data) index.set(key(r,+r.year),r);
    return table(["Reporter","Partner","Flow","EBOPS","Year","Value","Previous","YoY change","Published / known / source","Previous source"],
      data.map(r=>{
        const prev=index.get(key(r,+r.year-1));
        return [r.reporter,r.partner,r.flow,r.code,r.year,r.value,prev?.value,
          prev?.value!=null && r.value!==null?r.value-prev.value:null,cite(r),cite(prev)];
      }),packet.edition+" · levels only · missing values and nested classes are never added");
  }
  if(mode==="Facilitation") {
    const data=latest(r=>{
      check(countries.has(r.reporter) && text(r.article) && text(r.measure) && day(r.updated) &&
        r.updated<=r.published && [r.implementation,r.singleWindow,r.enquiry].every(v=>v===null || text(v)),
        "Check member, measure, update date and reported fields.");
      return [r.reporter,r.article,r.measure,r.updated];
    });
    const last=new Map();
    data.sort((a,b)=>a.updated.localeCompare(b.updated));
    return table(["Member","Article","Measure","Updated","Reported implementation","Single window","Enquiry point","Days since prior","Published / known / source"],
      data.map(r=>{
        const id=JSON.stringify([r.reporter,r.article,r.measure]), prev=last.get(id);
        last.set(id,r);
        return [r.reporter,r.article,r.measure,r.updated,r.implementation,r.singleWindow,r.enquiry,
          prev?(Date.parse(r.updated)-Date.parse(prev.updated))/86400000:null,cite(r)];
      }),"Member reports only · no measured clearance times");
  }
  if(mode==="Export complexity") {
    const {reporters,products,period,edition}=packet;
    const list=x=>Array.isArray(x) && x.length>=2 && new Set(x).size===x.length;
    check(list(reporters) && reporters.every(v=>countries.has(v)) && list(products) && products.every(text) &&
      reporters.length*products.length<=20000 && year(period) && text(edition),
      "Declare the year, edition and distinct reporter and product sets.");
    const matrix=latest(r=>{
      check(reporters.includes(r.reporter) && products.includes(r.product) && r.year===period &&
        r.year<r.published.slice(0,4) && r.edition===edition && cell(r.exports) && (r.exports===null || r.exports>=0),
        "Use one annual export classification, cohort, year and unit.");
      return [r.reporter,r.product];
    });
    const needed=reporters.length*products.length;
    const observed=matrix.filter(r=>r.exports!==null).length;
    const complete=observed===needed;
    const sum=new Map(), productSum=new Map(), diversity=new Map(), ubiquity=new Map(), complexity=new Map();
    let total=0;
    const add=(map,key,value)=>map.set(key,(map.get(key)||0)+value);
    if(complete) for(const r of matrix) {
      add(sum,r.reporter,r.exports); add(productSum,r.product,r.exports); total+=r.exports;
    }
    const cells=matrix.map(r=>{
      const country=sum.get(r.reporter), product=productSum.get(r.product);
      const rca=country>0 && product>0?(r.exports/country)/(product/total):null;
      if(rca>=1) {add(diversity,r.reporter,1);add(ubiquity,r.product,1);}
      return {r,rca};
    });
    // First method-of-reflections step. No spectral or global ECI ranking.
    for (const {r,rca} of cells) if(rca>=1) add(complexity,r.reporter,ubiquity.get(r.product));
    return table(["Reporter","Product","Exports","Cohort RCA","Diversity","Ubiquity","Mean ubiquity","Published / known / source"],
      cells.map(({r,rca})=>{
        const d=diversity.get(r.reporter);
        return [r.reporter,r.product,r.exports,rca,sum.get(r.reporter)>0?d||0:null,
          productSum.get(r.product)>0?ubiquity.get(r.product)||0:null,d?complexity.get(r.reporter)/d:null,cite(r)];
      }),[period,edition,observed+"/"+needed+" cells",complete?"RCA ≥ 1 · supplied cohort only":"Incomplete matrix · indicators withheld"].join(" · "));
  }
  if(mode==="Climate") {
    check(["Station","Grid"].includes(packet.kind) && text(packet.location) && text(packet.variable) &&
      text(packet.level) && text(packet.reference) && text(packet.history) &&
      day(packet.start) && day(packet.end) && packet.start<=packet.end,"Check the series location, history and normals reference.");
    const data=latest(r=>{
      check(day(r.date) && r.date>=packet.start && r.date<=packet.end && r.date<=r.published &&
        cell(r.value) && cell(r.normal) && ["Accepted","Flagged","Missing"].includes(r.quality) &&
        (r.quality!=="Missing" || r.value===null) && text(r.revision),"Check observation day, quality, revision and normal.");
      return [r.date];
    }).sort((a,b)=>a.date.localeCompare(b.date));
    const end=packet.end<through?packet.end:through;
    const days=Math.max(0,(Date.parse(end)-Date.parse(packet.start))/86400000+1);
    const good=data.filter(r=>r.quality==="Accepted" && r.value!==null);
    const peak=good.length?Math.max(...good.map(r=>r.value)):null;
    return table(["Day","Quality","Accepted","Normal","Difference","Maximum day","Revision","Published / known / source"],
      data.map(r=>{
        const v=r.quality==="Accepted"?r.value:null;
        return [r.date,r.quality,v,r.normal,v!==null && r.normal!==null?v-r.normal:null,
          v!==null && v===peak?"Sample maximum":null,r.revision,cite(r)];
      }),[packet.kind,packet.location,packet.variable,packet.level,packet.history,"Normal "+packet.reference,
        good.length+"/"+days+" accepted days","Provided historical sample only"].join(" · "));
  }
  check(["Electricity","Storage","Exchange","Reserves"].includes(mode),"Choose a supported release mode.");
  const {market,location,minutes,start,end}=packet;
  const units=mode==="Reserves"?/^[A-Z]{3}\/MW-h$/.test(unit):
    mode==="Electricity"?/^[A-Z]{3}\/MWh$/.test(unit):unit==="MW";
  check(text(market) && text(location) && units &&
    [5,10,15,30,60].includes(minutes) && utc(start) && utc(end) && end>start,"Check market, zone, product units, UTC bounds and resolution.");
  const step=minutes*60000, expected=(Date.parse(end)-Date.parse(start))/step;
  check(Number.isInteger(expected) && expected<=10000 && Date.parse(start)%step===0 &&
    Date.parse(end)<=Date.parse(through)+86400000,
    "Use up to 10,000 completed UTC intervals through the cutoff.");
  if(mode!=="Electricity") {
    const nonnegative=x=>x===null || numeric(x) && x>=0;
    if(mode==="Exchange") check(text(packet.to) && location!==packet.to,"Use distinct origin and destination zones.");
    if(mode==="Reserves") check(text(packet.product),"Supply one named reserve product.");
    const data=latest(r=>{
      check(utc(r.at) && r.at>=start && r.at<end && (Date.parse(r.at)-Date.parse(start))%step===0 &&
        text(r.version) && Date.parse(r.at)+step<=Date.parse(r.published)+86400000,
        "Check completed UTC interval, publication and version.");
      if(mode==="Storage") check([r.chargeMW,r.dischargeMW,r.availableMW,r.energyMWh].every(nonnegative),
        "Supply nonnegative charging, discharging, available power and stored energy or null.");
      if(mode==="Exchange") check(r.from===location && r.to===packet.to && cell(r.scheduledMW) && cell(r.physicalMW),
        "Use one directed pair and signed scheduled and physical MW.");
      if(mode==="Reserves") check(r.product===packet.product && cell(r.price) && nonnegative(r.awardedMW) &&
        nonnegative(r.requiredMW),"Check reserve product, hourly capacity price, award and requirement.");
      return [r.at];
    }).sort((a,b)=>a.at.localeCompare(b.at));
    const headers=["Start UTC","Version"],coverage=market+" · "+location+" · "+minutes+" min · "+data.length+"/"+expected+" intervals";
    const complete=fields=>data.length===expected && data.every(r=>fields.every(f=>numeric(r[f])));
    const diff=(a,b)=>numeric(a) && numeric(b)?a-b:null;
    const total=fn=>data.reduce((acc,r)=>acc+fn(r)*minutes/60,0).toLocaleString("en-US",{maximumFractionDigits:6});
    if(mode==="Storage") {
      const net=r=>diff(r.dischargeMW,r.chargeMW);
      return table([...headers,"Charge MW","Discharge MW","Net MW","Net MWh","Available MW","Stored MWh","Published / known / source"],
        data.map(r=>[r.at,r.version,r.chargeMW,r.dischargeMW,net(r),net(r)===null?null:net(r)*minutes/60,r.availableMW,r.energyMWh,cite(r)]),
        coverage+" · Net export MWh "+(complete(["dischargeMW","chargeMW"])?total(net):"withheld")+" · Stored energy is a snapshot");
    }
    if(mode==="Exchange") {
      const deviation=r=>diff(r.physicalMW,r.scheduledMW);
      return table([...headers,"Schedule MW","Physical MW","Deviation MW","Physical MWh","Published / known / source"],
        data.map(r=>[r.at,r.version,r.scheduledMW,r.physicalMW,deviation(r),r.physicalMW===null?null:r.physicalMW*minutes/60,cite(r)]),
        coverage+" · Positive "+location+" → "+packet.to+" · Physical less scheduled MWh "+
        (complete(["physicalMW","scheduledMW"])?total(deviation):"withheld"));
    }
    return table([...headers,"Required MW","Awarded MW","Award − need MW","Capacity price","Published / known / source"],
      data.map(r=>[r.at,r.version,r.requiredMW,r.awardedMW,diff(r.awardedMW,r.requiredMW),r.price,cite(r)]),
      coverage+" · "+packet.product+" · "+data.filter(r=>numeric(r.price)).length+" priced · Capacity per MW per hour");
  }
  const data=latest(r=>{
    check(utc(r.at) && r.at>=start && r.at<end && (Date.parse(r.at)-Date.parse(start))%step===0 &&
      ["Day ahead","Real time","Intraday"].includes(r.product) && text(r.version) &&
      [r.price,r.energy,r.congestion,r.loss].every(cell),"Check interval, product, settlement version, price and components.");
    return [r.product,r.at];
  });
  const dayAhead=new Map(data.filter(r=>r.product==="Day ahead").map(r=>[r.at,r]));
  const stats=[];
  for(const product of ["Day ahead","Real time","Intraday"]) {
    const values=data.filter(r=>r.product===product && r.price!==null).map(r=>r.price);
    if(!values.length) continue;
    const n=values.length, mean=values.reduce((s,v)=>s+v,0)/n;
    const sd=n>1 && n===expected?Math.sqrt(values.reduce((s,v)=>s+(v-mean)**2,0)/(n-1)).toFixed(3):"—";
    stats.push(product+" "+n+"/"+expected+" · negative "+values.filter(v=>v<0).length+"/"+n+" · sample SD "+sd);
  }
  return table(["Start UTC","Product","Version","Price","Energy","Congestion","Loss","Residual","RT − DA","Published / known / source"],
    data.sort((a,b)=>a.at.localeCompare(b.at)).map(r=>{
      const da=dayAhead.get(r.at);
      const residual=[r.price,r.energy,r.congestion,r.loss].every(numeric)?r.price-r.energy-r.congestion-r.loss:null;
      return [r.at,r.product,r.version,r.price,r.energy,r.congestion,r.loss,residual,
        r.product==="Real time" && r.price!==null && da?.price!=null?r.price-da.price:null,cite(r)];
    }),[market,location,minutes+" min",start+" to "+end,...stats].join(" · "));
}

// NOAA / National Weather Service New York, CLINYC. Use the next morning's
// completed-day reports, never the prior afternoon's partial-day editions.
// Day, issue time UTC on the next date, average/high/low with 1991–2020 normals.
function centralParkClimate(metric) {
  const offset=["Average","High","Low"].indexOf(metric);
  if(offset<0) throw Error("Choose a station temperature measure.");
  const rows=[
    ["11-01","06:21",51,52,59,59,42,46],
    ["11-02","06:19",55,52,66,59,43,46],
    ["11-03","06:18",60,52,68,58,52,46],
    ["12-01","06:32",45,43,49,49,41,38],
    ["12-04","06:27",54,42,59,48,48,37],
    ["12-08","06:17",45,41,49,46,40,36],
    ["12-11","06:22",46,40,50,46,42,35],
    ["12-12","06:16",44,40,48,45,40,35],
    ["12-13","06:53",49,40,56,45,41,35]
  ].map(([day,time,...values])=>{
    const date="2026-"+day;
    const published=new Date(Date.parse(date)+86400000).toISOString().slice(0,10);
    return {date,published,known:published,value:values[2*offset],normal:values[2*offset+1],
      quality:"Accepted",revision:"Morning bulletin",
      citation:"CLINYC · CDUS41 KOKX "+published.slice(-2)+time.replace(":","")+" UTC"};
  });
  return {mode:"Climate",kind:"Station",source:"NOAA NWS New York",basis:"Selected daily reports",
    location:"Central Park, NY · NYC",unit:"°F",variable:metric+" temperature",level:"Surface",
    history:"Station changes not evaluated",reference:"1991–2020",
    start:rows[0].date,end:rows.at(-1).date,rows};
}

// The four sources have different publication dates and populations.
// Keep the September 2025 price inside the later comparative edition.
const residentialStates=[
  ["01","AL","Alabama"],
  ["02","AK","Alaska"],
  ["04","AZ","Arizona"],
  ["05","AR","Arkansas"],
  ["06","CA","California"],
  ["08","CO","Colorado"],
  ["09","CT","Connecticut"],
  ["10","DE","Delaware"],
  ["11","DC","District of Columbia"],
  ["12","FL","Florida"],
  ["13","GA","Georgia"],
  ["15","HI","Hawaii"],
  ["16","ID","Idaho"],
  ["17","IL","Illinois"],
  ["18","IN","Indiana"],
  ["19","IA","Iowa"],
  ["20","KS","Kansas"],
  ["21","KY","Kentucky"],
  ["22","LA","Louisiana"],
  ["23","ME","Maine"],
  ["24","MD","Maryland"],
  ["25","MA","Massachusetts"],
  ["26","MI","Michigan"],
  ["27","MN","Minnesota"],
  ["28","MS","Mississippi"],
  ["29","MO","Missouri"],
  ["30","MT","Montana"],
  ["31","NE","Nebraska"],
  ["32","NV","Nevada"],
  ["33","NH","New Hampshire"],
  ["34","NJ","New Jersey"],
  ["35","NM","New Mexico"],
  ["36","NY","New York"],
  ["37","NC","North Carolina"],
  ["38","ND","North Dakota"],
  ["39","OH","Ohio"],
  ["40","OK","Oklahoma"],
  ["41","OR","Oregon"],
  ["42","PA","Pennsylvania"],
  ["44","RI","Rhode Island"],
  ["45","SC","South Carolina"],
  ["46","SD","South Dakota"],
  ["47","TN","Tennessee"],
  ["48","TX","Texas"],
  ["49","UT","Utah"],
  ["50","VT","Vermont"],
  ["51","VA","Virginia"],
  ["53","WA","Washington"],
  ["54","WV","West Virginia"],
  ["55","WI","Wisconsin"],
  ["56","WY","Wyoming"]
];
const residentialEditions={
  lead:{period:"2018–2022",published:"2025-01",available:"2025-02-01",
    fields:["fips","all_usd_tenths","owner_usd_tenths","renter_usd_tenths","all_pct_tenths","owner_pct_tenths","renter_pct_tenths"],
    sources:[
      ["DOE LEAD 2022 · OEDI 10.25984/2504170","https://data.openei.org/submissions/6219"],
      ["Hawaiʻi DBEDT · January 2025, tables 3–4","https://files.hawaii.gov/dbedt/economic/data_reports/reports-studies/Electricity_Burdens_on_Hawai%E2%80%99i_Households_Jan_2025.pdf#page=12"],
      ["CC BY 4.0","https://creativecommons.org/licenses/by/4.0/"]
    ]},
  acs:{period:"2024",published:"2025-09-11",available:"2025-09-11",
    fields:["fips","median_usd","margin_usd"],
    sources:[
      ["Census ACS 1-year · B19013","https://www2.census.gov/programs-surveys/acs/summary_file/2024/table-based-SF/data/1YRData/acsdt1y2024-b19013.dat"],
      ["Variable definitions","https://api.census.gov/data/2024/acs/acs1/groups/B19013.html"],
      ["ACS release","https://www.census.gov/programs-surveys/acs/news/data-releases/2024/release-schedule.html"]
    ]},
  bill:{period:"2024",published:"2025-10-07",available:"2025-10-07",
    fields:["fips","customers","monthly_kwh","cents_kwh_hundredths","monthly_bill_cents"],
    sources:[
      ["EIA 861 · residential table 5A","https://www.eia.gov/electricity/sales_revenue_price/pdf/table_5A.pdf"],
      ["EIA annual release","https://www.eia.gov/electricity/sales_revenue_price/"]
    ]},
  price:{period:"2026-09",published:"2026-11-24",available:"2026-11-24",
    fields:["fips","sep2025_cents_kwh_hundredths","sep2026_cents_kwh_hundredths"],
    sources:[
      ["EIA 861M · current table 5.6.A","https://www.eia.gov/electricity/monthly/epm_table_grapher.php?quot=&t=table_5_06_a"],
      ["EIA previous issues","https://www.eia.gov/electricity/monthly/backissues.php"]
    ]}
};

function electricityStudy(editions,asOf,through,mode) {
  const day=d=>typeof d==="string" && /^\d{4}-\d\d-\d\d$/.test(d) &&
    Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d;
  if(!day(asOf) || !day(through) || through>asOf) throw Error("Choose a valid Through date within this report.");
  const household=["All households","Owners","Renters"].indexOf(mode);
  const keys=household>=0?["lead"]:mode==="Bills and income"?["bill","acs"]:mode==="Price change"?["price"]:[];
  if(!keys.length || !Array.isArray(editions)) throw Error("Check the electricity data and measure.");
  const eligible=new Map(),sources=[],missing=[];
  for(const key of keys) {
    const schema=residentialEditions[key];
    if(through<schema.available) {
      missing.push(key+" · before release");
      continue;
    }
    const bundle=editions.filter(d=>d?.key===key);
    if(!bundle.length) {
      missing.push(key+" · edition missing");
      continue;
    }
    const [item]=bundle;
    if(bundle.length!==1 || item.period!==schema.period || item.published!==schema.published ||
       item.available!==schema.available || !Array.isArray(item.rows) || item.rows.length!==residentialStates.length ||
       JSON.stringify(item.fields)!==JSON.stringify(schema.fields)) throw Error("Check the electricity edition, units and coverage.");
    const data=new Map();
    let customers=0;
    for(const row of item.rows) {
      if(!Array.isArray(row) || row.length!==schema.fields.length || data.has(row[0]) ||
          !row.slice(1).every(n=>Number.isSafeInteger(n) && n>0 && n<=1e9))
        throw Error("Check state counts, units and missing fields.");
      const [fips,...values]=row;
      if(key==="bill") {
        const [accounts,kwh,cents100,billCents]=values;
        // Input consumption and price are rounded independently. Accept the
        // published bill only inside the resulting half-unit rounding bounds.
        if(Math.abs(kwh*cents100-billCents*100)>(kwh+cents100)/2+50.25)
          throw Error("The monthly bill and price basis disagree.");
        customers+=accounts;
      }
      data.set(fips,values);
    }
    if(!residentialStates.every(([fips])=>data.has(fips)) || (key==="bill" && customers!==143144185))
      throw Error("Check state geography and customer totals.");
    eligible.set(key,data);
    sources.push({key,period:schema.period,published:schema.published,available:schema.available,links:schema.sources});
  }
  const columns=household>=0?["Monthly electricity USD","Income share %"]:
    mode==="Bills and income"?["Customers","kWh / month","¢ / kWh","Monthly bill USD","Median income USD","Income MOE ± USD"]:
    ["Sep 2025 final ¢ / kWh","Sep 2026 preliminary ¢ / kWh","Change ¢ / kWh","Change %"];
  const precision=household>=0?[1,1]:mode==="Bills and income"?[0,0,2,2,0,0]:[2,2,2,2];
  const rows=[];
  if(eligible.size) for(const [fips,code,name] of residentialStates) {
    let values;
    if(household>=0) {
      const lead=eligible.get("lead").get(fips);
      values=[lead[household]/10,lead[household+3]/10];
    } else if(mode==="Bills and income") {
      const bill=eligible.get("bill")?.get(fips), acs=eligible.get("acs")?.get(fips);
      values=[...(bill?[bill[0],bill[1],bill[2]/100,bill[3]/100]:[null,null,null,null]),...(acs||[null,null])];
    } else {
      const [prior,current]=eligible.get("price").get(fips);
      values=[prior/100,current/100,(current-prior)/100,100*(current-prior)/prior];
    }
    rows.push({fips,code,name,values});
  }
  const note=household>=0?
    "2018–2022 ACS · DOE LEAD modeled household electricity only. Average annual electricity cost divided by average annual household income. Monthly costs in 2022 dollars. January 2025 tabulation eligible from February 1. Grouped by state and tenure, converted to display units. Do not compare as a yearly series.":
    mode==="Bills and income"?
    "2024 · Average residential customer bill and household median income describe different populations. Income and its margin of error use 2024 dollars. They cannot establish household energy burden. EIA table 5A is discontinued.":
    "Residential · September 2026 preliminary and September 2025 final. Changes use the two published prices in this monthly release. No current tariff or intraday quote.";
  return {asOf,through,mode,note,columns,precision,rows,sources,missing,
    geography:"https://www2.census.gov/geo/docs/reference/state.txt"};
}

function residentialSelection(study,term,sort) {
  const q=term.toLowerCase().trim();
  const exact=study.rows.find(r=>r.code.toLowerCase()===q || r.fips===q);
  const rows=exact?[exact]:study.rows.filter(r=>r.name.toLowerCase().includes(q));
  const column=study.columns.indexOf(sort);
  return rows.sort((a,b)=>{
    if(column>=0) {
      const x=a.values[column],y=b.values[column];
      if(x==null || y==null) {
        if(x!==y) return x==null?1:-1;
      } else if(x!==y) return y-x;
    }
    return a.name.localeCompare(b.name,"en-US");
  });
}

function initResidentialElectricity(parent,through) {
  const box=tn("details",undefined,"health-section");
  box.id="residential-electricity";
  const bar=tn("div",undefined,"monitor-controls"),status=tn("p","","val-note"),out=tn("div");
  status.setAttribute("role","status");
  const measure=tn("select"),order=tn("select"),search=tn("input");
  search.type="search";
  search.placeholder="State, code or FIPS";
  search.maxLength=40;
  for(const mode of ["All households","Owners","Renters","Bills and income","Price change"])
    measure.add(new Option(mode,mode));
  for(const [caption,control] of [["Electricity view",measure],["Find state",search],["Order by",order]]) {
    const label=tn("label",caption+" ");
    control.setAttribute("aria-label",caption);
    label.append(control);
    bar.append(label);
  }
  let offset=0,previousMode="";
  const pageSize=12;
  const draw=()=>{
    out.replaceChildren();
    status.textContent="";
    if(!box.open) return;
    let study;
    try {
      study=electricityStudy(report.residential_electricity,report.as_of,through.value,measure.value);
    } catch(error) {
      status.textContent=error.message;
      order.disabled=true;
      return;
    }
    const previousOrder=order.value;
    order.replaceChildren(new Option("State","State"));
    for(const label of study.columns) order.add(new Option(label+" ↓",label));
    if(previousMode===measure.value && study.columns.includes(previousOrder)) order.value=previousOrder;
    previousMode=measure.value;
    order.disabled=!study.rows.length;
    if(!study.rows.length) {
      status.textContent=study.missing.every(x=>x.endsWith("before release"))?
        "No edition published through "+through.value+".":"No matching electricity edition in this report.";
      return;
    }
    const rows=residentialSelection(study,search.value,order.value);
    if(offset>=rows.length) offset=0;
    const range=rows.length?(offset+1)+"–"+Math.min(rows.length,offset+pageSize)+" of "+rows.length:"No matching states";
    status.textContent=range+" · Through "+through.value+" · "+study.sources.map(r=>
      r.key.toUpperCase()+" published "+r.published).join(" · ")+(study.missing.length?" · "+study.missing.join(" · "):"");
    const note=tn("p",study.note,"val-note");
    const links=tn("p","Sources · ","val-note");
    for(const item of study.sources) for(const [name,url] of item.links)
      links.append(connectedLink(name+" ↗",url)," · ");
    links.append(connectedLink("Census FIPS ↗",study.geography));
    out.append(note);
    if(rows.length) {
      const fmt=(v,j)=>v===null?"—":v.toLocaleString("en-US",{
        minimumFractionDigits:study.precision[j],maximumFractionDigits:study.precision[j]});
      const signed=(v,j)=>study.mode==="Price change" && j>=2 && v>0?"+"+fmt(v,j):fmt(v,j);
      out.append(terminalTable(["State","FIPS",...study.columns],rows.slice(offset,offset+pageSize).map(r=>
        [r.name+" · "+r.code,r.fips,...r.values.map(signed)])));
      const actions=tn("div",undefined,"monitor-controls");
      if(offset>0) actions.append(tb("Previous states",()=>{offset-=pageSize;draw();}));
      if(offset+pageSize<rows.length) actions.append(tb("More states",()=>{offset+=pageSize;draw();}));
      const filter=search.value,sort=order.value;
      actions.append(tb("Export filtered states",()=>{
        if(through.value!==study.through || report.as_of!==study.asOf || measure.value!==study.mode ||
           filter!==search.value || sort!==order.value) {draw();return;}
        saveDownload(JSON.stringify({...study,filter,sort,rows},null,2),
          "residential-electricity-"+study.through+".json","application/json");
      }));
      out.append(actions);
    }
    out.append(links);
  };
  const refresh=()=>{offset=0;draw();};
  measure.onchange=order.onchange=search.oninput=refresh;
  through.addEventListener("input",refresh);
  through.addEventListener("change",refresh);
  box.ontoggle=refresh;
  box.append(tn("summary","Household electricity burden · bills and residential prices"),bar,status,out);
  parent.append(box);
}

function initGlobalReleases(countries) {
  const cutoff=$("atlas-through");
  if(!cutoff || !$("atlas-detail")) return;
  const panel=tn("details"), bar=tn("div",undefined,"monitor-controls"), help=tn("details");
  const file=tn("input"), query=tn("input"), status=tn("p","","val-note"), output=tn("div");
  panel.id="global-releases";
  file.type="file"; file.accept=".json"; file.setAttribute("aria-label","Regional release JSON");
  query.type="search"; query.setAttribute("aria-label","Find release rows"); query.placeholder="Search loaded rows";
  status.setAttribute("role","status");
  const station=tn("div",undefined,"monitor-controls"), metric=tn("select");
  metric.setAttribute("aria-label","Central Park temperature");
  for(const key of ["Average","High","Low"]) metric.add(new Option(key+" temperature",key));
  const source=tn("a","NWS station history ↗");
  source.href="https://www.weather.gov/okx/centralparkhistorical";
  source.target="_blank";
  source.rel="noopener noreferrer";
  station.append(metric,source);
  let packet=null, study=null, token=0, offset=0, archived=false;
  function draw() {
    output.replaceChildren();
    if(!study) return;
    const q=query.value.trim().toLowerCase();
    const rows=study.rows.filter(r=>r.some(v=>String(v??"").toLowerCase().includes(q)));
    status.textContent=study.note+" · "+rows.length+" / "+study.rows.length+" rows through "+cutoff.value;
    if(!rows.length) return;
    const format=v=>typeof v==="number"?v.toLocaleString("en-US",{maximumFractionDigits:6}):v;
    output.append(terminalTable(study.headers,rows.slice(offset,offset+15).map(r=>r.map(format))));
    if(offset) output.append(tb("Previous observations",()=>{offset-=15;draw();}));
    if(offset+15<rows.length) output.append(tb("More observations",()=>{offset+=15;draw();}));
  }
  function update() {
    study=null;offset=0;status.textContent="";output.replaceChildren();
    station.hidden=!archived;
    if(!packet) return;
    try {
      if(!cutoff.value || !cutoff.validity.valid || cutoff.value>report.as_of) throw Error("Choose a valid Atlas date through "+report.as_of+".");
      study=globalRelease(packet,cutoff.value,countries);
      if(archived) study.note=study.rows.length?
        study.note+" · Gaps are unobserved here. Accepted means transcribed from a completed daily report, without independent quality control.":
        "No selected NWS reports published by this date.";
      draw();
    } catch(e) { status.textContent=e.message; }
  }
  function clear(){token++;packet=null;archived=false;file.value=query.value="";update();}
  function showStation() {
    clear();
    archived=true;
    local.open=false;
    packet=centralParkClimate(metric.value);
    update();
  }
  metric.onchange=showStation;
  file.onchange=async()=>{
    const item=file.files[0];clear();const id=token;
    if(!item) return;
    try {
      if(item.size>5000000) throw Error();
      const data=JSON.parse(await item.text());
      if(id!==token) return;
      if(!data || typeof data!=="object") throw Error();
      packet=data;update();
    } catch { if(id===token) status.textContent="Use a release JSON object up to 5 MB."; }
  };
  cutoff.addEventListener("input",update);
  query.oninput=()=>{offset=0;draw();};
  $("atlas-clear").addEventListener("click",clear);
  window.addEventListener("pagehide",clear);
  const local=tn("details");
  local.append(tn("summary","Use a private regional file"),file,help);
  station.hidden=true;
  bar.append(tb("Central Park daily climate",showStation),query,tb("Clear release",clear));
  help.append(tn("summary","File fields and methods"));
  for(const line of [
    "Supply mode, source, basis, unit and rows. Each row needs published, known and citation. Dates YYYY-MM-DD. Use null for unavailable numbers.",
    "Commercial fleet or Flight archive · permitted and commercialOnly true, edition. Rows require id, date, public true, published after date. Fleet · imo, flag, registry, capacity, capacityBasis, parties, cargoClass, low, high, cargoUnit, cargoMethod, notice. Flight · registration, aircraftType, carrier, observed UTC, altitudeFt, altitudeBasis, speedKt, trackDeg.",
    "Monthly transport · permitted and aggregate true, edition, month YYYY-MM. Ports · port, terminal, infrastructure, owner, cargo, arrivals, departures, sample, queued, waitHours total, throughput, portTotal, capacity.",
    "Corridors · origin, destination, commodity, observed, method, low, estimate, high. Fleet · region, fleet, commodity, available, operating, covered, eligibleDays, method, low, estimate, high. Liner · scope, origin, partner, value.",
    "Air routes · origin, destination, carrier, flights, cargoFlights, seats, asm, rpm. Air operations · airport, carrier, scheduled, cancelled, diverted, late, weather, carrierDelay, other. Visitors · region, origin, visits, overnight, nights.",
    "Transport fuel · transport, region, fuel, boundary, activity, low, estimate, high, kgCO2ePerKg, factorSource, factorPublished, assumption, interval.",
    "Airline costs · carrier, scope, asm, rpm, passenger, revenue, cost, fuel, labor. Freight rates · route, routeClass, container, pricing, rate. Mode shift · route, fromMode, toMode, tonnes, fromPct, toPct, requestPct, freeTonnes, fromCost, toCost.",
    "Fishing effort · jurisdiction, zone, zoneVersion, flag, gear, coarse, protected, areaKm2, method, low, estimate, high, authority, authorizations. Seafood · year, country, species, series, weight, suppressed, tonnes, currency, value. Sourcing · issuer, region, species, disclosed, disclosure, regionTonnes, issuerTonnes, production, productionBasis.",
    "Services · edition, classes. Annual reporter, partner, year, code, flow (Imports or Exports) and value. Facilitation · reporter, article, measure, updated, implementation, singleWindow and enquiry.",
    "Export complexity · period (year), edition, reporters, products. Rows need year, edition, reporter, product and exports. Diversity counts products with revealed comparative advantage ≥ 1. Ubiquity counts qualifying reporters. Mean ubiquity averages those product counts within each reporter.",
    "Climate · daily start and end, kind (Station or Grid), location, variable, level, history and reference. Supply date, value, normal, quality (Accepted, Flagged or Missing) and revision.",
    "Storage, Exchange and Reserves · market, location, minutes, start and exclusive end in UTC. Each row needs at (YYYY-MM-DDTHH:mmZ) and version. Storage (MW) · chargeMW, dischargeMW, availableMW and energyMWh. Exchange (MW) · add to in header, from (location), to, scheduledMW and physicalMW per row. Reserves (e.g. USD/MW-h) · product in header and row, price, requiredMW and awardedMW.",
    "Electricity · one market, location, currency/MWh, resolution in minutes, start and exclusive end. Use YYYY-MM-DDTHH:mmZ. Supply at, product (Day ahead, Real time or Intraday), version, price, energy, congestion and loss. SD requires a complete window."
  ]) help.append(tn("p",line,"val-note"));
  panel.append(tn("summary","Regional releases · trade, climate, electricity and transport"),
    tn("p","Atlas Through controls release eligibility. Filtering narrows the table and keeps the full calculation sample.","val-note"),
    bar,station,status,output);
  initResidentialElectricity(panel,cutoff);
  panel.append(local);
  $("atlas-detail").before(panel);
}
