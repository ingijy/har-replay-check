"""Run the Browser extension against a loopback shop and inspect the written files."""

import json
import subprocess
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from importlib.metadata import version
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
from urllib.parse import urlsplit
from zipfile import ZipFile


class Shop(BaseHTTPRequestHandler):
    cart = iter(["empty", "full", "empty"])

    def do_GET(self):
        if self.path == "/":
            body = '<!doctype html><link rel="icon" href="data:,"><title>cart</title>'
        elif self.path == "/api/cart":
            body = next(self.cart, "unexpected extra request")
        elif self.path in ("/api/one", "/api/two"):
            body = self.path.rsplit("/", 1)[1]
        elif self.path == "/health":
            body = "ok"
        else:
            return self.send_error(404)
        self.send_response(200)
        self.send_header("Content-Type", "text/html" if self.path == "/" else "text/plain")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body.encode())

    def log_message(self, *args):
        pass


def check_files(directory):
    def check(name, rows, expected):
        actual = []
        for row in rows:
            path = urlsplit(row["request"]["url"]).path
            if name.endswith(".zip") and not path.startswith("/api/"):
                continue
            response = row["response"]
            body = response["content"]
            if name.endswith(".zip"):
                with ZipFile(directory / name) as trace:
                    text = trace.read("resources/" + body["_sha1"]).decode()
            else:
                text = body["text"]
            actual.append((path, response["status"], text))
        print(name, actual, flush=True)
        if actual != expected:
            raise AssertionError(f"{name} expected {expected}, got {actual}")

    empty = ("/api/cart", 200, "empty")
    full = ("/api/cart", 200, "full")
    one = ("/api/one", 200, "one")
    two = ("/api/two", 200, "two")
    for name, expected in {
        "whole.har": [empty, full, empty],
        "middle.har": [full],
        "on-close.har": [one],
        "across.har": [one, two],
        "again.har": [two],
    }.items():
        log = json.loads((directory / name).read_text(encoding="utf-8"))["log"]
        if name == "whole.har":
            print("Recorder", log["creator"], log.get("browser"), flush=True)
        check(name, log["entries"], expected)
    if (directory / "unused.har").exists():
        raise AssertionError("Rejected start wrote a HAR")
    for name, expected in {
        "outer.zip": [empty, full, empty],
        "context.zip": [one],
        "inner.zip": [one],
    }.items():
        with ZipFile(directory / name) as trace:
            events = (json.loads(line) for line in trace.read("trace.network").splitlines())
            rows = [e["snapshot"] for e in events if e["type"] == "resource-snapshot"]
        check(name, rows, expected)


def main():
    suite = Path(__file__).with_name("slice.robot")
    print("Browser", version("robotframework-browser"), "Robot", version("robotframework"), flush=True)
    with TemporaryDirectory(prefix="har-slice-") as out:
        with ThreadingHTTPServer(("127.0.0.1", 0), Shop) as server:
            thread = Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                subprocess.run([
                    sys.executable, "-m", "robot", "--outputdir", out, "--output", "NONE",
                    "--log", "NONE", "--report", "NONE", "--variable",
                    f"ORIGIN:http://127.0.0.1:{server.server_port}", str(suite),
                ], timeout=120, check=True)
            finally:
                server.shutdown()
                thread.join()
        check_files(Path(out))


if __name__ == "__main__":
    main()
