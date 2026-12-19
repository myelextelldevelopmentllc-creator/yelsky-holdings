"""Synthetic process-boundary acceptance tests; no private inputs."""
import os
import hashlib
import io
import json
import tempfile
import warnings
from datetime import date
from pathlib import Path
from zipfile import ZipFile
import subprocess
import unittest
from unittest.mock import patch

from research import brain_parser_worker as worker


class ParserBoundaryTests(unittest.TestCase):
    def test_unsupported_platform_fails_closed(self):
        with patch.object(worker, "_supported", return_value=False):
            with self.assertRaisesRegex(worker.ParserError, "^parser_platform_unsupported$"):
                worker.parse_original(b"synthetic", ".txt")

    @unittest.skipUnless(worker._supported(), "Linux resource limits required")
    def test_allowlist_and_input_limits(self):
        for raw, suffix, code in [
            (b"", ".txt", "parser_input_invalid"),
            ("not bytes", ".txt", "parser_input_invalid"),
            (b"synthetic", ".exe", "parser_format_unsupported"),
            (b"synthetic", None, "parser_format_unsupported"),
        ]:
            with self.subTest(code=code):
                with self.assertRaisesRegex(worker.ParserError, "^" + code + "$"):
                    worker.parse_original(raw, suffix)
        with patch.object(worker, "MAX_INPUT", 2):
            with self.assertRaisesRegex(worker.ParserError, "^parser_input_invalid$"):
                worker.parse_original(b"123", ".txt")

    @unittest.skipUnless(worker._supported(), "Linux resource limits required")
    def test_real_process_text_csv_and_redacted_failure(self):
        text, audit = worker.parse_original(b"Fictional source text.", ".txt")
        self.assertEqual(text, "Fictional source text.")
        self.assertEqual(audit["format"], ".txt")
        text, audit = worker.parse_original(b"year,return" + bytes([10]) + b"2025,0.12", ".csv")
        self.assertIn("Row 2:", text)
        self.assertEqual(audit["format"], ".csv")
        with self.assertRaisesRegex(worker.ParserError, "^parser_rejected_or_resource_limit$"):
            worker.parse_original(b"PRIVATE_SYNTHETIC_MARKER" + bytes([255]), ".txt")

    @unittest.skipUnless(worker._supported(), "Linux resource limits required")
    def test_parent_deadline_and_environment_contract(self):
        with patch.dict(os.environ, {"SYNTHETIC_PRIVATE_TOKEN": "not-for-child"}):
            with patch.object(worker.subprocess, "Popen", wraps=subprocess.Popen) as spawn:
                self.assertEqual(worker.parse_original(b"Fictional source.", ".txt")[0],
                                 "Fictional source.")
                kwargs = spawn.call_args.kwargs
                self.assertNotIn("SYNTHETIC_PRIVATE_TOKEN", kwargs["env"])
                self.assertTrue(kwargs["close_fds"])
                self.assertTrue(kwargs["start_new_session"])
                self.assertIn("-I", spawn.call_args.args[0])
        # Zero deadline is deterministic: the freshly spawned interpreter cannot
        # finish before the parent polls. Kill and reap the process group.
        with patch.object(worker, "WALL_SECONDS", 0):
            with self.assertRaisesRegex(worker.ParserError, "^parser_deadline_exceeded$"):
                worker.parse_original(b"Fictional source.", ".txt")


