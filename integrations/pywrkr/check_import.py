"""Exercise only the offline conversion command, with the synthetic cart HAR."""

from copy import deepcopy
import json
from pathlib import Path
import subprocess
import tempfile


def run(name, recording, flags=()):
    path = work / name
    path.write_text(json.dumps(recording), encoding="utf-8")
    result = subprocess.run(
        ["pywrkr", "har-import", str(path), *flags], capture_output=True, text=True, timeout=15
    )
    print(name, flags, "exit", result.returncode, result.stderr.strip(), flush=True)
    return result


cart = json.loads(Path("examples/cart.har").read_text(encoding="utf-8"))
only_ws = {"log": {"version": "1.2", "entries": [
    {"request": {"method": "GET", "url": "wss://shop.example/hidden-feed"},
     "response": {"status": 101}}
]}}
mixed = deepcopy(cart)
mixed["log"]["entries"].extend(only_ws["log"]["entries"])
with tempfile.TemporaryDirectory() as temp:
    work = Path(temp)
    failed = run("ws.har", only_ws)
    assert failed.returncode and not failed.stdout
    assert "wss" in failed.stderr and "Skipped 1 of 1" in failed.stderr
    assert "--domain" not in failed.stderr and "--include-static" not in failed.stderr
    assert "hidden-feed" not in failed.stderr
    for fmt in ("scenario", "url-file"):
        args = ("--name", "cart", "--format", fmt)
        baseline = run("original.har", cart, args)
        result = run("mixed.har", mixed, args)
        assert baseline.returncode == result.returncode == 0
        assert baseline.stdout == result.stdout
        assert result.stderr.count("Skipped 1 of 7") == 1
        assert "Kept 6 of 7" in result.stderr
        assert "hidden-feed" not in result.stderr
        if fmt == "scenario":
            assert len(json.loads(result.stdout)["steps"]) == 6
print("Offline CLI checks passed. No imported scenario was executed.")
