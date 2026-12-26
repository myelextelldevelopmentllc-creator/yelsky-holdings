# Public subsidiary and joint venture disclosures

YEL-EQUITY-018 and YEL-EQUITY-034 remain partial. In **Exposure graph**, open **SEC · Subsidiaries, joint ventures and ownership history**. The panel displays 14 manually checked observations from six public filings when the report cutoff permits. It works without a file or an account. Use the filer, subject and observation filters to follow specific disclosures.

**SEC filings before** excludes the selected day and cannot go beyond the report date. Rewinding removes later filings and their links. The controls clear unavailable filters and announce that change. The dates come from the SEC indexes. They establish when a filing was public, which may differ from the first public mention of an event, the site's receipt of a document or an analyst's review. These examples were checked against the original SEC documents on December 26, 2026. The archive need not contain each document.

The static application code includes the public examples. The cutoff governs the observations shown in the panel. Use independently dated source receipts for historical backtests. The panel does not supply a point-in-time data feed.

The observation column keeps the date precision of the reported event or position. A month identifies a month only. Where no separate date is given, the source column still identifies the reporting period. Dates leave gaps between statements. An omitted party or a later filing does not by itself establish a sale or the end of a relationship.

## Reading the original disclosures

**Lucid USA** illustrates the difference between a commercial relationship and a subsidiary listing.

* [Lucid Group 10-Q filed November 7, 2024](https://www.sec.gov/Archives/edgar/data/1811210/000162828024046263/0001628280-24-046263-index.htm). [Exhibit 10.1](https://www.sec.gov/Archives/edgar/data/1811210/000162828024046263/q3fy2410q-ex101.htm) identifies Panasonic Corporation of North America as seller and Lucid USA as buyer in an agreement effective October 1, 2024. The contract gives no grounds for an equity link.
* [Lucid Group 10-K filed February 24, 2026](https://www.sec.gov/Archives/edgar/data/1811210/000162828026011053/0001628280-26-011053-index.htm). [Exhibit 21.1](https://www.sec.gov/Archives/edgar/data/1811210/000162828026011053/fy25form10-kxex211.htm) lists Lucid USA, Inc. as a significant subsidiary in Delaware as of December 31, 2025. The row gives neither a direct holder nor a percentage.

**Rivian joint venture** shows how a filer, a holder and a consolidated entity can differ. In [Rivian’s 10-K filed February 12, 2026](https://www.sec.gov/Archives/edgar/data/1874178/000187417826000008/0001874178-26-000008-index.htm), [Exhibit 21.1](https://www.sec.gov/Archives/edgar/data/1874178/000187417826000008/ex-2112025subsidiaries.htm) lists Rivian JV SPV, LLC and Rivian and Volkswagen Group Technologies, LLC in Delaware. It gives no separate effective date. [Item 7 and Note 19](https://www.sec.gov/Archives/edgar/data/1874178/000187417826000008/rivn-20251231.htm) supply the following distinctions.

* Rivian describes its holding company as wholly owned. The holding company holds 50% of the joint venture equity. Counting that stake again under Rivian would double count it.
* Volkswagen Group received 50% of the venture equity at formation in November 2024. This identifies the group without assigning its stake to a particular affiliate.
* Rivian consolidates the variable interest entity as its primary beneficiary. This accounting treatment gives no voting percentage.

**Mind Robotics** is the collective name for Mind Robotics, Inc. and Mind Robotics, LLC in the cited reports. Note 19 of that same 10-K describes a resulting 53.5% equity interest after the November 2025 seed round and consolidation as primary beneficiary as of December 31, 2025. Both observations first appear at the February 13, 2026 cutoff, after the filing on February 12. Each subsequent 10-Q reports one interest for the pair on a shares outstanding basis. The table does not apportion those percentages to individual entities or calculate a change from the seed round.

| SEC filing | Note 2, Strategic investments | Rivian's reported position |
| --- | --- | --- |
| [April 30, 2026](https://www.sec.gov/Archives/edgar/data/1874178/000187417826000035/0001874178-26-000035-index.htm) | [March quarter](https://www.sec.gov/Archives/edgar/data/1874178/000187417826000035/rivn-20260331.htm) | March deconsolidation and switch to the equity method. 37.6% on March 31. |
| [July 30, 2026](https://www.sec.gov/Archives/edgar/data/1874178/000187417826000054/0001874178-26-000054-index.htm) | [June quarter](https://www.sec.gov/Archives/edgar/data/1874178/000187417826000054/rivn-20260630.htm) | 32.1% on June 30. |
| [October 29, 2026](https://www.sec.gov/Archives/edgar/data/1874178/000187417826000066/0001874178-26-000066-index.htm) | [September quarter](https://www.sec.gov/Archives/edgar/data/1874178/000187417826000066/rivn-20260930.htm) | 31.2% on September 30. |

## Scope and verification

These observations support direct inspection of the linked documents. They provide no complete corporate roster, verified ownership graph, legal control conclusion, voting stake or inference of ongoing activity. The panel does not parse filings, resolve identities by name, import candidates, change private decisions, write graph records or activate a feed. Existing [typed ownership review](blueprint/CORPORATE_OWNERSHIP_CONTROL_PILOT.md) and [persistence and rights checks](blueprint/TYPED_OWNERSHIP_PERSISTENCE.md) still apply separately.

Run `node --test tests/test_public_ownership_evidence.cjs` for filing dates, directions, bases and isolation. Run `PYTHONPATH=.:tests python -B tests/browser_public_ownership_evidence.py` with Playwright and Chromium for local checks at 320, 390, 1280, 1440, 1920, 2560 and 3440 pixels. The browser test blocks external requests and inspects the links without following them.
