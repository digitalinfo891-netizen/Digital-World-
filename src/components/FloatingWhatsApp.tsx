"use client";

type FloatingWhatsAppProps = {
  isAuthenticated: boolean;
  registerHref: string;
};

export default function FloatingWhatsApp({
  isAuthenticated,
  registerHref,
}: FloatingWhatsAppProps) {
  const href = isAuthenticated
    ? "https://wa.me/919409635464"
    : registerHref;

  return (
    <a
      href={href}
      target={isAuthenticated ? "_blank" : undefined}
      rel={isAuthenticated ? "noopener noreferrer" : undefined}
      aria-label={isAuthenticated ? "Chat on WhatsApp" : "Register"}
      title={isAuthenticated ? "Chat with us on WhatsApp" : "Register"}
      className="fixed right-0 top-1/2 z-[100] flex h-14 w-12 -translate-y-1/2 items-center justify-center rounded-l-2xl bg-[#25D366] text-white shadow-lg transition-all hover:w-14 sm:h-16 sm:w-14"
    >
      <svg viewBox="0 0 32 32" className="h-8 w-8" fill="currentColor" aria-hidden="true">
        <path d="M16.02 3C8.85 3 3.02 8.82 3.02 15.98c0 2.29.6 4.52 1.75 6.49L3 29l6.7-1.75a12.96 12.96 0 0 0 6.32 1.63h.01c7.16 0 12.98-5.83 12.98-12.99A12.91 12.91 0 0 0 16.02 3Zm0 23.67h-.01c-1.93 0-3.83-.52-5.48-1.5l-.39-.23-3.98 1.04 1.06-3.88-.25-.4a10.67 10.67 0 0 1-1.64-5.72c0-5.9 4.8-10.7 10.7-10.7a10.64 10.64 0 0 1 7.57 3.14 10.63 10.63 0 0 1 3.13 7.57c0 5.9-4.8 10.68-10.7 10.68Zm5.87-8.01c-.32-.16-1.88-.93-2.17-1.04-.29-.1-.5-.16-.71.16-.21.32-.82 1.04-1 1.25-.19.21-.37.24-.69.08-.32-.16-1.36-.5-2.59-1.59-.96-.85-1.61-1.9-1.8-2.22-.19-.32-.02-.49.14-.65.14-.14.32-.37.48-.56.16-.19.21-.32.32-.53.1-.21.05-.4-.03-.56-.08-.16-.71-1.72-.98-2.36-.26-.62-.52-.54-.71-.55l-.61-.01c-.21 0-.56.08-.85.4-.29.32-1.11 1.09-1.11 2.65s1.14 3.07 1.3 3.28c.16.21 2.24 3.42 5.43 4.8.76.33 1.35.52 1.81.66.76.24 1.45.2 2 .12.61-.09 1.88-.77 2.14-1.51.27-.74.27-1.38.19-1.51-.08-.14-.29-.21-.61-.37Z" />
      </svg>
    </a>
  );
}
