import type { FC } from 'react';
import { useTranslation } from 'react-i18next';

import {
  DependabotIcon,
  FeedPersonIcon,
  OrganizationIcon,
  PersonIcon,
} from '@primer/octicons-react';
import { Stack, Text } from '@primer/react';

import { Size } from '../../types';
import { userTypeFilter } from '../../utils/notifications/filters';
import { FilterSection } from './FilterSection';

export const UserTypeFilter: FC = () => {
  const { t } = useTranslation();

  return (
    <FilterSection
      filter={userTypeFilter}
      filterSetting="filterUserTypes"
      icon={FeedPersonIcon}
      id="filter-user-types"
      layout="horizontal"
      title={t('filters.userType.title')}
      tooltip={
        <Stack direction="vertical" gap="condensed">
          <Text>{t('filters.userType.tooltip')}</Text>
          <div className="pl-4">
            <Stack direction="vertical" gap="condensed">
              <Stack direction="horizontal" gap="condensed">
                <PersonIcon size={Size.SMALL} />
                {t('filters.userType.user')}
              </Stack>
              <Stack direction="horizontal" gap="condensed">
                <DependabotIcon size={Size.SMALL} />
                {t('filters.userType.botDescription')}
              </Stack>
              <Stack direction="horizontal" gap="condensed">
                <OrganizationIcon size={Size.SMALL} />
                {t('filters.userType.organization')}
              </Stack>
            </Stack>
          </div>
        </Stack>
      }
    />
  );
};
