import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { MessageCircle, Send, Package, ArrowLeft } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../lib/i18n';
import { EmptyState, LoadingBlock, Spinner } from '../components/ui/Feedback';
import { Avatar } from '../components/ui/Widgets';
import { SectionHeading } from '../components/ui/Widgets';
import type { Conversation, Message, Profile } from '../types';

/**
 * Two-pane conversation center shared by the buyer "Messages" page and the
 * seller dashboard. Renders the conversation list on the left and the active
 * thread on the right (stacked on mobile).
 */
export function MessageCenter({ compact = false }: { compact?: boolean }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();

  const activeId = params.get('c');

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [peers, setPeers] = useState<Record<string, Profile>>({});
  const [loading, setLoading] = useState(true);
  const [threadLoading, setThreadLoading] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [mobileThread, setMobileThread] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const activeIdRef = useRef<string | null>(activeId);
  activeIdRef.current = activeId;

  const loadConversations = useCallback(async () => {
    try {
      const list = await api.messages.conversations();
      setConversations(list);
      if (!activeIdRef.current && list.length) {
        setParams((current) => {
          const next = new URLSearchParams(current);
          next.set('c', list[0].id);
          return next;
        });
      }
    } catch {
      /* keep whatever we had */
    } finally {
      setLoading(false);
    }
  }, [setParams]);

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  // Resolve the "other side" profile for each conversation (demo rows have no joins).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      for (const convo of conversations) {
        const otherId = convo.buyer_id === user?.id ? convo.seller_id : convo.buyer_id;
        if (!otherId || peers[otherId]) continue;
        try {
          const profile = await api.profile.get(otherId);
          if (profile && !cancelled) setPeers((current) => ({ ...current, [otherId]: profile }));
        } catch {
          /* ignore */
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [conversations, user?.id, peers]);

  const active = useMemo(
    () => conversations.find((c) => c.id === activeId) ?? null,
    [conversations, activeId],
  );

  const loadThread = useCallback(async (conversationId: string) => {
    setThreadLoading(true);
    try {
      const thread = await api.messages.thread(conversationId);
      setMessages(thread);
    } catch {
      setMessages([]);
    } finally {
      setThreadLoading(false);
    }
  }, []);

  useEffect(() => {
    setMessages([]);
    if (activeId) void loadThread(activeId);
  }, [activeId, loadThread]);

  // Light polling so both sides see new messages without websockets.
  useEffect(() => {
    if (!activeId) return;
    const timer = window.setInterval(() => {
      void api.messages.thread(activeId).then(setMessages).catch(() => undefined);
      void api.messages.conversations().then(setConversations).catch(() => undefined);
    }, 12000);
    return () => window.clearInterval(timer);
  }, [activeId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [messages.length]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeId || !draft.trim()) return;
    setSending(true);
    try {
      await api.messages.send(activeId, draft.trim());
      setDraft('');
      await loadThread(activeId);
      void loadConversations();
    } catch (err) {
      // Surface nothing scary — the input keeps the text for a retry.
      if (err instanceof Error && err.message !== 'login_required') {
        // no-op: toast context is not mounted inside every dashboard surface
      }
    } finally {
      setSending(false);
    }
  };

  if (loading) return <LoadingBlock />;

  if (conversations.length === 0) {
    return (
      <EmptyState
        icon={<MessageCircle className="h-6 w-6" />}
        title="No conversations yet"
        subtitle="Message a seller from any listing to start a trade."
        action={
          <Link to="/browse" className="btn-primary mt-1">
            {t('home.browseAll')}
          </Link>
        }
      />
    );
  }

  const activePeerId = active
    ? active.buyer_id === user?.id
      ? active.seller_id
      : active.buyer_id
    : null;
  const activePeer = activePeerId ? peers[activePeerId] : null;
  const activePeerName =
    activePeer?.display_name ||
    activePeer?.username ||
    (active?.seller_id === user?.id ? 'Buyer' : 'Seller');

  return (
    <div
      className={`grid overflow-hidden rounded-2xl border border-ink-700 bg-ink-900/60 ${
        compact ? 'h-[540px]' : 'h-[600px]'
      } ${mobileThread && active ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-[300px_1fr]'}`}
    >
      {/* ------------------------------------------------------------ list */}
      <aside
        className={`${mobileThread && active ? 'hidden md:flex' : 'flex'} min-h-0 flex-col border-r border-ink-700`}
      >
        <div className="border-b border-ink-700 px-4 py-3">
          <p className="text-sm font-bold uppercase tracking-wider text-ink-400">
            {t('nav.messages')}
          </p>
        </div>
        <ul className="min-h-0 flex-1 divide-y divide-ink-700/70 overflow-y-auto">
          {conversations.map((convo) => {
            const otherId = convo.buyer_id === user?.id ? convo.seller_id : convo.buyer_id;
            const peer = peers[otherId];
            const name = peer?.display_name || peer?.username || 'User';
            const unread =
              convo.buyer_id === user?.id ? convo.buyer_unread : convo.seller_unread;
            const selected = convo.id === activeId;
            return (
              <li key={convo.id}>
                <button
                  type="button"
                  onClick={() => {
                    setParams((current) => {
                      const next = new URLSearchParams(current);
                      next.set('c', convo.id);
                      return next;
                    });
                    setMobileThread(true);
                  }}
                  className={`flex w-full items-start gap-3 px-4 py-3 text-left transition ${
                    selected ? 'bg-gold-500/10' : 'hover:bg-ink-800/70'
                  }`}
                >
                  <Avatar name={name} url={peer?.avatar_url} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span
                        className={`truncate text-sm font-semibold ${
                          selected ? 'text-gold-300' : 'text-white'
                        }`}
                      >
                        {name}
                      </span>
                      <span className="shrink-0 text-[10px] text-ink-500">
                        {new Date(convo.last_message_at).toLocaleDateString()}
                      </span>
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-ink-400">
                      {convo.product?.title ?? 'Conversation'}
                    </span>
                    {unread > 0 && (
                      <span className="mt-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-gold-500 px-1.5 text-[10px] font-bold text-ink-950">
                        {unread}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </aside>

      {/* ----------------------------------------------------------- thread */}
      <section className={`${mobileThread && active ? 'flex' : 'hidden md:flex'} min-h-0 flex-col`}>
        {!active ? (
          <div className="flex flex-1 items-center justify-center p-6 text-sm text-ink-400">
            Select a conversation
          </div>
        ) : (
          <>
            <header className="flex items-center gap-3 border-b border-ink-700 px-4 py-3">
              <button
                type="button"
                className="rounded-lg p-1.5 text-ink-400 hover:bg-ink-800 hover:text-white md:hidden"
                onClick={() => setMobileThread(false)}
                aria-label="Back to conversations"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <Avatar name={activePeerName} url={activePeer?.avatar_url} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-white">{activePeerName}</p>
                {active.product && (
                  <p className="truncate text-xs text-ink-400">
                    <Package className="mr-1 inline h-3 w-3" />
                    {active.product.title}
                  </p>
                )}
              </div>
              {active.product && (
                <Link
                  to={`/product/${active.product.slug}`}
                  className="btn-ghost shrink-0 text-xs"
                >
                  {t('common.view')}
                </Link>
              )}
            </header>

            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4">
              {threadLoading ? (
                <div className="flex justify-center py-8">
                  <Spinner />
                </div>
              ) : messages.length === 0 ? (
                <p className="py-8 text-center text-sm text-ink-500">
                  Say hello — keep all trade communication inside the platform.
                </p>
              ) : (
                messages.map((message) => {
                  const mine = message.sender_id === user?.id;
                  return (
                    <div
                      key={message.id}
                      className={`flex ${mine ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[80%] rounded-2xl px-3.5 py-2.5 text-sm ${
                          mine
                            ? 'rounded-br-md bg-gold-500/15 text-gold-100 ring-1 ring-gold-500/30'
                            : 'rounded-bl-md bg-ink-800 text-ink-100 ring-1 ring-ink-700'
                        }`}
                      >
                        <p className="whitespace-pre-line break-words">{message.body}</p>
                        <p className="mt-1 text-right text-[10px] text-ink-500">
                          {new Date(message.created_at).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={bottomRef} />
            </div>

            <form onSubmit={send} className="flex items-center gap-2 border-t border-ink-700 p-3">
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Write a message…"
                className="input flex-1 py-2.5 text-sm"
                aria-label="Message"
              />
              <button
                type="submit"
                className="btn-primary h-10 w-10 !px-0"
                disabled={sending || !draft.trim()}
                aria-label="Send"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </>
        )}
      </section>
    </div>
  );
}

export default function Messages() {
  const { t } = useI18n();
  return (
    <div className="container-app py-8">
      <SectionHeading title={t('nav.messages')} subtitle="Protected in-app chat — never share passwords outside." />
      <MessageCenter />
    </div>
  );
}
