import React, { useState, useEffect } from 'react';
import { UserPlus, Copy, Check, RefreshCw, AlertCircle } from 'lucide-react';
import { getTeamMembers, inviteMember, updateTeamMember } from '../services/api';

export default function TeamView({ currentUserId, onNotify }) {
  const [members, setMembers] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('employee');
  const [inviting, setInviting] = useState(false);
  const [latestInviteLink, setLatestInviteLink] = useState(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const loadTeam = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await getTeamMembers();
      if (res?.success) {
        setMembers(res.data?.members || []);
        setInvitations(res.data?.invitations || []);
      }
    } catch (err) {
      setError(err?.response?.data?.error?.message || err.message || 'Unable to load team.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadTeam();
  }, []);

  const handleInvite = async (e) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    setInviting(true);
    setLatestInviteLink(null);
    try {
      const res = await inviteMember({ email: inviteEmail.trim(), role: inviteRole });
      if (res?.success) {
        setLatestInviteLink(res.data?.inviteLink);
        setInviteEmail('');
        onNotify?.({
          type: 'success',
          title: 'Invitation created',
          message: `Invite link generated for ${res.data?.invitation?.email}.`,
        });
        await loadTeam();
      }
    } catch (err) {
      onNotify?.({
        type: 'error',
        title: 'Invite failed',
        message: err?.response?.data?.error?.message || err.message,
      });
    } finally {
      setInviting(false);
    }
  };

  const togglePermission = async (member, permKey) => {
    const current = Array.isArray(member.permissions) ? member.permissions : [];
    const next = current.includes(permKey)
      ? current.filter((p) => p !== permKey)
      : [...current, permKey];

    try {
      await updateTeamMember(member.id, { permissions: next });
      setMembers((prev) =>
        prev.map((m) => (m.id === member.id ? { ...m, permissions: next } : m))
      );
      onNotify?.({ type: 'success', message: `Updated permissions for ${member.fullName}.` });
    } catch (err) {
      onNotify?.({
        type: 'error',
        message: err?.response?.data?.error?.message || err.message,
      });
    }
  };

  const toggleRole = async (member) => {
    const nextRole = member.role === 'company_admin' ? 'employee' : 'company_admin';
    try {
      const res = await updateTeamMember(member.id, { role: nextRole });
      if (res?.success) {
        setMembers((prev) => prev.map((m) => (m.id === member.id ? res.data : m)));
        onNotify?.({ type: 'success', message: `${member.fullName} is now ${nextRole}.` });
      }
    } catch (err) {
      onNotify?.({
        type: 'error',
        message: err?.response?.data?.error?.message || err.message,
      });
    }
  };

  return (
    <div className="flex-1 overflow-y-auto px-6 py-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-lg font-semibold text-zinc-950 tracking-tight">
              Team & Permissions
            </h1>
            <p className="text-xs text-zinc-500 mt-0.5">
              Invite employees and control access to company data and email actions
            </p>
          </div>
          <button
            type="button"
            onClick={loadTeam}
            disabled={isLoading}
            className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {/* Invite Employee Form */}
        <div className="border border-zinc-200 rounded-xl bg-white p-4 space-y-3">
          <form onSubmit={handleInvite} className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="colleague@company.com"
              className="flex-1 px-3 py-2 rounded-lg border border-zinc-200 text-xs text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-[#2563EB]"
            />
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value)}
              className="px-3 py-2 rounded-lg border border-zinc-200 bg-white text-xs text-zinc-800 focus:outline-none focus:border-[#2563EB]"
            >
              <option value="employee">Employee</option>
              <option value="company_admin">Company Admin</option>
            </select>
            <button
              type="submit"
              disabled={inviting || !inviteEmail.trim()}
              className="inline-flex items-center justify-center space-x-1.5 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white text-xs font-medium"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{inviting ? 'Inviting…' : 'Invite member'}</span>
            </button>
          </form>

          {latestInviteLink && (
            <div className="p-2.5 rounded-lg bg-zinc-50 border border-zinc-200 flex items-center justify-between gap-3 text-xs">
              <div className="truncate font-mono text-[11px] text-zinc-700">
                {latestInviteLink}
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(latestInviteLink);
                  setCopiedLink(true);
                  setTimeout(() => setCopiedLink(false), 1800);
                }}
                className="inline-flex items-center space-x-1 px-2.5 py-1 rounded border border-zinc-200 bg-white hover:bg-zinc-100 text-zinc-700 flex-shrink-0"
              >
                {copiedLink ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                <span>{copiedLink ? 'Copied' : 'Copy link'}</span>
              </button>
            </div>
          )}
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        {/* Members Table */}
        <div className="border border-zinc-200 rounded-xl bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50/80 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                  <th className="py-2.5 px-4">Member</th>
                  <th className="py-2.5 px-4">Role</th>
                  <th className="py-2.5 px-4 text-center">Read Tools</th>
                  <th className="py-2.5 px-4 text-center">Send Email</th>
                  <th className="py-2.5 px-4 text-center">Manage Docs</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 text-xs">
                {members.map((m) => {
                  const isSelf = m.id === currentUserId;
                  const perms = m.permissions || [];
                  return (
                    <tr key={m.id} className="hover:bg-zinc-50/60">
                      <td className="py-3 px-4">
                        <div className="font-medium text-zinc-900">
                          {m.fullName} {isSelf && <span className="text-[10px] text-zinc-400">(you)</span>}
                        </div>
                        <div className="text-[11px] text-zinc-500">{m.email}</div>
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          disabled={isSelf}
                          onClick={() => toggleRole(m)}
                          className="px-2 py-0.5 rounded border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 disabled:opacity-60 text-[11px] font-medium text-zinc-700"
                        >
                          {m.role}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <input
                          type="checkbox"
                          checked={perms.includes('integrations.read')}
                          onChange={() => togglePermission(m, 'integrations.read')}
                          className="rounded border-zinc-300 text-[#2563EB]"
                        />
                      </td>
                      <td className="py-3 px-4 text-center">
                        <input
                          type="checkbox"
                          checked={perms.includes('actions.send_email')}
                          onChange={() => togglePermission(m, 'actions.send_email')}
                          className="rounded border-zinc-300 text-[#2563EB]"
                        />
                      </td>
                      <td className="py-3 px-4 text-center">
                        <input
                          type="checkbox"
                          checked={perms.includes('docs.upload')}
                          onChange={() => togglePermission(m, 'docs.upload')}
                          className="rounded border-zinc-300 text-[#2563EB]"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {invitations.length > 0 && (
          <div className="border border-zinc-200 rounded-xl bg-white p-4 space-y-2 text-xs">
            <h2 className="font-semibold text-zinc-900">Pending Invitations ({invitations.length})</h2>
            <div className="divide-y divide-zinc-100">
              {invitations.map((inv) => (
                <div key={inv.id} className="py-2 flex items-center justify-between">
                  <span className="text-zinc-800">{inv.email}</span>
                  <span className="text-[11px] text-zinc-500">
                    {inv.role} · Expires {new Date(inv.expiresAt).toLocaleDateString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
