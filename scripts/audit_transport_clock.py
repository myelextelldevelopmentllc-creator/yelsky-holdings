"""Replay the Worker train test offline with fixed, delayed setup times."""
from pathlib import Path
import subprocess

source = Path("tests/test_connected.mjs").read_text()
source = source.split("} finally {Date.now=clock;}", 1)[0] + "} finally {Date.now=clock;}\n"
needle = "const [r1,r2]=await Promise.all"
assert source.count(needle) == 1
for delay in (0, 999, 1000, 1001, 3000, 15000):
    case = source.replace(needle, f"Date.now=()=>now+{delay};\n" + needle)
    code = "globalThis.fetch=async()=>{throw Error('Network disabled')};\n" + case
    result = subprocess.run(["node", "--input-type=module"], input=code, cwd="tests",
                            text=True, capture_output=True, timeout=35)
    print(f"Simulated elapsed time {delay} ms · exit {result.returncode}", flush=True)
    if result.returncode:
        raise AssertionError(result.stderr[:550])
