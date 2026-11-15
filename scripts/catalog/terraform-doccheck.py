"""Terraform モジュールの引数名・ブロック名を、Terraform Registry の公式プロバイダー文書と照合する（terraform 本体は不要）。
使い方: pip install python-hcl2 && python3 scripts/catalog/terraform-doccheck.py scripts/catalog/scaffold-library
        OLDEST=1 を付けると、許可する版の範囲の最古の版で照合する。要ネットワーク（registry.terraform.io）。
検出できるのは「存在しない引数・ブロック名」だけで、型・必須項目・値の妥当性は terraform validate / plan で確認する。
"""
import hcl2, glob, json, os, re, sys, urllib.request, urllib.parse
R = 'https://registry.terraform.io'
cache = os.environ.get('TF_DOCCHECK_CACHE', os.path.join(os.path.expanduser('~'), '.cache', 'terraform-doccheck')); os.makedirs(cache, exist_ok=True)
def get(url):
    fn = os.path.join(cache, re.sub(r'[^A-Za-z0-9]', '_', url)[-180:])
    if os.path.exists(fn): return json.load(open(fn))
    with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'doc-check/1.0'}), timeout=60) as r: d = json.load(r)
    json.dump(d, open(fn, 'w')); return d
PIN = {'aws': '6', 'azurerm': '4', 'google': '7', 'random': '3', 'cloudflare': '5', 'vercel': '5'}
NS = {'cloudflare': 'cloudflare', 'vercel': 'vercel'}
MINV = {'aws': (6,0,0), 'azurerm': (4,65,0), 'google': (7,0,0), 'random': (3,6,0), 'cloudflare': (5,14,0), 'vercel': (5,4,0)}
OLDEST = os.environ.get('OLDEST') == '1'
ver = {}
def version_id(p):
    if p in ver: return ver[p]
    d = get(f'{R}/v2/providers/{NS.get(p, "hashicorp")}/{p}?include=provider-versions')
    vs = [x for x in d['included'] if x['type'] == 'provider-versions' and x['attributes']['version'].split('.')[0] == PIN[p] and '-' not in x['attributes']['version'] and tuple(int(i) for i in x['attributes']['version'].split('.')) >= MINV[p]]
    vs.sort(key=lambda x: [int(i) for i in x['attributes']['version'].split('.')])
    pick = vs[0] if OLDEST else vs[-1]
    ver[p] = (pick['id'], pick['attributes']['version']); return ver[p]
def doc(p, cat, slug):
    vid, _ = version_id(p)
    q = urllib.parse.urlencode({'filter[provider-version]': vid, 'filter[category]': cat, 'filter[slug]': slug, 'filter[language]': 'hcl'})
    d = get(f'{R}/v2/provider-docs?{q}')
    if not d['data']: return None
    return get(f"{R}/v2/provider-docs/{d['data'][0]['id']}")['data']['attributes']['content']
META = {'count', 'for_each', 'depends_on', 'lifecycle', 'provider', 'dynamic', 'content', 'ignore_changes', 'prevent_destroy'}
def keys(body, out, path=''):
    if isinstance(body, list):
        for b in body: keys(b, out, path)
        return
    if not isinstance(body, dict): return
    for k, v in body.items():
        k = k.strip('"')
        if k.startswith('__') or re.fullmatch(r'[A-Z0-9_]+', k): continue
        if k in META:
            if k == 'dynamic':
                for blk in (v if isinstance(v, list) else [v]):
                    for name, inner in blk.items():
                        name = name.strip('"'); out.add(name); keys(inner.get('content', {}), out, name)
            continue
        out.add(k)
        if isinstance(v, (dict, list)) and not (isinstance(v, str)):
            if isinstance(v, list) and v and all(isinstance(x, dict) for x in v): keys(v, out, k)
            elif isinstance(v, dict) and not k in ('tags', 'environment', 'labels', 'dimensions', 'app_settings', 'attribute_mapping', 'limits', 'variables', 'options', 'value_json', 'settings_value'): keys(v, out, k)
problems = 0
for f in sorted(glob.glob(sys.argv[1] + '/*.tf')):
    d = hcl2.load(open(f, encoding='utf8'))
    for kind, cat in (('resource', 'resources'), ('data', 'data-sources')):
        for item in d.get(kind, []):
            for rtype, insts in item.items():
                rtype = rtype.strip('"')
                p = rtype.split('_')[0]
                slug = rtype[len(p) + 1:]
                content = doc(p, cat, slug) or doc(p, cat, re.sub(r'_iam_(member|binding|policy)$', '_iam', slug)) or doc(p, cat, rtype) or doc(p, cat, 'google_' + re.sub(r'_iam_(member|binding|policy)$', '_iam', slug))
                if content is None: print(f'MISSING-DOC {f} {kind} {rtype}'); problems += 1; continue
                for name, body in insts.items():
                    ks = set(); keys(body, ks)
                    for k in sorted(ks):
                        if not re.search(r'[`\s(.]' + re.escape(k) + r'[`\s)]', content): print(f'UNKNOWN {os.path.basename(f)} {rtype}.{name}: {k}'); problems += 1
                    dep = [k for k in ks if re.search(r'`' + re.escape(k) + r'`[^\n]*(deprecated|Deprecated)', content)]
                    for k in dep: print(f'DEPRECATED? {os.path.basename(f)} {rtype}: {k}')
print('versions', ver); print('problems', problems)
sys.exit(1 if problems else 0)
