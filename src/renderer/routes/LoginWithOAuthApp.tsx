import { type FC, useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

import {
  BookIcon,
  EyeClosedIcon,
  EyeIcon,
  PersonIcon,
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
import type { ClientID, ClientSecret, Hostname, Token } from '../types';
import type { LoginOAuthAppOptions } from '../utils/auth/types';
import {
  getNewOAuthAppURL,
  isValidClientId,
  isValidHostname,
  isValidToken,
} from '../utils/auth/utils';
import { openExternalLink } from '../utils/comms';
import { normalizeHostname } from '../utils/hosts';
import { rendererLogError } from '../utils/logger';

export interface IFormData {
  hostname: Hostname;
  clientId: ClientID;
  clientSecret: ClientSecret;
}

interface IFormErrors {
  hostname?: string;
  clientId?: string;
  clientSecret?: string;
  invalidCredentialsForHost?: string;
}

export const validateForm = (values: IFormData): IFormErrors => {
  const errors: IFormErrors = {};

  if (!values.hostname) {
    errors.hostname = i18n.t('validation.hostnameRequired');
  } else if (!isValidHostname(normalizeHostname(values.hostname))) {
    errors.hostname = i18n.t('validation.hostnameInvalid');
  }

  if (!values.clientId) {
    errors.clientId = i18n.t('validation.clientIdRequired');
  } else if (!isValidClientId(values.clientId)) {
    errors.clientId = i18n.t('validation.clientIdInvalid');
  }

  if (!values.clientSecret) {
    errors.clientSecret = i18n.t('validation.clientSecretRequired');
  } else if (!isValidToken(values.clientSecret as unknown as Token)) {
    errors.clientSecret = i18n.t('validation.clientSecretInvalid');
  }

  return errors;
};

export const LoginWithOAuthAppRoute: FC = () => {
  const navigate = useNavigate();

  const { loginWithOAuthApp } = useAppContext();
  const { t } = useTranslation();

  const [maskToken, setMaskToken] = useState(true);
  const [isVerifyingCredentials, setIsVerifyingCredentials] = useState(false);

  const [formData, setFormData] = useState({
    hostname: 'github.com' as Hostname,
    clientId: '' as ClientID,
    clientSecret: '' as ClientSecret,
  } as IFormData);

  const [errors, setErrors] = useState({} as IFormErrors);

  const handleSubmit = async () => {
    setIsVerifyingCredentials(true);

    const newErrors = validateForm(formData);

    setErrors(newErrors);

    if (!newErrors.hostname && !newErrors.clientId && !newErrors.clientSecret) {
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
        await loginWithOAuthApp({
          ...data,
          hostname: normalizeHostname(data.hostname),
        } as LoginOAuthAppOptions);
        navigate(-1);
      } catch (err) {
        rendererLogError(
          'loginWithOAuthApp',
          'Failed to login with OAuth App',
          err,
        );
        setErrors({
          invalidCredentialsForHost: t('validation.failedToValidateOAuth', {
            hostname: data.hostname,
          }),
        });
      }
    },
    [loginWithOAuthApp, t],
  );

  return (
    <Page testId="Login With OAuth App">
      <Header icon={PersonIcon}>{t('login.withOAuth')}</Header>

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
            title={t('validation.validationErrors')}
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
              className={
                errors.hostname
                  ? 'border-gitify-textInput-error'
                  : 'border-gitify-textInput-default'
              }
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
          <Stack align="center" direction="horizontal" gap="condensed">
            <Button
              data-testid="login-create-oauth-app"
              disabled={!formData.hostname}
              leadingVisual={PersonIcon}
              onClick={() =>
                openExternalLink(getNewOAuthAppURL(formData.hostname))
              }
              size="small"
            >
              {t('login.createOAuthApp')}
            </Button>
            <Text className="text-xs">{t('login.useCredentialsBelow')}</Text>
          </Stack>
          <FormControl required>
            <FormControl.Label>{t('login.clientId')}</FormControl.Label>
            <TextInput
              aria-invalid={errors.clientId ? 'true' : 'false'}
              block
              data-testid="login-clientId"
              name="clientId"
              onChange={handleInputChange}
              placeholder={t('login.clientIdPlaceholder')}
              value={formData.clientId}
            />
            {errors.clientId && (
              <FormControl.Validation variant="error">
                {errors.clientId}
              </FormControl.Validation>
            )}
          </FormControl>
          <FormControl required>
            <FormControl.Label>{t('login.clientSecret')}</FormControl.Label>
            <TextInput
              aria-invalid={errors.clientSecret ? 'true' : 'false'}
              block
              data-testid="login-clientSecret"
              name="clientSecret"
              onChange={handleInputChange}
              placeholder={t('login.clientSecretPlaceholder')}
              trailingAction={
                <TextInput.Action
                  aria-label={
                    maskToken ? t('login.showToken') : t('login.hideToken')
                  }
                  icon={maskToken ? EyeIcon : EyeClosedIcon}
                  onClick={() => setMaskToken(!maskToken)}
                />
              }
              type={maskToken ? 'password' : 'text'}
              value={formData.clientSecret}
            />
            {errors.clientSecret && (
              <FormControl.Validation variant="error">
                {errors.clientSecret}
              </FormControl.Validation>
            )}
          </FormControl>
        </Stack>
      </Contents>

      <Footer justify="space-between">
        <Tooltip text={t('login.githubDocs')}>
          <Button
            data-testid="login-docs"
            leadingVisual={BookIcon}
            onClick={() => openExternalLink(Constants.GITHUB_DOCS.OAUTH_URL)}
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
