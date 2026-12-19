import json
import os
from pathlib import Path
import unittest
from unittest.mock import patch

from scripts import graphite_cutover as cut

V1 = "00000000-0000-0000-0000-000000000001"
V2 = "00000000-0000-0000-0000-000000000002"


class PromotionTests(unittest.TestCase):
    def test_existing_database_and_variables_do_not_leak(self):
        config = json.loads(Path('wrangler.jsonc').read_text())
        result = cut.preserve(config, [{"type":"d1","name":"RESEARCH_DB","id":V1},
                                       {"type":"secret_text","name":"PRIVATE","text":"sensitive"},
                                       {"type":"assets","name":"ASSETS"}])
        self.assertEqual(result["d1_databases"], [{"binding":"RESEARCH_DB","database_id":V1}])
        self.assertNotIn("sensitive", json.dumps(result))
        with self.assertRaises(ValueError):
            cut.preserve(config, [{"type":"unknown"}])

    @patch.object(cut, 'api')
    def test_split_rollouts_block_promotion(self, api):
        api.return_value = {"deployments":[{"versions":[{"percentage":50,"version_id":V1}]}]}
        with self.assertRaises(ValueError):
            cut.current()

    @patch.dict(os.environ, PREVIOUS_VERSION=V1, GITHUB_RUN_ID="123")
    @patch.object(cut, 'current', side_effect=[V2, V1])
    @patch.object(cut, 'api')
    def test_restores_failed_deployment(self, api, current):
        api.return_value = {"annotations":{"workers/message":"graphite-123"}}
        cut.rollback()
        api.assert_called_with('deployments', {"strategy":"percentage",
                                               "versions":[{"version_id":V1,"percentage":100}]})

    @patch.dict(os.environ, PREVIOUS_VERSION=V1, GITHUB_RUN_ID="123")
    @patch.object(cut, 'current', return_value=V2)
    @patch.object(cut, 'api')
    def test_never_overwrites_another_release(self, api, current):
        api.return_value = {"annotations":{"workers/message":"graphite-124"}}
        with self.assertRaises(ValueError):
            cut.rollback()
        api.assert_called_once_with('versions/' + V2)
