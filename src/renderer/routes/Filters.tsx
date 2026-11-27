import type { FC } from 'react';
import { useTranslation } from 'react-i18next';

import { FilterIcon, FilterRemoveIcon } from '@primer/octicons-react';
import { Button, Stack, Tooltip } from '@primer/react';

import { ReasonFilter } from '../components/filters/ReasonFilter';
import { SearchFilter } from '../components/filters/SearchFilter';
import { StateFilter } from '../components/filters/StateFilter';
import { SubjectTypeFilter } from '../components/filters/SubjectTypeFilter';
import { UserTypeFilter } from '../components/filters/UserTypeFilter';
import { Contents } from '../components/layout/Contents';
import { Page } from '../components/layout/Page';
import { Footer } from '../components/primitives/Footer';
import { Header } from '../components/primitives/Header';
import { useAppContext } from '../context/App';

export const FiltersRoute: FC = () => {
  const { clearFilters } = useAppContext();
  const { t } = useTranslation();

  return (
    <Page testId="filters">
      <Header fetchOnBack icon={FilterIcon}>
        {t('filters.title')}
      </Header>

      <Contents paddingBottom>
        <Stack direction="vertical" gap="spacious">
          <SearchFilter />
          <UserTypeFilter />
          <SubjectTypeFilter />
          <StateFilter />
          <ReasonFilter />
        </Stack>
      </Contents>

      <Footer justify="end">
        <Tooltip direction="n" text={t('filters.clearAllFilters')}>
          <Button
            data-testid="filters-clear"
            leadingVisual={FilterRemoveIcon}
            onClick={clearFilters}
          >
            {t('filters.clearFilters')}
          </Button>
        </Tooltip>
      </Footer>
    </Page>
  );
};
