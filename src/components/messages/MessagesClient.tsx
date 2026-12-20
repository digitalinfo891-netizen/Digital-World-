"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { MessageCircle, UserRound } from "lucide-react";

type Member = {
  id: string;
  name: string;
  username: string | null;
};

type Participant = {
  id: string;
  name: string;
  username: string | null;
  lastSeenAt?: string | null;
};

type Message = {
  id: string;
  content: string;
  senderId: string;
  recipientId: string;
  createdAt: string;
  readAt: string | null;
};

type Conversation = {
  id: string;
  createdAt: string;
  updatedAt: string;
  lastMessageAt: string | null;
  otherParticipant: Participant;
  lastMessage: {
    id: string;
    content: string;
    senderId: string;
    createdAt: string;
  } | null;
  unreadCount: number;
};

export default function MessagesClient({ compact = false, onMinimize }: { compact?: boolean; onMinimize?: () => void }) {
  const [sidebarVisible, setSidebarVisible] = useState(true);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConversation, setSelectedConversation] =
    useState<Conversation | null>(null);
  useEffect(() => { if (compact && selectedConversation) setSidebarVisible(false); }, [compact, selectedConversation]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [search, setSearch] = useState("");
  const [messageText, setMessageText] = useState("");
  const [loadingConversations, setLoadingConversations] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [searching, setSearching] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const selectedConversationRef = useRef<string | null>(null);
  const conversationsRequestInFlight = useRef(false);

  useEffect(() => {
    selectedConversationRef.current = selectedConversation?.id ?? null;
  }, [selectedConversation]);

  const loadConversations = useCallback(async () => {
    if (conversationsRequestInFlight.current) return;
    conversationsRequestInFlight.current = true;
    try {
      const response = await fetch("/api/messages/conversations", {
        method: "GET",
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error("Unable to load conversations.");
      }

      const data = await response.json();
      const items: Conversation[] = data.conversations ?? [];

      setConversations(items);

      setSelectedConversation((current) => {
        if (!current) return current;
        return items.find((item) => item.id === current.id) ?? current;
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load conversations."
      );
    } finally {
      conversationsRequestInFlight.current = false;
      setLoadingConversations(false);
    }
  }, []);

  const loadMessages = useCallback(async (conversationId: string) => {
    setLoadingMessages(true);

    try {
      const response = await fetch(
        `/api/messages/conversations/${encodeURIComponent(conversationId)}/messages`,
        {
          method: "GET",
          cache: "no-store",
        }
      );

      if (!response.ok) {
        throw new Error("Unable to load messages.");
      }

      const data = await response.json();
      setMessages(data.messages ?? []);

      await fetch(
        `/api/messages/conversations/${encodeURIComponent(conversationId)}/read`,
        {
          method: "POST",
          cache: "no-store",
        }
      );


    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load messages."
      );
    } finally {
      setLoadingMessages(false);
    }
  }, [loadConversations]);

  useEffect(() => {
    void loadConversations();

    const interval = window.setInterval(() => {
      void loadConversations();
    }, 30000);

    return () => window.clearInterval(interval);
  }, [loadConversations]);

  useEffect(() => {
    const sendHeartbeat = () => {
      void fetch("/api/messages/presence", {
        method: "POST",
        cache: "no-store",
      }).catch(() => undefined);
    };

    sendHeartbeat();

    const interval = window.setInterval(sendHeartbeat, 60000);

    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!selectedConversation) {
      setMessages([]);
      return;
    }

    void loadMessages(selectedConversation.id);

    const interval = window.setInterval(() => {
      if (selectedConversationRef.current === selectedConversation.id) {
        void loadMessages(selectedConversation.id);
      }
    }, 10000);

    return () => window.clearInterval(interval);
  }, [selectedConversation?.id, loadMessages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    const query = search.trim();

    if (query.length < 2) {
      setMembers([]);
      setSearching(false);
      return;
    }

    const controller = new AbortController();

    const timeout = window.setTimeout(async () => {
      setSearching(true);
      setError("");

      try {
        const response = await fetch(
          `/api/messages/members?q=${encodeURIComponent(query)}`,
          {
            method: "GET",
            cache: "no-store",
            signal: controller.signal,
          }
        );

        if (!response.ok) {
          throw new Error("Unable to search members.");
        }

        const data = await response.json();
        setMembers(data.members ?? []);
      } catch (err) {
        if (err instanceof Error && err.name !== "AbortError") {
          setError(err.message);
        }
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }
    }, 350);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [search]);

  const startConversation = async (member: Member) => {
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/messages/conversations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipientId: member.id }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error ?? "Unable to start conversation.");
      }

      const conversation = data.conversation as Conversation;

      setSearch("");
      setMembers([]);
      setSelectedConversation(conversation);
      setNotice(`Conversation opened with ${member.name}.`);


    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to start conversation."
      );
    }
  };

  const sendMessage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!selectedConversation || !messageText.trim() || sending) return;

    const content = messageText.trim();
    setSending(true);
    setError("");

    try {
      const response = await fetch(
        `/api/messages/conversations/${encodeURIComponent(selectedConversation.id)}/messages`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error ?? "Unable to send message.");
      }

      setMessageText("");
      setMessages((current) => [...current, data.message as Message]);

    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to send message."
      );
    } finally {
      setSending(false);
    }
  };

  const isOnline = (lastSeenAt?: string | null) => {
    if (!lastSeenAt) return false;

    const lastSeen = new Date(lastSeenAt).getTime();
    return Number.isFinite(lastSeen) && Date.now() - lastSeen <= 120000;
  };

  const formatTime = (date: string) =>
    new Date(date).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });

  const formatLastSeen = (date?: string | null) => {
    if (!date) return "Offline";

    return `Last seen ${new Date(date).toLocaleString([], {
      dateStyle: "medium",
      timeStyle: "short",
    })}`;
  };

  return (
    <main className={compact ? "h-full w-full p-0" : "mx-auto min-h-screen max-w-7xl px-3 py-5 sm:px-6 sm:py-8"}>
      <section className={compact ? "flex h-full min-h-0 flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900" : "overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900"}>
        <header id="dw-private-messages-header" className={compact ? "hidden" : "dw-messages-header border-b px-5 py-6 text-white sm:px-7"}>
          <h1 className="text-2xl font-extrabold tracking-wide !text-white">Private Messages</h1>
          <p className="mt-1 text-sm !text-blue-100">
            Connect privately with other members.
          </p>
        </header>

        {error && (
          <div
            role="alert"
            className="mx-4 mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
          >
            {error}
          </div>
        )}

        {notice && (
          <div className="mx-4 mt-4 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700 dark:border-green-900 dark:bg-green-950 dark:text-green-200">
            {notice}
          </div>
        )}

        <div className={`grid ${compact ? `min-h-0 h-full min-w-0 grid-rows-1 ${sidebarVisible ? "grid-cols-1 sm:grid-cols-[220px_minmax(0,1fr)]" : "grid-cols-1"}` : "min-h-[650px] md:grid-cols-[320px_minmax(0,1fr)]"}`}>
         {(!compact || sidebarVisible) && (<aside className="!bg-gradient-to-br !from-orange-500 !via-orange-500 !to-amber-400 !text-white dark:!from-slate-900 dark:!via-indigo-950 dark:!to-slate-900 border-b border-orange-300 dark:border-slate-700 md:border-b-0 md:border-r">
            <div className="p-4">
              <h2 className="mb-3 font-extrabold !text-white dark:!text-white">
                Find Members
              </h2>

              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search name or username..."
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
              />

              {search.trim().length >= 2 && (
                <div className="mt-2 max-h-48 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700">
                  {searching ? (
                    <p className="p-3 text-sm text-slate-500">
                      Searching members...
                    </p>
                  ) : members.length === 0 ? (
                    <p className="p-3 text-sm text-slate-500">
                      No eligible members found.
                    </p>
                  ) : (
                    members.map((member) => (
                      <button
                        key={member.id}
                        type="button"
                        onClick={() => void startConversation(member)}
                        className="block w-full border-b border-slate-100 px-3 py-3 text-left last:border-0 hover:bg-orange-50 dark:border-slate-700 dark:hover:bg-slate-800"
                      >
                        <span className="block font-semibold text-slate-800 dark:text-white">
                          {member.name}
                        </span>
                        {member.username && (
                          <span className="text-xs !text-slate-600 dark:!text-slate-300">
                            @{member.username}
                          </span>
                        )}
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            <div className="border-t border-slate-200 px-4 py-4 dark:border-slate-700">
              <h2 className="mb-3 font-extrabold !text-white dark:!text-white">
                Conversations
              </h2>

              {loadingConversations ? (
                <p className="py-4 text-sm !text-white dark:!text-slate-300">
                  Loading conversations...
                </p>
              ) : conversations.length === 0 ? (
                <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500 dark:bg-slate-800">
                  No conversations yet. Search for a member above to start a
                  private conversation.
                </p>
              ) : (
                <div className="space-y-2">
                  {conversations.map((conversation) => {
                    const active =
                      selectedConversation?.id === conversation.id;
                    const online = isOnline(
                      conversation.otherParticipant.lastSeenAt
                    );

                    return (
                      <button
                        key={conversation.id}
                        type="button"
                        onClick={() => {
                          setError("");
                          setNotice("");
                          setSelectedConversation(conversation);
                        }}
                        className={`!w-full !rounded-xl !border !p-3 !text-left !transition ${
                          active
                            ? "!border-orange-400 !bg-orange-100 dark:!border-indigo-700 dark:!bg-indigo-950"
                            : "!border-slate-200 !bg-white hover:!bg-orange-50 dark:!border-slate-700 dark:!bg-slate-800 dark:hover:!bg-slate-700"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-semibold !text-slate-900 dark:!text-white">
                            {conversation.otherParticipant.name}
                          </span>
                          {conversation.unreadCount > 0 && (
                            <span className="rounded-full bg-orange-600 px-2 py-0.5 text-xs font-bold text-white">
                              {conversation.unreadCount}
                            </span>
                          )}
                        </div>

                        <div className="mt-1 flex items-center gap-2">
                          <span
                            className={`h-2 w-2 rounded-full ${
                              online ? "bg-green-500" : "bg-slate-400"
                            }`}
                          />
                          <span className="text-xs !text-slate-600 dark:!text-slate-300">
                            {online ? "Online" : "Offline"}
                          </span>
                        </div>

                        <p className="mt-2 truncate text-sm !text-slate-600 dark:!text-slate-300">
                          {conversation.lastMessage?.content ??
                            "Start a conversation"}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </aside>)}

          <section className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden">

            {selectedConversation ? (
              <>
                <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-700"><div className="min-w-0 flex-1">
                  <h2 className="font-bold text-slate-900 dark:text-white">
                    {selectedConversation.otherParticipant.name}
                  </h2>
                  <p className="mt-1 text-xs !text-slate-600 dark:!text-slate-300">
                    {isOnline(
                      selectedConversation.otherParticipant.lastSeenAt
                    )
                      ? "Online"
                      : formatLastSeen(
                          selectedConversation.otherParticipant.lastSeenAt
                        )}
                  </p></div>{compact && (<button type="button" onClick={() => setSidebarVisible((visible) => !visible)} aria-label="Member List" title="Member List" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-orange-700 text-white hover:bg-orange-800"><UserRound size={20} /></button>)}</div>

                <div id="dw-chat-message-scroll" className="dw-chat-message-scroll h-0 min-h-0 flex-1 space-y-3 overflow-x-hidden overflow-y-scroll bg-orange-50 p-4 dark:bg-slate-950 sm:p-6">
                  {loadingMessages && messages.length === 0 ? (
                    <p className="py-8 text-center text-sm text-slate-500">
                      Loading messages...
                    </p>
                  ) : messages.length === 0 ? (
                    <div className="py-12 text-center">
                      <p className="font-semibold text-slate-700 dark:text-slate-200">
                        No messages yet
                      </p>
                      <p className="mt-1 text-sm text-slate-500">
                        Send the first message to start chatting.
                      </p>
                    </div>
                  ) : (
                    messages.map((message) => (
                      <div
                        key={message.id}
                        className={`flex ${
                          message.senderId ===
                          selectedConversation.otherParticipant.id
                            ? "justify-start"
                            : "justify-end"
                        }`}
                      >
                        <div
                          className={`max-w-[85%] rounded-2xl px-4 py-3 shadow-sm sm:max-w-[75%] ${
                            message.senderId ===
                            selectedConversation.otherParticipant.id
                              ? "dw-message-received rounded-bl-md !bg-orange-100 !text-slate-900 dark:!bg-slate-800 dark:!text-slate-100"
                              : "dw-message-sent rounded-br-md !bg-gradient-to-br !from-emerald-700 !via-green-800 !to-teal-900 !text-white"
                          }`}
                        >
                          <p className={`whitespace-pre-wrap break-words text-base font-medium !text-slate-900 dark:!text-slate-100`}>
                            {message.content}
                          </p>
                          <div className={`mt-2 flex items-center justify-end gap-2 text-xs font-semibold opacity-100 ${message.senderId === selectedConversation.otherParticipant.id ? "!text-slate-600 dark:!text-slate-300" : "!text-white"}`}>
                            <span className={message.senderId === selectedConversation.otherParticipant.id ? "!text-slate-600 dark:!text-slate-300" : "!text-white"}>{formatTime(message.createdAt)}</span>
                            {message.senderId !==
                              selectedConversation.otherParticipant.id && (
                              <span className="!text-white" style={{color:"#ffffff"}}>{message.readAt ? "Read" : "Sent"}</span>
                            )}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                  <div ref={messagesEndRef} />
                </div>

                <form
                  onSubmit={sendMessage}
                  className="flex items-end gap-2 border-t border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900 sm:p-4"
                >
                  <textarea
                    value={messageText}
                    onChange={(event) => setMessageText(event.target.value)}
                    placeholder="Write a private message..."
                    rows={2}
                    maxLength={5000}
                    className="min-h-[48px] flex-1 resize-none rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
                  />
                  <div className="flex flex-col items-center gap-2">{compact && (<button type="button" onClick={onMinimize} aria-label="Minimize messages" className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 via-green-600 to-teal-700 text-white shadow-lg"><MessageCircle size={23} /></button>)}<button
                    type="submit"
                    disabled={!messageText.trim() || sending}
                    className="rounded-xl bg-orange-600 px-5 py-3 font-semibold text-white transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {sending ? "Sending..." : "Send"}
                  </button></div></form>
              </>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">

                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                  Your private messages
                </h2>
                <p className="mt-2 max-w-sm text-sm text-slate-500">
                  Select an existing conversation or search for a member to
                  start a new one-to-one chat.
                </p>
              </div>
            )}
          </section>
        </div>
      </section>
    </main>
  );
}
