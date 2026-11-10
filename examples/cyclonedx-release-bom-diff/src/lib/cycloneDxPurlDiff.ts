type Component = { purl?: string; hashes?: { alg: string; content: string }[]; components?: Component[] };
type Bom = { bomFormat: string; specVersion: string; components?: Component[] };

function indexBom(bom: Bom) {
  if (bom.bomFormat !== 'CycloneDX' || !['1.5', '1.6', '1.7'].includes(bom.specVersion)) throw new TypeError('Invalid CycloneDX BOM');
  const stack = [...(bom.components ?? [])];
  const parts = new Map<string, string | null>();
  let count = 0;
  while (stack.length) {
    if (++count > 100_000) throw new RangeError('CycloneDX component limit exceeded');
    const component = stack.pop()!;
    const purl = component.purl;
    if (typeof purl !== 'string' || !/^pkg:[a-z0-9.+-]+\/[^@\s?#]+@[^@\s?#]+(?:\?[^#\s]+)?(?:#[^\s]+)?$/.test(purl)) {
      throw new TypeError('Expected a versioned CycloneDX purl');
    }
    const hashes = (component.hashes ?? []).filter((hash) => hash.alg === 'SHA-256').map((hash) => hash.content.toLowerCase());
    const sha = hashes[0] ?? null;
    if (hashes.some((hash) => !/^[a-f0-9]{64}$/.test(hash) || hash !== sha) ||
        (parts.has(purl) && parts.get(purl) !== sha)) throw new TypeError('Conflicting CycloneDX hashes');
    parts.set(purl, sha);
    for (const child of component.components ?? []) stack.push(child);
  }
  return parts;
}

export function diffCycloneDxPackages(before: Bom, after: Bom) {
  const old = indexBom(before), current = indexBom(after);
  return {
    added: [...current.keys()].filter((key) => !old.has(key)).sort(),
    removed: [...old.keys()].filter((key) => !current.has(key)).sort(),
    hashChanged: [...current.keys()].filter((key) => old.has(key) && old.get(key) !== current.get(key)).sort(),
  };
}
