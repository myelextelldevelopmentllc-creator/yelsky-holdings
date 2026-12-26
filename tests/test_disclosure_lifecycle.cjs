const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const src = fs.readFileSync("research/model_suite.js", "utf8");
const {disclosedLifecycle:read, lifecycleSelection:select} = vm.runInNewContext(
  src + ";({disclosedLifecycle, lifecycleSelection})");
const end = "2026-12-25", earlier = "2026-12-19";
const records = read(end, end);
const plain = rows => JSON.parse(JSON.stringify(rows));

test("only eligible SEC publications, with bounded date inputs and positive issuer identifiers", () => {
  assert.equal(read("2026-06-23", "2026-06-23", 1782303).length, 0);
  assert.equal(read("2026-06-24", "2026-06-23", 1782303).length, 1);
  for (const value of [null, 0, true, {}, [], "", "2026-12-25 ", "2026-02-29", "2026-00-01",
      "2026-12-25T00:00:00Z", "2026-1-1", "2026-11-31"]) {
    assert.throws(() => read(value, earlier));
    assert.throws(() => read(end, value));
  }
  assert.throws(() => read(earlier, end));
  for (const cik of [0, -1, 1.5, 1e11, false, NaN, ["1782303"], {}, null,
      "0000000000", "00001782303", " 1782303", "1e6", "12.3", "RPID", "／", "123\n"])
    assert.throws(() => read(end, end, cik));
  assert.deepEqual(plain(read(end, end, 1782303)), plain(read(end, end, "0001782303")));
  assert.equal(read(end, end, 1354457).length, 0);
  assert.equal(read(end, end, "1").length, 0);
});

test("all document dates, issuer archive paths and acceptance evidence are independently traceable", () => {
  const documents = [
    ["2020-03-18", "0001564590-20-011618", "16:38:58", 1],
    ["2020-03-30", "0000892626-20-000016", "17:05:52", 1],
    ["2020-05-13", "0001564590-20-025110", "16:59:48", 1],
    ["2020-05-27", "0001564590-20-027057", "17:00:46", 1],
    ["2020-08-14", "0001564590-20-040299", "16:21:53", 1],
    ["2021-08-10", "0001564590-21-043049", "15:43:26", 1],
    ["2024-02-29", "0000040545-24-000040", "16:54:09", 1],
    ["2024-04-02", "0001193125-24-084038", "06:42:06", 1],
    ["2025-04-25", "0000950170-25-058863", "17:15:10", 1],
    ["2025-07-24", "0000950170-25-098340", "16:12:04", 1],
    ["2025-08-14", "0000950170-25-108888", "16:15:56", 2],
    ["2025-11-10", "0001193125-25-274234", "16:10:38", 1],
    ["2026-08-12", "0001193125-26-345876", "09:10:42", 1],
    ["2026-11-09", "0001193125-26-452714", "08:10:34", 2],
    ["2026-06-23", "0001193125-26-278570", "08:30:21", 1],
    ["2026-08-28", "0001193125-26-374787", "17:25:54", 1],
    ["2026-10-30", "0001104659-26-120737", "17:15:18", 1],
    ["2026-11-13", "0001493152-26-051840", "17:18:35", 7],
    ["2026-11-16", "0001104659-26-128328", "16:14:35", 1],
    ["2026-11-17", "0001104659-26-129119", "17:00:04", 1],
    ["2026-12-01", "0001193125-26-482926", "07:33:24", 1],
    ["2026-12-07", "0001193125-26-488904", "07:23:44", 4],
    ["2026-12-09", "0001104659-26-135829", null, 4],
    ["2026-12-09", "0001354457-26-001155", null, 1],
    ["2026-12-16", "0001193125-26-498520", "08:00:47", 4],
    ["2026-12-18", "0001104659-26-139112", "16:05:22", 2],
    ["2026-12-21", "0001193125-26-504224", null, 1],
    ["2026-12-21", "0001193125-26-504504", "09:25:08", 1],
    ["2026-12-22", "0001193125-26-507016", "17:17:24", 6]
  ];
  assert.equal(records.length, 52);
  assert.equal(new Set(records.map(r => r.source)).size, 30);
  assert.ok(records.every((r,i) => !i || r.published >= records[i - 1].published));
  assert.equal(new Set(records.map(r => r.accession)).size, documents.length);
  assert.equal(new Set(records.map(r => [r.accession, r.kind, r.status].join("/"))).size, records.length);
  for (const [published, accession, time, count] of documents) {
    const group = records.filter(r => r.accession === accession);
    assert.equal(group.length, count);
    assert.equal(read(end, published).length,
      documents.reduce((n, [d,,, c]) => n + (d <= published ? c : 0), 0));
    assert.equal(read(published, published).length,
      documents.reduce((n, [d,,, c]) => n + (d < published ? c : 0), 0));
    for (const r of group) {
      assert.equal(r.published, published);
      assert.equal(r.filed, ["25-NSE", "15-12G"].includes(r.form) ? null : published);
      assert.equal(r.accepted, time ? published + " " + time : null);
      assert.match(r.cik, /^\d{10}$/);
      assert.match(r.document, /^[a-z0-9][a-z0-9_-]*\.(htm|xml)$/);
      const root = "https://www.sec.gov/Archives/edgar/data/" + Number(r.cik) + "/";
      const archive = r.form === "25-NSE" ? "https://www.sec.gov/Archives/edgar/data/1354457/" : root;
      const dir = archive + accession.replaceAll("-", "") + "/";
      assert.equal(r.source, dir + r.document);
      assert.equal(r.index, dir + accession + "-index.htm");
      assert.equal(r.date_source, !time ? root :
        ["0001104659-26-139112", "0000892626-20-000016", "0001564590-20-027057"].includes(accession) ? dir + accession + ".txt" : r.index);
      assert.ok(r.event_date === null || r.event_date <= r.published);
      if (r.form !== "25-NSE") {
        assert.equal(r.filer_cik, r.cik);
        assert.equal(r.filer, r.issuer);
      }
    }
  }
});

