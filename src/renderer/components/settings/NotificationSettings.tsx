import { type FC, type MouseEvent, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  BellIcon,
  CheckIcon,
  CommentIcon,
  DashIcon,
  GitPullRequestIcon,
  IssueOpenedIcon,
  MilestoneIcon,
  PlusIcon,
  SyncIcon,
  TagIcon,
} from '@primer/octicons-react';
import { Button, ButtonGroup, IconButton, Stack, Text } from '@primer/react';

import { formatDuration, millisecondsToMinutes } from 'date-fns';

import { APPLICATION } from '../../../shared/constants';

import { Constants } from '../../constants';
import { useAppContext } from '../../context/App';
import { FetchType, GroupBy, Size } from '../../types';
import { openGitHubParticipatingDocs } from '../../utils/links';
import { Checkbox } from '../fields/Checkbox';
import { FieldLabel } from '../fields/FieldLabel';
import { RadioGroup } from '../fields/RadioGroup';
import { Title } from '../primitives/Title';

export const NotificationSettings: FC = () => {
  const { settings, updateSetting } = useAppContext();
  const { t } = useTranslation();
  const [fetchInterval, setFetchInterval] = useState<number>(
    settings.fetchInterval,
  );

  useEffect(() => {
    setFetchInterval(settings.fetchInterval);
  }, [settings.fetchInterval]);

  return (
    <fieldset>
      <Title icon={BellIcon}>{t('settings.notifications.title')}</Title>

      <Stack direction="vertical" gap="condensed">
        <RadioGroup
          label={t('settings.notifications.groupBy')}
          name="groupBy"
          onChange={(evt) => {
            updateSetting('groupBy', evt.target.value as GroupBy);
          }}
          options={[
            {
              label: t('settings.notifications.groupByRepository'),
              value: GroupBy.REPOSITORY,
            },
            {
              label: t('settings.notifications.groupByDate'),
              value: GroupBy.DATE,
            },
          ]}
          tooltip={
            <Stack direction="vertical" gap="condensed">
              <Text>{t('settings.notifications.groupByDescription')}</Text>
              <Text>
                <Text as="strong">
                  {t('settings.notifications.groupByRepository')}
                </Text>{' '}
                {t('settings.notifications.groupByRepositoryDescription')}
              </Text>
              <Text>
                <Text as="strong">
                  {t('settings.notifications.groupByDate')}
                </Text>{' '}
                {t('settings.notifications.groupByDateDescription')}
              </Text>
            </Stack>
          }
          value={settings.groupBy}
        />

        <RadioGroup
          label={t('settings.notifications.fetchType')}
          name="fetchType"
          onChange={(evt) => {
            updateSetting('fetchType', evt.target.value as FetchType);
          }}
          options={[
            {
              label: t('settings.notifications.fetchTypeInterval'),
              value: FetchType.INTERVAL,
            },
            {
              label: t('settings.notifications.fetchTypeInactivity'),
              value: FetchType.INACTIVITY,
            },
          ]}
          tooltip={
            <Stack direction="vertical" gap="condensed">
              <Text>{t('settings.notifications.fetchTypeDescription')}</Text>
              <Text>
                <Text as="strong">
                  {t('settings.notifications.fetchTypeInterval')}
                </Text>{' '}
                {t('settings.notifications.fetchTypeIntervalDescription')}
              </Text>
              <Text>
                <Text as="strong">
                  {t('settings.notifications.fetchTypeInactivity')}
                </Text>{' '}
                {t('settings.notifications.fetchTypeInactivityDescription', {
                  appName: APPLICATION.NAME,
                })}
              </Text>
            </Stack>
          }
          value={settings.fetchType}
        />

        <Stack
          align="center"
          className="text-sm"
          direction="horizontal"
          gap="condensed"
        >
          <FieldLabel
            id="fetchInterval-label"
            label={t('settings.notifications.fetchInterval')}
            name="fetchInterval"
          />

          <ButtonGroup
            aria-labelledby="fetchInterval-label"
            className="ml-2"
            role="group"
          >
            <IconButton
              aria-label={t('settings.notifications.decreaseInterval')}
              data-testid="settings-fetch-interval-decrease"
              icon={DashIcon}
              onClick={() => {
                const newInterval = Math.max(
                  fetchInterval -
                    Constants.FETCH_NOTIFICATIONS_INTERVAL_STEP_MS,
                  Constants.MIN_FETCH_NOTIFICATIONS_INTERVAL_MS,
                );

                if (newInterval !== fetchInterval) {
                  setFetchInterval(newInterval);
                  updateSetting('fetchInterval', newInterval);
                }
              }}
              size="small"
              unsafeDisableTooltip={true}
            />

            <Button
              aria-label={t('settings.notifications.intervalValue')}
              disabled
              size="small"
            >
              {formatDuration({
                minutes: millisecondsToMinutes(fetchInterval),
              })}
            </Button>

            <IconButton
              aria-label={t('settings.notifications.increaseInterval')}
              data-testid="settings-fetch-interval-increase"
              icon={PlusIcon}
              onClick={() => {
                const newInterval = Math.min(
                  fetchInterval +
                    Constants.FETCH_NOTIFICATIONS_INTERVAL_STEP_MS,
                  Constants.MAX_FETCH_NOTIFICATIONS_INTERVAL_MS,
                );

                if (newInterval !== fetchInterval) {
                  setFetchInterval(newInterval);
                  updateSetting('fetchInterval', newInterval);
                }
              }}
              size="small"
              unsafeDisableTooltip={true}
            />

            <IconButton
              aria-label={t('settings.notifications.resetInterval')}
              data-testid="settings-fetch-interval-reset"
              icon={SyncIcon}
              onClick={() => {
                setFetchInterval(
                  Constants.DEFAULT_FETCH_NOTIFICATIONS_INTERVAL_MS,
                );
                updateSetting(
                  'fetchInterval',
                  Constants.DEFAULT_FETCH_NOTIFICATIONS_INTERVAL_MS,
                );
              }}
              size="small"
              unsafeDisableTooltip={true}
              variant="danger"
            />
          </ButtonGroup>
        </Stack>

        <Checkbox
          checked={settings.fetchAllNotifications}
          label={t('settings.notifications.fetchAll')}
          name="fetchAllNotifications"
          onChange={(evt) =>
            updateSetting('fetchAllNotifications', evt.target.checked)
          }
          tooltip={
            <Stack direction="vertical" gap="condensed">
              <Text>
                {t('settings.notifications.fetchAllDescription', {
                  appName: APPLICATION.NAME,
                })}
              </Text>
              <Text>
                {t('settings.notifications.fetchAllFirstPageDescription', {
                  appName: APPLICATION.NAME,
                })}
              </Text>
            </Stack>
          }
        />

        <Checkbox
          checked={settings.detailedNotifications}
          label={t('settings.notifications.fetchDetailed')}
          name="detailedNotifications"
          onChange={(evt) =>
            updateSetting('detailedNotifications', evt.target.checked)
          }
          tooltip={
            <Stack direction="vertical" gap="condensed">
              <Text>
                {t('settings.notifications.fetchDetailedDescription')}
              </Text>
              <Text>
                {t('settings.notifications.fetchDetailedUncheckedDescription', {
                  appName: APPLICATION.NAME,
                })}
              </Text>
              <Text className="text-gitify-caution">
                {t('settings.notifications.fetchDetailedWarning')}
              </Text>
            </Stack>
          }
        />

        <div className="pl-6" hidden={!settings.detailedNotifications}>
          <Stack direction="vertical" gap="condensed">
            <Checkbox
              checked={settings.showPills}
              label={t('settings.notifications.showMetricPills')}
              name="showPills"
              onChange={(evt) => updateSetting('showPills', evt.target.checked)}
              tooltip={
                <Stack direction="vertical" gap="condensed">
                  <Text>
                    {t('settings.notifications.showMetricPillsDescription')}
                  </Text>
                  <div className="pl-2">
                    <Stack direction="vertical" gap="none">
                      <Stack direction="horizontal" gap="condensed">
                        <IssueOpenedIcon size={Size.SMALL} />
                        {t(
                          'settings.notifications.showMetricPillsItems.linkedIssues',
                        )}
                      </Stack>
                      <Stack direction="horizontal" gap="condensed">
                        <CheckIcon size={Size.SMALL} />
                        {t(
                          'settings.notifications.showMetricPillsItems.reviews',
                        )}
                      </Stack>
                      <Stack direction="horizontal" gap="condensed">
                        <CommentIcon size={Size.SMALL} />
                        {t(
                          'settings.notifications.showMetricPillsItems.comments',
                        )}
                      </Stack>
                      <Stack direction="horizontal" gap="condensed">
                        <TagIcon size={Size.SMALL} />
                        {t(
                          'settings.notifications.showMetricPillsItems.labels',
                        )}
                      </Stack>
                      <Stack direction="horizontal" gap="condensed">
                        <MilestoneIcon size={Size.SMALL} />
                        {t(
                          'settings.notifications.showMetricPillsItems.milestones',
                        )}
                      </Stack>
                    </Stack>
                  </div>
                </Stack>
              }
            />

            <Checkbox
              checked={settings.showNumber}
              label={t('settings.notifications.showGitHubNumber')}
              name="showNumber"
              onChange={(evt) =>
                updateSetting('showNumber', evt.target.checked)
              }
              tooltip={
                <Stack direction="vertical" gap="condensed">
                  <Text>
                    {t('settings.notifications.showGitHubNumberDescription')}
                  </Text>
                  <div className="pl-2">
                    <Stack direction="vertical" gap="none">
                      <Stack direction="horizontal" gap="condensed">
                        <CommentIcon size={Size.SMALL} />
                        {t(
                          'settings.notifications.showGitHubNumberItems.discussion',
                        )}
                      </Stack>
                      <Stack direction="horizontal" gap="condensed">
                        <IssueOpenedIcon size={Size.SMALL} />
                        {t(
                          'settings.notifications.showGitHubNumberItems.issue',
                        )}
                      </Stack>
                      <Stack direction="horizontal" gap="condensed">
                        <GitPullRequestIcon size={Size.SMALL} />
                        {t(
                          'settings.notifications.showGitHubNumberItems.pullRequest',
                        )}
                      </Stack>
                    </Stack>
                  </div>
                </Stack>
              }
            />
          </Stack>
        </div>

        <Checkbox
          checked={settings.participating}
          label={t('settings.notifications.fetchParticipating')}
          name="showOnlyParticipating"
          onChange={(evt) => updateSetting('participating', evt.target.checked)}
          tooltip={
            <Stack direction="vertical" gap="condensed">
              <Text>
                {t('settings.notifications.fetchParticipatingDescription')}
              </Text>
              <Text>
                {t(
                  'settings.notifications.fetchParticipatingUncheckedDescription',
                  { appName: APPLICATION.NAME },
                )}
              </Text>
              <button
                className="text-gitify-link cursor-pointer text-left"
                data-testid="settings-participating-docs"
                onClick={(event: MouseEvent<HTMLElement>) => {
                  // Don't trigger onClick of parent element.
                  event.stopPropagation();
                  openGitHubParticipatingDocs();
                }}
                title={t('settings.notifications.officialDocsTitle')}
                type="button"
              >
                {t('settings.notifications.officialDocs')}
              </button>
            </Stack>
          }
        />

        <Checkbox
          checked={settings.markAsDoneOnOpen}
          label={t('settings.notifications.markDoneOnOpen')}
          name="markAsDoneOnOpen"
          onChange={(evt) =>
            updateSetting('markAsDoneOnOpen', evt.target.checked)
          }
          tooltip={
            <Stack direction="vertical" gap="condensed">
              <Text>
                {t('settings.notifications.markDoneOnOpenDescription')}
              </Text>
              <Text>{t('settings.notifications.markDoneSupport')}</Text>
            </Stack>
          }
        />

        <Checkbox
          checked={settings.markAsDoneOnUnsubscribe}
          label={t('settings.notifications.markDoneOnUnsubscribe')}
          name="markAsDoneOnUnsubscribe"
          onChange={(evt) =>
            updateSetting('markAsDoneOnUnsubscribe', evt.target.checked)
          }
          tooltip={
            <Stack direction="vertical" gap="condensed">
              <Text>
                {t('settings.notifications.markDoneOnUnsubscribeDescription')}
              </Text>
              <Text>{t('settings.notifications.markDoneSupport')}</Text>
            </Stack>
          }
        />

        <Checkbox
          checked={settings.delayNotificationState}
          label={t('settings.notifications.delayState')}
          name="delayNotificationState"
          onChange={(evt) =>
            updateSetting('delayNotificationState', evt.target.checked)
          }
          tooltip={
            <Text>
              {t('settings.notifications.delayStateDescription', {
                appName: APPLICATION.NAME,
              })}
            </Text>
          }
        />
      </Stack>
    </fieldset>
  );
};
