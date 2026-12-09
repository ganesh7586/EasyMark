/**
 * Unified Multi-Tenant Repository Store.
 * Uses MongoDB Atlas (via Mongoose) when connected, and transparently falls back
 * to a local non-production JSON dev store when Atlas is unreachable.
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const config = require('./environment');
const { isDbConnected } = require('./database');
const {
  OrganizationModel,
  UserModel,
  OrgInvitationModel,
  IntegrationModel,
  PendingActionModel,
  AuditLogModel,
} = require('../models/schemas');

const DEV_STORE_PATH = path.resolve(__dirname, '../../.dev-data.json');

const EMPTY_DEV_STATE = {
  organizations: [],
  users: [],
  invitations: [],
  integrations: [],
  pendingActions: [],
  auditLogs: [],
};

let memoryState = null;

function shouldPersistDevFile() {
  return config.nodeEnv !== 'test';
}

function loadDevState() {
  if (memoryState) return memoryState;
  if (shouldPersistDevFile() && fs.existsSync(DEV_STORE_PATH)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(DEV_STORE_PATH, 'utf8'));
      memoryState = { ...EMPTY_DEV_STATE, ...parsed };
      return memoryState;
    } catch {
      // Corrupt dev cache; reset cleanly
    }
  }
  memoryState = JSON.parse(JSON.stringify(EMPTY_DEV_STATE));
  return memoryState;
}

function saveDevState() {
  if (!shouldPersistDevFile() || !memoryState) return;
  try {
    fs.writeFileSync(DEV_STORE_PATH, JSON.stringify(memoryState, null, 2), 'utf8');
  } catch (err) {
    console.warn('[DevStore] Failed to persist dev cache:', err.message);
  }
}

function resetDevStoreForTests() {
  memoryState = JSON.parse(JSON.stringify(EMPTY_DEV_STATE));
}

function newId() {
  return crypto.randomBytes(12).toString('hex');
}

function normalizeDoc(doc) {
  if (!doc) return null;
  const plain = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  plain.id = String(plain._id || plain.id);
  return plain;
}

async function createOrganization({ name, slug, primaryEmail }) {
  if (isDbConnected()) {
    const created = await OrganizationModel.create({
      name,
      slug: slug.toLowerCase(),
      primaryEmail: primaryEmail.toLowerCase(),
    });
    return normalizeDoc(created);
  }

  const state = loadDevState();
  if (state.organizations.some((o) => o.slug === slug.toLowerCase())) {
    const err = new Error('Organization slug already exists');
    err.code = 11000;
    throw err;
  }
  const now = new Date().toISOString();
  const org = {
    id: newId(),
    name,
    slug: slug.toLowerCase(),
    primaryEmail: primaryEmail.toLowerCase(),
    plan: 'business',
    status: 'active',
    settings: { allowEmployeeActions: true, requireActionConfirmation: true },
    createdAt: now,
    updatedAt: now,
  };
  state.organizations.push(org);
  saveDevState();
  return normalizeDoc(org);
}

async function findOrganizationById(id) {
  if (!id) return null;
  if (isDbConnected()) {
    return normalizeDoc(await OrganizationModel.findById(id));
  }
  const state = loadDevState();
  return normalizeDoc(state.organizations.find((o) => o.id === String(id)));
}

async function findOrganizationBySlug(slug) {
  if (!slug) return null;
  const clean = slug.toLowerCase();
  if (isDbConnected()) {
    return normalizeDoc(await OrganizationModel.findOne({ slug: clean }));
  }
  const state = loadDevState();
  return normalizeDoc(state.organizations.find((o) => o.slug === clean));
}

async function createUser({ orgId, email, passwordHash, fullName, role, permissions }) {
  const cleanEmail = email.toLowerCase().trim();
  if (isDbConnected()) {
    const created = await UserModel.create({
      orgId: String(orgId),
      email: cleanEmail,
      passwordHash,
      fullName,
      role,
      permissions,
    });
    return normalizeDoc(created);
  }

  const state = loadDevState();
  if (state.users.some((u) => u.email === cleanEmail)) {
    const err = new Error('User email already exists');
    err.code = 11000;
    throw err;
  }
  const now = new Date().toISOString();
  const user = {
    id: newId(),
    orgId: String(orgId),
    email: cleanEmail,
    passwordHash,
    fullName,
    role: role || 'employee',
    permissions: permissions || undefined,
    status: 'active',
    lastLoginAt: null,
    createdAt: now,
    updatedAt: now,
  };
  state.users.push(user);
  saveDevState();
  return normalizeDoc(user);
}

async function findUserByEmail(email) {
  if (!email) return null;
  const cleanEmail = email.toLowerCase().trim();
  if (isDbConnected()) {
    return normalizeDoc(await UserModel.findOne({ email: cleanEmail }));
  }
  const state = loadDevState();
  return normalizeDoc(state.users.find((u) => u.email === cleanEmail));
}

async function findUserById(id) {
  if (!id) return null;
  if (isDbConnected()) {
    return normalizeDoc(await UserModel.findById(id));
  }
  const state = loadDevState();
  return normalizeDoc(state.users.find((u) => u.id === String(id)));
}

async function listUsersByOrg(orgId) {
  if (isDbConnected()) {
    const rows = await UserModel.find({ orgId: String(orgId) }).sort({ createdAt: 1 });
    return rows.map(normalizeDoc);
  }
  const state = loadDevState();
  return state.users.filter((u) => u.orgId === String(orgId)).map(normalizeDoc);
}

async function updateUser(id, orgId, patch) {
  if (isDbConnected()) {
    const updated = await UserModel.findOneAndUpdate(
      { _id: id, orgId: String(orgId) },
      { $set: patch },
      { new: true }
    );
    return normalizeDoc(updated);
  }
  const state = loadDevState();
  const idx = state.users.findIndex((u) => u.id === String(id) && u.orgId === String(orgId));
  if (idx === -1) return null;
  state.users[idx] = { ...state.users[idx], ...patch, updatedAt: new Date().toISOString() };
  saveDevState();
  return normalizeDoc(state.users[idx]);
}

async function createInvitation({ orgId, email, role, permissions, tokenHash, invitedBy, expiresAt }) {
  const cleanEmail = email.toLowerCase().trim();
  if (isDbConnected()) {
    const created = await OrgInvitationModel.create({
      orgId: String(orgId),
      email: cleanEmail,
      role,
      permissions,
      tokenHash,
      invitedBy: String(invitedBy),
      expiresAt,
    });
    return normalizeDoc(created);
  }
  const state = loadDevState();
  const inv = {
    id: newId(),
    orgId: String(orgId),
    email: cleanEmail,
    role: role || 'employee',
    permissions: permissions || undefined,
    tokenHash,
    invitedBy: String(invitedBy),
    expiresAt: new Date(expiresAt).toISOString(),
    acceptedAt: null,
    createdAt: new Date().toISOString(),
  };
  state.invitations.push(inv);
  saveDevState();
  return normalizeDoc(inv);
}

async function findInvitationByTokenHash(tokenHash) {
  if (isDbConnected()) {
    return normalizeDoc(await OrgInvitationModel.findOne({ tokenHash }));
  }
  const state = loadDevState();
  return normalizeDoc(state.invitations.find((inv) => inv.tokenHash === tokenHash));
}

async function listInvitationsByOrg(orgId) {
  if (isDbConnected()) {
    const rows = await OrgInvitationModel.find({
      orgId: String(orgId),
      acceptedAt: null,
    }).sort({ createdAt: -1 });
    return rows.map(normalizeDoc);
  }
  const state = loadDevState();
  return state.invitations
    .filter((inv) => inv.orgId === String(orgId) && !inv.acceptedAt)
    .map(normalizeDoc);
}

async function markInvitationAccepted(id) {
  const now = new Date();
  if (isDbConnected()) {
    return normalizeDoc(
      await OrgInvitationModel.findByIdAndUpdate(id, { $set: { acceptedAt: now } }, { new: true })
    );
  }
  const state = loadDevState();
  const idx = state.invitations.findIndex((inv) => inv.id === String(id));
  if (idx === -1) return null;
  state.invitations[idx].acceptedAt = now.toISOString();
  saveDevState();
  return normalizeDoc(state.invitations[idx]);
}

async function upsertIntegration({
  orgId,
  provider,
  accountLabel,
  accountEmailOrWorkspace,
  status = 'connected',
  encryptedCredentials,
  scopes = [],
  metadata = {},
  connectedBy,
}) {
  const cleanAccount = String(accountEmailOrWorkspace).trim();
  if (isDbConnected()) {
    const updated = await IntegrationModel.findOneAndUpdate(
      { orgId: String(orgId), provider, accountEmailOrWorkspace: cleanAccount },
      {
        $set: {
          accountLabel,
          status,
          encryptedCredentials,
          scopes,
          metadata,
          connectedBy: String(connectedBy),
          lastSyncAt: new Date(),
          lastError: null,
        },
      },
      { upsert: true, new: true }
    );
    return normalizeDoc(updated);
  }

  const state = loadDevState();
  const idx = state.integrations.findIndex(
    (item) =>
      item.orgId === String(orgId) &&
      item.provider === provider &&
      item.accountEmailOrWorkspace === cleanAccount
  );
  const now = new Date().toISOString();
  const entry = {
    id: idx !== -1 ? state.integrations[idx].id : newId(),
    orgId: String(orgId),
    provider,
    accountLabel,
    accountEmailOrWorkspace: cleanAccount,
    status,
    encryptedCredentials,
    scopes,
    metadata,
    connectedBy: String(connectedBy),
    lastSyncAt: now,
    lastError: null,
    updatedAt: now,
  };
  if (idx !== -1) state.integrations[idx] = entry;
  else state.integrations.push(entry);
  saveDevState();
  return normalizeDoc(entry);
}

async function listIntegrationsByOrg(orgId) {
  if (isDbConnected()) {
    const rows = await IntegrationModel.find({ orgId: String(orgId) }).sort({ updatedAt: -1 });
    return rows.map(normalizeDoc);
  }
  const state = loadDevState();
  return state.integrations
    .filter((item) => item.orgId === String(orgId))
    .map(normalizeDoc);
}

async function findIntegrationById(id, orgId) {
  if (isDbConnected()) {
    return normalizeDoc(await IntegrationModel.findOne({ _id: id, orgId: String(orgId) }));
  }
  const state = loadDevState();
  return normalizeDoc(
    state.integrations.find((item) => item.id === String(id) && item.orgId === String(orgId))
  );
}

async function deleteIntegration(id, orgId) {
  if (isDbConnected()) {
    const res = await IntegrationModel.deleteOne({ _id: id, orgId: String(orgId) });
    return res.deletedCount > 0;
  }
  const state = loadDevState();
  const before = state.integrations.length;
  state.integrations = state.integrations.filter(
    (item) => !(item.id === String(id) && item.orgId === String(orgId))
  );
  saveDevState();
  return state.integrations.length < before;
}

async function createPendingAction({
  orgId,
  userId,
  threadId = null,
  toolName,
  requiredPermission,
  title,
  arguments: args,
  expiresInMinutes = 15,
}) {
  const expiresAt = new Date(Date.now() + expiresInMinutes * 60 * 1000);
  if (isDbConnected()) {
    const created = await PendingActionModel.create({
      orgId: String(orgId),
      userId: String(userId),
      threadId,
      toolName,
      requiredPermission,
      title,
      arguments: args,
      expiresAt,
    });
    return normalizeDoc(created);
  }
  const state = loadDevState();
  const action = {
    id: newId(),
    orgId: String(orgId),
    userId: String(userId),
    threadId,
    toolName,
    requiredPermission,
    title,
    arguments: args,
    status: 'pending',
    executionResult: null,
    expiresAt: expiresAt.toISOString(),
    createdAt: new Date().toISOString(),
  };
  state.pendingActions.push(action);
  saveDevState();
  return normalizeDoc(action);
}

async function findPendingAction(id, orgId) {
  if (isDbConnected()) {
    return normalizeDoc(await PendingActionModel.findOne({ _id: id, orgId: String(orgId) }));
  }
  const state = loadDevState();
  return normalizeDoc(
    state.pendingActions.find((a) => a.id === String(id) && a.orgId === String(orgId))
  );
}

async function updatePendingActionStatus(id, orgId, status, executionResult = null, updatedArgs = null) {
  const patch = { status, executionResult };
  if (updatedArgs) patch.arguments = updatedArgs;

  if (isDbConnected()) {
    return normalizeDoc(
      await PendingActionModel.findOneAndUpdate(
        { _id: id, orgId: String(orgId) },
        { $set: patch },
        { new: true }
      )
    );
  }
  const state = loadDevState();
  const idx = state.pendingActions.findIndex((a) => a.id === String(id) && a.orgId === String(orgId));
  if (idx === -1) return null;
  state.pendingActions[idx] = { ...state.pendingActions[idx], ...patch };
  saveDevState();
  return normalizeDoc(state.pendingActions[idx]);
}

async function recordAuditLog({
  orgId,
  actorUserId,
  actorEmail = 'unknown',
  actionType,
  targetResource = '',
  status = 'success',
  metadata = {},
  ipAddress = '',
}) {
  if (isDbConnected()) {
    const created = await AuditLogModel.create({
      orgId: String(orgId),
      actorUserId: String(actorUserId),
      actorEmail,
      actionType,
      targetResource,
      status,
      metadata,
      ipAddress,
    });
    return normalizeDoc(created);
  }
  const state = loadDevState();
  const entry = {
    id: newId(),
    orgId: String(orgId),
    actorUserId: String(actorUserId),
    actorEmail,
    actionType,
    targetResource,
    status,
    metadata,
    ipAddress,
    createdAt: new Date().toISOString(),
  };
  state.auditLogs.unshift(entry);
  if (state.auditLogs.length > 500) state.auditLogs.length = 500;
  saveDevState();
  return normalizeDoc(entry);
}

async function listAuditLogsByOrg(orgId, limit = 100) {
  if (isDbConnected()) {
    const rows = await AuditLogModel.find({ orgId: String(orgId) })
      .sort({ createdAt: -1 })
      .limit(limit);
    return rows.map(normalizeDoc);
  }
  const state = loadDevState();
  return state.auditLogs
    .filter((entry) => entry.orgId === String(orgId))
    .slice(0, limit)
    .map(normalizeDoc);
}

module.exports = {
  resetDevStoreForTests,
  createOrganization,
  findOrganizationById,
  findOrganizationBySlug,
  createUser,
  findUserByEmail,
  findUserById,
  listUsersByOrg,
  updateUser,
  createInvitation,
  findInvitationByTokenHash,
  listInvitationsByOrg,
  markInvitationAccepted,
  upsertIntegration,
  listIntegrationsByOrg,
  findIntegrationById,
  deleteIntegration,
  createPendingAction,
  findPendingAction,
  updatePendingActionStatus,
  recordAuditLog,
  listAuditLogsByOrg,
};
