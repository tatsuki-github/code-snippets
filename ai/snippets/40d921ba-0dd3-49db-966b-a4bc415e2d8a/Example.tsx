import { useEffect, useState } from "react";
import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentDescription,
  AttachmentGroup,
  AttachmentGroupItem,
  AttachmentMedia,
  AttachmentTitle,
  AttachmentTrigger,
  formatBytes,
} from "./Attachment";

const thumb =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 9"><rect width="16" height="9" fill="#bfdbfe"/><circle cx="5" cy="4" r="2" fill="#3b82f6"/></svg>',
  );

export default function Demo() {
  const [progress, setProgress] = useState(20);
  useEffect(() => {
    const t = setInterval(
      () => setProgress((p) => (p >= 100 ? 20 : p + 10)),
      600,
    );
    return () => clearInterval(t);
  }, []);
  return (
    <div className="max-w-xl space-y-4">
      <AttachmentGroup aria-label="添付ファイル">
        <AttachmentGroupItem>
          <Attachment>
            <AttachmentMedia name="見積書.pdf" />
            <AttachmentContent>
              <AttachmentTitle>見積書.pdf</AttachmentTitle>
              <AttachmentDescription>
                PDF・{formatBytes(248_000)}
              </AttachmentDescription>
            </AttachmentContent>
            <AttachmentTrigger
              label="見積書.pdf を開く"
              onClick={() => undefined}
            />
            <AttachmentActions>
              <AttachmentAction label="見積書.pdf を削除">✕</AttachmentAction>
            </AttachmentActions>
          </Attachment>
        </AttachmentGroupItem>
        <AttachmentGroupItem>
          <Attachment state="uploading" progress={progress}>
            <AttachmentMedia name="議事録.docx" />
            <AttachmentContent>
              <AttachmentTitle>議事録.docx</AttachmentTitle>
              <AttachmentDescription>送信中 {progress}%</AttachmentDescription>
            </AttachmentContent>
          </Attachment>
        </AttachmentGroupItem>
        <AttachmentGroupItem>
          <Attachment state="error">
            <AttachmentMedia name="動画.mov" />
            <AttachmentContent>
              <AttachmentTitle>動画.mov</AttachmentTitle>
              <AttachmentDescription>
                100 MB を超えるため送れません
              </AttachmentDescription>
            </AttachmentContent>
            <AttachmentActions>
              <AttachmentAction label="動画.mov を再送">↻</AttachmentAction>
            </AttachmentActions>
          </Attachment>
        </AttachmentGroupItem>
      </AttachmentGroup>
      <Attachment orientation="vertical" state="processing">
        <AttachmentMedia variant="image" src={thumb} alt="現場の写真" />
        <AttachmentContent>
          <AttachmentTitle>現場の写真.png</AttachmentTitle>
          <AttachmentDescription>文字を読み取り中</AttachmentDescription>
        </AttachmentContent>
      </Attachment>
    </div>
  );
}
