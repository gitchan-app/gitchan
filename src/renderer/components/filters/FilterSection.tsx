import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import type { Icon } from '@primer/octicons-react';
import { Stack, Text } from '@primer/react';

import { useAppContext } from '../../context/App';
import type { FilterSettingsState, FilterSettingsValue } from '../../types';
import type { Filter } from '../../utils/notifications/filters';
import { translateTypeDetails } from '../../utils/typeDetails';
import { Checkbox } from '../fields/Checkbox';
import { Title } from '../primitives/Title';
import { RequiresDetailedNotificationWarning } from './RequiresDetailedNotificationsWarning';

export interface FilterSectionProps<T extends FilterSettingsValue> {
  id: string;
  title: string;
  icon: Icon;
  filter: Filter<T>;
  filterSetting: keyof FilterSettingsState;
  tooltip?: ReactNode;
  layout?: 'horizontal' | 'vertical';
}

export const FilterSection = <T extends FilterSettingsValue>({
  id,
  title,
  icon,
  filter,
  filterSetting,
  tooltip,
  layout = 'vertical',
}: FilterSectionProps<T>) => {
  const { updateFilter, settings, notifications } = useAppContext();
  // Subscribes this component to `languageChanged` so the labels below,
  // resolved through `translateTypeDetails`, re-render on language switch.
  useTranslation();

  return (
    <fieldset id={id}>
      <Title
        icon={icon}
        tooltip={
          tooltip && (
            <>
              {tooltip}
              {filter.requiresDetailsNotifications && (
                <RequiresDetailedNotificationWarning />
              )}
            </>
          )
        }
      >
        {title}
      </Title>

      <Stack
        direction={layout}
        gap={layout === 'horizontal' ? 'normal' : 'condensed'}
      >
        {(Object.keys(filter.FILTER_TYPES) as T[])
          .sort((a, b) =>
            filter
              .getTypeDetails(a)
              .title.toLocaleLowerCase()
              .localeCompare(
                filter.getTypeDetails(b).title.toLocaleLowerCase(),
              ),
          )
          .map((type) => {
            const typeDetails = filter.getTypeDetails(type);
            // Stable English title: DOM `id`/`name`/`data-testid` and sort key.
            const typeTitle = typeDetails.title;
            const translated = translateTypeDetails(typeDetails);
            const typeDescription = translated.description;
            const isChecked = filter.isFilterSet(settings, type);
            const count = filter.getFilterCount(notifications, type);

            return (
              <Checkbox
                checked={isChecked}
                counter={count}
                disabled={
                  filter.requiresDetailsNotifications &&
                  !settings.detailedNotifications
                }
                key={type as string}
                label={translated.title}
                name={typeTitle}
                onChange={(evt) =>
                  updateFilter(filterSetting, type, evt.target.checked)
                }
                tooltip={
                  typeDescription ? <Text>{typeDescription}</Text> : null
                }
              />
            );
          })}
      </Stack>
    </fieldset>
  );
};
