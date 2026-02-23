import { useState, useEffect } from 'react';
import { Search, X } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/dialog';
import { Input } from '../ui/input';
import { Button } from '../ui/button';
import { SearchResults } from './SearchResults';
import { cn } from '../../lib/utils';
import type { SearchHit } from '../../hooks/useSearch';
import type { Conversation } from '../../types';
import { DevBoundary } from '../DevTools';

interface SearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSearch: (query: string, scope?: 'current' | 'all') => void;
  conversations: Conversation[];
  selectedConvId?: string | null;
  // Search results props
  searchLoading?: boolean;
  searchResults?: SearchHit[];
  searchTotal?: number;
  searchError?: string;
  onJumpToMessage?: (hit: SearchHit) => void;
}

export function SearchModal({ 
  isOpen, 
  onClose, 
  onSearch, 
  selectedConvId,
  searchLoading = false,
  searchResults = [],
  searchTotal = 0,
  searchError = '',
  onJumpToMessage,
}: SearchModalProps) {
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<'current' | 'all'>('current');

  useEffect(() => {
    if (isOpen) {
      const input = document.getElementById('search-input');
      setTimeout(() => input?.focus(), 100);
    }
  }, [isOpen]);

  // Auto search when typing (debounced)
  useEffect(() => {
    if (!isOpen || !query.trim()) return;
    
    const timer = setTimeout(() => {
      onSearch(query.trim(), scope);
    }, 500);

    return () => clearTimeout(timer);
  }, [query, scope, isOpen, onSearch]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        if (!isOpen) {
          // This will be handled by parent
        }
      }
    };

    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown);
      return () => document.removeEventListener('keydown', handleKeyDown);
    }
  }, [isOpen, onClose]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim()) {
      onSearch(query.trim(), scope);
    }
  };

  return (
    <DevBoundary 
      name="SearchModal" 
      filePath="src/components/chat/SearchModal.tsx"
    >
      <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="max-w-2xl max-h-[80vh] p-0 overflow-hidden">
          <DialogHeader className="px-5 py-4 border-b border-border">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 bg-primary/10 rounded-lg flex items-center justify-center">
                <Search className="w-4 h-4 text-primary" />
              </div>
              <DialogTitle>Search Messages</DialogTitle>
            </div>
          </DialogHeader>
          
          <div className="px-5 py-4 space-y-3 border-b border-border">
            <form onSubmit={handleSubmit} className="space-y-3">
              {/* Search Input */}
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                <Input
                  id="search-input"
                  type="text"
                  placeholder="Type to search messages..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="w-full pl-10 pr-9"
                />
                {query && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => setQuery('')}
                    className="absolute inset-y-0 right-0 mr-1 h-auto w-8 hover:bg-transparent text-muted-foreground hover:text-foreground"
                  >
                    <X className="w-3.5 h-3.5" />
                  </Button>
                )}
              </div>
              
              {/* Search Scope */}
              <div className="flex items-center gap-4 px-3 py-2.5 bg-muted/50 border border-border rounded-lg">
                <span className="text-xs font-medium text-muted-foreground">Search in:</span>
                <label className={cn(
                  'flex items-center gap-1.5 cursor-pointer text-xs font-medium',
                  !selectedConvId ? 'text-muted-foreground cursor-not-allowed' : 'text-foreground'
                )}>
                  <input
                    type="radio"
                    name="scope"
                    value="current"
                    checked={scope === 'current'}
                    onChange={(e) => setScope(e.target.value as 'current')}
                    disabled={!selectedConvId}
                    className="accent-primary"
                  />
                  This conversation
                </label>
                
                <label className="flex items-center gap-1.5 cursor-pointer text-xs font-medium text-foreground">
                  <input
                    type="radio"
                    name="scope"
                    value="all"
                    checked={scope === 'all'}
                    onChange={(e) => setScope(e.target.value as 'all')}
                    className="accent-primary"
                  />
                  All conversations
                </label>
              </div>
            </form>
          </div>
          
          {/* Search Results */}
          <div className="flex-1 overflow-hidden">
            {query.trim() && onJumpToMessage ? (
              <SearchResults
                loading={searchLoading}
                results={searchResults}
                total={searchTotal}
                error={searchError}
                onJumpToMessage={onJumpToMessage}
              />
            ) : (
              <div className="flex items-center justify-center h-48">
                <div className="text-center">
                  <div className="w-12 h-12 bg-muted rounded-xl flex items-center justify-center mx-auto mb-3">
                    <Search className="w-6 h-6 text-muted-foreground" />
                  </div>
                  <p className="text-sm font-medium text-foreground">Start typing to search messages</p>
                  <p className="text-xs text-muted-foreground mt-1">Search across all your conversations</p>
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </DevBoundary>
  );
}