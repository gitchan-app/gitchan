import fs from 'node:fs';
import path from 'node:path';

import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import {
  getMascotPreviewPath,
  MASCOT_LIVE2D_MODELS,
  MASCOT_MODELS,
  type MascotModelId,
} from '../../../shared/constants';

import { renderWithAppContext } from '../../__helpers__/test-utils';
import { mockSettings } from '../../__mocks__/state-mocks';
import type { Percentage } from '../../types';
import { MascotSettings } from './MascotSettings';

const REPO_ROOT = path.resolve(__dirname, '../../../..');

/** The 16 characters a previous version could have saved. */
const LEGACY_MASCOT_IDS: MascotModelId[] = [
  'hiyori',
  'haru',
  'mao',
  'mark',
  'rice',
  'wanko',
  'sprout',
  'ember',
  'mochi',
  'bolt',
  'orbit',
  'cloud',
  'puddle',
  'nibble',
  'wink',
];

const cardNames = (container: HTMLElement) =>
  within(container)
    .getAllByRole('button')
    .map((button) => button.textContent);

describe('renderer/components/settings/MascotSettings.tsx', () => {
  const updateSettingMock = jest.fn();

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should render itself & its children', async () => {
    let container: HTMLElement;

    await act(async () => {
      container = renderWithAppContext(<MascotSettings />, {
        updateSetting: updateSettingMock,
      }).container;
    });

    expect(container).toMatchSnapshot();
  });

  it('should toggle the mascotVisible checkbox', async () => {
    await act(async () => {
      renderWithAppContext(<MascotSettings />, {
        updateSetting: updateSettingMock,
      });
    });

    await userEvent.click(screen.getByTestId('checkbox-mascotVisible'));

    expect(updateSettingMock).toHaveBeenCalledTimes(1);
    expect(updateSettingMock).toHaveBeenCalledWith('mascotVisible', false);
  });

  it('should change the mascot character', async () => {
    await act(async () => {
      renderWithAppContext(<MascotSettings />, {
        updateSetting: updateSettingMock,
      });
    });

    await userEvent.click(screen.getByRole('button', { name: 'Haru' }));

    expect(updateSettingMock).toHaveBeenCalledTimes(1);
    expect(updateSettingMock).toHaveBeenCalledWith('mascotModel', 'haru');
  });

  it('should list all 33 characters in one gallery, grouped by kind', async () => {
    await act(async () => {
      renderWithAppContext(<MascotSettings />, {
        updateSetting: updateSettingMock,
      });
    });

    const gallery = screen.getByRole('group', { name: 'Character:' });
    expect(within(gallery).getAllByRole('button')).toHaveLength(33);

    expect(
      cardNames(screen.getByRole('group', { name: 'Live2D characters' })),
    ).toEqual(Object.values(MASCOT_LIVE2D_MODELS).map(({ name }) => name));
    expect(
      cardNames(screen.getByRole('group', { name: 'Illustrated characters' })),
    ).toEqual(
      Object.values(MASCOT_MODELS)
        .filter(({ kind }) => kind === 'illustration')
        .map(({ name }) => name),
    );

    for (const id of LEGACY_MASCOT_IDS) {
      expect(screen.getByTestId(`settings-mascot-card-${id}`)).toBeVisible();
    }
  });

  it('should show a packaged preview image and a description for every character', async () => {
    await act(async () => {
      renderWithAppContext(<MascotSettings />, {
        updateSetting: updateSettingMock,
      });
    });

    for (const id of Object.keys(MASCOT_MODELS) as MascotModelId[]) {
      const card = screen.getByTestId(`settings-mascot-card-${id}`);
      const preview = getMascotPreviewPath(id);

      expect(card.querySelector('img')).toHaveAttribute('src', `../${preview}`);
      expect(fs.existsSync(path.join(REPO_ROOT, preview))).toBe(true);
      expect(card).toHaveAttribute('title');
      expect(card.getAttribute('title')).not.toBe(`mascot.${id}.description`);
    }
  });

  it.each([
    ...LEGACY_MASCOT_IDS,
    'bramble' as MascotModelId,
  ])('should mark a saved %s selection in the gallery', async (id) => {
    await act(async () => {
      renderWithAppContext(<MascotSettings />, {
        settings: { ...mockSettings, mascotModel: id },
        updateSetting: updateSettingMock,
      });
    });

    const pressed = screen
      .getAllByRole('button', { pressed: true })
      .map((button) => button.dataset.testid);

    expect(pressed).toEqual([`settings-mascot-card-${id}`]);
  });

  it('should select an illustrated mascot from the preview gallery', async () => {
    await act(async () => {
      renderWithAppContext(<MascotSettings />, {
        updateSetting: updateSettingMock,
      });
    });

    await userEvent.click(screen.getByRole('button', { name: 'Sprout' }));
    expect(updateSettingMock).toHaveBeenCalledWith('mascotModel', 'sprout');
  });

  it('should change the mascot size', async () => {
    await act(async () => {
      renderWithAppContext(<MascotSettings />, {
        updateSetting: updateSettingMock,
      });
    });

    fireEvent.change(screen.getByTestId('settings-mascot-scale'), {
      target: { value: '130' },
    });

    expect(updateSettingMock).toHaveBeenCalledWith('mascotScale', 130);
  });

  it('should reset the mascot size', async () => {
    await act(async () => {
      renderWithAppContext(<MascotSettings />, {
        settings: { ...mockSettings, mascotScale: 140 as Percentage },
        updateSetting: updateSettingMock,
      });
    });

    await userEvent.click(screen.getByTestId('settings-mascot-scale-reset'));

    expect(updateSettingMock).toHaveBeenCalledTimes(1);
    expect(updateSettingMock).toHaveBeenCalledWith('mascotScale', 100);
  });

  it('should change the badge position', async () => {
    await act(async () => {
      renderWithAppContext(<MascotSettings />, {
        updateSetting: updateSettingMock,
      });
    });

    fireEvent.change(screen.getByTestId('settings-mascot-badge-y'), {
      target: { value: '120' },
    });

    expect(updateSettingMock).toHaveBeenCalledWith('mascotBadgeY', 120);
  });

  it('should reset the badge position', async () => {
    await act(async () => {
      renderWithAppContext(<MascotSettings />, {
        settings: { ...mockSettings, mascotBadgeY: 120 },
        updateSetting: updateSettingMock,
      });
    });

    await userEvent.click(screen.getByTestId('settings-mascot-badge-reset'));

    expect(updateSettingMock).toHaveBeenCalledTimes(1);
    expect(updateSettingMock).toHaveBeenCalledWith('mascotBadgeY', 60);
  });

  it('should change the window size', async () => {
    await act(async () => {
      renderWithAppContext(<MascotSettings />, {
        updateSetting: updateSettingMock,
      });
    });

    fireEvent.change(screen.getByTestId('settings-mascot-window-scale'), {
      target: { value: '150' },
    });

    expect(updateSettingMock).toHaveBeenCalledWith('mascotWindowScale', 150);
  });

  it('should reset the window size', async () => {
    await act(async () => {
      renderWithAppContext(<MascotSettings />, {
        settings: { ...mockSettings, mascotWindowScale: 150 as Percentage },
        updateSetting: updateSettingMock,
      });
    });

    await userEvent.click(
      screen.getByTestId('settings-mascot-window-scale-reset'),
    );

    expect(updateSettingMock).toHaveBeenCalledTimes(1);
    expect(updateSettingMock).toHaveBeenCalledWith('mascotWindowScale', 100);
  });

  it('should reset the mascot window position', async () => {
    await act(async () => {
      renderWithAppContext(<MascotSettings />, {
        updateSetting: updateSettingMock,
      });
    });

    await userEvent.click(screen.getByTestId('settings-mascot-reset-position'));

    expect(window.gitify.mascot.resetPosition).toHaveBeenCalledTimes(1);
    expect(updateSettingMock).not.toHaveBeenCalled();
  });

  it('should describe the reset position button through its tooltip', async () => {
    await act(async () => {
      renderWithAppContext(<MascotSettings />, {
        updateSetting: updateSettingMock,
      });
    });

    await userEvent.click(
      screen.getByTestId('tooltip-icon-tooltip-mascotResetPosition'),
    );

    expect(
      screen.getByTestId('tooltip-content-tooltip-mascotResetPosition'),
    ).toBeInTheDocument();
  });

  it('should only push settings through updateSetting, never directly to the mascot', async () => {
    await act(async () => {
      renderWithAppContext(<MascotSettings />, {
        updateSetting: updateSettingMock,
      });
    });

    fireEvent.change(screen.getByTestId('settings-mascot-scale'), {
      target: { value: '130' },
    });

    expect(window.gitify.mascot.setScale).not.toHaveBeenCalled();
    expect(window.gitify.mascot.changeModel).not.toHaveBeenCalled();
    expect(window.gitify.mascot.setBadgeY).not.toHaveBeenCalled();
    expect(window.gitify.mascot.setWindowScale).not.toHaveBeenCalled();
  });

  describe('when the mascot is hidden', () => {
    const hiddenContext = {
      settings: { ...mockSettings, mascotVisible: false },
      updateSetting: updateSettingMock,
    };

    it('should disable every control except the visibility checkbox', async () => {
      await act(async () => {
        renderWithAppContext(<MascotSettings />, hiddenContext);
      });

      expect(screen.getByTestId('checkbox-mascotVisible')).toBeEnabled();

      expect(screen.getByTestId('settings-mascot-model')).toHaveAttribute(
        'aria-disabled',
        'true',
      );

      for (const id of Object.keys(MASCOT_MODELS)) {
        expect(screen.getByTestId(`settings-mascot-card-${id}`)).toBeDisabled();
      }

      for (const testId of [
        'settings-mascot-scale',
        'settings-mascot-scale-reset',
        'settings-mascot-badge-y',
        'settings-mascot-badge-reset',
        'settings-mascot-window-scale',
        'settings-mascot-window-scale-reset',
        'settings-mascot-reset-position',
      ]) {
        expect(screen.getByTestId(testId)).toBeDisabled();
      }
    });

    it('should still allow the mascot to be shown again', async () => {
      await act(async () => {
        renderWithAppContext(<MascotSettings />, hiddenContext);
      });

      await userEvent.click(screen.getByTestId('checkbox-mascotVisible'));

      expect(updateSettingMock).toHaveBeenCalledWith('mascotVisible', true);
    });
  });
});
