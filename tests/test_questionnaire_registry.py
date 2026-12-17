import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import scripts.questionnaire_registry as registry


class QuestionnaireRegistryTests(unittest.TestCase):
    def setUp(self):
        self.temporary_directory = tempfile.TemporaryDirectory()
        self.root = Path(self.temporary_directory.name)
        (self.root / "src").mkdir()
        (self.root / "questionnaires").mkdir()
        (self.root / "index.html").write_text("<main></main>", encoding="utf-8")
        (self.root / "src" / "app.js").write_text("app", encoding="utf-8")
        self.templates = {
            "demo-kysely": {
                "id": "demo-kysely",
                "appTitle": "Demo",
                "active": False,
                "featureLayerUrl": "__FROM_GITHUB_VARIABLE__",
            },
            "kysely-2": {
                "id": "kysely-2",
                "appTitle": "Kysely 2",
                "active": False,
                "featureLayerUrl": "__FROM_GITHUB_VARIABLE__",
            },
        }
        for questionnaire_id, config in self.templates.items():
            path = self.root / "questionnaires" / f"{questionnaire_id}.json"
            path.write_text(json.dumps(config), encoding="utf-8")

    def tearDown(self):
        self.temporary_directory.cleanup()

    def test_build_publishes_all_registered_questionnaires_and_applies_status(self):
        questionnaire_registry = {
            "demo-kysely": {
                "featureLayerUrl": "https://example.org/FeatureServer/0",
                "active": True,
            },
            "kysely-2": {
                "featureLayerUrl": "https://example.org/FeatureServer/1",
                "active": False,
            },
        }
        output = self.root / "site"
        with mock.patch.object(registry, "ROOT", self.root), mock.patch.object(
            registry, "read_registry", return_value=questionnaire_registry
        ):
            registry.build_site(output)

        published = output / "questionnaires"
        self.assertEqual(
            sorted(path.name for path in published.glob("*.json")),
            ["demo-kysely.json", "kysely-2.json"],
        )
        self.assertTrue(json.loads((published / "demo-kysely.json").read_text())["active"])
        closed = json.loads((published / "kysely-2.json").read_text())
        self.assertFalse(closed["active"])
        self.assertEqual(closed["featureLayerUrl"], questionnaire_registry["kysely-2"]["featureLayerUrl"])
        self.assertTrue((output / "index.html").is_file())
        self.assertTrue((output / "src" / "app.js").is_file())

    def test_registry_must_match_every_template(self):
        with self.assertRaisesRegex(RuntimeError, "Missing registry entries: kysely-2"):
            registry.validate_registry_matches_templates(
                {"demo-kysely": {
                    "featureLayerUrl": "https://example.org/FeatureServer/0",
                    "active": True,
                }},
                self.templates,
            )

    def test_publish_activates_selected_ids_and_deactivates_the_rest(self):
        state = {
            "demo-kysely": {
                "featureLayerUrl": "https://example.org/FeatureServer/0",
                "active": False,
            },
            "kysely-2": {
                "featureLayerUrl": "https://example.org/FeatureServer/1",
                "active": True,
            },
            "kysely-3": {
                "featureLayerUrl": "https://example.org/FeatureServer/2",
                "active": True,
            },
        }
        templates = {
            **self.templates,
            "kysely-3": {
                "id": "kysely-3",
                "appTitle": "Kysely 3",
                "active": False,
                "featureLayerUrl": "__FROM_GITHUB_VARIABLE__",
            },
        }
        requests = []
        environment_path = self.root / "github-env"
        summary_path = self.root / "summary.md"

        def fake_api_request(method, path, payload=None):
            requests.append((method, path, payload))
            state.update(json.loads(payload["value"]))
            return None

        with mock.patch.dict(
            os.environ,
            {
                "QUESTIONNAIRE_IDS": "demo-kysely;kysely-2",
                "GITHUB_ENV": str(environment_path),
                "GITHUB_STEP_SUMMARY": str(summary_path),
                "QUESTIONNAIRE_REGISTRY_JSON": json.dumps(state),
            },
        ), mock.patch.object(
            registry, "api_request", side_effect=fake_api_request
        ), mock.patch.object(registry, "load_templates", return_value=templates):
            registry.publish_questionnaires()

        self.assertTrue(state["demo-kysely"]["active"])
        self.assertTrue(state["kysely-2"]["active"])
        self.assertFalse(state["kysely-3"]["active"])
        self.assertEqual([request[0] for request in requests], ["PATCH"])
        updated_state = json.loads(
            environment_path.read_text(encoding="utf-8")
            .split("=", 1)[1]
        )
        self.assertTrue(updated_state["demo-kysely"]["active"])
        self.assertTrue(updated_state["kysely-2"]["active"])
        self.assertFalse(updated_state["kysely-3"]["active"])
        summary = summary_path.read_text(encoding="utf-8")
        self.assertIn("Julkaisussa passiiviseksi asetetut kyselyt", summary)
        self.assertIn("Kysely 3 (`kysely-3`)", summary)
        self.assertIn("ArcGIS Online", summary)
        self.assertIn("muokkausoikeudet", summary)
        self.assertNotIn("https://", summary)

    def test_deactivation_updates_multiple_ids_and_preserves_others(self):
        state = {
            "demo-kysely": {
                "featureLayerUrl": "https://example.org/FeatureServer/0",
                "active": True,
            },
            "kysely-2": {
                "featureLayerUrl": "https://example.org/FeatureServer/1",
                "active": True,
            },
            "kysely-3": {
                "featureLayerUrl": "https://example.org/FeatureServer/2",
                "active": True,
            },
        }
        templates = {
            **self.templates,
            "kysely-3": {
                "id": "kysely-3",
                "appTitle": "Kysely 3",
                "active": False,
                "featureLayerUrl": "__FROM_GITHUB_VARIABLE__",
            },
        }
        requests = []
        summary_path = self.root / "summary.md"
        environment_path = self.root / "github-env"

        def fake_api_request(method, path, payload=None):
            requests.append((method, path, payload))
            state.update(json.loads(payload["value"]))
            return None

        with mock.patch.dict(
            os.environ,
            {
                "QUESTIONNAIRE_IDS": "demo-kysely;kysely-2",
                "GITHUB_STEP_SUMMARY": str(summary_path),
                "GITHUB_ENV": str(environment_path),
                "QUESTIONNAIRE_REGISTRY_JSON": json.dumps(state),
            },
        ), mock.patch.object(
            registry, "api_request", side_effect=fake_api_request
        ), mock.patch.object(registry, "load_templates", return_value=templates):
            registry.deactivate_questionnaire()

        self.assertFalse(state["demo-kysely"]["active"])
        self.assertFalse(state["kysely-2"]["active"])
        self.assertTrue(state["kysely-3"]["active"])
        self.assertEqual([request[0] for request in requests], ["PATCH"])
        updated_state = json.loads(
            environment_path.read_text(encoding="utf-8").split("=", 1)[1]
        )
        self.assertTrue(updated_state["kysely-3"]["active"])
        summary = summary_path.read_text(encoding="utf-8")
        self.assertIn("Demo (`demo-kysely`)", summary)
        self.assertIn("Kysely 2 (`kysely-2`)", summary)
        self.assertNotIn("FeatureServer", summary)
        self.assertNotIn("https://", summary)

    def test_questionnaire_ids_are_trimmed_and_duplicates_rejected(self):
        with mock.patch.dict(
            os.environ,
            {"QUESTIONNAIRE_IDS": " demo-kysely ; kysely-2 "},
        ):
            self.assertEqual(
                registry.parse_questionnaire_ids(),
                ["demo-kysely", "kysely-2"],
            )

        with mock.patch.dict(
            os.environ,
            {"QUESTIONNAIRE_IDS": "demo-kysely;;kysely-2"},
        ):
            with self.assertRaisesRegex(RuntimeError, "empty entries"):
                registry.parse_questionnaire_ids()

        with mock.patch.dict(
            os.environ,
            {"QUESTIONNAIRE_IDS": "demo-kysely;demo-kysely"},
        ):
            with self.assertRaisesRegex(RuntimeError, "duplicates"):
                registry.parse_questionnaire_ids()


if __name__ == "__main__":
    unittest.main()
