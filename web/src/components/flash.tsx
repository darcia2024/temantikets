/** Shows ?error= and ?ok= messages set by guard(). */
export function Flash({
  sp,
  legacy = {},
}: {
  sp: Record<string, string | string[] | undefined>;
  legacy?: Record<string, string>;
}) {
  const error =
    typeof sp.error === "string" ? (legacy[sp.error] ?? sp.error) : null;
  const ok =
    typeof sp.ok === "string" ? sp.ok : sp.paid ? "Pembayaran tercatat." : null;
  return (
    <>
      {error && (
        <p
          role="alert"
          className="mb-5 rounded-xl bg-ink px-4 py-3 text-sm font-semibold text-white"
        >
          {error}
        </p>
      )}
      {ok && (
        <p className="mb-5 rounded-xl bg-brand-200 px-4 py-3 text-sm font-semibold text-navy">
          {ok}
        </p>
      )}
    </>
  );
}
