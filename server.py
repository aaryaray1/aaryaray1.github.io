#!/usr/bin/env python3

import http.server
from pathlib import Path

PORT = 8000
DIRECTORY = Path(__file__).resolve().parent
PUBLIC = {"index.html", "about.html", "projects.html", "css", "js", "assets"}


class PortfolioHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(DIRECTORY), **kwargs)

    # only the files of the site, never .git, this script or a folder listing
    def send_head(self):
        if self.path.split("?")[0] == "/":
            self.path = "/index.html"
        try:
            target = Path(self.translate_path(self.path)).resolve()
            allowed = target.is_file() and target.relative_to(DIRECTORY).parts[0] in PUBLIC
        except (ValueError, OSError):
            allowed = False
        if not allowed:
            self.send_error(404)
            return None
        return super().send_head()

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


class PortfolioServer(http.server.ThreadingHTTPServer):
    # the default of 5 refuses a browser loading the whole page at once
    request_queue_size = 128


def run_server():
    with PortfolioServer(("", PORT), PortfolioHandler) as httpd:
        print(f"Portfolio running at http://127.0.0.1:{PORT}")
        print(f"From another device on your network: http://<this-laptop-ip>:{PORT}")
        print("Ctrl+C to stop")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nServer stopped")


if __name__ == "__main__":
    run_server()
