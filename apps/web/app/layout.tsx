import "@fontsource-variable/geist";
import "@fontsource/hind-siliguri/bengali-400.css";
import "@fontsource/hind-siliguri/bengali-600.css";
import "@fontsource/hind-siliguri/bengali-700.css";
import "./globals.css";
import "./memory.css";
import "./landing.css";
import { brand } from "../lib/copy";
import { Shell } from "../components/shell";
const host =
  process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
export const metadata = {
  metadataBase: new URL(
    host
      ? "https://" + host
      : process.env.CLIENT_URL || "http://localhost:3000",
  ),
  title: brand.name,
  description: brand.subtitle[1],
  applicationName: brand.name,
  twitter: {
    card: "summary_large_image",
    title: brand.name,
    description: brand.subtitle[1],
  },
  openGraph: {
    siteName: brand.name,
    title: brand.name,
    description: brand.subtitle[1],
    type: "website",
  },
};
export const viewport = {
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
