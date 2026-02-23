import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { EmptyState, NoConversations, NoMessages, NoSearchResults, ConnectionLost } from './empty-state';

// Mock useI18n
vi.mock('../../lib/i18n', () => ({
  useI18n: () => ({
    t: (key: string) => {
      const translations: Record<string, string> = {
        'chat.noConversations': 'No conversations yet',
        'chat.noMessages': 'No messages yet',
        'common.noResults': 'No results found',
        'errors.connectionLost': 'Connection lost',
        'errors.reconnecting': 'Reconnecting...',
        'common.retry': 'Retry',
        'common.create': 'Create',
        'chat.newChat': 'New Chat',
      };
      return translations[key] || key;
    },
    locale: 'en',
    setLocale: () => {},
  }),
}));

describe('EmptyState Components', () => {
  describe('EmptyState', () => {
    it('should render icon, title and description', () => {
      render(
        <EmptyState
          icon="🔍"
          title="Test Title"
          description="Test description"
        />
      );
      
      expect(screen.getByText('🔍')).toBeInTheDocument();
      expect(screen.getByText('Test Title')).toBeInTheDocument();
      expect(screen.getByText('Test description')).toBeInTheDocument();
    });

    it('should render action button when provided', () => {
      const onClick = vi.fn();
      render(
        <EmptyState
          icon="📝"
          title="Title"
          action={{ label: 'Click me', onClick }}
        />
      );

      const button = screen.getByText('Click me');
      expect(button).toBeInTheDocument();
    });
  });

  describe('NoConversations', () => {
    it('should render', () => {
      render(<NoConversations />);
      expect(screen.getByText('💬')).toBeInTheDocument();
    });
  });

  describe('NoMessages', () => {
    it('should render', () => {
      render(<NoMessages />);
      expect(screen.getByText('✨')).toBeInTheDocument();
    });
  });

  describe('NoSearchResults', () => {
    it('should render with search query', () => {
      render(<NoSearchResults />);
      expect(screen.getByText('🔍')).toBeInTheDocument();
    });
  });

  describe('ConnectionLost', () => {
    it('should render', () => {
      render(<ConnectionLost />);
      expect(screen.getByText('🔌')).toBeInTheDocument();
    });
  });
});