class ParserIntegrationTests(unittest.TestCase):
    @staticmethod
    def pdf(*texts, encrypted=False):
        from pypdf import PdfWriter
        from pypdf.generic import DictionaryObject, NameObject, DecodedStreamObject
        writer = PdfWriter()
        for text in texts:
            page = writer.add_blank_page(width=612, height=792)
            if text is not None:
                font = DictionaryObject({NameObject("/Type"): NameObject("/Font"),
                    NameObject("/Subtype"): NameObject("/Type1"), NameObject("/BaseFont"): NameObject("/Helvetica")})
                page[NameObject("/Resources")] = DictionaryObject({NameObject("/Font"): DictionaryObject({NameObject("/F1"): font})})
                content = DecodedStreamObject()
                content.set_data(b"BT /F1 12 Tf 40 700 Td " + b" Tj T* ".join(b"(" + line.encode("ascii") + b")" for line in text.split("\n")) + b" Tj ET")
                page[NameObject("/Contents")] = writer._add_object(content)
        if encrypted:
            writer.encrypt("synthetic")
        out = io.BytesIO()
        writer.write(out)
        return out.getvalue()

    @staticmethod
    def workbook():
        from openpyxl import Workbook
        book = Workbook()
        book.active.append(["Capital", 2, "=B1+3"])
        output = io.BytesIO()
        book.save(output)
        book.close()
        return output.getvalue()

    @unittest.skipUnless(worker._supported(), "Linux resource limits required")
    def test_real_pdf_and_workbook_preserve_locators_and_formula_text(self):
        text, audit = worker.parse_original(self.pdf("Capital costs rose.", None, "Capital costs fell."), ".pdf")
        self.assertEqual(audit["pages"], 3)
        self.assertEqual(audit["empty_pages"], [2])
        self.assertIn("## Page 3\nCapital costs fell.", text)
        text, audit = worker.parse_original(self.workbook(), ".xlsx")
        self.assertIn('"=B1+3"', text)
        self.assertIn("Formula strings", audit["warnings"][0])

    @unittest.skipUnless(worker._supported(), "Linux resource limits required")
    def test_real_workbook_duplicates_aliases_and_prefix_conflict_denied(self):
        raw = self.workbook()
        with ZipFile(io.BytesIO(raw)) as z:
            existing = z.read("xl/workbook.xml")
        for name in ("xl/workbook.xml", "XL/WORKBOOK.XML", "xl", "../unsafe.xml"):
            with self.subTest(name=name):
                changed = io.BytesIO(raw)
                with warnings.catch_warnings():
                    warnings.simplefilter("ignore", UserWarning)
                    with ZipFile(changed, "a") as z:
                        z.writestr(name, existing)
                with self.assertRaisesRegex(worker.ParserError, "^parser_rejected_or_resource_limit$"):
                    worker.parse_original(changed.getvalue(), ".xlsx")

    @unittest.skipUnless(worker._supported(), "Linux resource limits required")
    def test_real_invalid_encrypted_empty_and_unsupported_inputs_denied(self):
        for raw, suffix in ((b"not a PDF", ".pdf"), (b"not a workbook", ".xlsx"),
                            (self.pdf(None), ".pdf"), (self.pdf("Capital", encrypted=True), ".pdf"),
                            (self.pdf("## Page 9"), ".pdf")):
            with self.subTest(suffix=suffix, size=len(raw)):
                with self.assertRaisesRegex(worker.ParserError, "^parser_rejected_or_resource_limit$"):
                    worker.parse_original(raw, suffix)
        with self.assertRaisesRegex(worker.ParserError, "^parser_format_unsupported$"):
            worker.parse_original(b"legacy", ".xls")

    def test_child_output_schema_and_forged_page_inventory_denied(self):
        valid = {"text": "## Page 1\nCapital", "audit": {"format": ".pdf", "warnings": [], "pages": 1, "empty_pages": []}}
        self.assertEqual(worker._validated_output(json.dumps(valid).encode(), ".pdf")[0], valid["text"])
        for changed in (dict(valid, text="## Page 2\nCapital"),
                        dict(valid, audit=dict(valid["audit"], empty_pages=[1])),
                        dict(valid, audit=dict(valid["audit"], pages=True)),
                        dict(valid, audit=dict(valid["audit"], warnings=[{"private": "marker"}])),
                        dict(valid, audit=dict(valid["audit"], extra="marker"))):
            with self.subTest(changed=changed), self.assertRaises(ValueError):
                worker._validated_output(json.dumps(changed).encode(), ".pdf")
        with self.assertRaises(ValueError):
            worker._validated_output(b'{"text":"A","text":"B","audit":{}}', ".txt")

    @unittest.skipUnless(worker._supported(), "Linux resource limits required")
    def test_actual_batch_child_invocation_and_atomic_rollback(self):
        from research import knowledge_extract as extract
        with tempfile.TemporaryDirectory() as folder:
            base = Path(folder)
            originals = base / "originals"
            originals.mkdir(mode=0o700)
            registry = base / "registry.csv"
            registry.write_text("Feature ID\nYEL-BRAIN-021\n", encoding="utf-8")
            manifest = base / "review.jsonl"
            today = date(2026, 11, 28)
            def row(doc, suffix, raw):
                path = originals / (doc + suffix)
                path.write_bytes(raw)
                return dict(document_id=doc, path=path.name, title="Synthetic sample",
                    source_url="https://example.org/research", feature_ids=["YEL-BRAIN-021"],
                    reviewer="fixture", reviewed_on="2026-11-27", review_until="2026-12-31",
                    rights_evidence="Synthetic only", local_processing=True, origin="local",
                    source_revision="1", original_sha256=hashlib.sha256(raw).hexdigest())
            good = row("pdf", ".pdf", self.pdf("Capital costs rose."))
            sheet = row("sheet", ".xlsx", self.workbook())
            csv_row = row("csv", ".csv", b"year,return\n2025,0.12")
            bad = row("bad", ".xlsx", b"invalid workbook")
            def write(rows):
                manifest.write_text("\n".join(json.dumps(r) for r in rows) + "\n")
            write([good, sheet, csv_row])
            with patch.object(worker, "parse_original", wraps=worker.parse_original) as child, \
                    patch.object(extract, "render", side_effect=AssertionError("parent render forbidden")) as parent:
                result = extract.extract_batch(manifest, originals, base / "accepted", registry, today=today)
                self.assertEqual(result["extracted"], 3)
                self.assertEqual(child.call_count, 3)
                parent.assert_not_called()
            output = base / "accepted"
            self.assertEqual(output.stat().st_mode & 0o777, 0o700)
            rows = [json.loads(line) for line in (output / "reviewed.jsonl").read_text().splitlines()]
            audits = [json.loads(line) for line in (output / "extraction-audit.jsonl").read_text().splitlines()]
            self.assertEqual(len(rows), 3)
            for item, audit, source in zip(rows, audits, (good, sheet, csv_row)):
                file = output / item["path"]
                self.assertEqual(file.stat().st_mode & 0o777, 0o600)
                self.assertEqual(hashlib.sha256(file.read_bytes()).hexdigest(), item["sha256"])
                self.assertEqual(audit["extract_sha256"], item["sha256"])
                self.assertEqual(audit["original_sha256"], source["original_sha256"])
            prior = {file.name: file.read_bytes() for file in output.iterdir()}
            write([good, bad])
            with patch.object(worker, "parse_original", wraps=worker.parse_original) as child, \
                    patch.object(extract, "render", side_effect=AssertionError("parent render forbidden")) as parent:
                with self.assertRaises(worker.ParserError):
                    extract.extract_batch(manifest, originals, base / "rejected", registry, today=today)
                self.assertEqual(child.call_count, 2)
                parent.assert_not_called()
            self.assertFalse((base / "rejected").exists())
            self.assertFalse(list(base.glob(".kae-*")))
            self.assertEqual({file.name: file.read_bytes() for file in output.iterdir()}, prior)
            for source in (good, sheet, csv_row, bad):
                self.assertEqual(hashlib.sha256((originals / source["path"]).read_bytes()).hexdigest(), source["original_sha256"])


