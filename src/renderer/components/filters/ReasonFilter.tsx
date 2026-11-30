import type { FC } from 'react';
import { useTranslation } from 'react-i18next';

import { NoteIcon } from '@primer/octicons-react';
import { Text } from '@primer/react';

import { reasonFilter } from '../../utils/notifications/filters';
import { FilterSection } from './FilterSection';

export const ReasonFilter: FC = () => {
  const { t } = useTranslation();

  return (
    <FilterSection
      filter={reasonFilter}
      filterSetting="filterReasons"
      icon={NoteIcon}
      id="filter-reasons"
      title={t('filters.reason.title')}
      tooltip={<Text>{t('filters.reason.tooltip')}</Text>}
    />
  );
};
