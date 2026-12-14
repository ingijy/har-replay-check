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


def with_browser_entries(har, urls):
    recording = deepcopy(har)
    for url in urls:
        recording["log"]["entries"].append(
            {"request": {"method": "GET", "url": url}, "response": {"status": 200}}
        )
    return recording


pseudo = ["data:image/png;base64,AAAA", "blob:https://shop.example/demo", "about:blank"]
page = deepcopy(cart)
page["log"]["entries"] = [deepcopy(cart["log"]["entries"][0]) for _ in range(68)]
with_images = with_browser_entries(page, [pseudo[0]] * 12)
with tempfile.TemporaryDirectory() as temp:
    work = Path(temp)
    failed = run("ws.har", only_ws)
    assert failed.returncode and not failed.stdout
    assert "wss" in failed.stderr and "Skipped 1 of 1" in failed.stderr
    assert "--domain" not in failed.stderr and "--include-static" not in failed.stderr
    assert "hidden-feed" not in failed.stderr
    no_http = run("ws-with-data.har", with_browser_entries(only_ws, [pseudo[0]]))
    assert no_http.returncode and not no_http.stdout
    assert "Skipped 1 of 2" in no_http.stderr and "wss: 1" in no_http.stderr
    assert "--include-static" not in no_http.stderr and "--domain" not in no_http.stderr
    assert "data:" not in no_http.stderr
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
        quiet = run("browser.har", with_browser_entries(cart, pseudo), args)
        assert quiet.returncode == 0 and quiet.stdout == baseline.stdout
        # The cart contains two PATCH bodies. URL-file mode should still warn about them.
        assert quiet.stderr == baseline.stderr
        assert "unsupported URL schemes" not in quiet.stderr
        if fmt == "url-file":
            assert "2 HAR entries with request bodies" in quiet.stderr
        else:
            assert quiet.stderr == ""
        original = run("68-http.har", page, args)
        large = run("68-http-12-data.har", with_images, args)
        assert original.returncode == large.returncode == 0
        assert large.stdout == original.stdout and large.stderr == original.stderr == ""
        combined = run("mixed-with-browser.har", with_browser_entries(mixed, pseudo), args)
        assert combined.returncode == 0 and combined.stdout == baseline.stdout
        assert combined.stderr.count("Skipped 1 of 10") == 1
        assert "wss: 1" in combined.stderr and "Kept 6 of 10" in combined.stderr
        assert all(s not in combined.stderr for s in ("data:", "about:", "blob:"))
print("Offline CLI checks passed. No imported scenario was executed.")
