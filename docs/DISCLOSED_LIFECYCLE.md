# Corporate events and filing dates

**YEL-CORE-013 · YEL-DEALS-033** with issuer history context for YEL-CORE-001, YEL-CORE-003, YEL-CORE-004, YEL-CORE-008, YEL-EQUITY-031 and YEL-EQUITY-041.

In an SEC report, open **Models → Open model → Three-statement model → Corporate events**. This register works across companies without a file or login. Search by issuer name, exact ticker, issuer CIK or a full SEC accession with or without hyphens. An accession selects a single submission. Select an event type and a public date, then order by publication or event day. Use **Export events** for the displayed documents and **Export directory checks** for the matching report observations. The table supports keyboard scrolling on narrow screens.

The selection contains 52 observations from 30 SEC documents in 29 filings across eight issuers at the December 25, 2026 cutoff. The December 19 cutoff returns 44 observations from 27 documents in 26 filings. Each observation describes what a source disclosed. Repeated observations of the same action must not be added together. The review supplies no price adjustments, ticker bindings, position changes or inferred delisting outcomes. It does not activate a service, modify the identity directory or use local transaction imports. The US cases leave Open DART, EDINET, FINRA feeds and other provider coverage unverified.

## Which dates count?

`disclosedLifecycle(before, through, cik)` returns fresh records ordered by public day. A document must be public **before** the report cutoff and **on or before** the selected day. An empty CIK includes all issuers. Positive decimal identifiers normalize to ten digits. Invalid dates, reversed ranges and invalid issuer identifiers fail closed.

* `published` controls eligibility. `filed` is the supported filing date. `accepted` is the displayed EDGAR date and local time when directly available. Same-day rows do not claim a confirmed sequence.
* `event_date` concerns the particular decision, announcement or reported occurrence. Read the status first. A plan can change and a cover can show a symbol before trading begins. Missing dates stay blank in CSV and sort last in event order.
* `cik`, `issuer` and `symbol` describe issuer context in the document. Ticker searches use eligible reported symbols and follow the matching CIK through its history. A proposed ticker in narrative alone does not establish a symbol. `filer_cik` and `filer` identify the submitting party separately.
* `venue` identifies the particular market discussed in the observation, including an application that the operator had yet to approve. A blank means no market has been assigned to that row.
* `source` links the filing document or exhibit. `index` is a constructed EDGAR reference. `verification` and `date_source` distinguish checked indexes, submission headers and SEC directory evidence. A document without an acceptance timestamp remains usable when there is independent dated publication evidence.

### Directory comparisons

The comparison uses two fixed published report editions, each visible from its report day. It holds the listing values as published, even when a later filing disagrees. The CSV includes generation time in UTC, archive identifier and SHA-256. Digests identify the original archives, which are not distributed with the register.

| Edition | Archive | SEC listing rows | CIK 0001782303 | CIK 0001380106 |
| --- | --- | ---: | --- | --- |
| 2026-12-19 | 17322828925 | 5,819 | BOLD · Boundless Bio, Inc. | RPID · Rapid Micro Biosystems |
| 2026-12-25 | 17860068200 | 5,804 | BOLD · Serapha Bio, Inc. | Absent from report |

The second edition has no AATD row. Neither an absent observation nor an unchanged ticker establishes the trading status of a security. The two snapshots are independent of the selected model and are not a complete directory history.

## Cases to reproduce

### Exchange notices and trading status

