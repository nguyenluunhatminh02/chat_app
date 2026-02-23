import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { MessageSkeleton, ConversationSkeleton, MessageListSkeleton, ConversationListSkeleton } from './skeleton';

describe('Skeleton Components', () => {
  describe('MessageSkeleton', () => {
    it('should render default message skeleton', () => {
      const { container } = render(<MessageSkeleton />);
      // Should have the animate-pulse class
      const skeletonEl = container.querySelector('.animate-pulse');
      expect(skeletonEl).toBeTruthy();
    });

    it('should have pulse animation elements', () => {
      const { container } = render(<MessageSkeleton />);
      const pulseElements = container.querySelectorAll('.animate-pulse');
      expect(pulseElements.length).toBeGreaterThan(0);
    });
  });

  describe('ConversationSkeleton', () => {
    it('should render conversation skeleton', () => {
      const { container } = render(<ConversationSkeleton />);
      expect(container.querySelector('.animate-pulse')).toBeTruthy();
    });
  });

  describe('MessageListSkeleton', () => {
    it('should render correct number of skeletons', () => {
      const { container } = render(<MessageListSkeleton count={5} />);
      // Each MessageSkeleton has the data-testid or wrapper, count top-level children
      const wrapper = container.firstElementChild;
      expect(wrapper?.children.length).toBe(5);
    });

    it('should default to 6 skeletons', () => {
      const { container } = render(<MessageListSkeleton />);
      const wrapper = container.firstElementChild;
      expect(wrapper?.children.length).toBe(6);
    });
  });

  describe('ConversationListSkeleton', () => {
    it('should render correct number of skeletons', () => {
      const { container } = render(<ConversationListSkeleton count={3} />);
      const wrapper = container.firstElementChild;
      expect(wrapper?.children.length).toBe(3);
    });
  });
});
