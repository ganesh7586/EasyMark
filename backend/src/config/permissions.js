/**
 * Role-Based Access Control (RBAC) Permission Definitions.
 */

const ALL_PERMISSIONS = [
  'platform.manage_orgs',
  'org.manage_team',
  'integrations.manage',
  'integrations.read',
  'docs.upload',
  'docs.delete',
  'docs.read',
  'actions.send_email',
  'actions.write_jira',
  'actions.write_notion',
  'audit.view',
];

const ROLE_DEFAULT_PERMISSIONS = {
  super_admin: [...ALL_PERMISSIONS],
  company_admin: [
    'org.manage_team',
    'integrations.manage',
    'integrations.read',
    'docs.upload',
    'docs.delete',
    'docs.read',
    'actions.send_email',
    'actions.write_jira',
    'actions.write_notion',
    'audit.view',
  ],
  employee: [
    'integrations.read',
    'docs.read',
    'actions.send_email',
    'actions.write_jira',
  ],
};

function resolveEffectivePermissions(role, customPermissions = null) {
  if (Array.isArray(customPermissions) && customPermissions.length > 0) {
    return Array.from(new Set(customPermissions));
  }
  return [...(ROLE_DEFAULT_PERMISSIONS[role] || ROLE_DEFAULT_PERMISSIONS.employee)];
}

function getAllowedSources(permissions = []) {
  const sources = [];
  if (permissions.includes('docs.read')) sources.push('docs');
  if (permissions.includes('integrations.read')) {
    sources.push('gmail', 'notion', 'jira');
  }
  return sources;
}

module.exports = {
  ALL_PERMISSIONS,
  ROLE_DEFAULT_PERMISSIONS,
  resolveEffectivePermissions,
  getAllowedSources,
};
