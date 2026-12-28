import base64
r=lambda p:open(p,encoding='utf-8').read().replace('</script','<\\/script')
tag=lambda i,s:f'<script id="{i}">\n{s}\n</script>\n'
libs='<script id="font" type="text/plain">'+base64.b64encode(open('lib/f.ttf','rb').read()).decode()+'</script>\n'
libs+=tag('lib-clipper',r('node_modules/clipper-lib/clipper.js'))+tag('lib-pdf',r('node_modules/jspdf/dist/jspdf.umd.min.js'))
libs+=tag('src-series',r('src/series.js'))+tag('src-verify',r('src/verify.js'))+tag('src-core',r('src/core.js'))+tag('src-cities',r('src/cities.js'))+tag('src-pen',r('src/pen.js'))+tag('src-prices',r('src/prices.js'))+tag('src-draw',r('src/draw.js'))
libs+='<script id="src-worker" type="text/plain">\n'+r('src/worker.js')+'</script>\n'
s=open('src/page.html',encoding='utf-8').read().replace('<!--LIBS-->',libs)
open('index.html','w',encoding='utf-8').write(s);print(len(s))
