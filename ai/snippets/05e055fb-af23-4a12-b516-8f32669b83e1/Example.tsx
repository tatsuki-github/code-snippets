import { Center, Container, Group, SimpleGrid, Stack } from "./Stack";

const card = "rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-700";

export default function Demo() {
  return (
    <Container size="md">
      <Stack gap={6}>
        <Group justify="between">
          <h2 className="text-lg font-semibold text-slate-900">ダッシュボード</h2>
          <Group gap={2}>
            <button className="rounded-md border border-slate-300 px-3 py-1.5 text-sm">書き出し</button>
            <button className="rounded-md bg-blue-600 px-3 py-1.5 text-sm text-white">新規作成</button>
          </Group>
        </Group>
        <SimpleGrid minChildWidth="12rem" gap={3}>
          {["売上", "受注", "解約", "問い合わせ"].map((t) => (
            <div key={t} className={card}>
              {t}
            </div>
          ))}
        </SimpleGrid>
        <Stack as="ul" gap={2} divider className={card}>
          <li>お知らせ 1</li>
          <li>お知らせ 2</li>
          <li>お知らせ 3</li>
        </Stack>
        <Center className="h-24 rounded-lg bg-slate-100 text-sm text-slate-500">データはまだありません</Center>
      </Stack>
    </Container>
  );
}
