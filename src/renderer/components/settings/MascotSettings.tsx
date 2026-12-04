import type { FC } from 'react';
import { useTranslation } from 'react-i18next';

import { SmileyIcon, SyncIcon } from '@primer/octicons-react';
import { Button, ButtonGroup, IconButton, Stack, Text } from '@primer/react';

import {
  getMascotPreviewPath,
  MASCOT_KINDS,
  MASCOT_MODELS,
  type MascotKind,
} from '../../../shared/constants';

import { useAppContext } from '../../context/App';
import { defaultSettings } from '../../context/defaults';
import type { Percentage } from '../../types';
import { Checkbox } from '../fields/Checkbox';
import { FieldLabel } from '../fields/FieldLabel';
import { Tooltip } from '../fields/Tooltip';
import { Title } from '../primitives/Title';

declare const __GITCHAN_EDITION__: 'personal' | 'company';

const SLIDER_CLASS = 'w-28 cursor-pointer accent-[var(--fgColor-accent)]';

const GALLERY_CARD_CLASS =
  'flex min-w-0 cursor-pointer flex-col items-center rounded-md border border-[var(--borderColor-default)] bg-[var(--bgColor-muted)] p-1.5 text-xs font-medium hover:border-[var(--borderColor-accent-emphasis)] focus-visible:outline-2 focus-visible:outline-[var(--focus-outlineColor)] aria-pressed:border-[var(--borderColor-accent-emphasis)] aria-pressed:bg-[var(--bgColor-accent-muted)] disabled:cursor-default disabled:opacity-50';

const GALLERY_SECTION_LABELS: Record<MascotKind, string> = {
  live2d: 'settings.mascot.live2dCharacters',
  illustration: 'settings.mascot.illustratedCharacters',
  vrm: '',
};

/** Every character, grouped by kind in the order of the shared roster. */
const GALLERY_SECTIONS = MASCOT_KINDS.map((kind) => ({
  kind,
  models: Object.values(MASCOT_MODELS).filter((model) => model.kind === kind),
}));

