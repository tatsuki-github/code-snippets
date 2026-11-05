#!/usr/bin/env python3
"""構造層グラフの決定的ビルダー（LLM不使用・標準ライブラリのみ）

life-scene-segment.ts / .digital-clone/clones/*.md / docs/**/*.md / src/data/ から
型付きノードと型付きエッジを抽出する。同一入力なら常に同一出力。

  python3 src/scripts/kg/build_structural.py --root . --out src/data/graph/structural.json
"""
import argparse, collections, glob, json, os, re, sys

def build(root: str):
    nodes, edges = {}, []
    def N(nid, ntype, label, **a): nodes.setdefault(nid, {'id': nid, 'type': ntype, 'label': label, **a})
    def E(s, t, rel): edges.append((s, t, rel))
    p = lambda *x: os.path.join(root, *x)

    # --- 生活シーンセグメント（正典: life-scene-segment.ts）---
    ts = open(p('src/lib/data/life-scene-segment.ts'), encoding='utf-8').read()
    for sid, name, cat, tag, occ, mkt in re.findall(
            r"\{\s*id: '([A-Z]{2}-\d{2})',[\s\S]*?name: '([^']+)',[\s\S]*?category: '(\w+)',"
            r"[\s\S]*?strategyTag: '(\w+)',\s*occurrenceRate: ([\d.]+),\s*marketSize: (\d+)", ts):
        N(f'seg:{sid}', 'segment', f'{sid} {name}', category=cat, strategyTag=tag,
          occurrenceRate=float(occ), marketSize=int(mkt))
        E(f'seg:{sid}', f'cat:{cat}', 'belongs_to'); E(f'seg:{sid}', f'tag:{tag}', 'tagged_as')
    for c in ('HC', 'PC'): N(f'cat:{c}', 'category', c)
    for t in ('DEEPEN', 'EXPLORE', 'MAINTAIN', 'ADD'): N(f'tag:{t}', 'strategy_tag', t)

    # --- クローン × セグメント ---
    for cid, pri, sec, tag in re.findall(
            r"cloneId: '(\w+)',\s*primarySegments: \[([^\]]*)\],\s*secondarySegments: \[([^\]]*)\],\s*strategyTag: '(\w+)'", ts):
        N(f'clone:{cid}', 'clone', cid)
        for s in re.findall(r"'([A-Z]{2}-\d{2})'", pri): E(f'clone:{cid}', f'seg:{s}', 'primary_segment')
        for s in re.findall(r"'([A-Z]{2}-\d{2})'", sec): E(f'clone:{cid}', f'seg:{s}', 'secondary_segment')
        E(f'clone:{cid}', f'tag:{tag}', 'tagged_as')

    # --- クローン定義 Markdown（表示名・商品反応）---
    for f in sorted(glob.glob(p('.digital-clone/clones/*.md'))):
        cid = os.path.basename(f)[:-3]; txt = open(f, encoding='utf-8').read()
        m = re.search(r'^#\s+デジタルクローン:\s*\w+（(.+?)）', txt, re.M)
        if f'clone:{cid}' in nodes and m: nodes[f'clone:{cid}']['label'] = m.group(1)
        prompt = re.search(r'## LLMプロンプト[\s\S]*?```text\s*([\s\S]*?)```', txt)
        if prompt:
            for prod in re.findall(r'^### (.+)\n「', prompt.group(1), re.M):
                N(f'prod:{prod.strip()}', 'product', prod.strip()); E(f'clone:{cid}', f'prod:{prod.strip()}', 'reacts_to')

    # --- 商品・調査データ実体 ---
    for f in sorted(glob.glob(p('src/data/BI/layout (*).csv'))):
        prod = re.search(r'\((.+)\)', os.path.basename(f)).group(1)
        N(f'prod:{prod}', 'product', prod); nodes[f'prod:{prod}']['has_survey'] = True
    for f in sorted(glob.glob(p('src/data/Enquete/*.csv'))):
        name = os.path.basename(f)[:-4]; N(f'survey:{name}', 'survey', name)
        # スクリーニング調査名から商品を推定して接続（孤立の解消）
        for pid, pn in [(k, v['label']) for k, v in nodes.items() if k.startswith('prod:')]:
            head = pn.split()[0]
            if head and head in name: E(pid, f'survey:{name}', 'screened_by')

    # --- ドキュメント・相互リンク・ID言及 ---
    for f in sorted(glob.glob(p('docs/**/*.md'), recursive=True)):
        rel = os.path.relpath(f, root); did = f'doc:{rel}'
        parts = rel.split(os.sep)
        N(did, 'doc', os.path.basename(f)[:-3], category=parts[1] if len(parts) > 2 else 'index', path=rel)
        txt = open(f, encoding='utf-8').read()
        for link in re.findall(r'\]\((\.{1,2}/[^)]+\.md)\)', txt):
            tgt = os.path.normpath(os.path.join(os.path.dirname(rel), link))
            if os.path.exists(p(tgt)): E(did, f'doc:{tgt}', 'links_to')
        for sid in sorted(set(re.findall(r'\b((?:HC|PC)-\d{2})\b', txt))):
            if f'seg:{sid}' in nodes: E(did, f'seg:{sid}', 'mentions')
        for cid in sorted(set(re.findall(r'\b([A-Z]{2,}(?:_[A-Z]+)+)\b', txt))):
            if f'clone:{cid}' in nodes: E(did, f'clone:{cid}', 'mentions')
        for pid in sorted(k for k in nodes if k.startswith('prod:')):
            if nodes[pid]['label'] in txt: E(did, pid, 'mentions')

    edges = sorted(set(edges))
    deg = collections.Counter()
    for s, t, _ in edges: deg[s] += 1; deg[t] += 1
    for nid in nodes: nodes[nid]['degree'] = deg[nid]
    return {'nodes': [nodes[k] for k in sorted(nodes)],
            'edges': [{'source': s, 'target': t, 'rel': r} for s, t, r in edges],
            'stats': {'nodes': len(nodes), 'edges': len(edges),
                      'by_type': dict(collections.Counter(n['type'] for n in nodes.values())),
                      'by_rel': dict(collections.Counter(r for _, _, r in edges)),
                      'orphan_rate': round(sum(1 for k in nodes if deg[k] <= 1) / len(nodes), 4),
                      'hub_ratio': round(sum(v for _, v in deg.most_common(3)) / max(sum(deg.values()), 1), 4)}}

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--root', default='.'); ap.add_argument('--out')
    a = ap.parse_args()
    g = build(a.root)
    if a.out:
        os.makedirs(os.path.dirname(a.out), exist_ok=True)
        json.dump(g, open(a.out, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(json.dumps(g['stats'], ensure_ascii=False, indent=2))
