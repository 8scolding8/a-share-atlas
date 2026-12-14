"""Serve the Atlas project subpath on loopback. Only files below the public tree are served."""
from argparse import ArgumentParser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

PREFIX = "/a-share-atlas/"
ROOT = Path(__file__).resolve().parents[1] / "docs"


class LocalServer(ThreadingHTTPServer):
    request_queue_size = 128


class AtlasHandler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".woff2": "font/woff2"}

    def send_head(self):
        path = unquote(urlsplit(self.path).path)
        if not path.startswith(PREFIX) or "\\" in path or ":" in path or "\x00" in path:
            self.send_error(404)
            return None
        relative = path[len(PREFIX):] or "index.html"
        candidate = (ROOT / relative).resolve()
        if (not candidate.is_relative_to(ROOT) or not candidate.is_file()
                or any(part.startswith(".") for part in relative.split("/"))):
            self.send_error(404)
            return None
        self.path = "/" + candidate.relative_to(ROOT).as_posix()
        return super().send_head()

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

    def log_request(self, code="-", size="-"):
        if str(code).startswith(("4", "5")):
            super().log_request(code, size)


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--port", default=7164, type=int)
    parser.add_argument("--release", type=Path, help="Serve a staged Pages release in place of docs")
    args = parser.parse_args()
    if args.release:
        ROOT = args.release.resolve(strict=True)
        if not (ROOT / "index.html").is_file() or not (ROOT / "r").is_dir():
            parser.error("The release is missing index.html or r/")
    with LocalServer(("127.0.0.1", args.port), lambda *a: AtlasHandler(*a, directory=str(ROOT))) as httpd:
        print(f"http://127.0.0.1:{args.port}{PREFIX}", flush=True)
        httpd.serve_forever()
