
"use client";

import { useEffect, useState } from "react";
import { MessageCircle, X } from "lucide-react";
import MessagesClient from "@/components/messages/MessagesClient";

export default function FloatingMessages() {
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (isOpen && !isMinimized) return;

    let active = true;
    let inFlight = false;

    const loadUnreadCount = async () => {
      if (inFlight || document.visibilityState === "hidden") return;
      inFlight = true;

      try {
        const response = await fetch("/api/messages/conversations", {
          method: "GET",
          cache: "no-store",
        });

        if (!response.ok) return;

        const data = await response.json();
        const conversations = data.conversations ?? [];

        const total = conversations.reduce(
          (sum: number, conversation: { unreadCount?: number }) =>
            sum + (conversation.unreadCount ?? 0),
          0
        );

        if (active) setUnreadCount(total);
      } catch {
        // Keep the last known unread count.
      } finally {
        inFlight = false;
      }
    };

    void loadUnreadCount();

    const interval = window.setInterval(loadUnreadCount, 30000);

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [isOpen, isMinimized]);

  return (
    <div className={`fixed bottom-0 z-[70] right-0`}>
      <style jsx global>{`html body #dw-floating-messages-header { background: linear-gradient(110deg,#2563eb 0%,#4f46e5 48%,#a78bfa 100%) !important; background-image: linear-gradient(110deg,#2563eb 0%,#4f46e5 48%,#a78bfa 100%) !important; color: #ffffff !important; } html body #dw-floating-messages-header * { color: #ffffff !important; }`}</style>
      {isOpen && !isMinimized && (
        <section
          aria-label="Private messages popup"
          className="relative mb-0 flex h-[min(460px,calc(100dvh-16px))] max-h-[calc(100dvh-16px)] w-[min(390px,100vw)] max-w-[100vw] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
        >
          <header id="dw-floating-messages-header" className="flex shrink-0 items-center justify-between px-4 py-3 text-white" style={{ background: "linear-gradient(110deg, #2563eb 0%, #4f46e5 48%, #a78bfa 100%)" }}>
            <div className="flex items-center gap-2">
              <MessageCircle size={20} />
              <span className="font-bold">Private Messages</span>
            </div>

            <div className="flex items-center gap-1">

              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close messages"
                className="rounded-lg p-2 hover:bg-white/15"
              >
                <X size={19} />
              </button>
            </div>
          </header>

          <div className="flex min-h-0 flex-1 overflow-hidden">
            <MessagesClient compact onMinimize={() => setIsMinimized(true)} />

          </div>
        </section>
      )}


      {!isOpen || isMinimized ? (<button type="button" onClick={() => { setIsOpen(true); setIsMinimized(false); }} aria-label="Open private messages" className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 via-green-600 to-teal-700 text-white shadow-xl"><MessageCircle size={27} />{unreadCount > 0 && <span className="absolute -right-1 -top-1 flex h-6 min-w-6 items-center justify-center rounded-full border-2 border-white bg-red-600 px-1 text-xs font-bold text-white">{unreadCount > 99 ? "99+" : unreadCount}</span>}</button>) : null}
    </div>
  );
}
