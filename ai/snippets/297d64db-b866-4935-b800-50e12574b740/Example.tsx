import { useState } from "react";
import { FileDropzone } from "./FileDropzone";

export default function Demo() {
  const [files, setFiles] = useState<File[]>([]);

  return (
    <div className="max-w-md space-y-3">
      <FileDropzone accept="image/*,.pdf" maxSizeMB={5} maxFiles={3} onFiles={setFiles} />
      <ul className="space-y-1 text-sm text-slate-600">
        {files.map((f) => (
          <li key={f.name}>
            {f.name}（{Math.ceil(f.size / 1024)}KB）
          </li>
        ))}
      </ul>
    </div>
  );
}
