"""Inline a trace into the 3D viewer: python3 build.py [trace.jsonl] -> index.html"""
import sys
from pathlib import Path

here = Path(__file__).parent
trace = Path(sys.argv[1]) if len(sys.argv) > 1 else here.parent / "sample-trace.jsonl"
html = (here / "template.html").read_text().replace("/*TRACE*/", trace.read_text().strip())
(here / "index.html").write_text(html)
print("index.html <-", trace)
