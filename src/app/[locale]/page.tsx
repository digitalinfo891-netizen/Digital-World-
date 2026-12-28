import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import {
  ArrowRight, BookOpen, BrainCircuit, ChevronRight, Code2, GraduationCap,
  Lightbulb, MonitorPlay, Palette, ShieldCheck, Sparkles, TrendingUp, Users, Wallet,
} from "lucide-react";

type CategoryTranslation = { name: string; description: string };
type LearningPathTranslation = { title: string; category: string; level: string; description: string };
type BenefitTranslation = { title: string; description: string };

const categoryStyles = [
  { icon: BrainCircuit, color: "blue" },
  { icon: Code2, color: "purple" },
  { icon: TrendingUp, color: "green" },
  { icon: Lightbulb, color: "orange" },
  { icon: Palette, color: "pink" },
  { icon: Wallet, color: "cyan" },
];
const learningPathStyles = [
  { initials: "WD", color: "blue" },
  { initials: "DM", color: "green" },
  { initials: "AI", color: "purple" },
];
const benefitIcons = [BookOpen, ShieldCheck, TrendingUp];

export default async function HomePage() {
  const t = await getTranslations("Home");
  const categories = t.raw("categories.items") as CategoryTranslation[];
  const learningPaths = t.raw("learningPaths.items") as LearningPathTranslation[];
  const benefits = t.raw("benefits.items") as BenefitTranslation[];

  return (
    <main className="site-shell dw-home-page">
      <section className="dw-announcement" aria-label={t("announcementLabel")}>
        <div className="dw-marquee">
          <span>{t("announcement")}</span>
          <span aria-hidden="true">{t("announcement")}</span>
        </div>
      </section>
      <section className="hero-section hero-image-section">
        <div className="container hero-image-container">
          <Image src="/digital-world-hero-dark.webp" alt={t("heroDarkAlt")} width={2048} height={512} priority className="hero-single-image hero-image-dark" />
          <Image src="/digital-world-hero-light.webp" alt={t("heroLightAlt")} width={2048} height={512} priority className="hero-single-image hero-image-light" />
        </div>
      </section>
      <section className="trust-section">
        <div className="container trust-inner">
          <div className="trust-copy">
            <strong>{t("trust.headline")}</strong>
            <span>{t("trust.subtitle")}</span>
          </div>
          <div className="trust-item">
            <span className="trust-icon trust-icon-blue"><BookOpen size={21} /></span>
            <span><strong>{t("trust.learn")}</strong><small>{t("trust.learnDescription")}</small></span>
          </div>
          <div className="trust-item">
            <span className="trust-icon trust-icon-green"><MonitorPlay size={21} /></span>
            <span><strong>{t("trust.practise")}</strong><small>{t("trust.practiseDescription")}</small></span>
          </div>
          <div className="trust-item">
            <span className="trust-icon trust-icon-purple"><TrendingUp size={21} /></span>
            <span><strong>{t("trust.grow")}</strong><small>{t("trust.growDescription")}</small></span>
          </div>
        </div>
      </section>
      <section className="section category-section" id="categories">
        <div className="container">
          <div className="section-heading">
            <div>
              <span className="section-kicker">{t("categories.kicker")}</span>
              <h2>{t("categories.title")} <span>{t("categories.titleHighlight")}</span></h2>
              <p>{t("categories.description")}</p>
            </div>
            <Link href="/categories" className="text-link">{t("categories.allCategories")} <ArrowRight size={17} /></Link>
          </div>
          <div className="category-grid">
            {categories.map((category, index) => {
              const style = categoryStyles[index];
              if (!style) return null;
              const Icon = style.icon;
              return (
                <Link href="/categories" className="category-card" key={category.name}>
                  <span className={`category-icon category-${style.color}`}><Icon size={25} strokeWidth={1.8} /></span>
                  <span className="category-title">{category.name}</span>
                  <span className="category-description">{category.description}</span>
                  <span className="category-arrow"><ArrowRight size={17} /></span>
                </Link>
              );
            })}
          </div>
        </div>
      </section>
      <section className="section jobs-section" id="featured-learning">
        <div className="container">
          <div className="section-heading">
            <div>
              <span className="section-kicker">{t("learningPaths.kicker")}</span>
              <h2>{t("learningPaths.title")} <span>{t("learningPaths.titleHighlight")}</span></h2>
              <p>{t("learningPaths.description")}</p>
            </div>
            <Link href="/learn-skills" className="text-link">{t("learningPaths.explore")} <ArrowRight size={17} /></Link>
          </div>
          <div className="jobs-grid">
            {learningPaths.map((path, index) => {
              const style = learningPathStyles[index];
              if (!style) return null;
              return (
                <article className="job-card" key={path.title}>
                  <div className="job-card-header">
                    <span className={`company-logo company-${style.color}`}>{style.initials}</span>
                    <span className="job-type">{path.level}</span>
                  </div>
                  <span className="job-company">{path.category}</span>
                  <h3>{path.title}</h3>
                  <p>{path.description}</p>
                  <div className="job-meta">
                    <span><GraduationCap size={15} /> {path.level}</span>
                    <span><BookOpen size={15} /> {t("learningPaths.duration")}</span>
                  </div>
                  <div className="job-card-footer">
                    <span className="job-tag">{t("learningPaths.learningLabel")}</span>
                    <Link href="/learn-skills" className="job-apply-link" aria-label={t("learningPaths.exploreItem", { title: path.title })}>
                      <ArrowRight size={18} />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
          <p className="demo-note">{t("learningPaths.demoNote")}</p>
        </div>
      </section>
      <section className="section why-section">
        <div className="container why-grid">
          <div className="why-intro">
            <span className="section-kicker">{t("benefits.kicker")}</span>
            <h2>{t("benefits.title")} <span>{t("benefits.titleHighlight")}</span></h2>
            <p>{t("benefits.description")}</p>
            <Link href="/register" className="button button-primary">{t("benefits.start")} <ArrowRight size={17} /></Link>
          </div>
          <div className="benefit-list">
            {benefits.map((benefit, index) => {
              const Icon = benefitIcons[index];
              if (!Icon) return null;
              return (
                <div className="benefit-item" key={benefit.title}>
                  <span className="benefit-number">0{index + 1}</span>
                  <span className="benefit-icon"><Icon size={23} /></span>
                  <div><h3>{benefit.title}</h3><p>{benefit.description}</p></div>
                  <ChevronRight className="benefit-chevron" size={20} />
                </div>
              );
            })}
          </div>
        </div>
      </section>
      <section className="employer-section">
        <div className="container">
          <div className="employer-banner">
            <div className="employer-art">
              <span className="employer-art-circle"><Lightbulb size={39} /></span>
              <span className="employer-art-spark spark-one"><Sparkles size={18} /></span>
              <span className="employer-art-spark spark-two"><Users size={21} /></span>
            </div>
            <div className="employer-copy">
              <span className="section-kicker">{t("sharing.kicker")}</span>
              <h2>{t("sharing.title")}</h2>
              <p>{t("sharing.description")}</p>
            </div>
            <Link href="/register" className="button employer-button">{t("sharing.join")} <ArrowRight size={17} /></Link>
          </div>
        </div>
      </section>
      <section className="final-cta">
        <div className="container final-cta-inner">
          <div>
            <span className="section-kicker">{t("cta.kicker")}</span>
            <h2>{t("cta.title")}</h2>
            <p>{t("cta.description")}</p>
          </div>
          <div className="final-cta-actions">
            <Link href="/register" className="button button-white">{t("cta.start")} <ArrowRight size={17} /></Link>
            <Link href="/login" className="final-login">{t("cta.alreadyRegistered")}</Link>
          </div>
        </div>
      </section>
      <footer className="site-footer">
        <div className="container footer-main">
          <div className="footer-brand-column">
            <Link href="/" className="brand footer-brand">
              <span className="brand-mark"><GraduationCap size={24} /></span>
              <span className="brand-copy">
                <span className="brand-name">Digital <span>World</span></span>
                <span className="brand-caption">{t("footer.brandCaption")}</span>
              </span>
            </Link>
            <p>{t("footer.description")}</p>
          </div>
          <div className="footer-column">
            <h3>{t("footer.explore")}</h3>
            <Link href="/learn-skills">{t("footer.learnSkills")}</Link>
            <Link href="/categories">{t("footer.categories")}</Link>
            <Link href="/about">{t("footer.aboutDigitalWorld")}</Link>
          </div>
          <div className="footer-column">
            <h3>{t("footer.digitalWorld")}</h3>
            <Link href="/about">{t("footer.aboutUs")}</Link>
            <Link href="/request-support">{t("footer.contactUs")}</Link>
            <Link href="/register">{t("footer.createAccount")}</Link>
            <Link href="/login">{t("footer.login")}</Link>
          </div>
          <div className="footer-column footer-help">
            <h3>{t("footer.getStarted")}</h3>
            <p>{t("footer.getStartedDescription")}</p>
            <Link href="/register" className="footer-cta">{t("footer.join")} <ArrowRight size={16} /></Link>
          </div>
          <div className="footer-column">
            <h3>Contact Information</h3>
            <a href="mailto:Digitalinfo891@gmail.com">Digitalinfo891@gmail.com</a>
            <a href="tel:+919409635464">+91 9409635464</a>
          </div>
        </div>
        <div className="container footer-bottom">
          <span>{t("footer.copyright", { year: 2026 })}</span>
          <span className="footer-bottom-links">
            <Link href="/privacy">{t("footer.privacy")}</Link>
            <Link href="/terms">{t("footer.terms")}</Link>
          </span>
        </div>
      </footer>
    </main>
  );
}
