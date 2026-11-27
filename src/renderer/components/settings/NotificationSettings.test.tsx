import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { renderWithAppContext } from '../../__helpers__/test-utils';
import { mockSettings } from '../../__mocks__/state-mocks';
import { Constants } from '../../constants';
import * as comms from '../../utils/comms';
import { NotificationSettings } from './NotificationSettings';

describe('renderer/components/settings/NotificationSettings.tsx', () => {
  const updateSettingMock = jest.fn();

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should change the groupBy radio group', async () => {
    await act(async () => {
      renderWithAppContext(<NotificationSettings />, {
        updateSetting: updateSettingMock,
      });
    });

    await userEvent.click(screen.getByTestId('radio-groupBy-date'));

    expect(updateSettingMock).toHaveBeenCalledTimes(1);
    expect(updateSettingMock).toHaveBeenCalledWith('groupBy', 'DATE');
  });

  it('should change the fetchType radio group', async () => {
    await act(async () => {
      renderWithAppContext(<NotificationSettings />, {
        updateSetting: updateSettingMock,
      });
    });

    await userEvent.click(screen.getByTestId('radio-fetchType-inactivity'));

    expect(updateSettingMock).toHaveBeenCalledTimes(1);
    expect(updateSettingMock).toHaveBeenCalledWith('fetchType', 'INACTIVITY');
  });

  describe('fetch interval settings', () => {
    it('should update the fetch interval values when using the buttons', async () => {
      await act(async () => {
        renderWithAppContext(<NotificationSettings />, {
          updateSetting: updateSettingMock,
        });
      });

      // Increase fetch interval
      await act(async () => {
        await userEvent.click(
          screen.getByTestId('settings-fetch-interval-increase'),
        );

        expect(updateSettingMock).toHaveBeenCalledTimes(1);
        expect(updateSettingMock).toHaveBeenNthCalledWith(
          1,
          'fetchInterval',
          120000,
        );
      });

      await act(async () => {
        await userEvent.click(
          screen.getByTestId('settings-fetch-interval-increase'),
        );

        expect(updateSettingMock).toHaveBeenCalledTimes(2);
        expect(updateSettingMock).toHaveBeenNthCalledWith(
          2,
          'fetchInterval',
          180000,
        );
      });

      // Decrease fetch interval
      await act(async () => {
        await userEvent.click(
          screen.getByTestId('settings-fetch-interval-decrease'),
        );

        expect(updateSettingMock).toHaveBeenCalledTimes(3);
        expect(updateSettingMock).toHaveBeenNthCalledWith(
          3,
          'fetchInterval',
          120000,
        );
      });

      // Fetch interval reset
      await act(async () => {
        await userEvent.click(
          screen.getByTestId('settings-fetch-interval-reset'),
        );

        expect(updateSettingMock).toHaveBeenCalledTimes(4);
        expect(updateSettingMock).toHaveBeenNthCalledWith(
          4,
          'fetchInterval',
          60000,
        );
      });
    });

    it('should prevent going lower than minimum interval', async () => {
      await act(async () => {
        renderWithAppContext(<NotificationSettings />, {
          settings: {
            ...mockSettings,
            fetchInterval:
              Constants.MIN_FETCH_NOTIFICATIONS_INTERVAL_MS +
              Constants.FETCH_NOTIFICATIONS_INTERVAL_STEP_MS,
          },
          updateSetting: updateSettingMock,
        });
      });

      await act(async () => {
        await userEvent.click(
          screen.getByTestId('settings-fetch-interval-decrease'),
        );

        expect(updateSettingMock).toHaveBeenCalledTimes(1);
        expect(updateSettingMock).toHaveBeenCalledWith('fetchInterval', 60000);
      });

      // Attempt to go below the minimum interval, update settings should not be called
      await act(async () => {
        await userEvent.click(
          screen.getByTestId('settings-fetch-interval-decrease'),
        );

        expect(updateSettingMock).toHaveBeenCalledTimes(1);
      });
    });

    it('should prevent going above maximum interval', async () => {
      await act(async () => {
        renderWithAppContext(<NotificationSettings />, {
          settings: {
            ...mockSettings,
            fetchInterval:
              Constants.MAX_FETCH_NOTIFICATIONS_INTERVAL_MS -
              Constants.FETCH_NOTIFICATIONS_INTERVAL_STEP_MS,
          },
          updateSetting: updateSettingMock,
        });
      });

      await act(async () => {
        await userEvent.click(
          screen.getByTestId('settings-fetch-interval-increase'),
        );

        expect(updateSettingMock).toHaveBeenCalledTimes(1);
        expect(updateSettingMock).toHaveBeenCalledWith(
          'fetchInterval',
          3600000,
        );
      });

      // Attempt to go above the maximum interval, update settings should not be called
      await act(async () => {
        await userEvent.click(
          screen.getByTestId('settings-fetch-interval-increase'),
        );

        expect(updateSettingMock).toHaveBeenCalledTimes(1);
      });
    });
  });

  it('should toggle the fetchAllNotifications checkbox', async () => {
    await act(async () => {
      renderWithAppContext(<NotificationSettings />, {
        updateSetting: updateSettingMock,
      });
    });

    await userEvent.click(screen.getByTestId('checkbox-fetchAllNotifications'));

    expect(updateSettingMock).toHaveBeenCalledTimes(1);
    expect(updateSettingMock).toHaveBeenCalledWith(
      'fetchAllNotifications',
      false,
    );
  });

  it('should toggle detailed notifications checkbox', async () => {
    await act(async () => {
      renderWithAppContext(<NotificationSettings />, {
        updateSetting: updateSettingMock,
      });
    });

    await userEvent.click(screen.getByTestId('checkbox-detailedNotifications'));

    expect(updateSettingMock).toHaveBeenCalledTimes(1);
    expect(updateSettingMock).toHaveBeenCalledWith(
      'detailedNotifications',
      false,
    );
  });

  it('should toggle metric pills checkbox', async () => {
    await act(async () => {
      renderWithAppContext(<NotificationSettings />, {
        updateSetting: updateSettingMock,
      });
    });

    await userEvent.click(screen.getByTestId('checkbox-showPills'));

    expect(updateSettingMock).toHaveBeenCalledTimes(1);
    expect(updateSettingMock).toHaveBeenCalledWith('showPills', false);
  });

  it('should toggle show number checkbox', async () => {
    await act(async () => {
      renderWithAppContext(<NotificationSettings />, {
        updateSetting: updateSettingMock,
      });
    });

    await userEvent.click(screen.getByTestId('checkbox-showNumber'));

    expect(updateSettingMock).toHaveBeenCalledTimes(1);
    expect(updateSettingMock).toHaveBeenCalledWith('showNumber', false);
  });

  it('should toggle the showOnlyParticipating checkbox', async () => {
    await act(async () => {
      renderWithAppContext(<NotificationSettings />, {
        updateSetting: updateSettingMock,
      });
    });

    await userEvent.click(screen.getByTestId('checkbox-showOnlyParticipating'));

    expect(updateSettingMock).toHaveBeenCalledTimes(1);
    expect(updateSettingMock).toHaveBeenCalledWith('participating', true);
  });

  it('should list the metrics behind each pill in the showPills tooltip', async () => {
    await act(async () => {
      renderWithAppContext(<NotificationSettings />, {
        updateSetting: updateSettingMock,
      });
    });

    await userEvent.click(screen.getByLabelText('tooltip-showPills'));

    const tooltip = screen.getByTestId('tooltip-content-tooltip-showPills');

    expect(tooltip).toHaveTextContent('Show notification metric pills for:');
    for (const metric of [
      'linked issues',
      'pr reviews',
      'comments',
      'labels',
      'milestones',
    ]) {
      expect(screen.getByText(metric)).toBeInTheDocument();
    }
  });

  it('should list the supported types in the showNumber tooltip', async () => {
    await act(async () => {
      renderWithAppContext(<NotificationSettings />, {
        updateSetting: updateSettingMock,
      });
    });

    await userEvent.click(screen.getByLabelText('tooltip-showNumber'));

    const tooltip = screen.getByTestId('tooltip-content-tooltip-showNumber');

    expect(tooltip).toHaveTextContent('Show GitHub number for:');
    for (const subjectType of ['Discussion', 'Issue', 'Pull Request']) {
      expect(screen.getByText(subjectType)).toBeInTheDocument();
    }
  });

  it('should explain the unchecked behaviour in the detailedNotifications tooltip', async () => {
    await act(async () => {
      renderWithAppContext(<NotificationSettings />, {
        updateSetting: updateSettingMock,
      });
    });

    await userEvent.click(
      screen.getByLabelText('tooltip-detailedNotifications'),
    );

    expect(
      screen.getByTestId('tooltip-content-tooltip-detailedNotifications'),
    ).toHaveTextContent(
      'When unchecked, GitChan will only fetch basic notification details.',
    );
  });

  it('should explain the unchecked behaviour in the showOnlyParticipating tooltip', async () => {
    await act(async () => {
      renderWithAppContext(<NotificationSettings />, {
        updateSetting: updateSettingMock,
      });
    });

    await userEvent.click(
      screen.getByLabelText('tooltip-showOnlyParticipating'),
    );

    expect(
      screen.getByTestId('tooltip-content-tooltip-showOnlyParticipating'),
    ).toHaveTextContent(
      'When unchecked, GitChan will fetch participating and watching notifications.',
    );
  });

  it('should open official docs for showOnlyParticipating tooltip', async () => {
    const openExternalLinkSpy = jest
      .spyOn(comms, 'openExternalLink')
      .mockImplementation();

    await act(async () => {
      renderWithAppContext(<NotificationSettings />, {
        updateSetting: updateSettingMock,
      });
    });

    const tooltipElement = screen.getByLabelText(
      'tooltip-showOnlyParticipating',
    );

    await userEvent.click(tooltipElement);
    // The docs button must keep an explicit accessible name describing where
    // it leads, not just the tooltip sentence it renders.
    expect(
      screen.getByTitle(
        'Open GitHub documentation for participating and watching notifications',
      ),
    ).toBe(screen.getByTestId('settings-participating-docs'));

    await userEvent.click(screen.getByTestId('settings-participating-docs'));

    expect(openExternalLinkSpy).toHaveBeenCalledTimes(1);
    expect(openExternalLinkSpy).toHaveBeenCalledWith(
      'https://docs.github.com/en/account-and-profile/managing-subscriptions-and-notifications-on-github/setting-up-notifications/configuring-notifications#about-participating-and-watching-notifications',
    );
  });

  it('should toggle the markAsDoneOnOpen checkbox', async () => {
    await act(async () => {
      renderWithAppContext(<NotificationSettings />, {
        updateSetting: updateSettingMock,
      });
    });

    await userEvent.click(screen.getByTestId('checkbox-markAsDoneOnOpen'));

    expect(updateSettingMock).toHaveBeenCalledTimes(1);
    expect(updateSettingMock).toHaveBeenCalledWith('markAsDoneOnOpen', true);
  });

  it('should toggle the markAsDoneOnUnsubscribe checkbox', async () => {
    await act(async () => {
      renderWithAppContext(<NotificationSettings />, {
        updateSetting: updateSettingMock,
      });
    });

    await userEvent.click(
      screen.getByTestId('checkbox-markAsDoneOnUnsubscribe'),
    );

    expect(updateSettingMock).toHaveBeenCalledTimes(1);
    expect(updateSettingMock).toHaveBeenCalledWith(
      'markAsDoneOnUnsubscribe',
      true,
    );
  });

  it('should toggle the delayNotificationState checkbox', async () => {
    await act(async () => {
      renderWithAppContext(<NotificationSettings />, {
        updateSetting: updateSettingMock,
      });
    });

    await userEvent.click(
      screen.getByTestId('checkbox-delayNotificationState'),
    );

    expect(updateSettingMock).toHaveBeenCalledTimes(1);
    expect(updateSettingMock).toHaveBeenCalledWith(
      'delayNotificationState',
      true,
    );
  });
});
