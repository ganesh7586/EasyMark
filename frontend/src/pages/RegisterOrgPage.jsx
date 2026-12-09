import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function RegisterOrgPage() {
  const { registerOrg } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    companyName: '',
    companyEmail: '',
    fullName: '',
    email: '',
    password: '',
  });
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const updateField = (key, val) => setForm((prev) => ({ ...prev, [key]: val }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    if (!form.companyName.trim() || !form.companyEmail.trim() || !form.fullName.trim() || !form.email.trim()) {
      setError('All workspace and administrator fields are required.');
      return;
    }
    if (form.password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }

    setSubmitting(true);
    try {
      await registerOrg({
        companyName: form.companyName.trim(),
        companyEmail: form.companyEmail.trim(),
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        password: form.password,
      });
      navigate('/integrations', { replace: true });
    } catch (err) {
      setError(err?.response?.data?.error?.message || err.message || 'Workspace creation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAFAFA] flex flex-col justify-center items-center px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="flex items-center space-x-2.5">
          <div className="w-7 h-7 rounded-md bg-zinc-950 text-white flex items-center justify-center text-xs font-semibold">
            E
          </div>
          <span className="text-sm font-semibold text-zinc-950 tracking-tight">EasyMark</span>
        </div>

        <div className="bg-white border border-zinc-200 rounded-xl p-6 shadow-[0_1px_4px_rgba(0,0,0,0.03)] space-y-5">
          <div>
            <h1 className="text-lg font-semibold text-zinc-950 tracking-tight">
              Create your company workspace
            </h1>
            <p className="text-xs text-zinc-500 mt-1">
              Register your organization, then connect your company Gmail, Jira, and Notion.
            </p>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start space-x-2">
              <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-zinc-700">Company name</label>
                <input
                  type="text"
                  value={form.companyName}
                  onChange={(e) => updateField('companyName', e.target.value)}
                  placeholder="TechNova Inc."
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-sm text-zinc-950 placeholder-zinc-400 focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-zinc-700">Official company email</label>
                <input
                  type="email"
                  value={form.companyEmail}
                  onChange={(e) => updateField('companyEmail', e.target.value)}
                  placeholder="ops@technova.com"
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-sm text-zinc-950 placeholder-zinc-400 focus:outline-none focus:border-[#2563EB]"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700">Admin full name</label>
              <input
                type="text"
                value={form.fullName}
                onChange={(e) => updateField('fullName', e.target.value)}
                placeholder="Rahul Sharma"
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-sm text-zinc-950 placeholder-zinc-400 focus:outline-none focus:border-[#2563EB]"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700">Your admin email</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => updateField('email', e.target.value)}
                placeholder="rahul@technova.com"
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-sm text-zinc-950 placeholder-zinc-400 focus:outline-none focus:border-[#2563EB]"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-zinc-700">Password</label>
              <input
                type="password"
                value={form.password}
                onChange={(e) => updateField('password', e.target.value)}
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
              <span>{submitting ? 'Creating workspace…' : 'Create company & continue'}</span>
            </button>
          </form>
        </div>

        <p className="text-center text-xs text-zinc-500">
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-[#2563EB] hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