test("votes, amended terms, pre-split payments and post-merger shares have different meanings", () => {
  const old = read(earlier, earlier, 1782303);
  assert.equal(old.length, 7);
  assert.ok(old.every(r => r.symbol === "BOLD" && r.issuer === "Boundless Bio, Inc."));
  assert.match(old[1].description, /restricted stock units.*pre-funded warrants/);
  assert.match(old[2].description, /\$2\.10 to \$2\.25/);
  assert.match(old[4].description, /10 to 60/);
  assert.equal(old[5].event_date, "2026-12-04");
  assert.match(old[5].description, /1-for-30/);
  assert.equal(old[5].document, "d172586dex991.htm");
  assert.equal(old[6].status, "Trading outlook issued");
  assert.match(old[6].description, /AATD on December 21/);
  assert.doesNotMatch(JSON.stringify(old), /0\.2892|Trading confirmed|Merger completed|dividend paid/);
  assert.doesNotMatch(JSON.stringify(read(end, "2026-12-06", 1782303)), /1-for-30|AATD/);
  const cover = read(end, "2026-12-21", "1782303").at(-1);
  assert.equal(cover.symbol, "AATD");
  assert.equal(cover.event_date, null);
  assert.equal(cover.status, "Cover observation");
  const [cash, ex, split, deal, name, start] = read(end, end, "1782303").slice(-6);
  assert.equal(ex.kind, "Distribution");
  assert.equal(ex.event_date, "2026-12-18");
  assert.equal(cash.event_date, "2026-12-17");
  assert.match(cash.description, /\$2\.25 per pre-split share/);
  assert.equal(split.event_date, "2026-12-18");
  assert.match(split.description, /1-for-30.*08:45/);
  assert.match(deal.description, /0\.2892.*per pre-merger Serapha/);
  assert.match(name.description, /Boundless Bio.*Serapha Bio.*08:48/);
  assert.equal(start.event_date, "2026-12-22");
  assert.equal(start.symbol, "AATD");
});

test("issuer request, expected suspension, completed transaction and exchange notification stay separate", () => {
  assert.equal(read("2026-12-09", "2026-12-09", 1380106).length, 1);
  const [signed, tender, sale, halt, request, notice] = read(end, "2026-12-09", 1380106);
  assert.match(signed.description, /\$0\.75 per Class A or B/);
  assert.match(tender.description, /35,543,518 Class A/);
  assert.equal(sale.status, "Merger completed");
  assert.equal(halt.status, "Expected");
  assert.equal(request.event_date, null);
  assert.equal(request.kind, "Form 25");
  assert.equal(notice.form, "25-NSE");
  assert.equal(notice.symbol, "");
  assert.equal(notice.cik, "0001380106");
  assert.equal(notice.filer_cik, "0001354457");
  assert.equal(notice.filer, "Nasdaq Stock Market LLC");
  assert.equal(notice.verification, "SEC directory");
  assert.match(notice.description, /240\.12d2-2\(a\)\(3\)/);
  assert.equal(notice.document, "primary_doc.xml");
  assert.equal(notice.source, "https://www.sec.gov/Archives/edgar/data/1354457/000135445726001155/primary_doc.xml");
  assert.equal(notice.date_source, "https://www.sec.gov/Archives/edgar/data/1380106/");
  assert.equal(notice.filed, null);
  assert.equal(notice.accepted, null);
});

