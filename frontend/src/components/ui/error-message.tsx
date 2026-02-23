import { TriangleAlert } from 'lucide-react';
import { Button } from './button';
import { cn } from '../../lib/utils';

interface ErrorMessageProps {
  message: string;
  className?: string;
  onRetry?: () => void;
}

export function ErrorMessage({ message, className, onRetry }: ErrorMessageProps) {
  return (
    <div className={cn('rounded-lg border border-destructive/30 bg-destructive/5 p-4', className)}>
      <div className="flex items-start gap-3">
        <TriangleAlert className="mt-0.5 h-4 w-4 text-destructive" />
        <p className="flex-1 text-sm text-foreground">{message}</p>
        {onRetry && (
          <Button variant="outline" size="sm" onClick={onRetry}>
            Retry
          </Button>
        )}
      </div>
    </div>
  );
}