export const MascotSettings: FC = () => {
  const { settings, updateSetting } = useAppContext();
  const { t, i18n } = useTranslation();
  const language = i18n?.resolvedLanguage;

  // All mascot controls other than the visibility toggle are pointless while
  // the mascot window is hidden.
  const disabled = !settings.mascotVisible;

  return (
    <fieldset>
      <Title icon={SmileyIcon}>{t('settings.mascot.title')}</Title>

      <Stack direction="vertical" gap="condensed">
        <Checkbox
          checked={settings.mascotVisible}
          label={t('settings.mascot.showMascot')}
          name="mascotVisible"
          onChange={(evt) => updateSetting('mascotVisible', evt.target.checked)}
          tooltip={<Text>{t('settings.mascot.showMascotDescription')}</Text>}
        />

        {__GITCHAN_EDITION__ === 'personal' && (
          <Checkbox
            checked={settings.mascotLowPower === true}
            label={
              language === 'ko'
                ? '3D 표시 끄기(저전력)'
                : language === 'ja'
                  ? '3D 表示をオフにする（省電力）'
                  : 'Turn off 3D (low power)'
            }
            name="mascotLowPower"
            onChange={(event) =>
              updateSetting('mascotLowPower', event.target.checked)
            }
          />
        )}

        <div
          aria-disabled={disabled}
          aria-labelledby="mascotModel-label"
          className="flex flex-col gap-2 text-sm"
          data-testid="settings-mascot-model"
          id="mascotModel"
          role="group"
        >
          <span className="font-medium" id="mascotModel-label">
            {t('settings.mascot.character')}
          </span>

          {GALLERY_SECTIONS.map(({ kind, models }) => (
            <div
              aria-labelledby={`mascotModel-${kind}`}
              data-testid={`settings-mascot-section-${kind}`}
              key={kind}
              role="group"
            >
              <span
                className="mb-1 block text-xs text-[var(--fgColor-muted)]"
                id={`mascotModel-${kind}`}
              >
                {__GITCHAN_EDITION__ === 'personal' && kind === 'vrm'
                  ? language === 'ko'
                    ? '3D 캐릭터'
                    : language === 'ja'
                      ? '3D キャラクター'
                      : '3D characters'
                  : t(GALLERY_SECTION_LABELS[kind])}
              </span>

              <div className="grid grid-cols-4 gap-2">
                {models.map(({ id, name, credit }) => (
                  <button
                    aria-pressed={settings.mascotModel === id}
                    className={GALLERY_CARD_CLASS}
                    data-testid={`settings-mascot-card-${id}`}
                    disabled={disabled}
                    key={id}
                    onClick={() => updateSetting('mascotModel', id)}
                    title={t(`mascot.${id}.description`, {
                      defaultValue: name,
                    })}
                    type="button"
                  >
                    <img
                      alt=""
                      className="size-14 object-contain"
                      draggable={false}
                      src={`../${getMascotPreviewPath(id)}`}
                    />
                    {t(`mascot.${id}.name`, { defaultValue: name })}
                    {credit && <span>{credit}</span>}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>

        <Stack
          align="center"
          className="text-sm"
          direction="horizontal"
          gap="condensed"
        >
          <FieldLabel label={t('settings.mascot.size')} name="mascotScale" />

          <input
            className={SLIDER_CLASS}
            data-testid="settings-mascot-scale"
            disabled={disabled}
            id="mascotScale"
            max="150"
            min="50"
            onChange={(evt) =>
              updateSetting(
                'mascotScale',
                Number.parseInt(evt.target.value, 10) as Percentage,
              )
            }
            step="10"
            type="range"
            value={settings.mascotScale}
          />

          <ButtonGroup data-testid="settings-mascot-scale-group">
            <Button
              aria-label={t('settings.mascot.sizeValue')}
              disabled
              size="small"
            >
              {settings.mascotScale}%
            </Button>

            <IconButton
              aria-label={t('settings.mascot.resetSize')}
              data-testid="settings-mascot-scale-reset"
              disabled={disabled}
              icon={SyncIcon}
              onClick={() =>
                updateSetting('mascotScale', defaultSettings.mascotScale)
              }
              size="small"
              unsafeDisableTooltip={true}
              variant="danger"
            />
          </ButtonGroup>
        </Stack>

        <Stack
          align="center"
          className="text-sm"
          direction="horizontal"
          gap="condensed"
        >
          <FieldLabel
            label={t('settings.mascot.badgePosition')}
            name="mascotBadgeY"
          />

          <input
            className={SLIDER_CLASS}
            data-testid="settings-mascot-badge-y"
            disabled={disabled}
            id="mascotBadgeY"
            max="200"
            min="20"
            onChange={(evt) =>
              updateSetting(
                'mascotBadgeY',
                Number.parseInt(evt.target.value, 10),
              )
            }
            step="10"
            type="range"
            value={settings.mascotBadgeY}
          />

          <ButtonGroup data-testid="settings-mascot-badge-group">
            <Button
              aria-label={t('settings.mascot.badgePositionValue')}
              disabled
              size="small"
            >
              {settings.mascotBadgeY}px
            </Button>

            <IconButton
              aria-label={t('settings.mascot.resetBadgePosition')}
              data-testid="settings-mascot-badge-reset"
              disabled={disabled}
              icon={SyncIcon}
              onClick={() =>
                updateSetting('mascotBadgeY', defaultSettings.mascotBadgeY)
              }
              size="small"
              unsafeDisableTooltip={true}
              variant="danger"
            />
          </ButtonGroup>
        </Stack>

        <Stack
          align="center"
          className="text-sm"
          direction="horizontal"
          gap="condensed"
        >
          <FieldLabel
            label={t('settings.mascot.windowSize')}
            name="mascotWindowScale"
          />

          <input
            className={SLIDER_CLASS}
            data-testid="settings-mascot-window-scale"
            disabled={disabled}
            id="mascotWindowScale"
            max="200"
            min="50"
            onChange={(evt) =>
              updateSetting(
                'mascotWindowScale',
                Number.parseInt(evt.target.value, 10) as Percentage,
              )
            }
            step="10"
            type="range"
            value={settings.mascotWindowScale}
          />

          <ButtonGroup data-testid="settings-mascot-window-scale-group">
            <Button
              aria-label={t('settings.mascot.windowSizeValue')}
              disabled
              size="small"
            >
              {settings.mascotWindowScale}%
            </Button>

            <IconButton
              aria-label={t('settings.mascot.resetWindowSize')}
              data-testid="settings-mascot-window-scale-reset"
              disabled={disabled}
              icon={SyncIcon}
              onClick={() =>
                updateSetting(
                  'mascotWindowScale',
                  defaultSettings.mascotWindowScale,
                )
              }
              size="small"
              unsafeDisableTooltip={true}
              variant="danger"
            />
          </ButtonGroup>
        </Stack>

        <Stack
          align="center"
          className="text-sm"
          direction="horizontal"
          gap="condensed"
        >
          <Button
            aria-label={t('settings.mascot.resetPosition')}
            data-testid="settings-mascot-reset-position"
            disabled={disabled}
            onClick={() => window.gitify.mascot.resetPosition()}
            size="small"
            variant="default"
          >
            {t('settings.mascot.resetPosition')}
          </Button>

          <Tooltip
            name="tooltip-mascotResetPosition"
            tooltip={
              <Text>{t('settings.mascot.resetPositionDescription')}</Text>
            }
          />
        </Stack>
      </Stack>
    </fieldset>
  );
};
