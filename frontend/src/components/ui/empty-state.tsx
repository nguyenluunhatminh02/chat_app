import { memo } from 'react';
import { Inbox, MessageCircle, Pin, Search, TriangleAlert, Unplug } from 'lucide-react';
import { Button } from './button';
import { useI18n } from '../../lib/i18n';

interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: {
    label: string;
    onClick: () => void;
  };
}

export const EmptyState = memo(function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border/70 bg-card/40 px-8 py-10 text-center">
      <div className="rounded-full bg-muted p-3 text-muted-foreground">{icon ?? <Inbox className="h-6 w-6" />}</div>
      <h3 className="text-base font-semibold text-foreground">{title}</h3>
      {description && <p className="max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && (
        <Button size="sm" onClick={action.onClick}>
          {action.label}
        </Button>
      )}
    </div>
  );
});

export const NoConversations = memo(function NoConversations({ onCreateNew }: { onCreateNew?: () => void }) {
  const { t } = useI18n();
  return (
    <EmptyState
      icon={<MessageCircle className="h-6 w-6" />}
      title={t('chat.noConversations')}
      description={t('chat.selectConversation')}
      action={onCreateNew ? { label: t('chat.newChat'), onClick: onCreateNew } : undefined}
    />
  );
});

export const NoMessages = memo(function NoMessages() {
  const { t } = useI18n();
  return <EmptyState icon={<Inbox className="h-6 w-6" />} title={t('chat.noMessages')} description={t('chat.typeMessage')} />;
});

export const NoSearchResults = memo(function NoSearchResults() {
  const { t } = useI18n();
  return <EmptyState icon={<Search className="h-6 w-6" />} title={t('common.noResults')} description={t('chat.searchPlaceholder')} />;
});

export const NoPinnedMessages = memo(function NoPinnedMessages() {
  const { t } = useI18n();
  return <EmptyState icon={<Pin className="h-6 w-6" />} title={t('chat.noPinnedMessages')} />;
});

export const ConnectionLost = memo(function ConnectionLost({ onRetry }: { onRetry?: () => void }) {
  const { t } = useI18n();
  return (
    <EmptyState
      icon={<Unplug className="h-6 w-6" />}
      title={t('errors.connectionLost')}
      description={t('errors.reconnecting')}
      action={onRetry ? { label: t('common.retry'), onClick: onRetry } : undefined}
    />
  );
});

export const ErrorState = memo(function ErrorState({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  const { t } = useI18n();
  return (
    <EmptyState
      icon={<TriangleAlert className="h-6 w-6" />}
      title={t('common.error')}
      description={message || t('errors.serverError')}
      action={onRetry ? { label: t('common.retry'), onClick: onRetry } : undefined}
    />
  );
});
