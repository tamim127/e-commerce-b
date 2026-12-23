/** Form-level error (e.g. the backend is unavailable). Announced to assistive technology. */
export function FormError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 px-3 py-2 text-sm font-medium text-danger">
      {message}
    </p>
  );
}
