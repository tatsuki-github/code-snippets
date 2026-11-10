type Statement = {
  _type: string; predicateType: string; subject: { name: string; digest: { sha256?: string } }[];
  predicate: { runDetails: { builder: { id: string } }; buildDefinition: { buildType: string } };
};

export async function matchSlsaSubject(
  statement: Statement, name: string, bytes: Uint8Array, policy: { builder: string; buildType: string },
) {
  const builder = statement.predicate?.runDetails?.builder?.id;
  if (statement._type !== 'https://in-toto.io/Statement/v1' || statement.predicateType !== 'https://slsa.dev/provenance/v1' ||
      !builder || builder !== policy.builder || !policy.buildType ||
      statement.predicate?.buildDefinition?.buildType !== policy.buildType || !Array.isArray(statement.subject)) {
    throw new TypeError('Untrusted SLSA statement metadata');
  }
  const subjects = statement.subject.filter((subject) => subject.name === name);
  const sha256 = subjects[0]?.digest?.sha256;
  if (!name || subjects.length !== 1 || typeof sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(sha256)) {
    throw new TypeError('Missing, ambiguous or invalid SLSA subject');
  }
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(bytes)));
  const actual = [...digest].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return { name, builder, matched: actual === sha256 };
}
