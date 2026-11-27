import type { FC, MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { RelativeTime, Stack, Text } from '@primer/react';

import { type GitifyNotification, Opacity, Size } from '../../types';
import { cn } from '../../utils/cn';
import { openUserProfile } from '../../utils/links';
import { createNotificationHandler } from '../../utils/notifications/handlers';
import { getReasonDetails } from '../../utils/reason';
import { AvatarWithFallback } from '../avatars/AvatarWithFallback';
import { MetricGroup } from '../metrics/MetricGroup';

interface NotificationFooterProps {
  notification: GitifyNotification;
}

export const NotificationFooter: FC<NotificationFooterProps> = ({
  notification,
}: NotificationFooterProps) => {
  // Subscribes this component to `languageChanged` so the reason pill below
  // re-renders when the language changes.
  useTranslation();
  const handler = createNotificationHandler(notification);
  const reasonDetails = getReasonDetails(notification.reason.code);

  return (
    <Stack
      align="center"
      className={cn('text-xs', Opacity.MEDIUM)}
      direction="horizontal"
      gap="condensed"
      wrap="wrap"
    >
      {notification.subject.user ? (
        <button
          data-testid="view-profile"
          onClick={(event: MouseEvent<HTMLElement>) => {
            // Don't trigger onClick of parent element.
            event.stopPropagation();
            openUserProfile(notification.subject.user);
          }}
          title={notification.subject.user.login}
          type="button"
        >
          <AvatarWithFallback
            alt={notification.subject.user.login}
            size={Size.SMALL}
            src={notification.subject.user.avatarUrl}
            userType={notification.subject.user.type}
          />
        </button>
      ) : (
        <AvatarWithFallback
          size={Size.SMALL}
          userType={handler.defaultUserType()}
        />
      )}

      <Stack direction="horizontal" gap="none">
        <Text className="pr-1" title={reasonDetails.description}>
          {reasonDetails.title}
        </Text>
        <RelativeTime datetime={notification.updatedAt} />
      </Stack>

      <MetricGroup notification={notification} />
    </Stack>
  );
};