test("confirmed suspension and legal name are visible only after the respective publication", () => {
  assert.equal(read(end, "2026-10-29", 1720893).length, 0);
  const [halt, name] = read(end, "2026-12-17", 1720893);
  assert.equal(halt.event_date, "2026-09-08");
  assert.equal(halt.status, "Issuer confirmed");
  assert.equal(name.event_date, "2026-11-13");
  assert.equal(name.form, "NT 10-Q");
  assert.doesNotMatch(JSON.stringify(read(end, "2026-12-17", 1720893)), /November 24|plan cancelled/);
  const [finra, plan] = read(end, earlier, 1720893).slice(-2);
  assert.equal(finra.event_date, "2026-11-24");
  assert.equal(plan.event_date, "2026-12-17");
  assert.match(plan.description, /distribution right/);
});

test("issuer alias lookup uses eligible symbols and preserves separate archive identities", () => {
  const get = (query, through = end, kind = "") => select(end, through, query, kind);
  assert.equal(get("AATD", earlier).events.length, 0);
  assert.equal(get("Serapha", earlier).snapshots.length, 0);
  assert.equal(get("BOLD", "2026-12-18").snapshots.length, 0);
  assert.equal(get("bold", earlier).snapshots.length, 1);
  for (const query of ["1782303", "0001782303", "Aatd", " bold ", "Serapha", "Boundless"]) {
    const view = get(query);
    assert.equal(view.events.length, 14);
    assert.deepEqual(plain(view.snapshots.map(s => [s.symbol, s.name, s.artifact])), [
      ["BOLD", "Boundless Bio, Inc.", "17322828925"], ["BOLD", "Serapha Bio, Inc.", "17860068200"]]);
  }
  assert.equal(get("RPID", earlier, "Form 25").events.length, 2);
  const rapid = get("RPID");
  assert.equal(rapid.snapshots[0].symbol, "RPID");
  assert.equal(rapid.snapshots[1].status, "Absent from report");
  assert.equal(rapid.snapshots[1].symbol, "");
  assert.equal(get("BTAIQ").snapshots.length, 0);
  assert.equal(get("1354457").events.length, 0);
  assert.equal(get("RPID", end, "Split").snapshots.length, 0);
});

test("event-day sort keeps uncertain dates last and redraws do not retain mutated rows", () => {
  const view = select(end, end, "", "", "Event day");
  assert.equal(view.events.at(-1).event_date, null);
  assert.equal(view.events.filter(r => !r.event_date).length, 6);
  assert.ok(view.events.slice(0, -6).every((r, i, rows) =>
    r.event_date && (!i || rows[i - 1].event_date <= r.event_date)));
  view.events[0].symbol = "wrong";
  view.snapshots[0].name = "wrong";
  assert.doesNotMatch(JSON.stringify(select(end, end)), /wrong/);
  assert.throws(() => select(end, end, "0"));
  assert.throws(() => select(end, end, "12345678910"));
  assert.throws(() => select(end, end, {}));
  assert.throws(() => select(end, end, "", "delisted"));
  assert.throws(() => select(end, end, "", "", "unknown"));
});

test("rescission supersedes the announced schedule without shifting the prior cash payment", () => {
  const view = through => select(end, through, "Inland", "Distribution").events;
  const [first, delayed, conflict, stop, reversal, prior] = view(end);
  assert.equal(first.event_date, "2020-03-17");
  assert.match(first.description, /\$0\.226875.*March 31.*April 1/);
  assert.match(delayed.description, /March 31 to May 29.*April 1 to June 1/);
  assert.equal(conflict.event_date, "2020-03-10");
  assert.equal(view("2020-05-26").length, 3);
  assert.doesNotMatch(JSON.stringify(view("2020-05-26")), /rescind|8\.173/);
  assert.equal(view("2020-05-27").at(-1).accession, stop.accession);
  assert.equal(stop.status, "Rescinded");
  assert.match(reversal.description, /8,173 declared and 8,173 rescinded.*\$8\.173 million/);
  assert.match(prior.description, /\$10\.841 million.*Q4 2019/);
  assert.equal(prior.event_date, null);
  assert.ok(view(end).every(r => r.symbol === ""));
});

