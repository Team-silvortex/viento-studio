import pathlib,re,json,hashlib,html,unicodedata,urllib.parse,datetime
repo=pathlib.Path('/home/chiharukiryu/cdev/viento-studio')
names=json.loads(pathlib.Path('/tmp/viento-english-docs/canonical-paths.json').read_text())
sha=lambda b:hashlib.sha256(b).hexdigest()
raws={name:(repo/name).read_text() for name in names}
hashes={name:sha((repo/name).read_bytes()) for name in names}
def visible(raw):
    out=[];fence=None
    for line in raw.splitlines(keepends=True):
        m=re.match(r'^\s{0,3}(`{3,}|~{3,})',line)
        if m:
            mark=m.group(1)
            if fence is None:fence=(mark[0],len(mark))
            elif mark[0]==fence[0] and len(mark)>=fence[1]:fence=None
            out.append('\n' if line.endswith('\n') else '');continue
        out.append(('\n' if line.endswith('\n') else '') if fence else line)
    return ''.join(out)
def slug(text):
    text=re.sub(r'!?(\[[^\]]*\])\([^)]*\)',lambda m:m.group(1)[1:-1],text)
    text=re.sub(r'<[^>]+>','',text)
    text=html.unescape(text).replace('`','').replace('*','').replace('~~','').lower()
    return ''.join(c for c in text if c=='-' or c=='_' or c.isspace() or unicodedata.category(c)[0] in 'LNM').replace(' ','-')
anchor_cache={}
def anchors(path):
    if str(path) in anchor_cache:return anchor_cache[str(path)]
    raw=path.read_text(errors='strict'); clean=visible(raw);result=set();seen={}
    for line in clean.splitlines():
        m=re.match(r'^\s{0,3}#{1,6}\s+(.*?)(?:\s+#+\s*)?$',line)
        if m:
            base=slug(m.group(1)); count=seen.get(base,0); val=base if not count else base+'-'+str(count);seen[base]=count+1;result.add(val)
    lines=clean.splitlines()
    for i in range(1,len(lines)):
        if re.match(r'^\s{0,3}(?:=+|-+)\s*$',lines[i]) and lines[i-1].strip() and not lines[i-1].lstrip().startswith(('|','-','*')):
            base=slug(lines[i-1].strip());count=seen.get(base,0);val=base if not count else base+'-'+str(count);seen[base]=count+1;result.add(val)
    result.update(html.unescape(x) for x in re.findall(r'\b(?:id|name)\s*=\s*["\']([^"\']+)["\']',raw))
    anchor_cache[str(path)]=result;return result
links=[];errors=[]
inline=re.compile(r'!?\[([^\]\n]*)\]\(\s*(?:<([^>\n]+)>|((?:\\.|[^)\n])+))\s*\)')
for name,raw in raws.items():
    clean=visible(raw); definitions={}
    for m in re.finditer(r'^\s{0,3}\[([^\]]+)\]:\s*(?:<([^>]+)>|(\S+))',clean,re.M):definitions[m.group(1).casefold()]=(m.group(2) or m.group(3))
    found=[]
    for m in inline.finditer(clean):
        target=(m.group(2) or m.group(3)).strip();target=re.sub(r'\s+["\'][^"\']*["\']\s*$','',target)
        found.append((m.start(),m.group(1),target,'markdown'))
    for m in re.finditer(r'!?\[([^\]\n]+)\]\[([^\]\n]*)\]',clean):
        key=(m.group(2) or m.group(1)).casefold()
        if key in definitions:found.append((m.start(),m.group(1),definitions[key],'markdown_reference'))
    for m in re.finditer(r'<(?:a|img)\b[^>]*\b(?:href|src)\s*=\s*["\']([^"\']+)["\']',clean):found.append((m.start(),'HTML',m.group(1),'html'))
    for pos,label,target,kind in sorted(found):
        item={'source':name,'line':clean.count('\n',0,pos)+1,'label':label,'target':target,'kind':kind}
        parsed=urllib.parse.urlsplit(html.unescape(target));scheme=parsed.scheme
        if scheme or parsed.netloc:
            item.update(status='external_not_checked',scheme=scheme or '//');links.append(item);continue
        pathpart=urllib.parse.unquote(parsed.path);anchor=urllib.parse.unquote(parsed.fragment)
        file=(repo/pathpart.lstrip('/')) if pathpart.startswith('/') else (repo/name).parent/pathpart if pathpart else repo/name
        file=file.resolve();item['resolvedPath']=str(file);item['anchor']=anchor
        if not file.exists():item.update(status='error',error='missing_file')
        else:
            item['status']='ok';item['targetType']='directory' if file.is_dir() else 'file'
            if anchor:
                anchorfile=file/'README.md' if file.is_dir() else file
                if anchorfile.suffix.lower() in ['.md','.markdown','.html','.htm'] and anchorfile.exists():
                    if anchorfile == repo/'docs/function-atlas.html' and anchor.startswith('workflow='):
                        routes=urllib.parse.parse_qs(anchor,strict_parsing=True)
                        workflows={x['id'] for x in json.loads((repo/'docs/function-atlas.json').read_text())['workflows']}
                        if set(routes)=={'workflow'} and len(routes['workflow'])==1 and routes['workflow'][0] in workflows:item['anchorType']='atlas_workflow_route'
                        else:item.update(status='error',error='invalid_atlas_workflow_route')
                    else:
                        available=anchors(anchorfile)
                        if anchor not in available:item.update(status='error',error='missing_anchor',availableAnchors=sorted(available))
                else:item.update(status='error',error='anchor_target_not_markdown_or_html')
        links.append(item)
        if item['status']=='error':errors.append(item)
changed=[name for name in names if hashes[name]!=sha((repo/name).read_bytes())]
report={'status':'passed' if not errors and not changed else 'failed','checkedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'repository':str(repo),'scope':names,
 'method':'Read-only local Markdown/HTML file destinations and rendered heading/explicit-id anchors; fenced code excluded; external network destinations listed but not fetched. Atlas workflow hash routes resolved against the current atlas workflow IDs; other HTML fragments checked against literal id/name anchors.',
 'summary':{'documents':len(names),'links':len(links),'localLinks':sum(x['status']!='external_not_checked' for x in links),'externalLinksNotChecked':sum(x['status']=='external_not_checked' for x in links),'localAnchors':sum(bool(x.get('anchor')) for x in links),'errors':len(errors),'changedInputs':len(changed)},
 'inputSha256':hashes,'changedInputs':changed,'links':links,'errors':errors}
path=pathlib.Path('/tmp/viento-english-docs/doc-links.json');path.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(report['summary'],ensure_ascii=False));print(json.dumps(errors,ensure_ascii=False,indent=2))
