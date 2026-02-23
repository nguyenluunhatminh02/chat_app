import { formatTime } from '../../utils/helpers';
import { LoadingSpinner } from '../ui/loading-spinner';
import { Button } from '../ui/button';
import type { SearchHit } from '../../hooks/useSearch';
import { DevBoundary } from '../DevTools';

interface SearchResultsProps {
  loading: boolean;
  results: SearchHit[];
  total: number;
  error: string;
  onJumpToMessage: (hit: SearchHit) => void;
  onLoadMore?: () => void;
  hasMore?: boolean;
}

export function SearchResults({
  loading,
  results,
  total,
  error,
  onJumpToMessage,
  onLoadMore,
  hasMore = false,
}: SearchResultsProps) {
  if (loading && results.length === 0) {
    return (
      <div className="flex items-center justify-center p-8">
        <LoadingSpinner />
        <span className="ml-2 text-sm text-muted-foreground">Searching...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 text-center text-destructive text-sm">
        <p>Search failed: {error}</p>
      </div>
    );
  }

  if (results.length === 0 && !loading) {
    return (
      <div className="p-8 text-center text-muted-foreground">
        <p className="font-medium">No messages found</p>
        <p className="text-xs mt-1">Try different keywords</p>
      </div>
    );
  }

  return (
    <DevBoundary 
              name="SearchResult" 
              filePath="src/components/chat/SearchResult.tsx"
            >
    <div className="max-h-96 overflow-y-auto">
      <div className="p-3 border-b border-border bg-muted/50 text-xs text-muted-foreground">
        Found {total} result{total !== 1 ? 's' : ''}
      </div>
      
      <div className="divide-y divide-border">
        {results.map((hit) => (
          <div
            key={hit.id}
            className="p-3 hover:bg-accent cursor-pointer transition-colors"
            onClick={() => onJumpToMessage(hit)}
          >
            <div className="flex items-start justify-between">
              <div className="flex-1 min-w-0">
                <p 
                  className="text-sm text-foreground mb-1"
                  dangerouslySetInnerHTML={{ 
                    __html: (hit.content || '').replace(
                      /\*\*(.*?)\*\*/g, 
                      '<mark class="bg-primary/20 text-primary px-0.5 rounded">$1</mark>'
                    )
                  }}
                />
                <div className="flex items-center text-xs text-muted-foreground space-x-2">
                  <span>{formatTime(hit.createdAt)}</span>
                </div>
              </div>
              
              <Button
                variant="ghost"
                size="sm"
                className="ml-2 text-xs h-6 px-2"
                onClick={(e) => {
                  e.stopPropagation();
                  onJumpToMessage(hit);
                }}
              >
                Jump →
              </Button>
            </div>
          </div>
        ))}
      </div>

      {hasMore && (
        <div className="p-3 border-t border-border bg-muted/30 text-center">
          <Button
            variant="outline"
            size="sm"
            onClick={onLoadMore}
            disabled={loading}
          >
            {loading ? <LoadingSpinner size="sm" /> : 'Load More'}
          </Button>
        </div>
      )}
    </div>
    </DevBoundary>
  );
}