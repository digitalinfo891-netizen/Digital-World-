"use client";

import Image from "next/image";
import { useTheme } from "next-themes";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import {
  ArrowRight,
  Award,
  BookOpen,
  Compass,
  GraduationCap,
  Lightbulb,
  Rocket,
  Sparkles,
  Target,
} from "lucide-react";

export default function AboutPage() {
  const { resolvedTheme } = useTheme();
  const t = useTranslations("About");

  const values = [
    { icon: BookOpen, title: t("values.0.title"), description: t("values.0.description") },
    { icon: Target, title: t("values.1.title"), description: t("values.1.description") },
    { icon: Rocket, title: t("values.2.title"), description: t("values.2.description") },
  ];

  const highlights = [
    { icon: Compass, title: t("highlights.0.title"), detail: t("highlights.0.detail") },
    { icon: Lightbulb, title: t("highlights.1.title"), detail: t("highlights.1.detail") },
    { icon: Award, title: t("highlights.2.title"), detail: t("highlights.2.detail") },
  ];

  const tags = t.raw("tags") as string[];

  return (
    <main className="site-shell about-page min-h-screen overflow-hidden bg-transparent text-slate-900 transition-colors dark:bg-slate-950 dark:text-white">
      <section className="hero-section hero-image-section">
        <div className="container hero-image-container">
          <Image
            src={resolvedTheme === "dark" ? "/about-dark.png" : "/about-light.png"}
            alt={t("imageAlt")}
            width={2048}
            height={512}
            priority
            className="hero-single-image"
          />
        </div>
      </section>

      <section className="about-hero-section relative overflow-hidden bg-gradient-to-r from-orange-100 via-amber-100 to-yellow-100 px-5 py-20 dark:from-[#0b1730] dark:via-[#171b46] dark:to-[#351b68] sm:py-28">
        <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-orange-400/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -left-24 h-96 w-96 rounded-full bg-yellow-400/20 blur-3xl" />
        <div className="relative mx-auto grid max-w-[1160px] items-center gap-12 lg:grid-cols-[1.1fr_.9fr]">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-orange-200 bg-white/80 px-4 py-2 text-xs font-extrabold tracking-[0.18em] text-orange-700 dark:border-blue-300/20 dark:bg-white/5 dark:text-orange-100">
              <Sparkles size={14} /> {t("eyebrow")}
            </span>
            <h1 className="mt-6 max-w-2xl text-4xl font-black leading-[1.08] tracking-tight text-slate-950 dark:text-white sm:text-5xl lg:text-6xl">
              {t("title")}{" "}
              <span className="text-orange-700 dark:text-purple-300">
                {t("titleHighlight")}
              </span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-8 text-slate-600 dark:text-slate-300 sm:text-lg">
              {t("intro")}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/learn-skills"
                className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-6 py-4 text-sm font-extrabold text-white shadow-lg shadow-orange-500/20 transition hover:-translate-y-0.5 hover:bg-orange-700"
              >
                {t("exploreSkills")} <ArrowRight size={17} />
              </Link>
              <Link
                href="/courses"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white/70 px-6 py-4 text-sm font-bold text-slate-700 transition hover:border-orange-400 hover:text-orange-700 dark:border-slate-600 dark:bg-slate-900/50 dark:text-slate-200 dark:hover:text-blue-300"
              >
                {t("viewCourses")} <BookOpen size={17} />
              </Link>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-[490px]">
            <div className="absolute inset-5 rounded-[36px] bg-gradient-to-br from-orange-500/30 to-yellow-500/40 blur-2xl" />
            <div className="relative about-journey-card rounded-[32px] border border-white/70 bg-white/75 p-6 shadow-[0_30px_90px_rgba(40,55,120,0.16)] backdrop-blur-xl dark:border-white/10 dark:bg-slate-900/70 sm:p-8">
              <div className="flex items-center justify-between">
                <span className="about-journey-label rounded-full bg-orange-50 px-3 py-1.5 text-[11px] font-extrabold tracking-widest text-orange-700 dark:bg-blue-400/10 dark:text-orange-100">
                  {t("journeyLabel")}
                </span>
                <GraduationCap className="text-orange-700 dark:text-purple-300" size={27} />
              </div>
              <div className="mt-8 rounded-2xl bg-gradient-to-br from-orange-600 via-orange-500 to-amber-500 p-7 text-white">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-white/20 bg-white/15">
                  <GraduationCap size={34} />
                </div>
                <h2 className="mt-6 text-2xl font-black">{t("journeyTitle")}</h2>
                <p className="mt-3 text-sm leading-7 text-orange-50">
                  {t("journeyDescription")}
                </p>
                <div className="mt-7 flex flex-wrap gap-2">
                  {tags.map((label) => (
                    <span
                      key={label}
                      className="rounded-full border border-white/25 bg-white/10 px-3 py-2 text-xs font-semibold text-white"
                    >
                      {label}
                    </span>
                  ))}
                </div>
              </div>
              <div className="mt-5 grid grid-cols-3 gap-3">
                {highlights.map((item, index) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={index}
                      className="about-journey-highlight rounded-xl bg-slate-50 p-3 text-center dark:bg-slate-800"
                      title={item.detail}
                    >
                      <Icon
                        className="about-journey-icon mx-auto text-orange-700 dark:text-purple-300"
                        size={21}
                      />
                      <p className="about-journey-highlight-text mt-2 text-xs font-extrabold text-slate-800 dark:text-white">
                        {item.title}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="about-story-section bg-transparent px-5 py-20 dark:bg-slate-950 sm:py-24">
        <div className="mx-auto grid max-w-[1160px] gap-12 lg:grid-cols-[.8fr_1.2fr] lg:items-start">
          <div>
            <span className="text-xs font-extrabold tracking-[0.2em] text-orange-700 dark:text-purple-300">
              {t("whoWeAre")}
            </span>
            <h2 className="mt-4 text-3xl font-black tracking-tight text-slate-950 dark:text-white sm:text-4xl">
              {t("storyTitle")}
            </h2>
          </div>
          <div className="space-y-5 text-base leading-8 text-slate-600 dark:text-slate-300">
            <p>{t("storyParagraph1")}</p>
            <p>{t("storyParagraph2")}</p>
            <p className="font-semibold text-slate-800 dark:text-slate-100">
              {t("storyEmphasis")}
            </p>
          </div>
        </div>
      </section>

      <section className="about-values-section bg-transparent px-5 py-20 dark:bg-slate-900/60 sm:py-24">
        <div className="mx-auto max-w-[1160px]">
          <div className="mx-auto mb-12 max-w-2xl text-center">
            <span className="text-xs font-extrabold tracking-[0.2em] text-orange-700 dark:text-purple-300">
              {t("valuesEyebrow")}
            </span>
            <h2 className="mt-4 text-3xl font-black text-slate-950 dark:text-white sm:text-4xl">
              {t("valuesTitle")}
            </h2>
            <p className="mt-4 leading-7 text-slate-600 dark:text-slate-300">
              {t("valuesIntro")}
            </p>
          </div>
          <div className="grid gap-6 md:grid-cols-3">
            {values.map((value, index) => {
              const Icon = value.icon;
              return (
                <article
                  key={index}
                  className={`about-value-card rounded-2xl border p-7 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-lg ${
                    index === 0
                      ? "about-value-blue"
                      : index === 1
                        ? "about-value-purple"
                        : "about-value-green"
                  }`}
                >
                  <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-50 text-orange-700 dark:bg-blue-950 dark:text-blue-300">
                    <Icon size={27} />
                  </span>
                  <h3 className="mt-6 text-xl font-extrabold text-slate-900 dark:text-white">
                    {value.title}
                  </h3>
                  <p className="mt-3 text-sm leading-7 text-slate-600 dark:text-slate-400">
                    {value.description}
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section className="about-cta-section bg-gradient-to-r from-orange-600 to-amber-500 px-5 py-16 text-white sm:py-20">
        <div className="mx-auto flex max-w-[1160px] flex-col items-center justify-between gap-8 text-center md:flex-row md:text-left">
          <div>
            <span className="text-xs font-extrabold tracking-[0.2em] text-orange-100">
              {t("ctaEyebrow")}
            </span>
            <h2 className="mt-3 text-3xl font-black sm:text-4xl">
              {t("ctaTitle")}
            </h2>
            <p className="mt-4 max-w-xl leading-7 text-orange-50">
              {t("ctaDescription")}
            </p>
          </div>
          <Link
            href="/learn-skills"
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-white px-6 py-4 text-sm font-extrabold text-orange-700 transition hover:-translate-y-1"
          >
            {t("ctaButton")} <ArrowRight size={17} />
          </Link>
        </div>
      </section>

      <footer className="site-footer">
        <div className="container footer-main">
          <div className="footer-brand-column">
            <Link href="/" className="brand footer-brand">
              <span className="brand-mark">
                <GraduationCap size={24} />
              </span>
              <span className="brand-copy">
                <span className="brand-name">
                  Digital <span>World</span>
                </span>
                <span className="brand-caption">LEARN. SKILL. GROW. EARN.</span>
              </span>
            </Link>
            <p>{t("footerDescription")}</p>
          </div>
          <div className="footer-column">
            <h3>{t("footerExplore")}</h3>
            <Link href="/learn-skills">{t("footerLearnSkills")}</Link>
            <Link href="/courses">{t("footerCourses")}</Link>
            <Link href="/about">{t("footerAbout")}</Link>
          </div>
          <div className="footer-column">
            <h3>{t("footerDigitalWorld")}</h3>
            <Link href="/register">{t("footerCreateAccount")}</Link>
            <Link href="/login">{t("footerLogin")}</Link>
            <Link href="/account">{t("footerMyAccount")}</Link>
          </div>
          <div className="footer-column footer-help">
            <h3>{t("footerKeepGrowing")}</h3>
            <p>{t("footerNextStep")}</p>
            <Link href="/learn-skills" className="footer-cta">
              {t("footerExploreSkills")} <ArrowRight size={16} />
            </Link>
          </div>
        </div>
        <div className="container footer-bottom">
          <span>{t("copyright", { year: new Date().getFullYear() })}</span>
          <span>{t("footerTagline")}</span>
        </div>
      </footer>
    </main>
  );
}
