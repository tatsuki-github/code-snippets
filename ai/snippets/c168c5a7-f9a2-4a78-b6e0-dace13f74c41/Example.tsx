import { NavigationMenu } from "./NavigationMenu";

export default function Demo() {
  return (
    <NavigationMenu
      currentPath="/products/crm"
      sections={[
        {
          label: "製品",
          items: [
            { label: "顧客管理", href: "/products/crm", description: "商談と顧客情報を一元管理" },
            { label: "請求管理", href: "/products/billing", description: "請求書の発行と入金消込" },
            { label: "勤怠管理", href: "/products/attendance", description: "打刻・申請・承認" },
            { label: "経費精算", href: "/products/expense", description: "領収書の読み取りと精算" },
          ],
        },
        {
          label: "導入事例",
          columns: 1,
          items: [
            { label: "製造業", href: "/cases/manufacturing" },
            { label: "小売業", href: "/cases/retail" },
          ],
        },
        { label: "料金", href: "/pricing" },
      ]}
    />
  );
}
