from pathlib import Path
from base64 import b64encode
root=Path(__file__).resolve().parent.parent
def script(name):
    return '<script src="data:text/javascript;base64,'+b64encode((root/name).read_bytes()).decode()+'"></script>'
html='<!doctype html><html><head><meta charset="utf-8"><style>'+(root/'scene-render.css').read_text()+'</style></head><body><div id="wp"></div>'
html+=''.join(script(n) for n in ['vendor/webwallgl/webwallgl.global.min.js','project-render.js','scene-render.js'])
(root/'scene-render.html').write_text(html+'</body></html>')
