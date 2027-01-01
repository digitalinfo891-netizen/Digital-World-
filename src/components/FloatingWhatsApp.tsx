
"use client";

type FloatingWhatsAppProps = {
  isAuthenticated: boolean;
  registerHref: string;
};

export default function FloatingWhatsApp({
  isAuthenticated,
  registerHref,
}: FloatingWhatsAppProps) {
  const whatsappHref = isAuthenticated
    ? "https://wa.me/919409635464"
    : registerHref;

  const socialLinks = [
    {
      name: "YouTube",
      href: "https://youtube.com/@gohilsahdev6265",
      color: "bg-[#FF0000]",
      icon: (
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor">
          <path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31 31 0 0 0 0 12a31 31 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31 31 0 0 0 24 12a31 31 0 0 0-.5-5.8ZM9.6 15.6V8.4l6.3 3.6-6.3 3.6Z" />
        </svg>
      ),
    },
    {
      name: "Instagram",
      href: "https://www.instagram.com/swadeshi397/",
      color: "bg-gradient-to-br from-purple-600 via-pink-500 to-orange-400",
      icon: (
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="18" cy="6" r="1" fill="currentColor" stroke="none" />
        </svg>
      ),
    },
    {
      name: "Facebook",
      href: "https://www.facebook.com/share/1A8faUWDsh/",
      color: "bg-[#1877F2]",
      icon: (
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor">
          <path d="M13.5 21v-8h2.7l.4-3.1h-3.1v-2c0-.9.3-1.5 1.6-1.5h1.7V3.6c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3v2.1H7.3V13h2.8v8h3.4Z" />
        </svg>
      ),
    },
    {
      name: "Telegram",
      href: "https://t.me/+V50hghrLbTM2ZTE1",
      color: "bg-[#26A5E4]",
      icon: (
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor">
          <path d="M21.9 4.2 18.6 20c-.25 1.12-.91 1.4-1.84.87l-5.08-3.74-2.45 2.36c-.27.27-.5.5-1.02.5l.36-5.17 9.41-8.5c.41-.36-.09-.56-.63-.2L5.72 13.43.72 11.87c-1.09-.34-1.11-1.09.23-1.61L20.5 2.69c.91-.34 1.71.22 1.4 1.51Z" />
        </svg>
      ),
    },
  ];

  return (
    <div className="fixed right-0 top-1/2 z-[100] flex -translate-y-1/2 flex-col items-center gap-2">
      {socialLinks.map((social) => (
        <a
          key={social.name}
          href={social.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={social.name}
          title={social.name}
          className={`flex h-11 w-11 items-center justify-center rounded-l-xl text-white shadow-lg transition-all hover:w-14 sm:h-12 sm:w-12 ${social.color}`}
        >
          {social.icon}
        </a>
      ))}

      <a
        href={whatsappHref}
        target={isAuthenticated ? "_blank" : undefined}
        rel={isAuthenticated ? "noopener noreferrer" : undefined}
        aria-label={isAuthenticated ? "Chat on WhatsApp" : "Register"}
        title={isAuthenticated ? "Chat with us on WhatsApp" : "Register"}
        className="flex h-12 w-11 items-center justify-center rounded-l-xl bg-[#25D366] text-white shadow-lg transition-all hover:w-14 sm:h-12 sm:w-12"
      >
        <svg viewBox="0 0 32 32" className="h-7 w-7" fill="currentColor" aria-hidden="true">
          <path d="M16.02 3C8.85 3 3.02 8.82 3.02 15.98c0 2.29.6 4.52 1.75 6.49L3 29l6.7-1.75a12.96 12.96 0 0 0 6.32 1.63h.01c7.16 0 12.98-5.83 12.98-12.99A12.91 12.91 0 0 0 16.02 3Zm0 23.67h-.01c-1.93 0-3.83-.52-5.48-1.5l-.39-.23-3.98 1.04 1.06-3.88-.25-.4a10.67 10.67 0 0 1-1.64-5.72c0-5.9 4.8-10.7 10.7-10.7a10.64 10.64 0 0 1 7.57 3.14 10.63 10.63 0 0 1 3.13 7.57c0 5.9-4.8 10.68-10.7 10.68Zm5.87-8.01c-.32-.16-1.88-.93-2.17-1.04-.29-.1-.5-.16-.71.16-.21.32-.82 1.04-1 1.25-.19.21-.37.24-.69.08-.32-.16-1.36-.5-2.59-1.59-.96-.85-1.61-1.9-1.8-2.22-.19-.32-.02-.49.14-.65.14-.14.32-.37.48-.56.16-.19.21-.32.32-.53.1-.21.05-.4-.03-.56-.08-.16-.71-1.72-.98-2.36-.26-.62-.52-.54-.71-.55l-.61-.01c-.21 0-.56.08-.85.4-.29.32-1.11 1.09-1.11 2.65s1.14 3.07 1.3 3.28c.16.21 2.24 3.42 5.43 4.8.76.33 1.35.52 1.81.66.76.24 1.45.2 2 .12.61-.09 1.88-.77 2.14-1.51.27-.74.27-1.38.19-1.51-.08-.14-.29-.21-.61-.37Z" />
        </svg>
      </a>
    </div>
  );
}
