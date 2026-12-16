import json
import re
import urllib.error
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler

MAX_BYTES = 10 * 1024 * 1024  # 10 MB
REQUEST_TIMEOUT_SECONDS = 15
ALLOWED_HOSTS = {"docs.google.com", "drive.google.com"}
FILE_ID_REGEX = re.compile(r"^[a-zA-Z0-9_-]{10,120}$")
SHEETS_PATH_REGEX = re.compile(r"/spreadsheets/d/([a-zA-Z0-9_-]{10,120})")
DRIVE_FILE_PATH_REGEX = re.compile(r"/file/d/([a-zA-Z0-9_-]{10,120})")


def extract_google_file_id(raw_url):
    """
    Valida estritamente se a URL pertence ao Google Docs/Drive e extrai (kind, file_id).
    Protege contra SSRF rejeitando qualquer outro host ou formato inválido.
    """
    if not raw_url or not isinstance(raw_url, str):
        raise ValueError("Informe o link da planilha do Google Drive ou Google Planilhas.")

    cleaned = raw_url.strip()
    parsed = urllib.parse.urlparse(cleaned)
    if parsed.scheme not in ("https", "http"):
        raise ValueError("Link inválido. Cole a URL completa começando com https://")

    host = (parsed.hostname or "").lower()
    if host not in ALLOWED_HOSTS:
        raise ValueError(
            "Link não suportado. Use um link do Google Planilhas (docs.google.com) ou Google Drive (drive.google.com)."
        )

    sheets_match = SHEETS_PATH_REGEX.search(parsed.path or "")
    if sheets_match:
        return "sheets", sheets_match.group(1)

    drive_match = DRIVE_FILE_PATH_REGEX.search(parsed.path or "")
    if drive_match:
        return "drive", drive_match.group(1)

    query_params = urllib.parse.parse_qs(parsed.query or "")
    query_id = (query_params.get("id") or [None])[0]
    if query_id and FILE_ID_REGEX.match(query_id):
        return "drive", query_id

    raise ValueError(
        "Não foi possível identificar o ID da planilha no link informado. Copie o link completo em 'Compartilhar'."
    )


def _fetch_bytes(url):
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "GradeInteligente/1.0 (+https://github.com/binarymath/GradeInteligente)",
            "Accept": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,*/*",
        },
    )
    with urllib.request.urlopen(req, timeout=REQUEST_TIMEOUT_SECONDS) as resp:
        data = resp.read(MAX_BYTES + 1)
        if len(data) > MAX_BYTES:
            raise ValueError("O arquivo da planilha excede o limite máximo de 10 MB.")
        content_type = (resp.headers.get("Content-Type") or "").lower()
        return data, content_type


def download_google_xlsx(raw_url):
    """
    Baixa a planilha do Google Sheets/Drive como arquivo .xlsx binário.
    """
    kind, file_id = extract_google_file_id(raw_url)

    sheets_export_url = f"https://docs.google.com/spreadsheets/d/{file_id}/export?format=xlsx"
    drive_download_url = f"https://drive.google.com/uc?export=download&id={file_id}"
    candidates = (
        [sheets_export_url, drive_download_url]
        if kind == "sheets"
        else [drive_download_url, sheets_export_url]
    )

    saw_private_or_html = False
    last_error = None

    for candidate_url in candidates:
        try:
            data, content_type = _fetch_bytes(candidate_url)
            # Arquivo .xlsx válido é um container ZIP (assinatura PK\x03\x04)
            if data.startswith(b"PK\x03\x04"):
                return data
            if "text/html" in content_type or data.lstrip().startswith((b"<!DOCTYPE", b"<html", b"<HTML")):
                saw_private_or_html = True
        except urllib.error.HTTPError as exc:
            if exc.code in (401, 403):
                saw_private_or_html = True
            last_error = f"HTTP {exc.code}"
        except urllib.error.URLError as exc:
            last_error = str(exc.reason)

    if saw_private_or_html:
        raise PermissionError(
            "Esta planilha está privada ou sem permissão de leitura no Google Drive. "
            "Abra a planilha → clique em 'Compartilhar' → altere o Acesso Geral para "
            "'Qualquer pessoa com o link' (Leitor) e tente novamente."
        )

    raise RuntimeError(
        f"Não foi possível baixar a planilha do Google Drive ({last_error or 'formato inválido'}). "
        "Verifique se o arquivo é uma planilha Google Sheets ou .xlsx válido."
    )


def _send_cors(handler_obj):
    handler_obj.send_header("Access-Control-Allow-Origin", "*")
    handler_obj.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
    handler_obj.send_header("Access-Control-Allow-Headers", "Content-Type")


def _send_json(handler_obj, status_code, payload):
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    handler_obj.send_response(status_code)
    _send_cors(handler_obj)
    handler_obj.send_header("Content-Type", "application/json; charset=utf-8")
    handler_obj.send_header("Content-Length", str(len(body)))
    handler_obj.end_headers()
    handler_obj.wfile.write(body)


def handle_import_sheet_request(handler_obj, method="POST"):
    if method == "OPTIONS":
        handler_obj.send_response(204)
        _send_cors(handler_obj)
        handler_obj.end_headers()
        return

    raw_url = ""
    try:
        if method == "GET":
            parsed = urllib.parse.urlparse(handler_obj.path)
            qs = urllib.parse.parse_qs(parsed.query)
            raw_url = (qs.get("url") or [""])[0]
        else:
            content_length = int(handler_obj.headers.get("Content-Length", "0") or "0")
            body = handler_obj.rfile.read(content_length) if content_length > 0 else b"{}"
            payload = json.loads(body.decode("utf-8"))
            raw_url = payload.get("url", "")
    except json.JSONDecodeError:
        _send_json(handler_obj, 400, {"error": "Corpo JSON inválido."})
        return

    try:
        xlsx_bytes = download_google_xlsx(raw_url)
    except ValueError as exc:
        _send_json(handler_obj, 400, {"error": str(exc)})
        return
    except PermissionError as exc:
        _send_json(handler_obj, 403, {"error": str(exc)})
        return
    except Exception as exc:
        _send_json(handler_obj, 502, {"error": str(exc)})
        return

    handler_obj.send_response(200)
    _send_cors(handler_obj)
    handler_obj.send_header(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )
    handler_obj.send_header("Content-Length", str(len(xlsx_bytes)))
    handler_obj.end_headers()
    handler_obj.wfile.write(xlsx_bytes)


class handler(BaseHTTPRequestHandler):
    def do_OPTIONS(self):
        handle_import_sheet_request(self, "OPTIONS")

    def do_GET(self):
        handle_import_sheet_request(self, "GET")

    def do_POST(self):
        handle_import_sheet_request(self, "POST")
