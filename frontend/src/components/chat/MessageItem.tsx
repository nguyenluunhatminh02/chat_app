import { memo, useState, useEffect, useCallback } from 'react';
import { cn } from '../../utils/cn';
import { formatTime } from '../../utils/helpers';
import { tryParseFileContent } from '../../utils/file';
import { ReactionPicker } from './ReactionPicker';
import { ThreadPanel } from './ThreadPanel';
import { ReportMessageModal } from './ReportMessageModal';
import { BlockUserModal } from './BlockUserModal';
import { PinButton } from './PinButton';
import { MessageActionsMenu } from './MessageActionsMenu';
import { TranslateButton } from './TranslateButton';
import { DevBoundary } from '../DevTools';
import { renderMarkdown } from '../../utils/markdown';
import { useLinkPreviews } from '../../hooks/useLinkPreviews';
import { LinkPreviewCard } from './LinkPreviewCard';
import { usePresignedUrl } from '../../hooks/usePresignedUrl';
import { api } from '../../lib/api';
import type { Message, User } from '../../types';
import type { LinkPreview } from '../../lib/link-preview';
import { ForwardMessageModal, type ConversationOption } from './ForwardMessageModal';
import toast from 'react-hot-toast';
import { Avatar, AvatarFallback } from '../ui/avatar';
import { Button } from '../ui/button';
import { Input } from '../ui/input';

interface PreviewReadyEvent {
  messageId?: string;
  previews?: LinkPreview[];
}

type SocketClient = {
  on: (event: string, callback: (data: PreviewReadyEvent) => void) => void;
  off: (event: string, callback: (data: PreviewReadyEvent) => void) => void;
};

declare global {
  interface Window {
    socket?: SocketClient;
  }
}

interface MessageItemProps {
  message: Message;
  user?: User;
  isOwn: boolean;
  onEdit?: (messageId: string, newContent: string) => void;
  onDelete?: (messageId: string) => void;
  onReact?: (emoji: string) => void;
  reactions?: Record<string, string[]>; // emoji -> userIds
  onEnsureReactions?: () => void;
  replyCount?: number;
  onOpenThread?: () => void;
  threadOpen?: boolean;
  threadMessages?: Message[];
  threadInput?: string;
  onThreadInputChange?: (value: string) => void;
  onSendThreadReply?: () => void;
  getUserById?: (userId: string) => User | undefined;
  currentUserId?: string;
  isPinned?: boolean;
}

// 🎨 Generate 2-letter initials from name
function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

