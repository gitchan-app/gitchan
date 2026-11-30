import i18n from '../../i18n';
import type { Reason } from '../../types';
import { REASON_TYPE_DETAILS } from '../reason';
import { getMascotMessage, getMascotMultipleMessage } from './mascot-messages';

/**
 * Derived from the app's own reason source so a new GitHub reason cannot be
 * added without also adding its mascot message.
 */
const ALL_REASONS = Object.keys(REASON_TYPE_DETAILS) as Reason[];

describe('renderer/utils/notifications/mascot-messages.ts', () => {
  afterEach(async () => {
    await i18n.changeLanguage('en');
  });

  describe('getMascotMessage', () => {
    it('should return a translated message for every reason', () => {
      for (const reason of ALL_REASONS) {
        const message = getMascotMessage(reason);

        // Not the raw i18n key and not the shared fallback message.
        expect(message).not.toContain('mascot.messages.');
        expect(message).not.toBe(i18n.t('mascot.messages.default'));
      }
    });

    it('should fall back to the default message for an unknown reason', () => {
      expect(getMascotMessage('not_a_reason' as Reason)).toBe(
        'You have a new notification! 📬',
      );
    });

    it('should translate into Korean', async () => {
      await i18n.changeLanguage('ko');

      expect(getMascotMessage('mention')).toBe(
        '누가 나를 멘션했어요! 확인해볼까요? 👋',
      );
    });

    it('should translate into Japanese', async () => {
      await i18n.changeLanguage('ja');

      expect(getMascotMessage('mention')).toBe(
        'あなたがメンションされました！ 👋',
      );
    });
  });

  describe('getMascotMultipleMessage', () => {
    it('should use the "few" bucket for 3 or fewer notifications', () => {
      expect(getMascotMultipleMessage(2)).toBe(
        'You have 2 notifications — take a look! 💕',
      );
      expect(getMascotMultipleMessage(3)).toContain('3');
    });

    it('should use the "some" bucket for 4 to 10 notifications', () => {
      expect(getMascotMultipleMessage(4)).toBe(
        '4 notifications piled up. Busy day! 😊',
      );
      expect(getMascotMultipleMessage(10)).toContain('10');
    });

    it('should use the "many" bucket above 10 notifications', () => {
      expect(getMascotMultipleMessage(11)).toBe(
        "Wow, 11 notifications! You're popular! ✨",
      );
    });

    it('should interpolate the count in Korean', async () => {
      await i18n.changeLanguage('ko');

      expect(getMascotMultipleMessage(2)).toBe(
        '2개의 알림이 있어요~ 확인해주세요! 💕',
      );
    });

    it('should interpolate the count in Japanese', async () => {
      await i18n.changeLanguage('ja');

      expect(getMascotMultipleMessage(20)).toBe(
        'わあ〜通知が 20 件！人気者ですね〜 ✨',
      );
    });
  });
});
