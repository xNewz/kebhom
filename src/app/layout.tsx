import type { Metadata, Viewport } from "next";
import { Inter, Outfit, Prompt } from "next/font/google";
import "@/index.css";
import { ThemeProvider } from "@/components/ThemeProvider";
import { AuthProvider } from "@/contexts/AuthContext";
import { PrivacyProvider } from "@/contexts/PrivacyContext";
import { FinanceDataProvider } from "@/contexts/FinanceDataContext";
import { AppShell } from "@/components/AppShell";
import { Toaster } from "@/components/ui/sonner";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

const outfit = Outfit({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-outfit",
});

const prompt = Prompt({ 
  weight: ['300', '400', '500', '600', '700'],
  subsets: ["latin", "thai"],
  display: 'swap',
  variable: '--font-sans',
});

export const viewport: Viewport = {
  themeColor: "#71e1ac",
  colorScheme: "light dark",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export const metadata: Metadata = {
  title: "Kebhom - ผู้ช่วยจัดการเงินของคุณ",
  description: "แอปพลิเคชันบันทึกรายรับรายจ่ายและจัดการเงินส่วนบุคคล",
  manifest: "/manifest.json",
  icons: {
    icon: '/icon.svg',
    apple: '/icon.svg',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Kebhom",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="th" suppressHydrationWarning>
      <body className={`${inter.variable} ${outfit.variable} ${prompt.variable} font-sans`}>
        <ThemeProvider defaultTheme="system" storageKey="money-saving-theme">
          <AuthProvider>
            <PrivacyProvider>
              <FinanceDataProvider>
                <AppShell>{children}</AppShell>
                <Toaster />
              </FinanceDataProvider>
            </PrivacyProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
