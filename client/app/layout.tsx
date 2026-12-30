import type { Metadata, Viewport } from "next";
import { Instrument_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const instrumentSans = Instrument_Sans({
  subsets: ["latin"],
  variable: "--font-instrument-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

const themeScript = `(function(){try{var legacy=["ergon-mock-v1","ergon-mock-v2","ergon-mock-v3","ergon-mock-v4","ergon-mock-v5","ergon-mock-v6","ergon-theme"];for(var i=0;i<legacy.length;i++){window.localStorage.removeItem(legacy[i]);}var stored=window.localStorage.getItem("ergon-theme-v2");var theme=stored==="light"?"light":"dark";document.documentElement.dataset.theme=theme;document.documentElement.style.colorScheme=theme;}catch(e){document.documentElement.dataset.theme="dark";document.documentElement.style.colorScheme="dark";}})();`;

export const metadata: Metadata = {
  title: "ERGON — Own the journey. Deliver together.",
  description:
    "ERGON is a developer autonomy and execution platform: define the destination, own the journey, deliver together.",
  applicationName: "ERGON",
  appleWebApp: {
    capable: true,
    title: "ERGON",
    statusBarStyle: "black-translucent",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#090d0c" },
    { media: "(prefers-color-scheme: light)", color: "#f5f4ef" },
  ],
  colorScheme: "dark light",
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body
        className={`${instrumentSans.variable} ${jetbrainsMono.variable} min-h-screen bg-canvas font-sans text-ink antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
