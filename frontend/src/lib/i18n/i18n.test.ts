import { describe, it, expect, beforeEach } from 'vitest';
import { useI18n } from './index';

describe('i18n', () => {
  beforeEach(() => {
    // Reset store state before each test
    useI18n.setState({ locale: 'en' });
  });

  it('should default to English locale', () => {
    const state = useI18n.getState();
    expect(state.locale).toBe('en');
  });

  it('should change locale', () => {
    const { setLocale } = useI18n.getState();
    setLocale('vi');
    expect(useI18n.getState().locale).toBe('vi');
  });

  it('should return correct translation for English', () => {
    const { t } = useI18n.getState();
    expect(t('common.loading')).toBe('Loading...');
    expect(t('auth.welcomeBack')).toBe('Welcome Back');
    expect(t('chat.title')).toBe('Chats');
  });

  it('should return correct translation for Vietnamese', () => {
    useI18n.setState({ locale: 'vi' });
    const { t } = useI18n.getState();
    expect(t('common.loading')).toBe('Đang tải...');
    expect(t('auth.welcomeBack')).toBe('Chào mừng trở lại');
  });

  it('should return correct translation for Japanese', () => {
    useI18n.setState({ locale: 'ja' });
    const { t } = useI18n.getState();
    expect(t('common.loading')).toBe('読み込み中...');
    expect(t('auth.welcomeBack')).toBe('おかえりなさい');
  });

  it('should return correct translation for Korean', () => {
    useI18n.setState({ locale: 'ko' });
    const { t } = useI18n.getState();
    expect(t('common.loading')).toBe('로딩 중...');
    expect(t('auth.welcomeBack')).toBe('다시 오신 것을 환영해요');
  });

  it('should return correct translation for Chinese', () => {
    useI18n.setState({ locale: 'zh' });
    const { t } = useI18n.getState();
    expect(t('common.loading')).toBe('加载中...');
    expect(t('auth.welcomeBack')).toBe('欢迎回来');
  });

  it('should return key path when translation is missing', () => {
    const { t } = useI18n.getState();
    expect(t('nonexistent.key' as never)).toBe('nonexistent.key');
  });

  it('should persist locale changes across getState calls', () => {
    useI18n.getState().setLocale('ko');
    expect(useI18n.getState().locale).toBe('ko');
    expect(useI18n.getState().t('common.online')).toBe('온라인');
  });

  it('should support all 5 locales', () => {
    const locales = ['en', 'vi', 'ja', 'ko', 'zh'] as const;
    locales.forEach(loc => {
      useI18n.setState({ locale: loc });
      const { t } = useI18n.getState();
      // Every locale should have common.loading
      expect(t('common.loading')).toBeTruthy();
      expect(t('common.loading')).not.toBe('common.loading'); // should not return key
    });
  });
});
