# OpenFIGI mapping and review pilot

## Scope

This is an offline candidate workflow. It does not send requests to OpenFIGI,
read `OPENFIGI_API_KEY`, submit private holdings, or use paid access. The first
pilot accepts at most ten mapping jobs per response snapshot and supports only
venue-scoped `TICKER` and `ID_ISIN` inputs. Ticker mapping requires either an
exchange code or a MIC. Other identifier types, search, filters, catalog
downloads and automated provider calls remain out of scope until their access,
quota and field-use controls are reviewed.

The official API returns mapping results in the same order as the requests and
may return multiple FIGIs for a job. The normalizer preserves that order and
keeps every result up to a fixed per-job cap. It retains only `figi`,
`compositeFIGI` and `shareClassFIGI`; it discards names, tickers, descriptions,
security types, raw responses and response headers. OpenFIGI states that FIGI
identifiers are dedicated to the public domain. This does not grant rights to
any third-party identifier or to other provider descriptions. See the
[API documentation](https://www.openfigi.com/api/documentation) and
[terms of service](https://www.openfigi.com/docs/terms-of-service).

## Workflow

1. A user obtains an OpenFIGI v3 mapping response separately, using public
   identifiers only. Do not submit portfolio quantities, account information,
   private client identifiers or other confidential data.
2. Pair the ordered request JSON and response JSON and normalize them locally.
   The output records request/response hashes, retrieval time, candidate FIGIs,
   warning/error outcomes and source links. It does not preserve the raw
   response.
3. Open `research/openfigi-review.html` from the dashboard's Entity Identity
   Review page. Import the candidate snapshot and, optionally, a point-in-time
   listing snapshot. Exact ticker matches are context only; exchange-code
   crosswalks are not assumed. Every decision requires an HTTPS evidence link,
   reviewer note and attestation. Draft decisions stay in memory until export.
4. Import the sanitized candidate snapshot and exported reviewer ledger into
   private SQLite. Confirmed rows create a typed input-to-FIGI lookup;
   rejected and unreviewed candidates never resolve. Re-importing the same
   decision is idempotent. Changing a past decision requires a later explicit
   review workflow.

```sh
python -m research.openfigi_pilot normalize \
  --requests mapping-request.json --response mapping-response.json \
  --retrieved-at 2026-11-28T12:00:00Z --out data/raw/identity/openfigi-candidates.json

python -m research.openfigi_pilot import-snapshot \
  --db data/research.sqlite3 data/raw/identity/openfigi-candidates.json

python -m research.openfigi_pilot import-review \
  --db data/research.sqlite3 openfigi-review-ledger.json

python -m research.openfigi_pilot resolve \
  --db data/research.sqlite3 TICKER ABC --scope US --scope-type exchCode
```

The review ledger format is `yelsky-openfigi-review-v1`, with the imported
`snapshot_id`, a timezone-aware `reviewed_at`, and one decision per candidate:
`candidate_id`, `decision` (`confirmed` or `rejected`), `reviewer`, HTTPS
`evidence_url`, `attested: true`, and a review note of at least 20 characters. A confirmed result
records only the submitted identifier, returned FIGI, evidence URL and hash,
review timestamp, and reviewer note.

## Identity boundaries and next gate

Venue FIGI, composite FIGI and share-class FIGI remain separate values. Returned
parent values are stored as candidate attributes only; they do not create
parent-child links, prove issuer identity, link an ADR, or merge cross-listings.
No row is written to the existing issuer or listing identity tables. This
workflow is not a global universe and does not provide historical FIGI
assignments or effective listing dates.

## Provider transport foundation

The shared provider control and transport modules now support explicitly
reviewed JSON POST requests. POST payloads are restricted to small batches of
identifier jobs with allowlisted fields and identifier types, use canonical
JSON serialization, and are audited by a SHA-256 request digest. No request
body or credential is persisted. HTTP 413 and 429 responses fail without an
automatic retry. As with GET, each attempt must reserve its budget before
dispatch, and redirects remain disabled.

The `openfigi-v3-mapping-pilot` endpoint registry entry is deliberately
`pending`, disabled and marked as not verified for free access. The policy
loader refuses to load it, so the new transport cannot call OpenFIGI. The
optional API key is not read, and no live request was made as part of this
change. Its one-request daily figure is only a conservative registry ceiling;
A Cloudflare D1 reservation helper and migration now provide a YELSKY-wide
atomic budget primitive, and the Worker mapping route is wired to it only after all gates pass. The public Wrangler
config has no D1 binding and the private example still has a placeholder ID, so
the shared counter is not active or deployed. Neither the local SQLite counter
nor this helper meters manual requests made outside YELSKY.

Before activation, resolve account-wide free quota enforcement, secret storage
and redaction, current enum validation, and field-level input/retention rights.
The existing approved scope and single authenticated sample do not establish
provider coverage or production readiness.
