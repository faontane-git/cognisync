import { TriangleAlert } from "lucide-react";

export interface FormError {
  title: string;
  message: string;
  canRetry?: boolean;
}

function focusOnMount(node: HTMLElement | null) {
  node?.focus();
}

export function AuthFormError({ error, formId }: { error: FormError; formId: string }) {
  return (
    <div
      ref={focusOnMount}
      role="alert"
      tabIndex={-1}
      className="mt-6 flex gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
    >
      <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
      <div>
        <p className="font-semibold">{error.title}</p>
        <p className="mt-0.5">{error.message}</p>
        {error.canRetry && (
          <button
            type="submit"
            form={formId}
            className="mt-2 min-h-11 rounded-lg border border-rose-300 bg-white px-4 py-2 font-semibold hover:bg-rose-100"
          >
            Reintentar
          </button>
        )}
      </div>
    </div>
  );
}
