"""Add owner-scoped Access and D1 bindings to a deploy-time Wrangler config.

All values come from GitHub Actions secrets. This script never writes the private
configuration to the committed Wrangler file outside the CI checkout.
"""
from __future__ import annotations

import json
import os
import re
from pathlib import Path


REQUIRED = ("ACCESS_TEAM_DOMAIN", "ACCESS_AUD", "PRIVATE_RESEARCH_EMAIL",
            "RESEARCH_D1_DATABASE_ID")


def prepare(config_path: Path, values: dict[str, str]) -> bool:
    provided = {name: values.get(name, "").strip() for name in REQUIRED}
    if not any(provided.values()):
        return False
    missing = [name for name, value in provided.items() if not value]
    if missing:
        raise ValueError("Private storage setup is incomplete; missing GitHub secrets: " + ", ".join(missing))
    if not re.fullmatch(r"[A-Za-z0-9-]+\.cloudflareaccess\.com", provided["ACCESS_TEAM_DOMAIN"]):
        raise ValueError("ACCESS_TEAM_DOMAIN must be the Cloudflare Access team hostname")
    if not re.fullmatch(r"[A-Za-z0-9_-]{10,256}", provided["ACCESS_AUD"]):
        raise ValueError("ACCESS_AUD must be the Access application audience tag")
    if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", provided["PRIVATE_RESEARCH_EMAIL"]):
        raise ValueError("PRIVATE_RESEARCH_EMAIL must be one email address")
    if not re.fullmatch(r"[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}",
                        provided["RESEARCH_D1_DATABASE_ID"]):
        raise ValueError("RESEARCH_D1_DATABASE_ID must be the D1 database UUID")
    config = json.loads(config_path.read_text(encoding="utf-8"))
    config.setdefault("vars", {}).update({name: provided[name] for name in REQUIRED[:3]})
    databases = [db for db in config.get("d1_databases", []) if db.get("binding") != "RESEARCH_DB"]
    databases.append({"binding": "RESEARCH_DB", "database_name": "yelsky-private-research",
                      "database_id": provided["RESEARCH_D1_DATABASE_ID"],
                      "migrations_dir": "cloudflare/migrations"})
    config["d1_databases"] = databases
    config_path.write_text(json.dumps(config, indent=2) + "\n", encoding="utf-8")
    return True


def main() -> None:
    if os.environ.get("GITHUB_ACTIONS") != "true":
        raise SystemExit("This deploy-time configurator runs only in GitHub Actions")
    enabled = prepare(Path("wrangler.jsonc"), os.environ)
    output = os.environ.get("GITHUB_OUTPUT")
    if output:
        with Path(output).open("a", encoding="utf-8") as stream:
            stream.write("enabled=" + str(enabled).lower() + "\n")
    print("Private storage bindings ready for deployment" if enabled else
          "Private storage secrets absent; deploying public research only")


if __name__ == "__main__":
    main()
