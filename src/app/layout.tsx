import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { AppMotionProvider } from "@/components/MotionPrimitives";
import { BookingProvider } from "@/context/BookingContext";
import { FloatingDock } from "@/components/FloatingDock";
import { RouteTransitionBar } from "@/components/RouteTransitionBar";
import { GuestAuthModal } from "@/components/GuestAuthModal";

const obliskFont = localFont({
  src: "./fonts/OBLISK.otf",
  variable: "--font-oblisk",
  display: "swap",
});

const theblockFont = localFont({
  src: "./fonts/Theblock-Regular.ttf",
  variable: "--font-theblock",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Avelo Stays — Private Sanctuary & Luxury Hotel Reservations",
  description:
    "Curated architectural sanctuaries, real-time suite availability, instant checkout holds, PDF tax receipts, and live PMS synchronization.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F4EFE2" },
    { media: "(prefers-color-scheme: dark)", color: "#12231B" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${obliskFont.variable} ${theblockFont.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen overflow-x-clip antialiased selection:bg-[var(--accent)] selection:text-white">
        <AppMotionProvider>
          <BookingProvider>
            <RouteTransitionBar />
            <div className="relative mx-auto min-h-screen w-full max-w-7xl overflow-x-clip pb-32 sm:pb-36">
              {children}
            </div>
            <FloatingDock />
            <GuestAuthModal />
          </BookingProvider>
        </AppMotionProvider>
      </body>
    </html>
  );
}
