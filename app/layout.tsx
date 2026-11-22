import type { Metadata } from "next";
import { DM_Sans, JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { FeedbackWidget } from "../components/FeedbackWidget";
import { PWARegister } from "../components/PWARegister";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

const dmSans = DM_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "FlowBoard | Backlog Proyek & Sinkronisasi CLI",
  description: "Kelola backlog proyek Kanban bersama tim dan sinkronkan snapshot ke folder kode lokal lewat CLI FlowBoard.",
  openGraph: {
    title: "FlowBoard | Backlog Proyek & Sinkronisasi CLI",
    description: "Kelola backlog proyek Kanban bersama tim dan sinkronkan snapshot ke folder kode lokal lewat CLI FlowBoard.",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="id"
      suppressHydrationWarning
      className={`${plusJakarta.variable} ${dmSans.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <head>
        <script id="flowboard-theme-init">{`(function(){try{var t=localStorage.getItem('flowboard.theme');if(t==='dark'||(!t&&window.matchMedia('(prefers-color-scheme: dark)').matches)){document.documentElement.classList.add('dark');}else{document.documentElement.classList.remove('dark');}}catch(e){}})();`}</script>
      </head>
      <body className="min-h-full flex flex-col font-sans bg-[#F8FAFC] text-slate-900 dark:bg-[#0B0F19] dark:text-slate-100 transition-colors"><PWARegister />{children}<FeedbackWidget /></body>
    </html>
  );
}
