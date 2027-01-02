import pathlib, re, urllib.parse, urllib.request

root = pathlib.Path(__file__).resolve().parent.parent
files = [
    root / 'src/content/form.ts',
    root / 'src/content/manual.ts',
    root / 'src/diagrams.ts',
    root / 'index.html',
    root / 'src/stage.ts',
]
text = ''.join(p.read_text(encoding='utf8') for p in files)
chars = ''.join(sorted(set(re.findall(r'[\u3000-\u9fff]', text)))) + ' SNEW'
url = 'https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@500&text=' + urllib.parse.quote(chars)
headers = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36'}
css = urllib.request.urlopen(urllib.request.Request(url, headers=headers)).read().decode()
font_bytes = urllib.request.urlopen(urllib.request.Request(re.search(r'url\((.*?)\)', css)[1], headers=headers)).read()
out = root / 'src/fonts/noto-serif-sc-subset.woff2'
out.write_bytes(font_bytes)
print(f'Subset {len(chars)} glyphs -> {len(font_bytes)} bytes ({out.name})')
