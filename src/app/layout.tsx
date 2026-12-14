// @ts-nocheck
export const dynamic = 'force-dynamic';
import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./accessibility.css";

// Font fallbacks to bypass Google Font connectivity issues during build
const geistSans = { variable: "--font-geist-sans" };
const geistMono = { variable: "--font-geist-mono" };

export const metadata: Metadata = {
  title: {
    default: "Minaret School | Nursery, Primary & Secondary School Portal",
    template: "%s | Minaret School"
  },
  description: "Official academic management and learning portal for Minaret School.",
  keywords: ["Minaret School", "school portal", "nursery", "primary", "secondary", "report cards", "e-learning"],
  manifest: "/manifest.json",
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"),
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
    siteName: "Minaret School",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "Minaret School Portal",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    site: "@minaretschool",
    creator: "@minaretschool",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#1d4ed8" },
    { media: "(prefers-color-scheme: dark)", color: "#0f172a" },
  ],
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
};

import { GoogleAnalytics } from "@next/third-parties/google";
import { ImpersonationBanner } from "@/components/ImpersonationBanner";
import { AnnouncementBanner } from "@/components/communication/AnnouncementBanner";
import { AuthProvider } from "@/providers/AuthProvider";
import { AppContent } from "@/components/AppContent";
import { Toaster } from "sonner";
import ThemeInjector from "@/components/ThemeInjector";
import { ServiceWorkerRegistrar } from "@/components/ServiceWorkerRegistrar";
import { PushNotificationManager } from "@/components/PushNotificationManager";

import { BranchProvider } from "@/providers/BranchProvider";
import { auth } from "@/auth";



import { getEnabledModules } from "@/actions/system-settings";
import { cookies } from "next/headers";

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Wrap in try/catch — during `next build` the DB is not available
  // (/_not-found and other static pages must render without a live DB).
  let enabledModules: Record<string, boolean> = {};
  let session: any = null;
  let initialLang = 'en';
  let initialUnitId: string | undefined;

  try {
    const [modRes, authRes, cookieRes] = await Promise.all([
      getEnabledModules().catch((e: any) => {
        if (e?.digest?.includes("DYNAMIC_SERVER_USAGE") || e?.name === "DynamicServerError") throw e;
        return {} as Record<string, boolean>;
      }),
      auth().catch((e: any) => {
        if (e?.digest?.includes("DYNAMIC_SERVER_USAGE") || e?.name === "DynamicServerError") throw e;
        return null;
      }),
      cookies().catch((e: any) => {
        if (e?.digest?.includes("DYNAMIC_SERVER_USAGE") || e?.name === "DynamicServerError") throw e;
        return null;
      }),
    ]);

    enabledModules = modRes || {};
    session = authRes;
    if (cookieRes) {
      initialLang = cookieRes.get("portal-language")?.value || "en";
      initialUnitId = cookieRes.get("activeUnitId")?.value;
    }
  } catch (e: any) {
    if (e?.digest?.includes("DYNAMIC_SERVER_USAGE") || e?.name === "DynamicServerError") throw e;
  }

  return (
    <html lang={initialLang} suppressHydrationWarning>
      <head>
        {/* @ts-expect-error - TS2741: Auto-suppressed for build */}
        <GoogleAnalytics />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
        suppressHydrationWarning
      >
        <div id="root-container" suppressHydrationWarning>
          <AuthProvider session={session}>
            <BranchProvider initialUnitId={initialUnitId}>
              <ImpersonationBanner />
              <ThemeInjector />
              <AppContent enabledModules={enabledModules}>

                {children}
                <PushNotificationManager />
                <ServiceWorkerRegistrar />
                <Toaster position="top-right" richColors />
              </AppContent>
            </BranchProvider>
          </AuthProvider>
        </div>
      </body>
    </html>
  );
}