Search **AMZE**. The [Amaze 10-Q](https://www.sec.gov/Archives/edgar/data/1880343/000149315226051840/form10-q.htm) [became available on November 13](https://www.sec.gov/Archives/edgar/data/1880343/000149315226051840/0001493152-26-051840-index.htm). Its [delisting note](https://www.sec.gov/Archives/edgar/data/1880343/000149315226051840/R27.htm) dates the halt to July 13, the one-for-eight reverse split to July 24, the suspension notice to September 29, the exchange filing to October 1 and the effective removal to October 12. Use the issuer’s explicit effective date. The filing confirms OTC Pink quotation without specifying its first day. The November 3 OTCID Basic Market application remained pending.

Search **LESL** or **LESLQ**. [Leslie’s annual filing](https://www.sec.gov/Archives/edgar/data/1821806/000119312526498520/lesl-20261003.htm) became [public on December 16](https://www.sec.gov/Archives/edgar/data/1821806/000119312526498520/0001193125-26-498520-index.htm). Its cover records both Nasdaq suspension and the start of Pink Limited trading on October 6 under different tickers. The December 11 Form 25 initiated a timetable. Leave the actual removal date blank until confirmed.

Search **0001193125-26-504224**. The [Rapid Micro Biosystems certification](https://www.sec.gov/Archives/edgar/data/1380106/000119312526504224/d191311d1512g.htm) covers Class A common stock under Rules 12g-4(a)(1) and 12h-3(b)(1)(i). It was signed December 21. The [SEC archive directory](https://www.sec.gov/Archives/edgar/data/1380106/) independently supports that publication day. Leave the filing and acceptance fields blank. Neither a reporting suspension certification nor an absent ticker establishes the date of the last trade.

### Boundless Bio and Serapha Bio

Search **BOLD** through December 19. The [June agreement](https://www.sec.gov/Archives/edgar/data/1782303/000119312526278570/d159021d8k.htm) precedes the [August amendment](https://www.sec.gov/Archives/edgar/data/1782303/000119312526374787/d111273d8k.htm) covering award conversion and warrants. The [December 1 filing](https://www.sec.gov/Archives/edgar/data/1782303/000119312526482926/d16726d8k.htm) estimated a conditional $2.10 to $2.25 pre-split dividend. The [December 7 current report](https://www.sec.gov/Archives/edgar/data/1782303/000119312526488904/d172586d8k.htm) records a December 3 shareholder vote for a range of ratios. [Exhibit 99.1](https://www.sec.gov/Archives/edgar/data/1782303/000119312526488904/d172586dex991.htm) dates the board’s 1-for-30 decision to December 4 and projects AATD trading on December 21.

Move through December 21 for the [AATD cover](https://www.sec.gov/Archives/edgar/data/1782303/000119312526504504/d208851d8k.htm). Move through December 22 for the [completed transaction](https://www.sec.gov/Archives/edgar/data/1782303/000119312526507016/d103009d8k.htm) and [cover facts](https://www.sec.gov/Archives/edgar/data/1782303/000119312526507016/R1.htm). The $2.25 dividend went to December 14 holders on December 17. Nasdaq set the ex-date to December 18. That morning the reverse split took legal effect at 08:45 ET and the public issuer’s name changed at 08:48 ET. The target survived as Serapha Bio Operating Company Corp. The merger ratio was 0.2892 public-company shares per pre-merger Serapha share, subject to the agreement. The issuer confirmed post-merger, post-split trading at the December 22 open.

### Rapid Micro Biosystems and Nasdaq

Search **RPID**. The [November merger agreement](https://www.sec.gov/Archives/edgar/data/1380106/000110465926128328/tm2629893d1_8k.htm) specified a $0.75 tender for Class A and B. The [December 9 current report](https://www.sec.gov/Archives/edgar/data/1380106/000110465926135829/tm2629893d6_8k.htm) reported tender acceptance, completion and an expected suspension of Class A trading. The issuer requested a Form 25 and separately stated its intent to file Form 15.

[Form 25-NSE](https://www.sec.gov/Archives/edgar/data/1354457/000135445726001155/primary_doc.xml) names Nasdaq Stock Market LLC, CIK 0001354457, as exchange and Rapid, CIK 0001380106, as issuer. It identifies Class A stock and cites 17 CFR 240.12d2-2(a)(3). The signature and [issuer](https://www.sec.gov/Archives/edgar/data/1380106/) and [exchange](https://www.sec.gov/Archives/edgar/data/1354457/) directory entries support December 9 availability. Both entries show 09:58:43. Document and index links use Nasdaq’s filer path. The date link retains the separate issuer directory. Neither directory stamp is treated as acceptance. The formal filing day for the XML remains blank. The 8-K filing day is also present in the December 19 report metadata. No effective removal or deregistration date is calculated.

### Trading venue and name changes

* **BTAIQ** · [BioXcel’s October 30 cover](https://www.sec.gov/Archives/edgar/data/1720893/000110465926120737/tm2624733d2_8k.htm) confirms a September 8 suspension and OTC trading. [The November notice](https://www.sec.gov/Archives/edgar/data/1720893/000110465926129119/tm2630073d1_nt10q.htm) dates the legal name change to November 13. [BX Liquidation’s December 18 filing](https://www.sec.gov/Archives/edgar/data/1720893/000110465926139112/tm2632303d1_8k.htm) reports FINRA processing on November 24 and plan effectiveness on December 17. Cancellation preserved evidence of distribution rights. The acceptance time comes from the [submission header](https://www.sec.gov/Archives/edgar/data/1720893/000110465926139112/0001104659-26-139112.txt).
* **SPRB** · [April 2025 notice](https://www.sec.gov/Archives/edgar/data/1683553/000095017025058863/sprb-20250421.htm) and [July approval](https://www.sec.gov/Archives/edgar/data/1683553/000095017025098340/sprb-20250722.htm) precede the [August report](https://www.sec.gov/Archives/edgar/data/1683553/000095017025108888/sprb-20250630.htm) of adjusted trading on OTCQB as SPRBD on August 7. July had projected August 5 on OTC Pink as SPRB. The [November report](https://www.sec.gov/Archives/edgar/data/1683553/000119312525274234/sprb-20250930.htm) confirms Nasdaq trading resumed September 15. Note 1 describes April 29 as a delisting while the risk factors say suspension. That difference persists in [Q2 2026](https://www.sec.gov/Archives/edgar/data/1683553/000119312526345876/sprb-20260630.htm). [Q3 2026](https://www.sec.gov/Archives/edgar/data/1683553/000119312526452714/sprb-20260930.htm) uses suspension in both sections and dates the 1-for-75 split to August 4, 2025.

### Distribution changes

* **Inland** · The [annual report](https://www.sec.gov/Archives/edgar/data/1528985/000156459020011618/ck0001528985-10k_20191231.htm) and [Q1 report](https://www.sec.gov/Archives/edgar/data/1528985/000156459020025110/ck0001528985-10q_20200331.htm) disagree on the declaration date of the same $0.226875 cash distribution. The [March 30 postponement](https://www.sec.gov/Archives/edgar/data/1528985/000089262620000016/ireit-8k20200330.htm) moved the record date and expected payment. [May 27’s letter](https://www.sec.gov/Archives/edgar/data/1528985/000156459020027057/ck0001528985-ex991_16.htm) announced rescission. [Q2 2020 Note 8](https://www.sec.gov/Archives/edgar/data/1528985/000156459020040299/ck0001528985-10q_20200630.htm) shows $8.173 million declared and fully reversed. [Q2 2021 Note 8](https://www.sec.gov/Archives/edgar/data/1528985/000156459021043049/ck1528985-10q_20210630.htm) attributes the separate $10.841 million payment to the prior year.
* **GE** · The [February approval](https://www.sec.gov/Archives/edgar/data/40545/000004054524000040/ex991spinapprovalpressrele.htm) and [April completion](https://www.sec.gov/Archives/edgar/data/40545/000119312524084038/d792336d8k.htm) support one GE Vernova share per four GE shares held March 19, 2024. Fractional cash was prospective. GEV denotes the separate issuer.

## Local checks

Run `node --test tests/test_disclosure_lifecycle.cjs tests/test_disclosure_crosswalk.cjs tests/test_action_review.cjs` and `python -B tests/browser_disclosure_lifecycle.py` from the repository root. The browser test uses generated reports and loopback requests only.
