#!/usr/bin/env python3
"""index.html と assets/ から、CSS・スクリプト・書体・画像をすべて埋め込んだ単一HTMLを作る
（外部ファイルを読めないアプリ内ビューア等で遊ぶ用）。
使い方: python3 tools/build_standalone.py index.html standalone.html [--no-audio]
効果音（assets/audio/）も既定で埋め込む（約+0.8MB）。--no-audio なら埋め込まず、ゲーム側は合成音・端末音声で鳴らす。"""
import base64, json, pathlib, re, sys
args = [a for a in sys.argv[1:] if not a.startswith('--')]
no_audio = '--no-audio' in sys.argv
src = pathlib.Path(args[0] if args else 'index.html')
dst = pathlib.Path(args[1] if len(args) > 1 else 'standalone.html')
root = src.parent
html = src.read_text(encoding='utf-8')
mime = {'webp': 'image/webp', 'jpg': 'image/jpeg', 'png': 'image/png', 'woff2': 'font/woff2'}


def data_uri(path):
    return f'data:{mime[path.suffix[1:]]};base64,' + base64.b64encode(path.read_bytes()).decode()


def inline_css(m):
    path = root / m.group(1)
    css = path.read_text(encoding='utf-8')
    css = re.sub(r'url\(["\']?(\.\./[^"\')]+)["\']?\)', lambda u: f'url({data_uri((path.parent / u.group(1)).resolve())})', css)
    return '<style>' + css + '</style>'


def inline_js(m):
    return '<script>' + (root / m.group(1)).read_text(encoding='utf-8').replace('</script', '<\\/script') + '</script>'


html = re.sub(r'<link rel="stylesheet" href="(assets/[^"]+\.css)">', inline_css, html)
html = re.sub(r'<script src="(assets/[^"]+\.js)"></script>', inline_js, html)
html = re.sub(r'assets/img/[0-9a-f]{12}\.(?:webp|jpg|png)', lambda m: data_uri(root / m.group(0)), html)
if not no_audio:
    audio_root = root / 'assets' / 'audio'
    pack = {p.relative_to(audio_root).as_posix(): 'data:audio/mpeg;base64,' + base64.b64encode(p.read_bytes()).decode()
            for p in sorted(audio_root.rglob('*.mp3'))}
    marker = '<script type="application/json" id="asset-pack">'
    assert html.count(marker) == 1
    html = html.replace(marker, '<script>window.AUDIO_PACK=' + json.dumps(pack) + '</script>' + marker)
left = re.findall(r'(?:src|href)="(assets/[^"]+)"', html)
assert not left, f'埋め込めていない参照: {left}'
dst.write_text(html, encoding='utf-8')
print(f'{dst}: {len(html.encode()) / 1e6:.2f}MB')
