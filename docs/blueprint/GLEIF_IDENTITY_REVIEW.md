# GLEIF legal-entity identity review

GLEIF name search returns identity candidates. It never assigns an LEI to an SEC
issuer automatically. Search is a manual, keyless CLI action; it is capped at 10
requests per UTC day in the selected YELSKY SQLite database, 10 results, 512 KB,
and 8 seconds. The candidate snapshot and browser review ledger are private.

## Run one search

```sh
erl --db data/research.sqlite3 gleif-search "Example Holdings"
```

The CLI reserves the request before sending it, disables redirects, validates the
JSON:API response, and stores candidates separately from the issuer identity
table. It writes `data/raw/identity/gleif-search.json` for the dashboard review
page and private provider status summary. Use `--out` to choose another private
path when you need to retain a particular query snapshot.

## Review and confirm

Open **Entity identity review** in a generated YELSKY dashboard and import the
candidate JSON. Select the exact issuer, inspect its available SEC filing, consult
the official registration evidence, and record a reviewer and a reason of at least
20 characters. A name resemblance alone is not sufficient. LEIs identify legal
entities, while SEC issuers/listings can be parents or subsidiaries.

The static dashboard records decisions in that browser's local storage. It does
not update the issuer master. Export the confirmed review ledger, copy it to the
private research environment, and apply it against the same SQLite database used
for `gleif-search`:

```sh
erl --db data/research.sqlite3 gleif-import-review \
  yelsky-gleif-review-ledger.json
```

The importer accepts only confirmed decisions, requires that every candidate was
previously searched into that database, requires a known CIK issuer, and stores
the review date, reviewer and note with the LEI link. Re-importing the same
confirmation is idempotent. A conflicting LEI/CIK mapping fails closed.

GLEIF Access Service data is covered by CC0 1.0. Keep source attribution on
derived views. A successful schema probe does not establish complete entity
coverage, a corporate-control relationship, or public-data rights for unrelated
fields joined to the LEI.
