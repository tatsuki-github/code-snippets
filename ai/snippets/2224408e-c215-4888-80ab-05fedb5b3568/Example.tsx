import { CodeBlock } from "./CodeBlock";

const sample = `import { createClient } from "./client";

const client = createClient({
  baseUrl: "https://api.example.com",
  token: process.env.API_TOKEN,
});

const invoices = await client.invoices.list({ status: "unpaid" });
console.log(invoices.length);
`;

export default function Demo() {
  return (
    <div className="max-w-2xl space-y-4">
      <CodeBlock code={sample} filename="fetch-invoices.ts" language="ts" highlightLines="3-6" />
      <CodeBlock code={"npm install\nnpm run dev"} language="bash" showLineNumbers={false} />
    </div>
  );
}
