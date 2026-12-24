
import Link from "next/link";
import { ArrowLeft, Headset, ShieldCheck } from "lucide-react";
import SupportRequestForm from "@/components/support/SupportRequestForm";

export const metadata = {
  title: "Request Support | DIGITAL WORD",
  description:
    "Submit your support request to the DIGITAL WORD team for account, payment, wallet, course and school assistance.",
};

export default function RequestSupportPage() {
  return (
    <>
    <main className="dw-auth-page min-h-screen px-4 py-10 sm:py-14">
      <div className="mx-auto w-full max-w-2xl">
        <Link
          href="/"
          className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-slate-700 transition hover:text-orange-700 dark:text-slate-200 dark:hover:text-purple-300"
        >
          <ArrowLeft size={17} />
          Back to Home
        </Link>

        <section className="dw-auth-card rounded-3xl border p-6 shadow-sm sm:p-10">
          <Link href="/" className="font-bold tracking-wide text-orange-700 dark:text-purple-300">
            DIGITAL WORD
          </Link>

          <div className="mt-7 flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-orange-100 text-orange-700 dark:bg-purple-950 dark:text-purple-300">
              <Headset size={25} />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">
                Request Admin Support
              </h1>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                We are here to help you.
              </p>
            </div>
          </div>

          <div className="my-7 rounded-2xl border border-orange-200 bg-orange-50 p-4 dark:border-purple-900 dark:bg-purple-950/40">
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 shrink-0 text-orange-700 dark:text-purple-300" size={21} />
              <div>
                <p className="font-semibold text-slate-900 dark:text-white">
                  How can we assist you?
                </p>
                <p className="mt-1 text-sm leading-6 text-slate-700 dark:text-slate-300">
                  Select the topic related to your issue, provide your contact
                  details and explain your concern. Our admin team can review
                  your request and respond through your provided contact details.
                </p>
              </div>
            </div>
          </div>

          <SupportRequestForm />

          <p className="mt-6 text-center text-xs leading-5 text-slate-500 dark:text-slate-400">
            Please provide accurate contact information. Do not include your
            password, OTP, bank PIN or other confidential security details.
          </p>
        </section>
      </div>
    </main>
    </>
  );
}