test("the GE spin-off distributes a different security, with prospective cash only for fractions", () => {
  assert.equal(select(end, "2024-02-28", "GE").events.length, 0);
  const [plan, done] = select(end, end, "GE", "Distribution").events;
  assert.equal(plan.event_date, "2024-02-29");
  assert.match(plan.description, /March 19.*one GE Vernova share per four GE shares/);
  assert.equal(done.event_date, "2024-04-02");
  assert.match(done.description, /00:10 ET.*would pay cash for fractions/);
  assert.equal(select(end, end, "GEV").events.length, 0);
});

test("OTC symbol and Nasdaq return depend on the source edition, conflicting language remains visible", () => {
  assert.equal(select(end, "2025-08-13", "SPRBD").events.length, 0);
  const [notice, ratio, conflict, otc, nasdaq, repeated, update, split] = select(end, end, "SPRBD").events;
  assert.equal(conflict.published, "2025-08-14");
  assert.equal(repeated.status, "Conflict repeated");
  assert.equal(notice.event_date, "2025-04-22");
  assert.match(ratio.description, /1-for-75.*OTC Pink as SPRB on August 5/);
  assert.equal(otc.event_date, "2025-08-07");
  assert.equal(otc.symbol, "SPRBD");
  assert.equal(nasdaq.event_date, "2025-09-15");
  assert.equal(nasdaq.symbol, "SPRB");
  assert.equal(nasdaq.published, "2025-11-10");
  assert.equal(conflict.status, "Descriptions conflict");
  assert.match(update.description, /suspension/);
  assert.equal(update.event_date, conflict.event_date);
  assert.equal(split.event_date, "2025-08-04");
  assert.ok(!records.some(r => Object.hasOwn(r, "delisted")));
});

test("an issuer-confirmed delisting is distinct from suspension, filing and an OTC application", () => {
  const id="0001493152-26-051840";
  for (const term of ["1880343","AMZE","Amaze",id,id.replaceAll("-","")]) {
    assert.equal(select(end,"2026-11-12",term).events.length,0);
    const {events,snapshots}=select(end,"2026-11-13",term);
    assert.equal(events.length,7);
    assert.ok(events.every(e=>e.cik==="0001880343" && e.form==="10-Q" && e.accession===id));
    assert.deepEqual(plain(events.map(e=>e.event_date)),["2026-07-13","2026-07-24","2026-09-29",
      "2026-10-01","2026-10-12",null,"2026-11-03"]);
    assert.equal(events[4].venue,"NYSE American");
    assert.equal(events[4].kind,"Delisting");
    assert.match(events[4].status,/confirmed/);
    assert.equal(events[5].venue,"OTC Pink");
    assert.equal(events[6].venue,"OTCID Basic Market");
    assert.match(events[6].status,/pending/);
    assert.equal(snapshots.length,0);
  }
  assert.equal(select(end,end,id.slice(1)).events.length,0);
  assert.equal(select(end,end,"0001493152-26-051840?foo").events.length,0);
});

test("registration, issuer application and an exchange effective day cannot be interchanged", () => {
  assert.equal(select(end,"2026-12-15","LESLQ").events.length,0);
  for(const q of ["LESL","LESLQ","0001821806","0001193125-26-498520"]) {
    const rows=select(end,end,q).events;
    assert.equal(rows.length,4);
    assert.deepEqual(plain(rows.map(r=>r.symbol)),["LESL","LESL","LESL","LESLQ"]);
    assert.equal(rows[0].event_date,"2026-10-06");
    assert.equal(rows[3].event_date,rows[0].event_date);
    assert.equal(rows[3].venue,"Pink Limited Market");
    assert.equal(rows[2].event_date,null);
    assert.equal(rows[2].status,"Prospective at disclosure");
    assert.equal(rows[1].form,"10-K");
  }
  const id="0001193125-26-504224";
  assert.equal(select(end,"2026-12-20",id).events.length,0);
  const [entry]=select(end,"2026-12-21",id,"Registration").events;
  assert.equal(entry.form,"15-12G");
  assert.equal(entry.accepted,null);
  assert.equal(entry.filed,null);
  assert.equal(entry.event_date,"2026-12-21");
  assert.equal(entry.date_source,"https://www.sec.gov/Archives/edgar/data/1380106/");
  assert.equal(select(end,end,id,"Form 25").events.length,0);
  assert.equal(select(end,end,"RPID","Delisting").events.length,0);
});
