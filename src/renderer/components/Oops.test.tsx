import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import {
  ensureStableEmojis,
  renderWithAppContext,
} from '../__helpers__/test-utils';
import type { Link } from '../types';
import * as comms from '../utils/comms';
import { Errors } from '../utils/errors';
import { Oops } from './Oops';

describe('renderer/components/Oops.tsx', () => {
  beforeEach(() => {
    ensureStableEmojis();
  });

  it('should render itself & its children - specified error', async () => {
    const mockError = {
      title: 'Error title',
      descriptions: ['Error description'],
      emojis: ['🔥'],
    };

    let tree: ReturnType<typeof renderWithAppContext> | null = null;

    await act(async () => {
      tree = renderWithAppContext(<Oops error={mockError} />);
    });

    expect(tree).toMatchSnapshot();
  });

  it('should show no action button for errors without a link', async () => {
    await act(async () => {
      renderWithAppContext(<Oops error={Errors.SSO_REQUIRED} />);
    });

    expect(screen.queryByTestId('error-action')).toBeNull();
  });

  it('should open the SSO authorization link from the action button', async () => {
    const openExternalLinkSpy = jest
      .spyOn(comms, 'openExternalLink')
      .mockImplementation();
    const url = 'https://github.com/orgs/octo/sso?authorization_request=x';

    await act(async () => {
      renderWithAppContext(
        <Oops
          error={{
            ...Errors.SSO_REQUIRED,
            action: { label: 'errors.ssoRequired.action', url: url as Link },
          }}
        />,
      );
    });

    expect(screen.getByText('SAML SSO authorization required')).toBeTruthy();
    await userEvent.click(screen.getByTestId('error-action'));

    expect(openExternalLinkSpy).toHaveBeenCalledWith(url);
    openExternalLinkSpy.mockRestore();
  });

  it('should render itself & its children - fallback to unknown error', async () => {
    let tree: ReturnType<typeof renderWithAppContext> | null = null;

    await act(async () => {
      tree = renderWithAppContext(<Oops error={null} />);
    });

    expect(tree).toMatchSnapshot();
  });
});
