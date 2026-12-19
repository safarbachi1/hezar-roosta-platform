import { formatFaNumber } from "./persian";

export interface ComparisonRow {
  label: string;
  human: number;
  ai: number;
  weight?: number;
}

export interface VillageComparisonDocPayload {
  villageName: string;
  code: string;
  provinceName: string;
  countyName?: string;
  lat: string | number;
  lng: string | number;
  population: string | number;
  activeWorkforce: string | number;
  primarySectorLabel: string;
  waterStatusLabel: string;
  humanComposite: number;
  aiComposite: number;
  aiSummary: string;
  rows: ComparisonRow[];
  authorName?: string;
}

export function buildVillageComparisonHtml(data: VillageComparisonDocPayload): string {
  const rowsHtml = data.rows
    .map((r) => {
      const diff = Number((r.human - r.ai).toFixed(1));
      const diffText = diff === 0 ? "۰ (هم‌راستا)" : diff > 0 ? `+${formatFaNumber(diff, 1)}` : formatFaNumber(diff, 1);
      return `
        <tr>
          <td style="padding:8px 10px;border:1px solid #cbd5e1;font-weight:bold;">${r.label}</td>
          <td style="padding:8px 10px;border:1px solid #cbd5e1;text-align:center;">${formatFaNumber(r.human, 1)}</td>
          <td style="padding:8px 10px;border:1px solid #cbd5e1;text-align:center;">${formatFaNumber(r.ai, 1)}</td>
          <td style="padding:8px 10px;border:1px solid #cbd5e1;text-align:center;">${diffText}</td>
        </tr>
      `;
    })
    .join("");

  return `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="utf-8" />
  <title>گزارش ارزیابی مقایسه‌ای روستای ${data.villageName}</title>
  <style>
    @page { size: A4; margin: 18mm; }
    body {
      font-family: "IRANSansFaNum", Tahoma, Arial, sans-serif;
      direction: rtl;
      text-align: right;
      color: #0f172a;
      line-height: 1.8;
      font-size: 12px;
      margin: 0;
      padding: 20px;
    }
    .header {
      border-bottom: 3px solid #059669;
      padding-bottom: 12px;
      margin-bottom: 16px;
    }
    .title { font-size: 18px; font-weight: bold; color: #065f46; margin: 0 0 4px 0; }
    .subtitle { font-size: 12px; color: #475569; margin: 0; }
    .grid { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
    .meta-table td { padding: 6px 10px; border: 1px solid #e2e8f0; background: #f8fafc; }
    .score-box {
      border: 1px solid #a7f3d0;
      background: #ecfdf5;
      padding: 12px;
      border-radius: 8px;
      margin-bottom: 16px;
    }
    .ai-box {
      border: 1px solid #c7d2fe;
      background: #eef2ff;
      padding: 12px;
      border-radius: 8px;
      margin-top: 16px;
    }
    table.cmp { width: 100%; border-collapse: collapse; margin-top: 10px; }
    table.cmp th {
      background: #065f46;
      color: #ffffff;
      padding: 8px 10px;
      border: 1px solid #065f46;
      text-align: right;
    }
  </style>
</head>
<body>
  <div class="header">
    <h1 class="title">شناسنامه ارزیابی مقایسه‌ای روستای ${data.villageName} (${data.code})</h1>
    <p class="subtitle">طرح جامع هزار روستا • گزارش تطبیقی امتیاز انسانی / کمربسته و تحلیل هوشمند AI</p>
  </div>

  <table class="grid meta-table">
    <tr>
      <td><strong>استان / شهرستان:</strong> ${data.provinceName} / ${data.countyName || "—"}</td>
      <td><strong>مختصات جغرافیایی:</strong> <span dir="ltr">${data.lat}, ${data.lng}</span></td>
    </tr>
    <tr>
      <td><strong>جمعیت / نیروی کار فعال:</strong> ${formatFaNumber(data.population)} / ${formatFaNumber(data.activeWorkforce)} نفر</td>
      <td><strong>بخش غالب / وضعیت آب:</strong> ${data.primarySectorLabel} • ${data.waterStatusLabel}</td>
    </tr>
  </table>

  <div class="score-box">
    <strong>امتیاز ترکیبی انسانی (کمربسته / کارشناس):</strong> ${formatFaNumber(data.humanComposite, 1)} از ۱۰۰
    &nbsp;&nbsp;|&nbsp;&nbsp;
    <strong>امتیاز ترکیبی پیشنهادی هوش مصنوعی:</strong> ${formatFaNumber(data.aiComposite, 1)} از ۱۰۰
  </div>

  <table class="cmp">
    <thead>
      <tr>
        <th>شاخص ارزیابی</th>
        <th style="text-align:center;">امتیاز انسانی</th>
        <th style="text-align:center;">امتیاز هوش مصنوعی</th>
        <th style="text-align:center;">تفاوت</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
  </table>

  <div class="ai-box">
    <strong>تحلیل و جمع‌بندی هوشمند:</strong>
    <p style="margin:6px 0 0 0;">${data.aiSummary}</p>
  </div>

  <p style="margin-top:20px;font-size:11px;color:#64748b;">
    تنظیم‌کننده: ${data.authorName || "راهبر سامانه"} • تولیدشده در سامانه جامع طرح هزار روستا
  </p>
</body>
</html>`;
}

export function downloadRtlWordDoc(filenameBase: string, htmlContent: string): void {
  const blob = new Blob(["\ufeff", htmlContent], { type: "application/msword;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${filenameBase}.doc`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function printRtlPdf(htmlContent: string): void {
  const win = window.open("", "_blank", "width=900,height=720");
  if (!win) return;
  win.document.open();
  win.document.write(htmlContent);
  win.document.close();
  win.focus();
  window.setTimeout(() => {
    win.print();
  }, 350);
}