// 🌈 Generate gradient based on name hash (6 modern gradients)
function getAvatarGradient(name: string): string {
  const gradients = [
    'from-violet-500 to-purple-600',
    'from-blue-500 to-cyan-600',
    'from-emerald-500 to-teal-600',
    'from-orange-500 to-red-600',
    'from-pink-500 to-rose-600',
    'from-indigo-500 to-blue-600',
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return gradients[Math.abs(hash) % gradients.length];
}

// 🔎 helper nhận biết audio cả khi thiếu mime (dựa theo đuôi)
function isAudioLike(mime?: string, filename?: string) {
  if (mime?.startsWith('audio/')) return true;
  const ext = (filename || '').toLowerCase();
  return ['.mp3', '.m4a', '.aac', '.wav', '.ogg', '.opus', '.webm'].some(e => ext.endsWith(e));
}

function MessageItemInner({
  message,
  user,
  isOwn,
  onEdit,
  onDelete,
  onReact,
  reactions = {},
  onEnsureReactions,
  replyCount = 0,
  onOpenThread,
  threadOpen = false,
  threadMessages = [],
  threadInput = '',
  onThreadInputChange,
  onSendThreadReply,
  getUserById,
  currentUserId,
  isPinned,
}: MessageItemProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState('');
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [blockModalOpen, setBlockModalOpen] = useState(false);
  const [linkPreviews, setLinkPreviews] = useState<LinkPreview[]>([]);
  const [showTranslate, setShowTranslate] = useState(false);
  const [translations, setTranslations] = useState<Record<string, string>>({});
   // ✅ Forward modal state
  const [forwardOpen, setForwardOpen] = useState(false);

  const fileContent = tryParseFileContent(message.content);

  // Lấy file từ attachment (khi BE gửi voice/file qua attachments)
  const fileFromAttachment = message.attachment?.[0]?.file as
    | { key?: string; url?: string; mime?: string; size?: number; filename?: string }
    | undefined;

  // Xin presigned URL nếu chỉ có key mà chưa có url
  const presignedUrl = usePresignedUrl(fileFromAttachment?.key);

  // Merge nguồn file
  const mergedFile = (fileFromAttachment || fileContent) as
    | { key?: string; url?: string; mime?: string; size?: number; filename?: string }
    | undefined;

  const resolvedUrl =
    (fileContent as any)?.url ||
    fileFromAttachment?.url ||
    presignedUrl ||
    undefined;

  const resolvedMime = mergedFile?.mime || (fileContent as any)?.mime;
  const resolvedName =
    (mergedFile && 'filename' in mergedFile && mergedFile.filename) ||
    mergedFile?.key?.split('/').pop() ||
    (fileContent as any)?.filename ||
    'Unknown file';

  const isDeleted = message.deletedAt;

  // Link previews
  const shouldFetchPreviews =
    message.type === 'TEXT' && !!message.content && /https?:\/\//.test(message.content);
  const { data: fetchedPreviews } = useLinkPreviews(
    shouldFetchPreviews ? message.id : undefined,
    shouldFetchPreviews
  );

  useEffect(() => {
    const handlePreviewReady = (data: PreviewReadyEvent) => {
      if (data.messageId === message.id && Array.isArray(data.previews)) {
        setLinkPreviews(data.previews);
      }
    };
    if (window.socket) {
      window.socket.on('preview.ready', handlePreviewReady);
      return () => window.socket?.off('preview.ready', handlePreviewReady);
    }
  }, [message.id]);

  useEffect(() => {
    if (fetchedPreviews && fetchedPreviews.length > 0) setLinkPreviews(fetchedPreviews);
  }, [fetchedPreviews]);

  const handleStartEdit = () => {
    setIsEditing(true);
    setEditText(message.content || '');
  };
  const handleCancelEdit = () => {
    setIsEditing(false);
    setEditText('');
  };
  const handleSaveEdit = () => {
    if (editText.trim() && onEdit) {
      onEdit(message.id, editText.trim());
      setIsEditing(false);
      setEditText('');
    }
  };

   // Load conversations for forwarding modal
  const loadConversations = useCallback(async (): Promise<ConversationOption[]> => {
    // Get conversations list
    const res = await api.get('/conversations');
    const list = Array.isArray(res.data) ? res.data : [];
    return list.map((c: any) => ({
      id: c.id,
      name: c.name || c.title || 'Untitled',
      avatarUrl: c.avatarUrl || null,
      membersCount: Array.isArray(c.members) ? c.members.length : undefined,
    }));
  }, []);

  const renderContent = () => {
    if (isDeleted) {
      return <div className="text-sm italic text-muted-foreground">This message was deleted</div>;
    }

    // IMAGE
    if (message.type === 'IMAGE' && fileContent) {
      if ((fileContent as any).url) {
        return (
          <a
            href={(fileContent as any).url}
            target="_blank"
            rel="noreferrer"
            className="block max-w-full group"
          >
            <img
              src={(fileContent as any).thumbUrl || (fileContent as any).url}
              alt={(fileContent as any).filename}
              loading="lazy"
              decoding="async"
              className="object-contain max-w-full transition-shadow shadow-md max-h-72 rounded-xl group-hover:shadow-xl"
            />
            <div className="mt-2 text-xs font-medium opacity-80">
              {(fileContent as any).filename}{' '}
              {(fileContent as any).size
                ? `· ${((fileContent as any).size / 1024).toFixed(1)} KB`
                : ''}
            </div>
          </a>
        );
      }
      return (
        <div className="p-3 text-center bg-muted border border-border rounded-xl">
          <div className="mb-2 text-3xl">🖼️</div>
          <p className="text-sm font-medium">{(fileContent as any).filename}</p>
          <p className="mt-1 text-xs text-muted-foreground">Uploading image...</p>
        </div>
      );
    }

    // FILE & VOICE_MESSAGE
    if (message.type === 'FILE' || message.type === 'VOICE_MESSAGE') {
      if (!mergedFile) {
        return (
          <div className="flex items-center gap-3 p-3 border border-border bg-muted rounded-xl">
            <div className="flex items-center justify-center flex-shrink-0 w-10 h-10 bg-secondary rounded-lg">📎</div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-muted-foreground">File not available</p>
            </div>
          </div>
        );
      }

      const audioLike = isAudioLike(resolvedMime, resolvedName);

      // Audio player
      if (audioLike && resolvedUrl) {
        const durationSeconds = (() => {
          const raw = (message.metadata as Record<string, any> | null)?.duration;
          return typeof raw === 'number' && raw > 0 ? raw : null;
        })();

        const formatDuration = (seconds: number) => {
          const mins = Math.floor(seconds / 60);
          const secs = Math.round(seconds % 60);
          return `${mins}:${secs.toString().padStart(2, '0')}`;
        };

        return (
          <div className="p-3 space-y-2 border border-primary/20 bg-primary/5 rounded-xl">
            <div className="flex items-center gap-2">
              <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-primary/10">🎤</div>
              <p className="text-sm font-medium">
                {message.type === 'VOICE_MESSAGE' ? 'Voice Message' : 'Audio File'}
              </p>
            </div>
            <audio controls className="w-full h-9">
              <source src={resolvedUrl} type={resolvedMime || 'audio/webm'} />
              Your browser does not support audio playback.
            </audio>
            {durationSeconds && (
              <p className="text-xs text-muted-foreground">Duration: {formatDuration(durationSeconds)}</p>
            )}
            {mergedFile?.size && (
              <p className="text-xs text-muted-foreground">{(mergedFile.size / 1024).toFixed(1)} KB</p>
            )}
          </div>
        );
      }

      // Regular file
      if (resolvedUrl) {
        return (
          <a href={resolvedUrl} target="_blank" rel="noreferrer" className="block group">
            <div className="flex items-center gap-3 p-3 border border-border bg-card rounded-xl transition-all hover:border-primary/50 hover:bg-accent">
              <div className="flex items-center justify-center flex-shrink-0 w-10 h-10 rounded-lg bg-primary/10">📎</div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate group-hover:text-primary">{resolvedName}</p>
                {mergedFile?.size && (
                  <p className="text-xs text-muted-foreground">{(mergedFile.size / 1024).toFixed(1)} KB</p>
                )}
              </div>
            </div>
          </a>
        );
      }

      // No URL yet
      return (
        <div className="flex items-center gap-3 p-3 border border-border bg-muted rounded-xl">
          <div className="flex items-center justify-center flex-shrink-0 w-10 h-10 rounded-lg bg-primary/10 animate-pulse">📎</div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium truncate">{resolvedName}</p>
            <p className="text-xs text-muted-foreground">Uploading...</p>
          </div>
        </div>
      );
    }

    // TEXT
    if (message.type === 'TEXT' && message.content) {
      const html = renderMarkdown(message.content);
      return (
        <>
          <div
            className="prose-message prose-sm max-w-none"
            dangerouslySetInnerHTML={{ __html: html }}
          />
          {linkPreviews.length > 0 && (
            <div className="mt-2 space-y-2">
              {linkPreviews.slice(0, 3).map((preview, idx) => (
                <LinkPreviewCard key={`${preview.url}-${idx}`} preview={preview} />
              ))}
              {linkPreviews.length > 3 && (
                <div className="text-xs italic text-muted-foreground">
                  +{linkPreviews.length - 3} more link{linkPreviews.length - 3 > 1 ? 's' : ''}
                </div>
              )}
            </div>
          )}
        </>
      );
    }

    // Fallback
    if (message.content) {
      return (
        <div
          className="prose-message prose-sm max-w-none"
          dangerouslySetInnerHTML={{ __html: renderMarkdown(message.content) }}
        />
      );
    }

    return <p className="text-sm italic text-muted-foreground">Empty message</p>;
  };

  return (
    <DevBoundary name="MessageItem" filePath="src/components/chat/MessageItem.tsx">
      <div
        data-message-id={message.id}
        className={cn('flex w-full mb-0.5 transition-all duration-150', isOwn ? 'justify-end' : 'justify-start')}
      >
        <div className={cn('flex gap-2 max-w-[75%] sm:max-w-[65%] md:max-w-[60%] group', isOwn ? 'flex-row-reverse' : 'flex-row')}>
          {/* Avatar - only show for other users (Messenger style) */}
          {!isOwn ? (
            <div className="flex-shrink-0 self-end mb-0.5">
              <Avatar className="h-7 w-7">
                <AvatarFallback
                  className={cn(
                    'text-[10px] font-bold text-white bg-gradient-to-br',
                    getAvatarGradient(user?.name || user?.email || 'User')
                  )}
                >
                  {getInitials(user?.name || user?.email || 'User')}
                </AvatarFallback>
              </Avatar>
            </div>
          ) : (
            <div className="flex-shrink-0 w-7" />
          )}

          {/* Actions Menu - floats beside the bubble */}
          {!isEditing && !isDeleted && (
            <div className="self-center transition-opacity opacity-0 group-hover:opacity-100">
              <MessageActionsMenu
                isOwn={isOwn}
                canEdit={!!onEdit}
                canDelete={!!onDelete}
                onEdit={onEdit ? handleStartEdit : undefined}
                onDelete={onDelete ? () => onDelete(message.id) : undefined}
                onReport={!isOwn && user ? () => setReportModalOpen(true) : undefined}
                onBlock={!isOwn && user ? () => setBlockModalOpen(true) : undefined}
                onCopy={
                  message.type === 'TEXT' && message.content
                    ? () => navigator.clipboard.writeText(message.content || '')
                    : undefined
                }
                onTranslate={
                  message.type === 'TEXT' && message.content ? () => setShowTranslate(!showTranslate) : undefined
                }
                onForward={() => setForwardOpen(true)}
                className="text-gray-400 hover:text-gray-600"
              />
            </div>
          )}

          <div className={cn('flex flex-col', isOwn ? 'items-end' : 'items-start')}>
            {/* Sender name - only for others */}
            {!isOwn && user && (
              <p className="text-[11px] font-semibold text-muted-foreground mb-0.5 ml-1">
                {user.name || user.email}
              </p>
            )}

            {isPinned && (
              <div className="flex items-center gap-1 mb-0.5 px-2 py-0.5 bg-amber-100 dark:bg-amber-900/30 rounded-full w-fit">
                <svg className="w-3 h-3 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
                </svg>
                <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-400">Pinned</span>
              </div>
            )}

            {/* Bubble */}
            <div className="relative group/bubble">
              <div
                className={cn(
                  'relative rounded-2xl px-3 py-2 min-w-[60px] max-w-full transition-colors',
                  isOwn
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-card border border-border/60 text-card-foreground shadow-sm',
                  isEditing && 'ring-2 ring-ring'
                )}
                onMouseEnter={onEnsureReactions}
              >
                {isEditing ? (
                  <div className="space-y-2">
                    <Input
                      autoFocus
                      value={editText}
                      onChange={e => setEditText(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter') handleSaveEdit();
                        if (e.key === 'Escape') handleCancelEdit();
                      }}
                      className="bg-background text-foreground"
                    />
                    <div className="flex gap-2">
                      <Button size="sm" onClick={handleSaveEdit}>Save</Button>
                      <Button size="sm" variant="outline" onClick={handleCancelEdit}>Cancel</Button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="text-[15px] leading-snug break-words min-w-0">{renderContent()}</div>
                    {/* Timestamp + edited inline */}
                    <div className={cn(
                      'flex items-center gap-1 mt-1 text-[10px]',
                      isOwn ? 'text-primary-foreground/60 justify-end' : 'text-muted-foreground'
                    )}>
                      {message.editedAt && <span>edited</span>}
                      <span>{formatTime(message.createdAt)}</span>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Translation */}
            {showTranslate && message.type === 'TEXT' && message.content && (
              <div className="mt-2">
                <TranslateButton
                  messageId={message.id}
                  onTranslated={(translatedText, lang) => {
                    setTranslations(prev => ({ ...prev, [lang]: translatedText }));
                  }}
                />
                {Object.entries(translations).length > 0 && (
                  <div className="mt-2 space-y-2">
                    
                    {Object.entries(translations).map(([lang, text]) => {
                      const unchanged = (message.content || '').trim().toLowerCase() === text.trim().toLowerCase();
 
                      const languageNames: Record<string, string> = {
                        en: 'English 🇬🇧',
                        vi: 'Tiếng Việt 🇻🇳',
                        ja: '日本語 🇯🇵',
                        zh: '中文 🇨🇳',
                        ko: '한국어 🇰🇷',
                        fr: 'Français 🇫🇷',
                        es: 'Español 🇪🇸',
                        de: 'Deutsch 🇩🇪',
                        ru: 'Русский 🇷🇺',
                        ar: 'العربية 🇸🇦',
                      };
                      return (
                        <div key={lang} className="p-3 border border-border rounded-lg bg-muted">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="px-2 py-0.5 text-xs font-semibold text-primary bg-primary/10 rounded">
                              {lang.toUpperCase()}
                            </span>
                            <span className="text-sm font-medium">{languageNames[lang] || lang}</span>
                          </div>
                          <p className="text-sm leading-relaxed">{text}</p>
                          {unchanged && (
                            <p className="mt-1 text-xs text-amber-600">
                              Translation matches original. Try another language.
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {!isDeleted && (
              <>
                {/* Reactions & Reply */}
                <div className="flex flex-wrap items-center gap-2 mt-2">
                  {Object.keys(reactions)
                    .sort()
                    .map(emoji => {
                      const userIds = reactions[emoji] || [];
                      const count = userIds.length;
                      if (count === 0) return null;
                      const byMe = currentUserId ? userIds.includes(currentUserId) : false;
                      return (
                        <button
                          key={emoji}
                          type="button"
                          className={cn(
                            'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs transition-all hover:scale-105 active:scale-95',
                            byMe
                              ? 'bg-primary/10 text-primary ring-1 ring-primary/30'
                              : 'bg-background text-foreground shadow-sm border border-border'
                          )}
                          onClick={() => onReact?.(emoji)}
                          title={`${count} reaction${count > 1 ? 's' : ''}${byMe ? ' · you reacted' : ''}`}
                          aria-pressed={byMe}
                        >
                          <span className="text-sm leading-none">{emoji}</span>
                          <span className="text-[11px] font-semibold tabular-nums">{count}</span>
                        </button>
                      );
                    })}

                  {onReact && (
                    <ReactionPicker onPick={onReact}>
                      <button
                        type="button"
                        className="inline-flex items-center justify-center w-6 h-6 text-muted-foreground transition-all rounded-full opacity-0 group-hover:opacity-100 hover:bg-accent hover:text-accent-foreground"
                        title="Add reaction"
                      >
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M14.828 14.828a4 4 0 01-5.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                      </button>
                    </ReactionPicker>
                  )}

                  <PinButton messageId={message.id} isPinned={isPinned || false} canPin={true} canUnpin={true} />

                  {onOpenThread && replyCount > 0 && (
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium text-primary bg-primary/10 hover:bg-primary/20 transition-colors"
                      onClick={onOpenThread}
                    >
                      <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" />
                      </svg>
                      {replyCount} {replyCount === 1 ? 'reply' : 'replies'}
                    </button>
                  )}
                </div>
              </>
            )}

            {/* Thread */}
            {threadOpen && getUserById && currentUserId && onThreadInputChange && onSendThreadReply && (
              <ThreadPanel
                parentId={message.id}
                messages={threadMessages}
                currentUserId={currentUserId}
                getUserById={getUserById}
                threadInput={threadInput}
                setThreadInput={onThreadInputChange}
                onSendReply={onSendThreadReply}
              />
            )}
          </div>
        </div>
      </div>

      {/* Moderation Modals */}
      {!isOwn && user && (
        <>
          <ReportMessageModal
            open={reportModalOpen}
            onOpenChange={setReportModalOpen}
            messageId={message.id}
            messageContent={message.content || undefined}
          />
          <BlockUserModal
            open={blockModalOpen}
            onOpenChange={setBlockModalOpen}
            userId={user.id}
            userName={user.name || user.email}
          />
        </>
        
      )}
      <ForwardMessageModal
        open={forwardOpen}
        onClose={() => setForwardOpen(false)}
        messageId={message.id}
        defaultPreview={{
          content: message.content || undefined,
          attachmentCount: message.attachment?.length,
        }}
        loadConversations={loadConversations}
        onDone={({ forwardedCount }) => {
          // Bạn có thể thay alert bằng toast
          
          toast.success(`Forwarded tới ${forwardedCount} cuộc trò chuyện`);
        }}
      />
    </DevBoundary>
  );
}

// Memoized to prevent unnecessary re-renders unless relevant props change
export const MessageItem = memo(MessageItemInner, (prev, next) => {
  // Only compare data props — function props are stable via useCallback in parent
  // or are inline closures that always differ (comparing them defeats memo)
  return (
    prev.message.id === next.message.id &&
    prev.message.content === next.message.content &&
    prev.message.deletedAt === next.message.deletedAt &&
    prev.message.editedAt === next.message.editedAt &&
    prev.isOwn === next.isOwn &&
    prev.isPinned === next.isPinned &&
    prev.replyCount === next.replyCount &&
    prev.threadOpen === next.threadOpen &&
    prev.threadInput === next.threadInput &&
    prev.reactions === next.reactions &&
    (prev.user?.id === next.user?.id && prev.user?.name === next.user?.name)
  );
});
