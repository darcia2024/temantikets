import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { Field, Input } from "@/components/ui";
import { checkOwnerPassword, createSession, isOwner } from "@/lib/auth";
import { SubmitButton } from "@/components/submit-button";

export const metadata = { title: "Masuk" };

async function login(formData: FormData) {
  "use server";
  const password = String(formData.get("password") ?? "");
  const next = String(formData.get("next") ?? "/admin");
  if (!checkOwnerPassword(password))
    redirect(`/login?error=1&next=${encodeURIComponent(next)}`);
  await createSession();
  redirect(next.startsWith("/admin") ? next : "/admin");
}

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  if (await isOwner()) redirect("/admin");
  const next = typeof sp.next === "string" ? sp.next : "/admin";
  return (
    <main className="public-app min-h-dvh bg-white text-ink">
      <header className="header-arc bg-ocean px-4 pb-10 pt-5 text-white sm:pb-16">
        <div className="mx-auto max-w-sm">
          <Logo tone="white" size={28} />
          <h1 className="mt-8 text-2xl font-bold tracking-[-0.022em] sm:text-4xl">
            Masuk owner
          </h1>
        </div>
      </header>
      <div className="mx-auto max-w-sm px-4 py-8 sm:px-0">
        <form action={login} className="space-y-4">
          <input type="hidden" name="next" value={next} />
          <Field label="Password">
            <Input
              type="password"
              name="password"
              required
              autoFocus
              autoComplete="current-password"
            />
          </Field>
          {sp.error && <p className="text-sm text-red-600">Password salah.</p>}
          <SubmitButton className="w-full">Masuk</SubmitButton>
        </form>
      </div>
    </main>
  );
}
