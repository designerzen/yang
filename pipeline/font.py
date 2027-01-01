import re,urllib.request,urllib.parse
t=open('../../src/content/form.ts',encoding='utf8').read()+open('../../index.html',encoding='utf8').read()+open('../../src/stage.ts',encoding='utf8').read()
c=''.join(sorted(set(re.findall(r'[\u3000-\u9fff]',t))))+' SNEW'
u='https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@500&text='+urllib.parse.quote(c)
h={'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36'}
css=urllib.request.urlopen(urllib.request.Request(u,headers=h)).read().decode()
f=urllib.request.urlopen(urllib.request.Request(re.search(r'url\((.*?)\)',css)[1],headers=h)).read()
open('../../src/fonts/noto-serif-sc-subset.woff2','wb').write(f);print(len(c),len(f),f[:4])
