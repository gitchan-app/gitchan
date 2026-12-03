import { type FC, type MouseEvent, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { GitPullRequestIcon, IssueOpenedIcon } from '@primer/octicons-react';
import { Button, Stack } from '@primer/react';

import { useAppContext } from '../../context/App';
import {
  type Account,
  type GitifyError,
  type GitifyNotification,
  Size,
} from '../../types';
import { getTokenAuthorizationSettingsUrl } from '../../utils/api/sso';
import { hasMultipleAccounts } from '../../utils/auth/utils';
import { cn } from '../../utils/cn';
import { openExternalLink } from '../../utils/comms';
import { getChevronDetails } from '../../utils/helpers';
import {
  openAccountProfile,
  openGitHubIssues,
  openGitHubPulls,
} from '../../utils/links';
import {
  groupNotificationsByRepository,
  isGroupByRepository,
} from '../../utils/notifications/group';
import { AllRead } from '../AllRead';
import { AvatarWithFallback } from '../avatars/AvatarWithFallback';
import { Oops } from '../Oops';
import { HoverButton } from '../primitives/HoverButton';
import { HoverGroup } from '../primitives/HoverGroup';
import { NotificationRow } from './NotificationRow';
import { RepositoryNotifications } from './RepositoryNotifications';

interface AccountNotificationsProps {
  account: Account;
  notifications: GitifyNotification[];
  error: GitifyError | null;
  showAccountHeader: boolean;
  ssoHiddenOrganizationCount?: number;
}

export const AccountNotifications: FC<AccountNotificationsProps> = (
  props: AccountNotificationsProps,
) => {
  const { account, showAccountHeader, notifications } = props;

  const { auth, settings } = useAppContext();
  const { t } = useTranslation();

  const [showAccountNotifications, setShowAccountNotifications] =
    useState(true);

  const sortedNotifications = useMemo(
    () => [...notifications].sort((a, b) => a.order - b.order),
    [notifications],
  );

  const groupedNotifications = useMemo(() => {
    const map = groupNotificationsByRepository(sortedNotifications);

    return Array.from(map.entries());
  }, [sortedNotifications]);

  const hasNotifications = useMemo(
    () => notifications.length > 0,
    [notifications],
  );

  const actionToggleAccountNotifications = () => {
    setShowAccountNotifications(!showAccountNotifications);
  };

  const Chevron = getChevronDetails(
    hasNotifications,
    showAccountNotifications,
    'account',
  );

  return (
    <>
      {showAccountHeader && (
        <Stack
          className={cn(
            'group relative pr-1 py-0.5',
            props.error ? 'bg-gitify-account-error' : 'bg-gitify-account-rest',
          )}
          direction="horizontal"
          onClick={actionToggleAccountNotifications}
        >
          <Button
            alignContent="center"
            count={notifications.length}
            data-testid="account-profile"
            onClick={(event: MouseEvent<HTMLElement>) => {
              // Don't trigger onClick of parent element.
              event.stopPropagation();
              openAccountProfile(account);
            }}
            title={t('accounts.openProfile')}
            variant="invisible"
          >
            <AvatarWithFallback
              alt={account.user.login}
              name={`@${account.user.login}`}
              size={Size.MEDIUM}
              src={account.user.avatar}
            />
          </Button>

          <HoverGroup bgColor="group-hover:bg-gitify-account-rest">
            <HoverButton
              action={() => openGitHubIssues(account.hostname)}
              icon={IssueOpenedIcon}
              label={t('common.myIssues')}
              testid="account-issues"
            />

            <HoverButton
              action={() => openGitHubPulls(account.hostname)}
              icon={GitPullRequestIcon}
              label={t('common.myPullRequests')}
              testid="account-pull-requests"
            />

            <HoverButton
              action={actionToggleAccountNotifications}
              icon={Chevron.icon}
              label={Chevron.label}
              testid="account-toggle"
            />
          </HoverGroup>
        </Stack>
      )}

      {showAccountNotifications && (
        <>
          {!props.error && (props.ssoHiddenOrganizationCount ?? 0) > 0 && (
            <Stack
              align="center"
              className="px-3 py-1 text-xs"
              data-testid="account-sso-notice"
              direction="horizontal"
              justify="space-between"
            >
              <span>
                {t('notifications.ssoHiddenOrganizations', {
                  count: props.ssoHiddenOrganizationCount,
                })}
              </span>
              <Button
                onClick={() =>
                  openExternalLink(getTokenAuthorizationSettingsUrl(account))
                }
                size="small"
              >
                {t('notifications.ssoHiddenOrganizationsAction')}
              </Button>
            </Stack>
          )}

          {props.error && (
            <Oops error={props.error} fullHeight={!hasMultipleAccounts(auth)} />
          )}

          {!hasNotifications && !props.error && <AllRead fullHeight={false} />}

          {isGroupByRepository(settings)
            ? groupedNotifications.map(([repoSlug, repoNotifications]) => (
                <RepositoryNotifications
                  key={repoSlug}
                  repoName={repoSlug}
                  repoNotifications={repoNotifications}
                />
              ))
            : sortedNotifications.map((notification) => (
                <NotificationRow
                  key={notification.id}
                  notification={notification}
                />
              ))}
        </>
      )}
    </>
  );
};
