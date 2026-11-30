import type { Reason, TypeDetails } from '../types';
import { translateTypeDetails } from './typeDetails';

/**
 * English reason table. Remains the data source for iteration order, sorting
 * and the stable `name` attributes rendered by the filter checkboxes. The
 * `titleKey` / `descriptionKey` entries are resolved at render time by
 * {@link getReasonDetails} so the visible strings follow the selected language.
 */
export const REASON_TYPE_DETAILS: Record<Reason, TypeDetails> = {
  approval_requested: {
    title: 'Approval Requested',
    description: 'You were requested to review and approve a deployment.',
    titleKey: 'filters.reason.approvalRequested',
    descriptionKey: 'filters.reason.approvalRequestedDescription',
  },
  assign: {
    title: 'Assigned',
    description: 'You were assigned to the issue.',
    titleKey: 'filters.reason.assigned',
    descriptionKey: 'filters.reason.assignedDescription',
  },
  author: {
    title: 'Authored',
    description: 'You created the thread.',
    titleKey: 'filters.reason.authored',
    descriptionKey: 'filters.reason.authoredDescription',
  },
  ci_activity: {
    title: 'Workflow Run Completed',
    description:
      'A GitHub Actions workflow run was triggered for your repository.',
    titleKey: 'filters.reason.ciActivity',
    descriptionKey: 'filters.reason.ciActivityDescription',
  },
  comment: {
    title: 'Commented',
    description: 'You commented on the thread.',
    titleKey: 'filters.reason.commented',
    descriptionKey: 'filters.reason.commentedDescription',
  },
  invitation: {
    title: 'Invitation Received',
    description: 'You accepted an invitation to contribute to the repository.',
    titleKey: 'filters.reason.invitationReceived',
    descriptionKey: 'filters.reason.invitationReceivedDescription',
  },
  manual: {
    title: 'Updated',
    description: 'You subscribed to the thread (via an issue or pull request).',
    titleKey: 'filters.reason.manual',
    descriptionKey: 'filters.reason.manualDescription',
  },
  member_feature_requested: {
    title: 'Member Feature Requested',
    description:
      'Organization members have requested to enable a feature such as Draft Pull Requests or Copilot.',
    titleKey: 'filters.reason.memberFeatureRequested',
    descriptionKey: 'filters.reason.memberFeatureRequestedDescription',
  },
  mention: {
    title: 'Mentioned',
    description: 'You were specifically @mentioned in the content.',
    titleKey: 'filters.reason.mentioned',
    descriptionKey: 'filters.reason.mentionedDescription',
  },
  review_requested: {
    title: 'Review Requested',
    description:
      "You, or a team you're a member of, were requested to review a pull request.",
    titleKey: 'filters.reason.reviewRequested',
    descriptionKey: 'filters.reason.reviewRequestedDescription',
  },
  security_advisory_credit: {
    title: 'Security Advisory Credit Received',
    description: 'You were credited for contributing to a security advisory.',
    titleKey: 'filters.reason.securityAdvisoryCredit',
    descriptionKey: 'filters.reason.securityAdvisoryCreditDescription',
  },
  security_alert: {
    title: 'Security Alert Received',
    description:
      'GitHub discovered a security vulnerability in your repository.',
    titleKey: 'filters.reason.securityAlert',
    descriptionKey: 'filters.reason.securityAlertDescription',
  },
  state_change: {
    title: 'State Changed',
    description:
      'You changed the thread state (for example, closing an issue or merging a pull request).',
    titleKey: 'filters.reason.stateChange',
    descriptionKey: 'filters.reason.stateChangeDescription',
  },
  subscribed: {
    title: 'Updated',
    description: "You're watching the repository.",
    titleKey: 'filters.reason.subscribed',
    descriptionKey: 'filters.reason.subscribedDescription',
  },
  team_mention: {
    title: 'Team Mentioned',
    description: 'You were on a team that was mentioned.',
    titleKey: 'filters.reason.teamMention',
    descriptionKey: 'filters.reason.teamMentionDescription',
  },
};

const UNKNOWN_REASON: TypeDetails = {
  title: 'Unknown',
  description: 'The reason for this notification is not supported by the app.',
  titleKey: 'filters.reason.unknown',
  descriptionKey: 'filters.reason.unknownDescription',
};

/**
 * Translated reason details for the current language. Call this at render time
 * from a component that subscribes to language changes via `useTranslation()`.
 */
export function getReasonDetails(reason: Reason): TypeDetails {
  return translateTypeDetails(REASON_TYPE_DETAILS[reason] || UNKNOWN_REASON);
}
