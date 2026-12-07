import type { Metadata } from "next";
import { Vazirmatn } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/lib/auth-context";

const vazirmatn = Vazirmatn({
  subsets: ["arabic", "latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
  variable: "--font-vazirmatn",
  display: "swap",
  fallback: ["Tahoma", "Segoe UI", "system-ui", "sans-serif"],
});

export const metadata: Metadata = {
  title: "سامانه جامع طرح هزار روستا | هلدینگ اقتصاد مردمی",
  description:
    "پلتفرم یکپارچه مدیریت چرخه عمر پروژه‌های روستایی، ارزیابی اثربخشی، نقشه GIS ایران، همگام‌سازی آفلاین و درگاه شفافیت عمومی مردم",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fa" dir="rtl" className={vazirmatn.variable} suppressHydrationWarning>
      <body className="min-h-screen antialiased selection:bg-emerald-500/20 selection:text-emerald-900 dark:selection:text-emerald-200">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
