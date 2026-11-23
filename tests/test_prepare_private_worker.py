"""Deployment config includes private bindings only with complete, valid inputs."""
import json
import tempfile
import unittest
from pathlib import Path

from scripts.prepare_private_worker import prepare


class PreparePrivateWorkerTests(unittest.TestCase):
    def test_absent_partial_and_complete_configuration(self):
        with tempfile.TemporaryDirectory() as temporary:
            path = Path(temporary) / "wrangler.jsonc"
            original = {"name": "yelsky-holdings-research", "main": "cloudflare/worker.mjs",
                        "assets": {"directory": "./data/site", "binding": "ASSETS"}}
            path.write_text(json.dumps(original), encoding="utf-8")
            self.assertFalse(prepare(path, {}))
            self.assertEqual(json.loads(path.read_text()), original)
            with self.assertRaisesRegex(ValueError, "ACCESS_AUD"):
                prepare(path, {"ACCESS_TEAM_DOMAIN": "team.cloudflareaccess.com"})
            self.assertEqual(json.loads(path.read_text()), original)
            values = {"ACCESS_TEAM_DOMAIN": "team.cloudflareaccess.com",
                      "ACCESS_AUD": "audience-tag-123", "PRIVATE_RESEARCH_EMAIL": "owner@example.org",
                      "RESEARCH_D1_DATABASE_ID": "12345678-1234-1234-1234-123456789abc"}
            self.assertTrue(prepare(path, values))
            result = json.loads(path.read_text())
            self.assertEqual(result["main"], original["main"])
            self.assertEqual(result["assets"], original["assets"])
            self.assertEqual(result["vars"]["ACCESS_AUD"], values["ACCESS_AUD"])
            self.assertEqual(result["d1_databases"][0]["binding"], "RESEARCH_DB")
            self.assertEqual(result["d1_databases"][0]["database_id"], values["RESEARCH_D1_DATABASE_ID"])


if __name__ == "__main__":
    unittest.main()
