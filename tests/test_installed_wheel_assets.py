"""Report and offline-review assets: source and explicitly installed-wheel modes.

Run from a checkout with unittest discovery. For the wheel gate, copy this test
outside the checkout and run the installed environment's Python with -I and
--installed-root SITE_PACKAGES. A source-tree import is not wheel evidence.
"""
import argparse
import ast
import base64
import hashlib
from importlib import metadata, resources
from pathlib import Path
import sys
import tomllib
import unittest


REPORT_ASSETS = frozenset({
    "dashboard.html", "design.css", "model_suite.js", "funnel.js",
    "identity_review.js", "relationship_review.js", "private_sync.js",
    "fmp_research.js", "market_views.js", "global_economy.js", "scan.js",
    "desk.js", "terminal_math.js", "terminal.js", "terminal_shell.js",
    "interface.js", "workbench.js", "valuation.js", "brain.js",
    "brain_decision.js", "market_questions.js", "investments.js",
})
REVIEW_ASSETS = frozenset({"openfigi-review.html", "openfigi-review.js"})
BENCHMARK_ASSETS = frozenset({"brain_research_benchmark_v1.json"})
INSTALLED_ROOT = None


def required_assets(package):
    # Discover literal resource paths in the actual report builder as well as
    # retaining the baseline list, so a newly added required asset is checked.
    tree = ast.parse(package.joinpath("report.py").read_text(encoding="utf-8"))
    discovered = {
        node.right.value for node in ast.walk(tree)
        if isinstance(node, ast.BinOp) and isinstance(node.op, ast.Div)
        and isinstance(node.right, ast.Constant)
        and isinstance(node.right.value, str)
        and isinstance(node.left, ast.Attribute) and node.left.attr == "parent"
        and isinstance(node.left.value, ast.Call)
        and isinstance(node.left.value.func, ast.Name)
        and node.left.value.func.id == "Path"
        and any(isinstance(arg, ast.Name) and arg.id == "__file__"
                for arg in node.left.value.args)
        and node.right.value.endswith((".html", ".css", ".js"))
    }
    return discovered, discovered | REPORT_ASSETS | REVIEW_ASSETS | BENCHMARK_ASSETS


class InstalledWheelAssetTests(unittest.TestCase):
    def test_required_assets_readable(self):
        package = resources.files("research")
        discovered, required = required_assets(package)
        self.assertTrue(REPORT_ASSETS <= discovered,
                        f"Report asset contract changed: {sorted(REPORT_ASSETS - discovered)}")
        for name in sorted(required):
            with self.subTest(asset=name):
                entry = package.joinpath(name)
                self.assertTrue(entry.is_file(), name)
                self.assertTrue(entry.read_bytes(), name)
        raw = package.joinpath("brain_research_benchmark_v1.json").read_bytes()
        self.assertEqual(hashlib.sha256(raw).hexdigest(),
                         "ba31286198c0887c02d0288a2fc7866145f314bc2858243adf6a0fe51e71d6b7")
        if INSTALLED_ROOT is None:
            original = Path(__file__).resolve().parent / "fixtures" / "brain_research_benchmark_v1.json"
            self.assertEqual(raw, original.read_bytes())
        self.assertIn("openfigi-review.js",
                      package.joinpath("openfigi-review.html").read_text(encoding="utf-8"))

    def test_package_declaration_or_installed_record(self):
        package = resources.files("research")
        _, required = required_assets(package)
        if INSTALLED_ROOT is None:
            project = Path(__file__).resolve().parents[1] / "pyproject.toml"
            with project.open("rb") as source:
                declared = tomllib.load(source)["tool"]["setuptools"]["package-data"]["research"]
            self.assertTrue(required <= set(declared),
                            f"Missing package-data: {sorted(required - set(declared))}")
            return

        import research.report as report
        package_path = Path(str(package)).resolve()
        self.assertEqual(package_path, INSTALLED_ROOT / "research")
        self.assertEqual(Path(report.__file__).resolve(), package_path / "report.py")
        distribution = metadata.distribution("equity-research-lab")
        self.assertEqual(Path(distribution.locate_file("")).resolve(), INSTALLED_ROOT)
        self.assertIsNotNone(distribution.files, "Installed wheel RECORD unavailable")
        record = {entry.as_posix(): entry for entry in distribution.files}
        for name in sorted(required | {"report.py"}):
            with self.subTest(record=name):
                entry = record.get("research/" + name)
                self.assertIsNotNone(entry, name)
                self.assertEqual(Path(distribution.locate_file(entry)).resolve(),
                                 package_path / name)
                raw = package.joinpath(name).read_bytes()
                self.assertEqual(entry.size, len(raw))
                self.assertIsNotNone(entry.hash, name)
                self.assertEqual(entry.hash.mode, "sha256")
                actual = base64.urlsafe_b64encode(hashlib.sha256(raw).digest()).decode().rstrip("=")
                self.assertEqual(entry.hash.value, actual)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--installed-root", type=Path, required=True)
    args = parser.parse_args()
    if not sys.flags.isolated:
        parser.error("installed-wheel verification requires Python -I")
    INSTALLED_ROOT = args.installed_root.resolve(strict=True)
    if not INSTALLED_ROOT.is_dir():
        parser.error("installed root must be a directory")
    unittest.main(argv=[sys.argv[0]], verbosity=2)
