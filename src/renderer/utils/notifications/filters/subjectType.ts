import type {
  AccountNotifications,
  GitifyNotification,
  SettingsState,
  SubjectType,
  TypeDetails,
} from '../../../types';
import type { Filter } from './types';

const SUBJECT_TYPE_DETAILS: Record<SubjectType, TypeDetails> = {
  CheckSuite: {
    title: 'Check Suite',
    titleKey: 'filters.subjectType.checkSuite',
  },
  Commit: {
    title: 'Commit',
    titleKey: 'filters.subjectType.commit',
  },
  Discussion: {
    title: 'Discussion',
    titleKey: 'filters.subjectType.discussion',
  },
  Issue: {
    title: 'Issue',
    titleKey: 'filters.subjectType.issue',
  },
  PullRequest: {
    title: 'Pull Request',
    titleKey: 'filters.subjectType.pullRequest',
  },
  Release: {
    title: 'Release',
    titleKey: 'filters.subjectType.release',
  },
  RepositoryDependabotAlertsThread: {
    title: 'Dependabot Alert',
    titleKey: 'filters.subjectType.dependabotAlert',
  },
  RepositoryInvitation: {
    title: 'Invitation',
    titleKey: 'filters.subjectType.invitation',
  },
  RepositoryVulnerabilityAlert: {
    title: 'Vulnerability Alert',
    titleKey: 'filters.subjectType.vulnerabilityAlert',
  },
  WorkflowRun: {
    title: 'Workflow Run',
    titleKey: 'filters.subjectType.workflowRun',
  },
};

export const subjectTypeFilter: Filter<SubjectType> = {
  FILTER_TYPES: SUBJECT_TYPE_DETAILS,

  requiresDetailsNotifications: false,

  getTypeDetails(subjectType: SubjectType): TypeDetails {
    return this.FILTER_TYPES[subjectType];
  },

  hasFilters(settings: SettingsState): boolean {
    return settings.filterSubjectTypes.length > 0;
  },

  isFilterSet(settings: SettingsState, subjectType: SubjectType): boolean {
    return settings.filterSubjectTypes.includes(subjectType);
  },

  getFilterCount(
    accountNotifications: AccountNotifications[],
    subjectType: SubjectType,
  ): number {
    return accountNotifications.reduce(
      (sum, account) =>
        sum +
        account.notifications.filter((n) =>
          this.filterNotification(n, subjectType),
        ).length,
      0,
    );
  },

  filterNotification(
    notification: GitifyNotification,
    subjectType: SubjectType,
  ): boolean {
    return notification.subject.type === subjectType;
  },
};
