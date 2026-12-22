"""Package the release's Markdown and PNG reports into one offline HTML file (stdlib only)."""
from pathlib import Path
import html,re,base64
D=Path('docs/development/v0.3.1')
files=['RELEASE_SUMMARY.md','INVESTIGATION_REPORT.md','ADAPTIVE_AUDIT.md','TEST_RESULTS.md','CHANGELOG.md','NEXT_SESSION.md']
def inline(text):
 text=html.escape(text)
 text=re.sub(r'`([^`]+)`',r'<code>\1</code>',text)
 text=re.sub(r'\*\*([^*]+)\*\*',r'<strong>\1</strong>',text)
 text=re.sub(r'\[([^]]+)\]\((https?://[^)]+)\)',r'<a href="\2">\1</a>',text)
 return text

def render(text):
 lines=text.splitlines();out=[];i=0
 while i<len(lines):
  line=lines[i]
  if not line.strip():i+=1;continue
  if line.startswith('```'):
   code=[];i+=1
   while i<len(lines) and not lines[i].startswith('```'):code.append(lines[i]);i+=1
   out.append('<pre><code>'+html.escape('\n'.join(code))+'</code></pre>');i+=1;continue
  image=re.fullmatch(r'!\[([^]]*)\]\(([^)]+)\)',line)
  if image:
   raw=(D/image[2]).read_bytes();out.append('<figure><img alt="'+html.escape(image[1])+'" src="data:image/png;base64,'+base64.b64encode(raw).decode()+'"></figure>');i+=1;continue
  if line.startswith('#'):
   n=len(line)-len(line.lstrip('#'));out.append(f'<h{n}>'+inline(line[n:].strip())+f'</h{n}>');i+=1;continue
  if line.startswith('|'):
   rows=[]
   while i<len(lines) and lines[i].startswith('|'):
    r=lines[i].strip('|').split('|');i+=1
    if all(re.fullmatch(r'\s*:?-+:?\s*',v) for v in r):continue
    rows.append(r)
   out.append('<div class="table-wrap"><table>')
   for j,r in enumerate(rows):
    tag='th' if j==0 else 'td';out.append('<tr>'+''.join(f'<{tag}>'+inline(c.strip())+f'</{tag}>' for c in r)+'</tr>')
   out.append('</table></div>');continue
  if line.startswith('- '):
   out.append('<ul>')
   while i<len(lines) and lines[i].startswith('- '):out.append('<li>'+inline(lines[i][2:])+'</li>');i+=1
   out.append('</ul>');continue
  para=[line];i+=1
  while i<len(lines) and lines[i].strip() and not lines[i].startswith(('#','|','- ','```','![')):para.append(lines[i]);i+=1
  out.append('<p>'+inline(' '.join(para))+'</p>')
 return '\n'.join(out)
css='''body{max-width:1120px;margin:40px auto;padding:0 24px;font:16px/1.6 system-ui,sans-serif;color:#172733;background:#fff}h1{font-size:29px;line-height:1.25}h2{margin-top:2em;border-bottom:1px solid #cbd6dd;padding-bottom:.3em}h3{margin-top:1.8em}section{margin:60px 0;padding-top:12px;border-top:3px solid #1c6175}table{border-collapse:collapse;min-width:100%;font-size:13px;line-height:1.4}td,th{border:1px solid #ccd6dc;padding:9px;text-align:left;vertical-align:top}th{background:#eaf1f4}tr:nth-child(even){background:#f8fafb}.table-wrap{overflow:auto}code{font:13px ui-monospace,monospace;background:#f0f3f5;padding:2px 4px}pre{white-space:pre-wrap;background:#f0f3f5;padding:14px}img{width:100%;height:auto}figure{margin:28px 0}a{color:#075d7a}nav{padding:16px;background:#edf4f6}nav a{display:inline-block;margin:5px 15px 5px 0}footer{font-size:13px;color:#52616a}@media print{body{max-width:none;margin:0;padding:0;font-size:10pt}section{break-before:page}nav{display:none}table{font-size:8pt}img{max-height:650px;object-fit:contain}}'''
nav='<nav>'+''.join(f'<a href="#s{i}">{name.replace(".md","").replace("_"," ").title()}</a>' for i,name in enumerate(files))+'</nav>'
content=''.join(f'<section id="s{i}">'+render((D/name).read_text())+'</section>' for i,name in enumerate(files))
historical=['NUMERICAL_AND_MECHANICAL_REPORT.md','EVOLUTION_COMPARISON.md']
nav += '<nav>Retained v0.3 evidence (not rerun in full): '+''.join(f'<a href="#h{i}">{name.replace(".md","").replace("_"," ").title()}</a>' for i,name in enumerate(historical))+'</nav>'
D=Path('docs/v0.3')
content += '<section><h1>Retained v0.3 evidence</h1><p>The following original reports are reproduced for provenance. Their experiments belong to v0.3; current reproductions and narrower interpretations appear above. They are not additional v0.3.1 measurements.</p></section>'
content += ''.join(f'<section id="h{i}">'+render((D/name).read_text())+'</section>' for i,name in enumerate(historical))
page='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Artifact Breeder v0.3.1 — Evidence and release report</title><style>'+css+'</style><body>'+nav+content+'<footer>Generated from the archived Markdown reports and measured JSON. Figures are embedded; this report requires no network or JavaScript.</footer></body></html>'
path=Path('../artifact-breeder-v0.3.1-report.html');path.write_text(page);print(path.resolve())
