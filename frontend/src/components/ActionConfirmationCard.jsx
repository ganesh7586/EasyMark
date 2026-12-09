import React, { useState } from 'react';
import { Send, X, CheckCircle2, AlertCircle, Loader2, Mail } from 'lucide-react';
import { confirmAction, cancelAction } from '../services/api';

export default function ActionConfirmationCard({
  action,
  onActionUpdated,
  onNotify,
}) {
  const initialArgs = action?.arguments || {};
  const [to, setTo] = useState(initialArgs.to || '');
  const [subject, setSubject] = useState(initialArgs.subject || '');
  const [body, setBody] = useState(initialArgs.body || '');
  const [status, setStatus] = useState(action?.status || 'pending');
  const [resultInfo, setResultInfo] = useState(action?.executionResult || null);
  const [errorMsg, setErrorMsg] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  if (!action) return null;

  const handleConfirm = async () => {
    if (!action.actionId) {
      setErrorMsg('Sign in to a company workspace to execute confirmed email sends.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await confirmAction(action.actionId, { to, subject, body });
      const execRes = res?.data?.executionResult || res?.data;
      setStatus('executed');
      setResultInfo(execRes);
      onActionUpdated?.(action.actionId, 'executed', { to, subject, body }, execRes);
      onNotify?.({
        type: 'success',
        title: 'Email delivered',
        message: `Sent "${subject}" to ${to} via company Gmail.`,
      });
    } catch (err) {
      const msg =
        err?.response?.data?.error?.message || err.message || 'Unable to send email.';
      setErrorMsg(msg);
      onNotify?.({ type: 'error', title: 'Send failed', message: msg });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async () => {
    if (!action.actionId) {
      setStatus('cancelled');
      return;
    }
    setSubmitting(true);
    try {
      await cancelAction(action.actionId);
      setStatus('cancelled');
      onActionUpdated?.(action.actionId, 'cancelled', { to, subject, body }, null);
    } catch (err) {
      setErrorMsg(err?.response?.data?.error?.message || err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mt-3.5 border border-zinc-200 rounded-xl bg-[#FAFAFA] overflow-hidden text-xs">
      <div className="px-3.5 py-2.5 border-b border-zinc-200 bg-white flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <Mail className="w-3.5 h-3.5 text-[#2563EB]" />
          <span className="font-semibold text-zinc-900">
            {action.title || 'Send Work Update Email'}
          </span>
        </div>

        <span
          className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
            status === 'executed'
              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
              : status === 'cancelled'
                ? 'bg-zinc-100 text-zinc-500 border border-zinc-200'
                : 'bg-blue-50 text-[#2563EB] border border-blue-200'
          }`}
        >
          {status === 'executed'
            ? 'Sent'
            : status === 'cancelled'
              ? 'Cancelled'
              : 'Awaiting confirmation'}
        </span>
      </div>

      <div className="p-3.5 space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] font-medium text-zinc-500 mb-1">To</label>
            <input
              type="email"
              value={to}
              disabled={status !== 'pending' || submitting}
              onChange={(e) => setTo(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-zinc-200 bg-white disabled:bg-zinc-100 text-xs text-zinc-900 focus:outline-none focus:border-[#2563EB]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-zinc-500 mb-1">Subject</label>
            <input
              type="text"
              value={subject}
              disabled={status !== 'pending' || submitting}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-zinc-200 bg-white disabled:bg-zinc-100 text-xs text-zinc-900 focus:outline-none focus:border-[#2563EB]"
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-zinc-500 mb-1">Message</label>
          <textarea
            rows={4}
            value={body}
            disabled={status !== 'pending' || submitting}
            onChange={(e) => setBody(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded-lg border border-zinc-200 bg-white disabled:bg-zinc-100 text-xs text-zinc-900 leading-relaxed focus:outline-none focus:border-[#2563EB] resize-y"
          />
        </div>

        {errorMsg && (
          <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 flex items-start space-x-2">
            <AlertCircle className="w-3.5 h-3.5 text-rose-600 flex-shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {status === 'executed' && (
          <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center space-x-2">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
            <span>
              Sent via Company Gmail
              {resultInfo?.id ? ` (Message ID: ${resultInfo.id})` : ''}.
            </span>
          </div>
        )}

        {status === 'pending' && (
          <div className="flex items-center justify-end space-x-2 pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={handleCancel}
              className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-100 text-zinc-700 font-medium transition-colors"
            >
              <X className="w-3.5 h-3.5" />
              <span>Cancel</span>
            </button>
            <button
              type="button"
              disabled={submitting || !to.trim() || !subject.trim() || !body.trim()}
              onClick={handleConfirm}
              className="inline-flex items-center space-x-1.5 px-3.5 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white font-medium transition-colors"
            >
              {submitting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              <span>{submitting ? 'Sending…' : 'Confirm & Send Email'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
