/**
 * Organization Integration Management & Google OAuth Controller (/api/integrations).
 * Stores per-company Gmail, Jira, and Notion credentials AES-256-GCM encrypted in dataStore.
 */

const axios = require('axios');
const crypto = require('crypto');
const config = require('../config/environment');
const dataStore = require('../config/dataStore');
const { encryptSecret, decryptSecret } = require('../config/encryption');
const { signTenantContext, buildEncryptedOrgSecretsHeader } = require('../config/signedContext');

function sanitizeIntegration(item) {
  return {
    id: item.id,
    orgId: item.orgId,
    provider: item.provider,
    accountLabel: item.accountLabel,
    accountEmailOrWorkspace: item.accountEmailOrWorkspace,
    status: item.status,
    scopes: item.scopes || [],
    metadata: item.metadata || {},
    lastSyncAt: item.lastSyncAt,
    lastError: item.lastError,
    updatedAt: item.updatedAt,
  };
}

function buildStateSignature(encoded) {
  return crypto
    .createHmac('sha256', config.internalApiKey)
    .update(encoded)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

async function listOrgIntegrations(req, res, next) {
  try {
    const items = await dataStore.listIntegrationsByOrg(req.user.orgId);
    return res.status(200).json({
      success: true,
      data: items.map(sanitizeIntegration),
    });
  } catch (err) {
    return next(err);
  }
}

async function connectJira(req, res, next) {
  try {
    const baseUrl = String(req.body?.baseUrl || '').trim().replace(/\/+$/, '');
    const email = String(req.body?.email || '').trim();
    const apiToken = String(req.body?.apiToken || '').trim();
    const projectKey = String(req.body?.projectKey || 'ALPHA').trim().toUpperCase();
    const accountLabel = String(req.body?.accountLabel || `Jira (${projectKey})`).trim();

    if (!baseUrl || !email || !apiToken) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Jira baseUrl, email, and apiToken are required.' },
      });
    }

    // Validate live credentials against Jira Cloud /rest/api/3/myself
    let displayName = email;
    try {
      const authHeader = `Basic ${Buffer.from(`${email}:${apiToken}`).toString('base64')}`;
      const probe = await axios.get(`${baseUrl}/rest/api/3/myself`, {
        headers: { Authorization: authHeader, Accept: 'application/json' },
        timeout: 10000,
      });
      displayName = probe.data?.displayName || email;
    } catch (err) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'JIRA_AUTH_FAILED',
          message: `Jira verification failed (${err.response?.status || err.message}). Check URL, email, and API token.`,
        },
      });
    }

    const encrypted = encryptSecret(
      JSON.stringify({
        base_url: baseUrl,
        email,
        api_token: apiToken,
        project_key: projectKey,
      })
    );

    const saved = await dataStore.upsertIntegration({
      orgId: req.user.orgId,
      provider: 'jira',
      accountLabel,
      accountEmailOrWorkspace: baseUrl,
      status: 'connected',
      encryptedCredentials: encrypted,
      scopes: ['jira.read', 'jira.write'],
      metadata: { siteUrl: baseUrl, projectKey, accountHolder: displayName },
      connectedBy: req.user.userId,
    });

    await dataStore.recordAuditLog({
      orgId: req.user.orgId,
      actorUserId: req.user.userId,
      actorEmail: req.user.email,
      actionType: 'integration.jira.connected',
      targetResource: baseUrl,
      status: 'success',
      metadata: { projectKey },
      ipAddress: req.ip,
    });

    return res.status(200).json({ success: true, data: sanitizeIntegration(saved) });
  } catch (err) {
    return next(err);
  }
}

async function connectNotion(req, res, next) {
  try {
    const apiKey = String(req.body?.apiKey || '').trim();
    const databaseId = String(req.body?.databaseId || '').trim() || null;
    const accountLabel = String(req.body?.accountLabel || 'Company Notion').trim();

    if (!apiKey) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Notion integration token (apiKey) is required.' },
      });
    }

    let workspaceName = accountLabel;
    let botId = 'notion-bot';
    try {
      const probe = await axios.get('https://api.notion.com/v1/users/me', {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Notion-Version': '2022-06-28',
        },
        timeout: 10000,
      });
      workspaceName = probe.data?.bot?.workspace_name || probe.data?.name || accountLabel;
      botId = probe.data?.id || botId;
    } catch (err) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'NOTION_AUTH_FAILED',
          message: `Notion verification failed (${err.response?.status || err.message}).`,
        },
      });
    }

    const encrypted = encryptSecret(
      JSON.stringify({
        api_key: apiKey,
        database_id: databaseId,
      })
    );

    const saved = await dataStore.upsertIntegration({
      orgId: req.user.orgId,
      provider: 'notion',
      accountLabel: workspaceName,
      accountEmailOrWorkspace: `${workspaceName} (${botId.slice(0, 8)})`,
      status: 'connected',
      encryptedCredentials: encrypted,
      scopes: ['notion.read'],
      metadata: { workspaceName, defaultDatabaseId: databaseId },
      connectedBy: req.user.userId,
    });

    await dataStore.recordAuditLog({
      orgId: req.user.orgId,
      actorUserId: req.user.userId,
      actorEmail: req.user.email,
      actionType: 'integration.notion.connected',
      targetResource: workspaceName,
      status: 'success',
      ipAddress: req.ip,
    });

    return res.status(200).json({ success: true, data: sanitizeIntegration(saved) });
  } catch (err) {
    return next(err);
  }
}

