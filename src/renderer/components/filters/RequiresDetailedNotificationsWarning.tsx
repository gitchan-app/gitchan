import type { FC } from 'react';
import { Trans } from 'react-i18next';

import { Text } from '@primer/react';

export const RequiresDetailedNotificationWarning: FC = () => (
  <Text className="text-gitify-caution">
    <Trans
      components={{ strong: <Text as="strong" /> }}
      i18nKey="filters.requiresDetailedNotifications"
    />
  </Text>
);
