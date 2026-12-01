import { type FC, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@primer/react';

import type { GitifyError } from '../types';
import { openExternalLink } from '../utils/comms';
import { Errors } from '../utils/errors';
import { EmojiSplash } from './layout/EmojiSplash';

interface OopsProps {
  error: GitifyError;
  fullHeight?: boolean;
}

export const Oops: FC<OopsProps> = ({
  error,
  fullHeight = true,
}: OopsProps) => {
  const { t } = useTranslation();

  const err = error ?? Errors.UNKNOWN;

  const emoji = useMemo(
    () => err.emojis[Math.floor(Math.random() * err.emojis.length)],
    [err],
  );

  return (
    <EmojiSplash
      emoji={emoji}
      fullHeight={fullHeight}
      heading={t(err.title)}
      subHeadings={err.descriptions.map((description) => t(description))}
    >
      {err.action && (
        <Button
          data-testid="error-action"
          onClick={() => openExternalLink(err.action.url)}
          size="small"
          variant="primary"
        >
          {t(err.action.label)}
        </Button>
      )}
    </EmojiSplash>
  );
};
