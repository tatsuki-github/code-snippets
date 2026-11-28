import { useState } from "react";
import { SignupForm } from "./SignupForm";

const svg = (d: string) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d={d} />
  </svg>
);

export default function Demo() {
  const [note, setNote] = useState("");
  return (
    <div className="space-y-3 bg-slate-50 p-6">
      <SignupForm
        description="30 日間は無料でお試しいただけます。"
        onSubmit={() =>
          new Promise<void>((resolve) => setTimeout(resolve, 1200))
        }
        socials={[
          {
            label: "GitHub で登録",
            icon: svg(
              "M9 19c-4 1.5-4-2-6-2.5M15 21v-3.5a3 3 0 0 0-1-2.5c3 0 6-1.5 6-6.5a5 5 0 0 0-1.5-3.5 4.5 4.5 0 0 0 0-3.5S17 1 15 2.5a12 12 0 0 0-6 0C7 1 6 1.5 6 1.5a4.5 4.5 0 0 0 0 3.5A5 5 0 0 0 4.5 8.5c0 5 3 6.5 6 6.5a3 3 0 0 0-1 2.5V21",
            ),
            onClick: () => setNote("GitHub での登録を選びました"),
          },
          {
            label: "Google で登録",
            icon: svg("M12 11v3h5a5 5 0 1 1-1.5-5.5M21 12a9 9 0 1 1-2.6-6.4"),
            onClick: () => setNote("Google での登録を選びました"),
          },
        ]}
      />
      {note && <p className="text-center text-sm text-slate-500">{note}</p>}
    </div>
  );
}
