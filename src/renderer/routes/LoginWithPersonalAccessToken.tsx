import { type FC, type ReactNode, useCallback, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

import {
  BookIcon,
  EyeClosedIcon,
  EyeIcon,
  KeyIcon,
  SignInIcon,
} from '@primer/octicons-react';
import {
  Banner,
  Button,
  FormControl,
  Stack,
  Text,
  TextInput,
  Tooltip,
} from '@primer/react';

import { Contents } from '../components/layout/Contents';
import { Page } from '../components/layout/Page';
import { Footer } from '../components/primitives/Footer';
import { Header } from '../components/primitives/Header';
import { Constants } from '../constants';
import { useAppContext } from '../context/App';
import i18n from '../i18n';
import type { Hostname, Token } from '../types';
import type { LoginPersonalAccessTokenOptions } from '../utils/auth/types';
import {
  formatRecommendedOAuthScopes,
  getNewTokenURL,
  isValidHostname,
  isValidToken,
} from '../utils/auth/utils';
import { openExternalLink } from '../utils/comms';
import { normalizeHostname } from '../utils/hosts';
import { rendererLogError } from '../utils/logger';

const RequiredScopesLink: FC<{ children?: ReactNode }> = ({ children }) => (
  <Tooltip direction="se" text={formatRecommendedOAuthScopes()}>
    <button type="button">
      <Text as="u">{children}</Text>
    </button>
  </Tooltip>
);

export interface IFormData {
  token: Token;
  hostname: Hostname;
}

interface IFormErrors {
  token?: string;
  hostname?: string;
  invalidCredentialsForHost?: string;
}

export const validateForm = (values: IFormData): IFormErrors => {
  const errors: IFormErrors = {};

  if (!values.hostname) {
    errors.hostname = i18n.t('validation.hostnameRequired');
  } else if (!isValidHostname(normalizeHostname(values.hostname))) {
    errors.hostname = i18n.t('validation.hostnameInvalid');
  }

  if (!values.token) {
    errors.token = i18n.t('validation.tokenRequired');
  } else if (!isValidToken(values.token)) {
    errors.token = i18n.t('validation.tokenInvalid');
  }

  return errors;
};

export const LoginWithPersonalAccessTokenRoute: FC = () => {
  const navigate = useNavigate();

  const { loginWithPersonalAccessToken } = useAppContext();
  const { t } = useTranslation();

  const [maskClientSecret, setMaskClientSecret] = useState(true);
  const [isVerifyingCredentials, setIsVerifyingCredentials] = useState(false);

  const [formData, setFormData] = useState({
    hostname: 'github.com' as Hostname,
    token: '' as Token,
  } as IFormData);

  const [errors, setErrors] = useState({} as IFormErrors);

  const handleSubmit = async () => {
    setIsVerifyingCredentials(true);
    const newErrors = validateForm(formData);

    setErrors(newErrors);

    if (!newErrors.hostname && !newErrors.token) {
      verifyLoginCredentials(formData);
    }
    setIsVerifyingCredentials(false);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData({
      ...formData,
      [name]: value,
    });
  };

  const verifyLoginCredentials = useCallback(
    async (data: IFormData) => {
      try {
        await loginWithPersonalAccessToken({
          ...data,
          hostname: normalizeHostname(data.hostname),
        } as LoginPersonalAccessTokenOptions);
        navigate(-1);
      } catch (err) {
        rendererLogError(
          'loginWithPersonalAccessToken',
          'Failed to login with PAT',
          err,
        );
        setErrors({
          invalidCredentialsForHost: t('validation.failedToValidateToken', {
            hostname: data.hostname,
          }),
        });
      }
    },
    [loginWithPersonalAccessToken, t],
  );

  return (
    <Page testId="Login With Personal Access Token">
      <Header icon={KeyIcon}>{t('login.withPAT')}</Header>

      <Contents>
        {errors.invalidCredentialsForHost && (
          <Banner
            data-testid="login-errors"
            description={
              <Text color="danger.fg">
                <Stack direction="vertical" gap="condensed">
                  <Text>{errors.invalidCredentialsForHost}</Text>
                </Stack>
              </Text>
            }
            hideTitle
            title={t('validation.formErrors')}
            variant="critical"
          />
        )}
        <Stack direction="vertical" gap="normal">
          <FormControl required>
            <FormControl.Label>{t('login.hostname')}</FormControl.Label>
            <FormControl.Caption>
              <Text as="i">{t('login.hostnameHint')}</Text>
            </FormControl.Caption>
            <TextInput
              aria-invalid={errors.hostname ? 'true' : 'false'}
              block
              data-testid="login-hostname"
              name="hostname"
              onChange={handleInputChange}
              placeholder="github.com"
              value={formData.hostname}
            />
            {errors.hostname && (
              <FormControl.Validation variant="error">
                {errors.hostname}
              </FormControl.Validation>
            )}
          </FormControl>

          <Stack direction="vertical" gap="condensed">
            <Stack align="center" direction="horizontal" gap="condensed">
              <Button
                data-testid="login-create-token"
                disabled={!formData.hostname}
                leadingVisual={KeyIcon}
                onClick={() =>
                  openExternalLink(getNewTokenURL(formData.hostname))
                }
                size="small"
              >
                {t('login.createToken')}
              </Button>
              <Text className="text-xs">{t('login.pasteTokenBelow')}</Text>
            </Stack>

            <Text as="i" className="text-xs">
              <Trans
                components={{ scopes: <RequiredScopesLink /> }}
                i18nKey="login.requiredScopesHint"
              />
            </Text>
          </Stack>

          <FormControl required>
            <FormControl.Label>{t('login.token')}</FormControl.Label>
            <TextInput
              aria-invalid={errors.token ? 'true' : 'false'}
              block
              // className={
              //   errors.token
              //     ? 'border-gitify-textInput-error'
              //     : 'border-gitify-textInput-default'
              // }
              className="border-red-600"
              data-testid="login-token"
              name="token"
              onChange={handleInputChange}
              placeholder={t('login.tokenPlaceholder')}
              trailingAction={
                <TextInput.Action
                  aria-label={
                    maskClientSecret
                      ? t('login.showToken')
                      : t('login.hideToken')
                  }
                  icon={maskClientSecret ? EyeIcon : EyeClosedIcon}
                  onClick={() => setMaskClientSecret(!maskClientSecret)}
                />
              }
              type={maskClientSecret ? 'password' : 'text'}
              value={formData.token}
            />
            {errors.token && (
              <FormControl.Validation variant="error">
                {errors.token}
              </FormControl.Validation>
            )}
          </FormControl>
        </Stack>
      </Contents>

      <Footer justify="space-between">
        <Tooltip direction="ne" text={t('login.githubDocs')}>
          <Button
            data-testid="login-docs"
            leadingVisual={BookIcon}
            onClick={() => openExternalLink(Constants.GITHUB_DOCS.PAT_URL)}
            size="small"
          >
            {t('login.docs')}
          </Button>
        </Tooltip>

        <Button
          data-testid="login-submit"
          leadingVisual={SignInIcon}
          loading={isVerifyingCredentials}
          onClick={handleSubmit}
          variant="primary"
        >
          {t('login.title')}
        </Button>
      </Footer>
    </Page>
  );
};
