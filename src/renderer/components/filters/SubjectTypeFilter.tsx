import type { FC } from 'react';
import { useTranslation } from 'react-i18next';

import { BellIcon } from '@primer/octicons-react';
import { Text } from '@primer/react';

import { subjectTypeFilter } from '../../utils/notifications/filters';
import { FilterSection } from './FilterSection';

export const SubjectTypeFilter: FC = () => {
  const { t } = useTranslation();

  return (
    <FilterSection
      filter={subjectTypeFilter}
      filterSetting="filterSubjectTypes"
      icon={BellIcon}
      id="filter-subject-type"
      title={t('filters.subjectType.title')}
      tooltip={<Text>{t('filters.subjectType.tooltip')}</Text>}
    />
  );
};
