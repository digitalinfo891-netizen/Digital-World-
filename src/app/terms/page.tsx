
import Link from "next/link";

const sections = [
  {
    title: "1. Acceptance of Terms",
    paragraphs: [
      "By registering for or accessing DIGITAL WORLD, you acknowledge that you have read and understood these Terms & Conditions and agree to follow them.",
      "If you do not agree with these terms, you should not register or use the platform."
    ]
  },
  {
    title: "2. Registration and Eligibility",
    paragraphs: [
      "You must provide accurate, complete and current information during registration.",
      "You are responsible for maintaining the confidentiality of your login credentials and for activities performed through your account.",
      "You must not create duplicate, misleading, fraudulent or unauthorized accounts."
    ]
  },
  {
    title: "3. Platform Services and Membership",
    paragraphs: [
      "DIGITAL WORLD provides digital learning, membership and related online services.",
      "Features and access may depend on your membership category, account status and applicable platform rules.",
      "You agree to use the platform lawfully and must not misuse its features or interfere with its operation."
    ]
  },
  {
    title: "4. Payments and Transactions",
    paragraphs: [
      "Where paid services or memberships are offered, the applicable price and payment instructions will be displayed before payment.",
      "Submitting a payment claim or receipt does not automatically confirm a transaction. Payments are subject to verification.",
      "You must not submit false receipts, duplicate claims or unauthorized payment information.",
      "Refunds and cancellations are subject to the applicable published policy and Indian law."
    ]
  },
  {
    title: "5. Referral Programme and Rewards",
    paragraphs: [
      "Referral programmes and rewards, where available, are governed by the specific programme rules published by DIGITAL WORLD.",
      "Rewards may depend on eligibility, successful verification and other programme conditions.",
      "Fraudulent, invalid, manipulated or unauthorized referrals may be rejected.",
      "Rewards are not guaranteed income, fixed returns or a promise of financial benefit. The platform may investigate and correct erroneous reward entries."
    ]
  },
  {
    title: "6. Wallets and Withdrawals",
    paragraphs: [
      "Wallet balances and reward records are subject to verification and reconciliation.",
      "A displayed wallet balance does not necessarily mean that the amount is immediately eligible for withdrawal.",
      "Withdrawal requests, where supported, are subject to eligibility checks and administrative review.",
      "Only authorized platform administrators may review, approve or process withdrawals.",
      "Processing may be delayed or declined where verification, compliance checks or applicable platform rules require it.",
      "Users are responsible for providing accurate payout details."
    ]
  },
  {
    title: "7. Demo and Test Accounts",
    paragraphs: [
      "Demo, sample and test accounts are provided only for demonstration, testing or training purposes.",
      "Demo balances, transactions and rewards do not represent real funds or an entitlement to payment or withdrawal.",
      "Demo accounts are not eligible for real financial benefits or withdrawal processing."
    ]
  },
  {
    title: "8. User Responsibilities and Prohibited Activities",
    paragraphs: [
      "You must not engage in fraud, identity misuse, payment manipulation, unauthorized account access or other unlawful activities.",
      "You must not attempt to disrupt platform operations, access restricted information or manipulate platform records.",
      "You must not distribute malicious software or content that violates another person's rights or applicable law."
    ]
  },
  {
    title: "9. Account Suspension and Termination",
    paragraphs: [
      "DIGITAL WORLD may restrict, suspend or terminate an account where there is a reasonable basis to suspect fraud, security abuse, violation of these terms or serious misuse.",
      "Where appropriate and legally permitted, the platform may request additional information or provide an opportunity to respond.",
      "Suspension or termination does not remove obligations or liabilities that arose before account closure."
    ]
  },
  {
    title: "10. Platform Availability and Changes",
    paragraphs: [
      "The platform may be updated, maintained or modified from time to time.",
      "Features may change, become temporarily unavailable or be discontinued.",
      "DIGITAL WORLD will make reasonable efforts to maintain availability but does not guarantee uninterrupted or error-free service."
    ]
  },
  {
    title: "11. Privacy and Data Protection",
    paragraphs: [
      "Personal information is handled according to the applicable DIGITAL WORLD Privacy Policy and relevant Indian data protection and information technology laws.",
      "You should provide accurate information necessary for registration and platform use.",
      "You must not share another person's personal information without proper authority."
    ]
  },
  {
    title: "12. Intellectual Property",
    paragraphs: [
      "Platform content, branding, software, design and materials may be protected by intellectual property laws.",
      "You must not copy, reproduce, distribute or commercially exploit platform materials without appropriate authorization, except where permitted by law."
    ]
  },
  {
    title: "13. Limitation of Liability",
    paragraphs: [
      "To the extent permitted by applicable law, DIGITAL WORLD will not be responsible for indirect or consequential losses arising from ordinary platform interruptions, user errors or misuse.",
      "Nothing in these terms excludes liability that cannot legally be excluded or limits rights available to users under applicable law."
    ]
  },
  {
    title: "14. Changes to These Terms",
    paragraphs: [
      "These Terms & Conditions may be revised when platform features, business requirements or applicable laws change.",
      "The latest version will be published on this page with its effective date.",
      "Where required by law, users will be informed of material changes and asked to provide renewed acceptance."
    ]
  },
  {
    title: "15. Governing Law and Contact",
    paragraphs: [
      "These terms are intended to be governed by the laws of India, subject to applicable mandatory legal rights.",
      "For questions or complaints, please use the official contact channels published on the DIGITAL WORLD platform."
    ]
  }
];

export default function TermsPage() {
  return (
    <main className="dw-terms-page min-h-screen bg-slate-50 px-4 py-10 text-slate-800 dark:bg-slate-950 dark:text-slate-100 sm:px-6">
      <article className="mx-auto max-w-4xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-10">
        <Link
          href="/register"
          className="text-sm font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
        >
          ? Back to Registration
        </Link>

        <header className="mt-8 border-b border-slate-200 pb-6 dark:border-slate-700">
          <p className="text-sm font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
            DIGITAL WORLD
          </p>
          <h1 className="mt-2 text-3xl font-bold sm:text-4xl">
            Terms & Conditions
          </h1>
          <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
            Effective date: 4 December 2026
          </p>
          <p className="mt-4 leading-7 text-slate-600 dark:text-slate-300">
            Please read these Terms & Conditions carefully before creating
            your account or using DIGITAL WORLD.
          </p>
        </header>

        <div className="mt-8 space-y-8">
          {sections.map((section) => (
            <section key={section.title}>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {section.title}
              </h2>
              <div className="mt-3 space-y-3">
                {section.paragraphs.map((paragraph, index) => (
                  <p
                    key={index}
                    className="text-sm leading-7 text-slate-600 dark:text-slate-300"
                  >
                    {paragraph}
                  </p>
                ))}
              </div>
            </section>
          ))}
        </div>

        <footer className="mt-10 border-t border-slate-200 pt-6 dark:border-slate-700">
          <Link
            href="/register"
            className="inline-flex rounded-xl bg-emerald-700 px-6 py-3 font-semibold text-white hover:bg-emerald-800"
          >
            Return to Registration
          </Link>
        </footer>
      </article>
    </main>
  );
}

