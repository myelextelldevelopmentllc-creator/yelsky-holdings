"""Run each repository JavaScript and Worker test from the project root."""
from pathlib import Path
import subprocess


def main():
    root = Path(__file__).resolve().parents[1]
    tests = sorted(path for path in (root / "tests").glob("test_*")
                   if path.is_file() and path.suffix in {".cjs", ".mjs"})
    if not tests:
        raise SystemExit("No JavaScript tests found")
    for test in tests:
        print(f"Running {test.name}", flush=True)
        subprocess.run(["node", str(test)], cwd=root, check=True)


if __name__ == "__main__":
    main()
