import { LoginForm } from "./LoginForm";

export default function Demo() {
  return (
    <LoginForm
      onForgotPassword={() => {}}
      providers={[{ label: "Google で続ける", icon: "G", onClick: () => {} }]}
      onSubmit={async (v) => {
        await new Promise((r) => setTimeout(r, 800));
        if (v.password !== "password123") throw new Error("メールアドレスまたはパスワードが違います（デモ: password123）");
      }}
    />
  );
}
