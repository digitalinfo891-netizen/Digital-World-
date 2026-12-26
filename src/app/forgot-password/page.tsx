
import { Link } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import RecoveryForm from "@/components/auth/recovery/RecoveryForm";

export const instant = false;
export default function ForgotPasswordPage() {
  const t = useTranslations("ForgotPasswordPage");

  return (
    <main className="flex min-h-screen items-center justify-center dw-auth-page px-4 py-12">
      <section className="w-full max-w-md rounded-3xl dw-auth-card border p-8 shadow-sm sm:p-10">
        <Link href="/" className="font-semibold text-emerald-700">
          {t("backToHome")}
        </Link>

        <h1 className="mt-7 text-3xl font-bold text-slate-900 dark:text-white">
          {t("title")}
        </h1>

        <p className="mb-8 mt-2 text-slate-600 dark:text-slate-300">
          {t("description")}
        </p>

        <RecoveryForm />
      </section>
    </main>
  );
}
