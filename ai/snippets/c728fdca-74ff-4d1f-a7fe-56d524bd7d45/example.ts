import { association, defineFactory, resetSequences, seq } from './testFactory';

type Company = { id: string; name: string; plan: 'free' | 'pro' };
type User = {
  id: string;
  email: string;
  role: 'member' | 'admin';
  company: Company;
  profile: { lang: string; tz: string };
  createdAt: Date;
  suspended: boolean;
};

const companyFactory = defineFactory<Company>('company', {
  id: seq.id('C'),
  name: (c) => `株式会社テスト${c.seq}`,
  plan: 'free',
});

const userFactory = defineFactory<User>('user', {
  id: seq.id('U'),
  email: seq.email(),
  role: 'member',
  company: association(companyFactory),
  profile: { lang: 'ja', tz: 'Asia/Tokyo' },
  createdAt: seq.date('2026-04-01T00:00:00Z'),
  suspended: false,
}).withTraits({
  admin: { role: 'admin' },
  suspended: { suspended: true },
  enterprise: () => ({ company: companyFactory.build({ plan: 'pro' }) }),
});

// beforeEach(() => resetSequences());
resetSequences();
const u = userFactory.build({ profile: { lang: 'en' } }, 'admin');
console.log(u.id, u.email, u.role, u.profile); // U0001 user1@example.com admin { lang: 'en', tz: 'Asia/Tokyo' }

const team = userFactory.buildList(3, (i) => ({ email: `member${i}@example.com` }), 'enterprise');
console.log(team.map((m) => m.company.plan)); // ['pro', 'pro', 'pro']

// 保存まで（リポジトリの insert が採番した行を返す場合）
// const saved = await userFactory.create((u) => repo.insert(u), {}, 'suspended');
