"""Open World ledger in your browser. Needs only Python: python3 serve.py [port]"""
import functools, http.server, sys, threading, webbrowser
from pathlib import Path

port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=Path(__file__).parent / 'app')
handler.extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript'}  # Windows registries get this wrong
with http.server.ThreadingHTTPServer(('127.0.0.1', port), handler) as s:
    print(f'World ledger is at http://localhost:{port}  (Ctrl+C to stop)')
    threading.Timer(.5, webbrowser.open, [f'http://localhost:{port}']).start()
    try:
        s.serve_forever()
    except KeyboardInterrupt:
        pass
