import { ArrowRight } from "lucide-react";
import Link from "next/link";

export function AuthSubmitButton({ children }: { children: React.ReactNode }) {
  return (
    <button
      type="submit"
      className="group flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl bg-[#123b32] px-4 py-3 text-base font-semibold text-white shadow-[0_8px_20px_-8px_rgba(18,59,50,0.6)] transition hover:bg-[#174b3f]"
    >
      {children}
      <ArrowRight
        className="h-5 w-5 transition-transform group-hover:translate-x-0.5"
        aria-hidden="true"
      />
    </button>
  );
}

interface AuthSwitchLinkProps {
  question: string;
  href: string;
  label: string;
}

export function AuthSwitchLink({ question, href, label }: AuthSwitchLinkProps) {
  return (
    <p className="mt-8 text-center text-sm text-slate-600">
      {question}{" "}
      <Link
        href={href}
        className="inline-flex min-h-11 items-center rounded-full px-2 font-semibold text-[#123b32] underline decoration-[#688f81] underline-offset-4 transition hover:bg-[#123b32]/5"
      >
        {label}
      </Link>
    </p>
  );
}
