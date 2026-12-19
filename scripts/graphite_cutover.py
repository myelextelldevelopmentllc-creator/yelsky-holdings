"""Preserve the production Worker and promote only a checked, data-only artifact."""
import json
import os
from pathlib import Path
import re
import sys
from urllib.request import Request, build_opener

from scripts.site_health import NoRedirect, validate_manifest, fetch_manifest

WORKER = "yelsky-holdings-research"
SITE = "https://" + WORKER + ".myel-extelldevelopmentllc.workers.dev/"
UUID = re.compile("[a-fA-F0-9]{8}(?:-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}")


def api(path, payload=None):
    account = os.environ["CLOUDFLARE_ACCOUNT_ID"]
    if not re.fullmatch("[0-9a-fA-F]{32}", account):
        raise ValueError("Missing Cloudflare account")
    root = f"https://api.cloudflare.com/client/v4/accounts/{account}/workers/scripts/{WORKER}/"
    request = Request(root + path, headers={
        "Authorization": "Bearer " + os.environ["CLOUDFLARE_API_TOKEN"],
        "Content-Type": "application/json"},
        data=None if payload is None else json.dumps(payload).encode())
    with build_opener(NoRedirect()).open(request, timeout=30) as response:
        data = json.load(response)
    if not data.get("success"):
        raise ValueError("Cloudflare request failed")
    return data["result"]


def current():
    deployment = api("deployments")["deployments"][0]
    versions = deployment["versions"]
    if len(versions) != 1 or versions[0]["percentage"] != 100:
        raise ValueError("Refusing to replace a split deployment")
    version = versions[0]["version_id"]
    if not UUID.fullmatch(version):
        raise ValueError("Invalid deployed version")
    return version


def preserve(config, bindings):
    if config["name"] != WORKER or config["assets"]["binding"] != "ASSETS":
        raise ValueError("Unexpected worker")
    for binding in bindings:
        kind = binding["type"]
        if kind in ("secret_text", "plain_text", "json"):
            continue  # Wrangler deploy --keep-vars
        if kind == "assets" and binding["name"] == "ASSETS":
            continue
        if kind == "d1" and binding["name"] == "RESEARCH_DB" and UUID.fullmatch(binding["id"]):
            config["d1_databases"] = [{"binding": "RESEARCH_DB", "database_id": binding["id"]}]
            continue
        raise ValueError(f"Unmapped Worker binding type {kind}")
    return config


def prepare():
    version = current()
    settings = api("settings")
    config = preserve(json.loads(Path("wrangler.jsonc").read_text()), settings["bindings"])
    if not api("subdomain")["enabled"]:
        raise ValueError("The original workers.dev endpoint is disabled")
    Path("wrangler.production.json").write_text(json.dumps(config))
    print("Prior version", version, "D1 binding preserved" if config.get("d1_databases") else "No prior D1 binding")
    with open(os.environ["GITHUB_OUTPUT"], "a") as output:
        print("version=" + version, file=output)


def verify():
    manifest = json.loads(Path("data/site/refresh.json").read_text())
    validate_manifest(manifest)
    if manifest.get("release_policy") != "sec_issuers_v1" or manifest["build_commit"] != os.environ["GITHUB_SHA"]:
        raise ValueError("Build identity mismatch")
    if fetch_manifest(SITE) != manifest:
        raise ValueError("Online release differs from tested candidate")
    print("Production identity verified", manifest["build_commit"], manifest["as_of"])
    for path, allowed in [("api/records", (401, 403, 503)), ("filings/blocked", (403,))]:
        from urllib.error import HTTPError
        try:
            with build_opener(NoRedirect()).open(Request(SITE + path, headers={
                    "User-Agent": "YELSKY-Site-Health/1.0"}), timeout=30):
                raise ValueError("Unexpected anonymous access")
        except HTTPError as error:
            if error.code not in allowed:
                raise
            print(path, "anonymous HTTP", error.code)


def rollback():
    prior = os.environ["PREVIOUS_VERSION"]
    if not UUID.fullmatch(prior):
        raise ValueError("Invalid rollback version")
    now = current()
    if now == prior:
        return
    version = api("versions/" + now)
    if version.get("annotations", {}).get("workers/message") != "graphite-" + os.environ["GITHUB_RUN_ID"]:
        raise ValueError("Newer or unrecognized release present, refusing to replace it")
    api("deployments", {"strategy": "percentage", "versions": [{"version_id": prior, "percentage": 100}]})
    if current() != prior:
        raise ValueError("Restore unconfirmed")
    print("Restored previous version", prior)


if __name__ == "__main__":
    {"prepare": prepare, "verify": verify, "rollback": rollback}[sys.argv[1]]()
