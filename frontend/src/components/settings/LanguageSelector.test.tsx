import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { LanguageSelector } from './LanguageSelector';

describe('LanguageSelector', () => {
  it('should render full language selector', () => {
    render(<LanguageSelector />);
    
    expect(screen.getByText('English')).toBeInTheDocument();
    expect(screen.getByText('Tiếng Việt')).toBeInTheDocument();
    expect(screen.getByText('日本語')).toBeInTheDocument();
    expect(screen.getByText('한국어')).toBeInTheDocument();
    expect(screen.getByText('中文')).toBeInTheDocument();
  });

  it('should render compact mode with dropdown', () => {
    render(<LanguageSelector compact />);
    
    // In compact mode, should show current locale abbreviation
    expect(screen.getByText('EN')).toBeInTheDocument();
  });

  it('should open dropdown on click in compact mode', () => {
    render(<LanguageSelector compact />);
    
    const trigger = screen.getByText('EN');
    fireEvent.click(trigger);
    
    // Dropdown should show all languages
    expect(screen.getByText('English')).toBeInTheDocument();
    expect(screen.getByText('Tiếng Việt')).toBeInTheDocument();
  });

  it('should have all 5 language options in full mode', () => {
    render(<LanguageSelector />);
    
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(5);
  });
});