async function connectGmailManual(req, res, next) {
  try {
    const clientId = String(req.body?.clientId || process.env.GMAIL_CLIENT_ID || '').trim();
    const clientSecret = String(req.body?.clientSecret || process.env.GMAIL_CLIENT_SECRET || '').trim();
    const refreshToken = String(req.body?.refreshToken || '').trim();
    const accountLabel = String(req.body?.accountLabel || 'Company Mailbox').trim();

    if (!clientId || !clientSecret || !refreshToken) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Google OAuth clientId, clientSecret, and refreshToken are required.',
        },
      });
    }

    let mailboxEmail = accountLabel;
    let grantedScopes = ['gmail.readonly'];
    try {
      const tokenResp = await axios.post(
        'https://oauth2.googleapis.com/token',
        new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          refresh_token: refreshToken,
          grant_type: 'refresh_token',
        }),
        { timeout: 10000 }
      );
      const accessToken = tokenResp.data?.access_token;
      if (!accessToken) throw new Error('No access token returned');

      if (tokenResp.data?.scope) {
        grantedScopes = String(tokenResp.data.scope).split(/\s+/).filter(Boolean);
      }

      const profileResp = await axios.get(
        'https://gmail.googleapis.com/gmail/v1/users/me/profile',
        { headers: { Authorization: `Bearer ${accessToken}` }, timeout: 10000 }
      );
      mailboxEmail = profileResp.data?.emailAddress || accountLabel;
    } catch (err) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'GMAIL_AUTH_FAILED',
          message: `Google OAuth verification failed (${err.response?.data?.error_description || err.message}).`,
        },
      });
    }

    const encrypted = encryptSecret(
      JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        mailbox_email: mailboxEmail,
      })
    );

    const saved = await dataStore.upsertIntegration({
      orgId: req.user.orgId,
      provider: 'gmail',
      accountLabel: accountLabel || mailboxEmail,
      accountEmailOrWorkspace: mailboxEmail,
      status: 'connected',
      encryptedCredentials: encrypted,
      scopes: grantedScopes,
      metadata: { mailboxEmail },
      connectedBy: req.user.userId,
    });

    await dataStore.recordAuditLog({
      orgId: req.user.orgId,
      actorUserId: req.user.userId,
      actorEmail: req.user.email,
      actionType: 'integration.gmail.connected',
      targetResource: mailboxEmail,
      status: 'success',
      metadata: { scopes: grantedScopes },
      ipAddress: req.ip,
    });

    return res.status(200).json({ success: true, data: sanitizeIntegration(saved) });
  } catch (err) {
    return next(err);
  }
}

function startGmailOAuth(req, res) {
  const clientId = String(req.query?.clientId || process.env.GMAIL_CLIENT_ID || '').trim();
  const clientSecret = String(req.query?.clientSecret || process.env.GMAIL_CLIENT_SECRET || '').trim();
  if (!clientId || !clientSecret) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'OAUTH_CLIENT_MISSING',
        message: 'Provide Google OAuth Client ID and Client Secret to initiate consent flow.',
      },
    });
  }

  const redirectUri = `${req.protocol}://${req.get('host')}/api/integrations/gmail/oauth/callback`;
  const statePayload = Buffer.from(
    JSON.stringify({
      orgId: req.user.orgId,
      userId: req.user.userId,
      userEmail: req.user.email,
      clientId,
      clientSecret,
      redirectUri,
      exp: Math.floor(Date.now() / 1000) + 600,
    }),
    'utf8'
  )
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  const sig = buildStateSignature(statePayload);
  const fullState = `${statePayload}.${sig}`;

  const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  authUrl.searchParams.set('client_id', clientId);
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set(
    'scope',
    'https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.send'
  );
  authUrl.searchParams.set('access_type', 'offline');
  authUrl.searchParams.set('prompt', 'consent');
  authUrl.searchParams.set('state', fullState);

  return res.status(200).json({
    success: true,
    data: { authUrl: authUrl.toString(), redirectUri },
  });
}

