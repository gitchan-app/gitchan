import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import tls from 'node:tls';

import {
  GhesMockServer,
  mockRawNotification,
} from '../../__helpers__/ghes-mock-server';
import { mockGitHubEnterpriseServerAccount } from '../../__mocks__/account-mocks';
import { defaultSettings } from '../../context/defaults';
import type { Account, Hostname, SettingsState } from '../../types';
import { Errors } from '../errors';
import * as logger from '../logger';
import { getAllNotifications } from '../notifications/notifications';
import { fetchAuthenticatedUserDetails } from './client';
import { resetRateLimitState } from './rateLimit';
import { clearConditionalRequestCache } from './request';

type TlsWithDefaults = typeof tls & {
  getCACertificates?: (type: 'default') => string[];
  setDefaultCACertificates?: (certs: string[]) => void;
};

const nodeTls = tls as TlsWithDefaults;

const OPENSSL_CONFIG = [
  '[req]',
  'distinguished_name = dn',
  'x509_extensions = v3',
  'prompt = no',
  '[dn]',
  'CN = 127.0.0.1',
  '[v3]',
  'subjectAltName = IP:127.0.0.1',
  'basicConstraints = critical, CA:TRUE',
  'keyUsage = critical, digitalSignature, keyEncipherment, keyCertSign',
  'extendedKeyUsage = serverAuth',
  '',
].join('\n');

/**
 * Make a throwaway self signed certificate for 127.0.0.1 with the openssl
 * command. Returns null when openssl is not available.
 */
function createSelfSignedCertificate(): {
  dir: string;
  key: string;
  cert: string;
} | null {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gitchan-ghes-tls-'));

  try {
    fs.writeFileSync(path.join(dir, 'openssl.cnf'), OPENSSL_CONFIG);
    execFileSync(
      'openssl',
      [
        'req',
        '-x509',
        '-newkey',
        'rsa:2048',
        '-nodes',
        '-keyout',
        path.join(dir, 'key.pem'),
        '-out',
        path.join(dir, 'cert.pem'),
        '-days',
        '1',
        '-config',
        path.join(dir, 'openssl.cnf'),
      ],
      { stdio: 'ignore' },
    );

    return {
      dir,
      key: fs.readFileSync(path.join(dir, 'key.pem'), 'utf8'),
      cert: fs.readFileSync(path.join(dir, 'cert.pem'), 'utf8'),
    };
  } catch {
    fs.rmSync(dir, { recursive: true, force: true });
    return null;
  }
}

const canSetDefaultCa =
  typeof nodeTls.getCACertificates === 'function' &&
  typeof nodeTls.setDefaultCACertificates === 'function';
const certificate = canSetDefaultCa ? createSelfSignedCertificate() : null;
const describeHttps = certificate ? describe : describe.skip;

describeHttps(
  certificate
    ? 'GitHub Enterprise Server mock over https'
    : 'GitHub Enterprise Server mock over https (skipped: needs the openssl command and tls.setDefaultCACertificates, Node 24.5 or newer)',
  () => {
    const server = new GhesMockServer();
    const settings: SettingsState = {
      ...defaultSettings,
      participating: false,
      fetchAllNotifications: true,
      detailedNotifications: false,
    };

    let account: Account;
    let originalCa: string[];

    beforeAll(async () => {
      originalCa = nodeTls.getCACertificates('default');
      await server.start({ key: certificate.key, cert: certificate.cert });
      account = {
        ...mockGitHubEnterpriseServerAccount,
        hostname: `127.0.0.1:${server.port}` as Hostname,
      };
    });

    afterAll(async () => {
      nodeTls.setDefaultCACertificates(originalCa);
      await server.stop();
      fs.rmSync(certificate.dir, { recursive: true, force: true });
    });

    beforeEach(() => {
      jest.spyOn(logger, 'rendererLogError').mockImplementation();
      jest.spyOn(logger, 'rendererLogWarn').mockImplementation();
      server.reset();
      server.notifications = [mockRawNotification('1', server.baseUrl)];
    });

    afterEach(() => {
      jest.restoreAllMocks();
      clearConditionalRequestCache();
      resetRateLimitState();
    });

    it('refuses an untrusted certificate and reports a network error', async () => {
      nodeTls.setDefaultCACertificates(originalCa);

      const result = await getAllNotifications({
        auth: { accounts: [account] },
        settings,
      });

      expect(result[0].error).toBe(Errors.NETWORK);
      expect(server.apiRequests()).toHaveLength(0);
    });

    it('lists notifications over https once the company root is trusted', async () => {
      nodeTls.setDefaultCACertificates([...originalCa, certificate.cert]);

      const first = await getAllNotifications({
        auth: { accounts: [account] },
        settings,
      });
      const second = await getAllNotifications({
        auth: { accounts: [account] },
        settings,
      });
      const details = await fetchAuthenticatedUserDetails(
        account.hostname,
        account.token,
      );

      expect(first[0].error).toBeNull();
      expect(first[0].notifications.map((n) => n.id)).toEqual(['1']);
      expect(second[0].notifications.map((n) => n.id)).toEqual(['1']);
      expect(details.data.viewer.login).toBe('octocat');

      expect(server.apiRequests().map((r) => `${r.method} ${r.path}`)).toEqual([
        'GET /api/v3/notifications?participating=false',
        'GET /api/v3/notifications?participating=false',
        'POST /api/graphql',
      ]);
      expect(server.apiRequests()[1].headers['if-modified-since']).toBe(
        server.lastModified,
      );
    });
  },
);
