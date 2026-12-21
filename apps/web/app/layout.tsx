import "@fontsource-variable/geist";
import "@fontsource/hind-siliguri/bengali-400.css";
import "@fontsource/hind-siliguri/bengali-600.css";
import "@fontsource/hind-siliguri/bengali-700.css";
import "./globals.css";
import "./memory.css";
import "./landing.css";
import { brand } from "../lib/copy";
import { Shell } from "../components/shell";
export const metadata = {
  title: brand.name,
  description: brand.tagline[1],
  openGraph: {
    title: brand.name,
    description: brand.tagline[1],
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
