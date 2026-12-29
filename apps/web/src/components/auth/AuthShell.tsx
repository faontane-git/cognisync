import { Brain, LoaderCircle } from "lucide-react";
import { Bricolage_Grotesque, Plus_Jakarta_Sans } from "next/font/google";

const fontBody = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-body", display: "swap" });
const fontDisplay = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});

const FONT_CLASSES = `${fontBody.variable} ${fontDisplay.variable} font-[family-name:var(--font-body)]`;

export const DISPLAY_FONT_CLASS = "font-[family-name:var(--font-display)]";

const GRID_STYLE = {
  backgroundImage:
    "linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)",
  backgroundSize: "44px 44px",
};

function Tagline({ className }: { className: string }) {
  return (
    <p className={`${DISPLAY_FONT_CLASS} font-semibold text-balance ${className}`}>
      Más tiempo para <span className="text-[#d8f06a]">escuchar.</span> Menos para documentar.
    </p>
  );
}

function BrandMark({ size }: { size: "sm" | "lg" }) {
  const box = size === "lg" ? "h-11 w-11 rounded-xl" : "h-9 w-9 rounded-lg";
  const icon = size === "lg" ? "h-6 w-6" : "h-5 w-5";
  const text = size === "lg" ? "text-xl" : "text-lg";
  return (
    <div className="flex items-center gap-3">
      <span className={`flex ${box} items-center justify-center bg-[#d8f06a] text-[#123b32]`}>
        <Brain className={icon} aria-hidden="true" />
      </span>
      <span className={`${DISPLAY_FONT_CLASS} ${text} font-semibold tracking-tight`}>CogniSync</span>
    </div>
  );
}

export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div
      className={`${FONT_CLASSES} grid min-h-screen bg-[#f5f7f3] lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]`}
    >
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#123b32] p-12 text-white lg:flex">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={GRID_STYLE}
        />
        <div className="relative">
          <BrandMark size="lg" />
        </div>
        <div className="relative max-w-md">
          <Tagline className="text-5xl leading-[1.05] tracking-tight" />
        </div>
        <div className="relative space-y-1 border-t border-white/15 pt-6 text-sm text-white/75">
          <p>Privacidad por diseño</p>
          <p>Datos cifrados</p>
          <p>Consentimiento informado</p>
        </div>
      </aside>

      <div className="flex min-h-dvh flex-col lg:min-h-screen">
        <header className="relative overflow-hidden bg-[#123b32] px-6 pt-8 pb-14 text-white lg:hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-[0.07]"
            style={GRID_STYLE}
          />
          <div className="relative mx-auto flex max-w-[450px] flex-col gap-5">
            <BrandMark size="sm" />
            <Tagline className="text-2xl leading-tight" />
          </div>
        </header>

        <main
          id="main-content"
          className="relative -mt-6 flex flex-1 flex-col rounded-t-3xl bg-[#f5f7f3] px-6 pt-8 pb-10 sm:px-10 lg:mt-0 lg:rounded-none lg:px-10 lg:pt-6"
        >
          <div className="mx-auto flex w-full max-w-[450px] flex-1 flex-col lg:justify-center lg:py-8">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}

export function AuthLoadingScreen() {
  return (
    <main
      id="main-content"
      className={`${FONT_CLASSES} relative flex min-h-dvh flex-col items-center justify-center gap-10 overflow-hidden bg-[#123b32] px-6 py-10 text-center text-white`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={GRID_STYLE}
      />
      <div className="relative">
        <BrandMark size="lg" />
      </div>
      <div role="status" className="relative flex flex-col items-center gap-4">
        <LoaderCircle
          className="h-10 w-10 animate-spin text-[#d8f06a] motion-reduce:animate-none"
          aria-hidden="true"
        />
        <p className={`${DISPLAY_FONT_CLASS} text-2xl font-semibold text-balance sm:text-3xl`}>
          Validando tu acceso
        </p>
        <p className="text-sm text-white/75 sm:text-base">
          Estamos preparando tu espacio clínico.
        </p>
      </div>
    </main>
  );
}
