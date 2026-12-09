import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function AcceptInvitePage() {
  const [searchParams] = useSearchParams();
  const { acceptInvite } = useAuth();
  const navigate = useNavigate();

  const [token, setToken] = useState(searchParams.get('token') || '');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    if (!token.trim() || !fullName.trim() || password.length < 8) {
      setError('Invite token, full name, and a password of 8+ characters are required.');
      return;
    }

    setSubmitting(true);
    try {
      await acceptInvite({ token: token.trim(), fullName: fullName.trim(), password });
      navigate('/', { replace: true });
    } catch (err) {
      setError(err?.response?.data?.error?.message || err.message || 'Could not accept invite.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAFAFA] flex flex-col justify-center items-center px-4 py-12">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex items-center space-x-2.5">
          <div className="w-7 h-7 rounded-md bg-zinc-950 text-white flex items-center justify-center text-xs font-semibold">
            E
          </div>
          <span className="text-sm font-semibold text-zinc-950 tracking-tight">EasyMark</span>
        </div>

        <div className="bg-white border border-zinc-200 rounded-xl p-6 shadow-[0_1px_4px_rgba(0,0,0,0.03)] space-y-5">
          <div>
            <h1 className="text-lg font-semibold text-zinc-950 tracking-tight">
              Join your team workspace
            </h1>
            <p className="text-xs text-zinc-500 mt-1">
              Complete your employee account setup using the invitation token from your administrator.
            </p>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start space-x-2">
              <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700">Invitation token</label>
              <input
                type="text"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Paste invitation token"
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-xs font-mono text-zinc-950 placeholder-zinc-400 focus:outline-none focus:border-[#2563EB]"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700">Full name</label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Bob Developer"
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-sm text-zinc-950 placeholder-zinc-400 focus:outline-none focus:border-[#2563EB]"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700">Set password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-sm text-zinc-950 placeholder-zinc-400 focus:outline-none focus:border-[#2563EB]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-xs font-medium transition-colors flex items-center justify-center space-x-2"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{submitting ? 'Joining…' : 'Join workspace'}</span>
            </button>
          </form>
        </div>

        <p className="text-center text-xs text-zinc-500">
          Already registered?{' '}
          <Link to="/login" className="font-medium text-[#2563EB] hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
