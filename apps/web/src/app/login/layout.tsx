import { Bricolage_Grotesque, Plus_Jakarta_Sans } from "next/font/google";

const fontBody = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-body", display: "swap" });
const fontDisplay = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});

export default function LoginLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <div className={`${fontBody.variable} ${fontDisplay.variable}`}>{children}</div>;
}
