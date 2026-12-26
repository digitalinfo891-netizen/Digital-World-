
import { Link } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import AuthForm from "@/components/auth/AuthForm";

export const instant = false;

export default function LoginPage() {
  const t = useTranslations("LoginPage");

  return (
    <main className="flex min-h-screen items-center justify-center dw-auth-page px-4 py-12">
      <section className="w-full max-w-md rounded-3xl dw-auth-card border p-8 shadow-sm sm:p-10">
        <Link href="/" className="font-semibold text-emerald-700">
          {t("backToHome")}
        </Link>

        <h1 className="mt-7 text-3xl font-bold text-slate-900">
          {t("title")}
        </h1>

        <p className="mb-8 mt-2 text-slate-600">
          {t("description")}
        </p>

        <AuthForm mode="login" />

        <p className="mt-5 text-center text-sm text-slate-600">
          <Link
            href="/setup-username"
            className="font-semibold text-emerald-700 hover:underline"
          >
            {t("setupExisting")}
          </Link>
        </p>
      </section>
    </main>
  );
}