async function handleGmailOAuthCallback(req, res) {
  const code = String(req.query?.code || '');
  const state = String(req.query?.state || '');
  const [encoded, sig] = state.split('.');
  const frontRedirect = `${config.clientOrigin.replace(/\/+$/, '')}/integrations`;

  if (!code || !encoded || !sig || sig !== buildStateSignature(encoded)) {
    return res.redirect(`${frontRedirect}?oauth_error=invalid_state`);
  }

  try {
    const padded = encoded.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((encoded.length + 3) % 4);
    const parsedState = JSON.parse(Buffer.from(padded, 'base64').toString('utf8'));
    if (parsedState.exp < Math.floor(Date.now() / 1000)) {
      return res.redirect(`${frontRedirect}?oauth_error=expired_state`);
    }

    const tokenResp = await axios.post(
      'https://oauth2.googleapis.com/token',
      new URLSearchParams({
        code,
        client_id: parsedState.clientId,
        client_secret: parsedState.clientSecret,
        redirect_uri: parsedState.redirectUri,
        grant_type: 'authorization_code',
      }),
      { timeout: 15000 }
    );

    const refreshToken = tokenResp.data?.refresh_token;
    const accessToken = tokenResp.data?.access_token;
    if (!refreshToken || !accessToken) {
      return res.redirect(`${frontRedirect}?oauth_error=missing_refresh_token`);
    }

    const profileResp = await axios.get('https://gmail.googleapis.com/gmail/v1/users/me/profile', {
      headers: { Authorization: `Bearer ${accessToken}` },
      timeout: 10000,
    });
    const mailboxEmail = profileResp.data?.emailAddress || 'company-gmail';
    const scopes = String(tokenResp.data?.scope || '').split(/\s+/).filter(Boolean);

    const encrypted = encryptSecret(
      JSON.stringify({
        client_id: parsedState.clientId,
        client_secret: parsedState.clientSecret,
        refresh_token: refreshToken,
        mailbox_email: mailboxEmail,
      })
    );

    await dataStore.upsertIntegration({
      orgId: parsedState.orgId,
      provider: 'gmail',
      accountLabel: mailboxEmail,
      accountEmailOrWorkspace: mailboxEmail,
      status: 'connected',
      encryptedCredentials: encrypted,
      scopes,
      metadata: { mailboxEmail },
      connectedBy: parsedState.userId,
    });

    await dataStore.recordAuditLog({
      orgId: parsedState.orgId,
      actorUserId: parsedState.userId,
      actorEmail: parsedState.userEmail || '',
      actionType: 'integration.gmail.oauth_connected',
      targetResource: mailboxEmail,
      status: 'success',
      metadata: { scopes },
    });

    return res.redirect(`${frontRedirect}?connected=gmail`);
  } catch (err) {
    return res.redirect(`${frontRedirect}?oauth_error=${encodeURIComponent(err.message)}`);
  }
}

async function testOrgIntegration(req, res, next) {
  try {
    const item = await dataStore.findIntegrationById(req.params.id, req.user.orgId);
    if (!item) {
      return res.status(404).json({
        success: false,
        error: { code: 'INTEGRATION_NOT_FOUND', message: 'Integration not found for your company.' },
      });
    }

    const decrypted = JSON.parse(decryptSecret(item.encryptedCredentials));
    const credsBundle = {
      [item.provider]:
        item.provider === 'gmail' ? { ...decrypted, mailbox_email: item.accountEmailOrWorkspace } : decrypted,
    };

    const toolMap = {
      gmail: { name: 'gmail_search_emails', arguments: { query: 'in:inbox', max_results: 3 } },
      jira: { name: 'jira_get_sprint_issues', arguments: {} },
      notion: { name: 'notion_search_pages', arguments: { query: 'a' } },
    };
    const probeTool = toolMap[item.provider];

    const ctxHdrs = signTenantContext({
      orgId: req.user.orgId,
      userId: req.user.userId,
      role: req.user.role,
      permissions: req.user.permissions,
      companyEmail: req.user.orgPrimaryEmail,
      strictOrgMode: true,
    });
    const secretHdrs = buildEncryptedOrgSecretsHeader({
      company_email: req.user.orgPrimaryEmail,
      strict_org_mode: true,
      credentials: credsBundle,
    });

    const start = Date.now();
    const response = await axios.post(
      `${config.aiServiceUrl}/api/v1/mcp/tools/call`,
      probeTool,
      {
        headers: {
          'x-internal-key': config.internalApiKey,
          'Content-Type': 'application/json',
          ...ctxHdrs,
          ...secretHdrs,
        },
        timeout: 15000,
      }
    );
    const latencyMs = Date.now() - start;

    return res.status(200).json({
      success: true,
      data: {
        provider: item.provider,
        latencyMs,
        result: response.data,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function disconnectIntegration(req, res, next) {
  try {
    const existing = await dataStore.findIntegrationById(req.params.id, req.user.orgId);
    if (!existing) {
      return res.status(404).json({
        success: false,
        error: { code: 'INTEGRATION_NOT_FOUND', message: 'Integration not found.' },
      });
    }

    await dataStore.deleteIntegration(req.params.id, req.user.orgId);
    await dataStore.recordAuditLog({
      orgId: req.user.orgId,
      actorUserId: req.user.userId,
      actorEmail: req.user.email,
      actionType: `integration.${existing.provider}.disconnected`,
      targetResource: existing.accountEmailOrWorkspace,
      status: 'success',
      ipAddress: req.ip,
    });

    return res.status(200).json({ success: true, message: 'Integration removed cleanly.' });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listOrgIntegrations,
  connectJira,
  connectNotion,
  connectGmailManual,
  startGmailOAuth,
  handleGmailOAuthCallback,
  testOrgIntegration,
  disconnectIntegration,
};
