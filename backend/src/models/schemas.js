/**
 * Mongoose Schemas for Multi-Tenant EasyMark SaaS Collections.
 */

const mongoose = require('mongoose');

const OrganizationSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    primaryEmail: { type: String, required: true, lowercase: true, trim: true },
    plan: { type: String, enum: ['starter', 'business', 'enterprise'], default: 'business' },
    status: { type: String, enum: ['active', 'suspended'], default: 'active' },
    settings: {
      allowEmployeeActions: { type: Boolean, default: true },
      requireActionConfirmation: { type: Boolean, default: true },
    },
  },
  { timestamps: true }
);

const UserSchema = new mongoose.Schema(
  {
    orgId: { type: String, required: true, index: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    fullName: { type: String, required: true, trim: true },
    role: { type: String, enum: ['super_admin', 'company_admin', 'employee'], default: 'employee' },
    permissions: { type: [String], default: undefined },
    status: { type: String, enum: ['active', 'disabled'], default: 'active' },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true }
);
UserSchema.index({ orgId: 1, role: 1 });

const OrgInvitationSchema = new mongoose.Schema(
  {
    orgId: { type: String, required: true, index: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    role: { type: String, enum: ['company_admin', 'employee'], default: 'employee' },
    permissions: { type: [String], default: undefined },
    tokenHash: { type: String, required: true, unique: true },
    invitedBy: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    acceptedAt: { type: Date, default: null },
  },
  { timestamps: true }
);
OrgInvitationSchema.index({ orgId: 1, email: 1 });

const IntegrationSchema = new mongoose.Schema(
  {
    orgId: { type: String, required: true, index: true },
    provider: { type: String, enum: ['gmail', 'notion', 'jira'], required: true },
    accountLabel: { type: String, required: true, trim: true },
    accountEmailOrWorkspace: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ['connected', 'disconnected', 'token_expired', 'error'],
      default: 'connected',
    },
    encryptedCredentials: { type: mongoose.Schema.Types.Mixed, required: true },
    scopes: { type: [String], default: [] },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    connectedBy: { type: String, required: true },
    lastSyncAt: { type: Date, default: Date.now },
    lastError: { type: String, default: null },
  },
  { timestamps: true }
);
IntegrationSchema.index(
  { orgId: 1, provider: 1, accountEmailOrWorkspace: 1 },
  { unique: true }
);

const PendingActionSchema = new mongoose.Schema(
  {
    orgId: { type: String, required: true, index: true },
    userId: { type: String, required: true },
    threadId: { type: String, default: null },
    toolName: { type: String, required: true },
    requiredPermission: { type: String, required: true },
    title: { type: String, required: true },
    arguments: { type: mongoose.Schema.Types.Mixed, required: true },
    status: {
      type: String,
      enum: ['pending', 'executed', 'cancelled', 'failed', 'expired'],
      default: 'pending',
    },
    executionResult: { type: mongoose.Schema.Types.Mixed, default: null },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

const AuditLogSchema = new mongoose.Schema(
  {
    orgId: { type: String, required: true, index: true },
    actorUserId: { type: String, required: true },
    actorEmail: { type: String, default: 'unknown' },
    actionType: { type: String, required: true },
    targetResource: { type: String, default: '' },
    status: { type: String, enum: ['success', 'denied', 'error'], default: 'success' },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    ipAddress: { type: String, default: '' },
  },
  { timestamps: true }
);
AuditLogSchema.index({ orgId: 1, createdAt: -1 });

const OrganizationModel =
  mongoose.models.Organization || mongoose.model('Organization', OrganizationSchema);
const UserModel = mongoose.models.User || mongoose.model('User', UserSchema);
const OrgInvitationModel =
  mongoose.models.OrgInvitation || mongoose.model('OrgInvitation', OrgInvitationSchema);
const IntegrationModel =
  mongoose.models.Integration || mongoose.model('Integration', IntegrationSchema);
const PendingActionModel =
  mongoose.models.PendingAction || mongoose.model('PendingAction', PendingActionSchema);
const AuditLogModel = mongoose.models.AuditLog || mongoose.model('AuditLog', AuditLogSchema);

module.exports = {
  OrganizationModel,
  UserModel,
  OrgInvitationModel,
  IntegrationModel,
  PendingActionModel,
  AuditLogModel,
};
