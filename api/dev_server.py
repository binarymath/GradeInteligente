from http.server import HTTPServer
import urllib.parse

from solver import handler as SolverHandler
from import_sheet import handle_import_sheet_request


class DevApiHandler(SolverHandler):
    def _is_import_sheet(self):
        path = urllib.parse.urlparse(self.path).path.rstrip("/")
        return path == "/api/import_sheet"

    def do_OPTIONS(self):
        if self._is_import_sheet():
            handle_import_sheet_request(self, "OPTIONS")
            return
        super().do_OPTIONS()

    def do_GET(self):
        if self._is_import_sheet():
            handle_import_sheet_request(self, "GET")
            return
        super().do_GET()

    def do_POST(self):
        if self._is_import_sheet():
            handle_import_sheet_request(self, "POST")
            return
        super().do_POST()


def run():
    server = HTTPServer(("127.0.0.1", 8000), DevApiHandler)
    print("[api-dev] Listening on http://127.0.0.1:8000 (/api/solver, /api/import_sheet)")
    server.serve_forever()


if __name__ == "__main__":
    run()
