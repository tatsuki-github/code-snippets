import { beforeEach, describe, expect, it } from 'vitest';
import { association, defineFactory, FactoryError, resetSequences, seq } from './testFactory';

type Company = { id: string; plan: 'free' | 'pro' };
type User = {
  id: string;
  email: string;
  role: string;
  tags: string[];
  profile: {
    lang: string;
    tz: string;
    notify: { mail: boolean; push: boolean };
  };
  company: Company;
  at: Date;
  active: boolean;
};

const company = defineFactory<Company>('company', {
  id: seq.id('C'),
  plan: 'free',
});
const base = defineFactory<User>('user', {
  id: seq.id('U'),
  email: seq.email(),
  role: 'member',
  tags: ['a'],
  profile: {
    lang: 'ja',
    tz: 'Asia/Tokyo',
    notify: { mail: true, push: false },
  },
  company: association(company),
  at: seq.date('2026-04-01T00:00:00Z', 3_600_000),
  active: true,
});
const user = base.withTraits({
  admin: { role: 'admin' },
  inactive: { active: false },
  pro: () => ({ company: company.build({ plan: 'pro' }) }),
});

beforeEach(() => resetSequences());

describe('testFactory', () => {
  it('既定値と連番', () => {
    const [a, b] = user.buildList(2);
    expect(a).toMatchObject({
      id: 'U0001',
      email: 'user1@example.com',
      company: { id: 'C0001' },
    });
    expect(b!.id).toBe('U0002');
    expect(b!.at.toISOString()).toBe('2026-04-01T01:00:00.000Z');
  });
  it('resetSequences で連番が戻る（テストの実行順に左右されない）', () => {
    user.build();
    resetSequences();
    expect(user.build().id).toBe('U0001');
  });
  it('上書きは深くマージし、配列は丸ごと置き換える', () => {
    const u = user.build({
      profile: { notify: { push: true } },
      tags: ['x', 'y'],
    });
    expect(u.profile).toEqual({
      lang: 'ja',
      tz: 'Asia/Tokyo',
      notify: { mail: true, push: true },
    });
    expect(u.tags).toEqual(['x', 'y']);
  });
  it('既定値のオブジェクトは毎回複製する（あるテストの変更が他へ漏れない）', () => {
    const a = user.build();
    a.profile.lang = 'en';
    a.tags.push('z');
    const b = user.build();
    expect(b.profile.lang).toBe('ja');
    expect(b.tags).toEqual(['a']);
  });
  it('トレイトは順に適用し、上書きが最後に勝つ', () => {
    const u = user.build({ role: 'owner' }, 'admin', 'inactive');
    expect(u).toMatchObject({ role: 'owner', active: false });
    expect(user.build({}, 'pro').company.plan).toBe('pro');
  });
  it('未定義のトレイト・項目は誤りとして止める', () => {
    expect(() => user.build({}, 'nope' as never)).toThrow(/トレイト "nope"/);
    expect(() => user.build({ emial: 'x' } as never)).toThrow(/未定義の項目 "emial"/);
    expect(() => user.buildList(-1)).toThrow(FactoryError);
  });
  it('buildList に関数を渡すと番号ごとに変えられる', () => {
    const list = user.buildList(3, (i) => ({ email: `m${i}@x.jp` }), 'admin');
    expect(list.map((u) => [u.email, u.role])).toEqual([
      ['m0@x.jp', 'admin'],
      ['m1@x.jp', 'admin'],
      ['m2@x.jp', 'admin'],
    ]);
  });
  it('onBuild で関連する項目をそろえる・create で保存処理を通す', async () => {
    const withMirror = user.onBuild((u) => {
      if (u.role === 'admin') u.tags = [...u.tags, 'staff'];
    });
    expect(withMirror.build({}, 'admin').tags).toEqual(['a', 'staff']);
    const db: User[] = [];
    const saved = await user.create(
      async (u) => {
        db.push(u);
        return { ...u, id: 'db-1' };
      },
      { role: 'guest' },
    );
    expect(saved.id).toBe('db-1');
    expect(db[0]!.role).toBe('guest');
  });
  it('seq.pick は順に回る', () => {
    const f = defineFactory<{ plan: string }>('p', {
      plan: seq.pick(['free', 'pro', 'team']),
    });
    expect(f.buildList(4).map((x) => x.plan)).toEqual(['free', 'pro', 'team', 'free']);
  });
});
