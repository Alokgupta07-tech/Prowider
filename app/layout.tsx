import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "./globals.css";
export const metadata = {
  title: "Prowider · Service enquiries",
  description: "Request a service and connect with three providers.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={GeistSans.variable + " " + GeistMono.variable}>
      <body>{children}</body>
    </html>
  );
}