class LegacyParserBoundaryTests(unittest.TestCase):
    def test_legacy_pdf_inventory_and_limits(self):
        raw = ParserIntegrationTests.pdf("Text from page one.", None, "## Page 99 is content.")
        result = worker.parse_legacy(raw, ".pdf")
        self.assertEqual(result, {"format": ".pdf", "pages": ["Text from page one.", "", "## Page 99 is content."]})
        self.assertEqual(worker.parse_legacy(ParserIntegrationTests.pdf(None), ".pdf")["pages"], [""])
        for invalid in (b"not a PDF", ParserIntegrationTests.pdf("Encrypted", encrypted=True),
                        ParserIntegrationTests.pdf(*([None] * 301))):
            with self.assertRaisesRegex(worker.ParserError, "^parser_rejected_or_resource_limit$"):
                worker.parse_legacy(invalid, ".pdf")

    def test_legacy_xlsx_alias_crc_and_dimension_denial(self):
        from zipfile import ZIP_STORED
        from openpyxl import Workbook
        original = ParserIntegrationTests.workbook()
        for name in ("xl/workbook.xml", "XL/WORKBOOK.XML", "xl", "../unsafe.xml"):
            changed = io.BytesIO(original)
            with warnings.catch_warnings():
                warnings.simplefilter("ignore", UserWarning)
                with ZipFile(changed, "a") as archive:
                    archive.writestr(name, b"synthetic")
            with self.subTest(name=name), self.assertRaises(worker.ParserError):
                worker.parse_legacy(changed.getvalue(), ".xlsx")
        stored = io.BytesIO()
        with ZipFile(io.BytesIO(original)) as src, ZipFile(stored, "w", compression=ZIP_STORED) as dst:
            for name in src.namelist():
                dst.writestr(name, src.read(name))
        raw = stored.getvalue()
        marker = b"<t>Capital</t>"
        self.assertIn(marker, raw)
        damaged = raw.replace(marker, b"<t>Changed</t>", 1)
        with self.assertRaises(worker.ParserError):
            worker.parse_legacy(damaged, ".xlsx")
        book = Workbook()
        book.active.cell(1, 201, "beyond columns")
        wide = io.BytesIO()
        book.save(wide)
        book.close()
        for invalid in (wide.getvalue(), b"not XLSX"):
            with self.assertRaises(worker.ParserError):
                worker.parse_legacy(invalid, ".xlsx")

    def test_legacy_parent_strict_typed_output(self):
        def parse(value, suffix=".xlsx"):
            return worker._validated_legacy_output(json.dumps(value).encode(), suffix)
        valid = {"format": ".xlsx", "sheets": [{"name": "S", "rows": [
            {"width": 3, "cells": [[1, "0"], [3, "true"]]}, {"width": 0, "cells": []}]}]}
        self.assertEqual(parse(valid), valid)
        for row in ({"width": True, "cells": []}, {"width": 201, "cells": []},
                    {"width": 2, "cells": [[2, "0"], [1, "true"]]}, {"width": 1, "cells": [[2, "1"]]},
                    {"width": 1, "cells": [[1, "1e309"]]}, {"width": 1, "cells": [[1, "null"]]},
                    {"width": 1, "cells": [[True, "1"]]}, {"width": 1, "cells": [[1, "{}"]]},
                    {"width": 1, "cells": [[1, "1\n"]]}, {"width": 1, "cells": [[1, '""']]},
                    {"width": 1, "cells": [], "row": 99}):
            with self.subTest(row=row), self.assertRaises(ValueError):
                parse({"format": ".xlsx", "sheets": [{"name": "S", "rows": [row]}]})
        with self.assertRaises(ValueError):
            parse({"format": ".xlsx", "sheets": [{"name": "S", "rows": []}, {"name": "s", "rows": []}]})
        for value in ({"format": ".pdf", "pages": []}, {"format": ".pdf", "pages": ["a\nb"]},
                      {"format": ".pdf", "pages": [{"page": 99, "text": "fake"}]},
                      {"format": ".pdf", "pages": ["a"], "source_sha256": "forged"}):
            with self.assertRaises(ValueError):
                parse(value, ".pdf")
        with self.assertRaises(ValueError):
            worker._validated_legacy_output(b'{"format":".pdf","pages":["a"],"pages":["b"]}', ".pdf")
        with patch.object(worker, "MAX_LEGACY_CELLS", 2), self.assertRaises(worker.ParserError):
            parse(valid)
        with patch.object(worker, "MAX_OUTPUT", 5), self.assertRaises(worker.ParserError):
            parse(valid)
        with patch.object(worker, "MAX_LEGACY_ROWS", 1), self.assertRaises(worker.ParserError):
            parse(valid)
        with patch.object(worker, "MAX_TEXT", 3), self.assertRaises(worker.ParserError):
            parse(valid)

    def test_legacy_process_contract_deadline_and_no_fallback(self):
        raw = ParserIntegrationTests.pdf("Synthetic source.")
        with patch.dict(os.environ, {"SYNTHETIC_PRIVATE_TOKEN": "not-for-child"}):
            with patch.object(worker.subprocess, "Popen", wraps=subprocess.Popen) as spawn:
                self.assertEqual(worker.parse_legacy(raw, ".pdf")["pages"], ["Synthetic source."])
                self.assertEqual(spawn.call_args.args[0][-2:], ["--legacy-worker", ".pdf"])
                self.assertIn("-I", spawn.call_args.args[0])
                self.assertNotIn("SYNTHETIC_PRIVATE_TOKEN", spawn.call_args.kwargs["env"])
                self.assertTrue(spawn.call_args.kwargs["close_fds"])
                self.assertTrue(spawn.call_args.kwargs["start_new_session"])
        with patch.object(worker, "WALL_SECONDS", 0), self.assertRaisesRegex(worker.ParserError, "deadline"):
            worker.parse_legacy(raw, ".pdf")
        with patch.object(worker, "_supported", return_value=False), self.assertRaisesRegex(worker.ParserError, "use_reviewed_extracts"):
            worker.parse_legacy(raw, ".pdf")
        for data, suffix in ((b"", ".pdf"), (b"raw", ".txt"), (b"x" * 10_000_001, ".xls")):
            with self.assertRaises(worker.ParserError):
                worker.parse_legacy(data, suffix)
        # Existing reviewed mode must still deny .xls (legacy mode is explicit).
        with self.assertRaisesRegex(worker.ParserError, "parser_format_unsupported"):
            worker.parse_original(b"synthetic", ".xls")

    def test_legacy_missing_xlrd_is_explicit(self):
        # Simulate the isolated child's documented unavailable-dependency exit,
        # not a successful XLS parse. Real XLS parity is in the index suite.
        with patch.object(worker.subprocess, "Popen") as spawn:
            spawn.return_value.wait.return_value = 3
            with self.assertRaisesRegex(worker.ParserError, "legacy_xls_unavailable_reviewed_conversion_required"):
                worker.parse_legacy(b"synthetic", ".xls")
