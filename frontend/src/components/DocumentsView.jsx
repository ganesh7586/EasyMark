import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  Upload,
  RefreshCw,
  FileText,
  Trash2,
  MessageSquare,
  Loader2,
  X,
  AlertCircle,
} from 'lucide-react';
import { getDocuments, uploadDocument, deleteDocument } from '../services/api';

const FORMAT_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'pdf', label: 'PDF' },
  { id: 'md', label: 'Markdown' },
  { id: 'txt', label: 'Text' },
];

export default function DocumentsView({ onAskAboutDocument, onNotify, onDocumentsChanged }) {
  const [documents, setDocuments] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [formatFilter, setFormatFilter] = useState('all');
  const [showUploader, setShowUploader] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [confirmDeleteDoc, setConfirmDeleteDoc] = useState(null);
  const [deletingDoc, setDeletingDoc] = useState(null);

  const loadDocuments = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await getDocuments();
      if (res && res.success && Array.isArray(res.data)) {
        setDocuments(res.data);
      } else {
        setDocuments([]);
      }
    } catch (err) {
      setLoadError(err?.response?.data?.error || err.message || 'Unable to load documents.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadDocuments();
  }, []);

  const filteredDocuments = useMemo(() => {
    return documents.filter((doc) => {
      const name = (doc.doc_name || '').toLowerCase();
      const matchesSearch = !searchQuery.trim() || name.includes(searchQuery.trim().toLowerCase());
      if (!matchesSearch) return false;
      if (formatFilter === 'all') return true;
      return name.endsWith(`.${formatFilter}`);
    });
  }, [documents, searchQuery, formatFilter]);

  const totalSections = useMemo(
    () => documents.reduce((acc, doc) => acc + (doc.chunk_count || 0), 0),
    [documents]
  );

  const handleFileUpload = async (file) => {
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.pdf') && !lower.endsWith('.md') && !lower.endsWith('.txt')) {
      onNotify?.({
        type: 'error',
        title: 'Unsupported file format',
        message: 'Please select a .pdf, .md, or .txt document.',
      });
      return;
    }

    setIsUploading(true);
    const isPdf = lower.endsWith('.pdf');
    const reader = new FileReader();

    reader.onload = async (e) => {
      try {
        const res = isPdf
          ? await uploadDocument(file.name, e.target.result.split(',')[1], null)
          : await uploadDocument(file.name, null, e.target.result);

        if (res && res.success) {
          onNotify?.({
            type: 'success',
            title: 'Document indexed',
            message: `${file.name} (${res.data?.total_chunks || 0} sections) is ready for search.`,
          });
          setShowUploader(false);
          await loadDocuments();
          onDocumentsChanged?.();
        } else {
          throw new Error(res?.error || 'Ingestion failed');
        }
      } catch (err) {
        onNotify?.({
          type: 'error',
          title: 'Upload failed',
          message: err?.response?.data?.error || err.message || 'Could not index document.',
        });
      } finally {
        setIsUploading(false);
      }
    };

    if (isPdf) reader.readAsDataURL(file);
    else reader.readAsText(file);
  };

  const handleConfirmDelete = async (docName) => {
    setDeletingDoc(docName);
    try {
      await deleteDocument(docName);
      onNotify?.({
        type: 'success',
        title: 'Document removed',
        message: `${docName} has been removed from the search index.`,
      });
      setConfirmDeleteDoc(null);
      await loadDocuments();
      onDocumentsChanged?.();
    } catch (err) {
      onNotify?.({
        type: 'error',
        title: 'Delete failed',
        message: err?.response?.data?.error || err.message || 'Unable to remove document.',
      });
    } finally {
      setDeletingDoc(null);
    }
  };

  const getFileExtension = (name = '') => {
    const ext = name.split('.').pop();
    return ext ? ext.toUpperCase() : 'DOC';
  };

  return (
    <div className="flex-1 overflow-y-auto px-6 py-6">
      <div className="max-w-5xl mx-auto space-y-5">
        {/* Page Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-lg font-semibold text-zinc-950 tracking-tight">Documents</h1>
            <p className="text-xs text-zinc-500 mt-0.5 tabular-nums">
              {documents.length} {documents.length === 1 ? 'file' : 'files'} indexed · {totalSections} searchable sections
            </p>
          </div>

          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={loadDocuments}
              disabled={isLoading}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={() => setShowUploader((v) => !v)}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium transition-colors"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload document</span>
            </button>
          </div>
        </div>

        {/* Collapsible Upload Dropzone */}
        {showUploader && (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              if (e.dataTransfer.files?.[0]) handleFileUpload(e.dataTransfer.files[0]);
            }}
            className={`relative border border-dashed rounded-xl p-5 bg-white transition-colors ${
              dragActive ? 'border-[#2563EB] bg-blue-50/40' : 'border-zinc-300'
            }`}
          >
            <button
              type="button"
              onClick={() => setShowUploader(false)}
              className="absolute top-3 right-3 p-1 rounded text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100"
              aria-label="Close upload panel"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pr-8">
              <div className="space-y-1">
                <div className="text-sm font-medium text-zinc-900">
                  Add a policy handbook or guide
                </div>
                <p className="text-xs text-zinc-500">
                  Drag and drop a <code className="font-mono text-zinc-700">.pdf</code>,{' '}
                  <code className="font-mono text-zinc-700">.md</code>, or{' '}
                  <code className="font-mono text-zinc-700">.txt</code> file here, or choose from your computer.
                </p>
              </div>

              <label className="inline-flex items-center justify-center space-x-2 px-3.5 py-2 rounded-lg bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-medium cursor-pointer transition-colors flex-shrink-0">
                {isUploading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Indexing…</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-3.5 h-3.5" />
                    <span>Choose file</span>
                  </>
                )}
                <input
                  type="file"
                  accept=".pdf,.txt,.md"
                  className="hidden"
                  disabled={isUploading}
                  onChange={(e) => {
                    if (e.target.files?.[0]) {
                      handleFileUpload(e.target.files[0]);
                      e.target.value = '';
                    }
                  }}
                />
              </label>
            </div>
          </div>
        )}

        {/* Filter & Search Toolbar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter documents by filename…"
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-zinc-200 bg-white text-xs text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-[#2563EB]"
            />
          </div>

          <div className="inline-flex items-center p-0.5 rounded-lg bg-zinc-100 border border-zinc-200/80 self-start">
            {FORMAT_FILTERS.map((fmt) => (
              <button
                key={fmt.id}
                type="button"
                onClick={() => setFormatFilter(fmt.id)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                  formatFilter === fmt.id
                    ? 'bg-white text-zinc-950 shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {fmt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Error Banner */}
        {loadError && (
          <div className="p-3.5 rounded-lg border border-rose-200 bg-rose-50 text-xs text-rose-800 flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
              <span>{loadError}</span>
            </div>
            <button
              type="button"
              onClick={loadDocuments}
              className="font-medium underline hover:no-underline"
            >
              Retry
            </button>
          </div>
        )}

        {/* Documents Data Table */}
        <div className="border border-zinc-200 rounded-xl bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50/80 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                  <th className="py-2.5 px-4">Document</th>
                  <th className="py-2.5 px-4">Type</th>
                  <th className="py-2.5 px-4 text-right">Pages</th>
                  <th className="py-2.5 px-4 text-right">Sections</th>
                  <th className="py-2.5 px-4">Indexed</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-zinc-100 text-xs">
                {isLoading ? (
                  [1, 2, 3].map((row) => (
                    <tr key={row}>
                      <td className="py-3.5 px-4">
                        <div className="h-3.5 w-48 bg-zinc-100 rounded animate-pulse" />
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="h-3.5 w-10 bg-zinc-100 rounded animate-pulse" />
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="h-3.5 w-8 ml-auto bg-zinc-100 rounded animate-pulse" />
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="h-3.5 w-10 ml-auto bg-zinc-100 rounded animate-pulse" />
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="h-3.5 w-20 bg-zinc-100 rounded animate-pulse" />
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="h-3.5 w-20 ml-auto bg-zinc-100 rounded animate-pulse" />
                      </td>
                    </tr>
                  ))
                ) : filteredDocuments.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 px-4 text-center text-zinc-500">
                      {documents.length === 0
                        ? 'No documents indexed yet. Click "Upload document" above to add a policy or guide.'
                        : `No documents match "${searchQuery || formatFilter}".`}
                    </td>
                  </tr>
                ) : (
                  filteredDocuments.map((doc) => {
                    const isConfirming = confirmDeleteDoc === doc.doc_name;
                    const isDeleting = deletingDoc === doc.doc_name;
                    return (
                      <tr key={doc.doc_name} className="hover:bg-zinc-50/70 transition-colors">
                        <td className="py-3 px-4">
                          <div className="flex items-center space-x-2.5 min-w-0">
                            <FileText className="w-4 h-4 text-zinc-400 flex-shrink-0" />
                            <span className="font-medium text-zinc-900 truncate max-w-xs sm:max-w-md">
                              {doc.doc_name}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-zinc-100 border border-zinc-200 text-zinc-600">
                            {getFileExtension(doc.doc_name)}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums text-zinc-600">
                          {doc.total_pages ?? '—'}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums font-medium text-zinc-900">
                          {doc.chunk_count ?? 0}
                        </td>
                        <td className="py-3 px-4 text-zinc-500 tabular-nums">
                          {doc.ingested_at ? new Date(doc.ingested_at).toLocaleDateString() : '—'}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {isConfirming ? (
                            <div className="inline-flex items-center space-x-1.5">
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => handleConfirmDelete(doc.doc_name)}
                                className="px-2 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-medium transition-colors"
                              >
                                {isDeleting ? 'Removing…' : 'Confirm'}
                              </button>
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => setConfirmDeleteDoc(null)}
                                className="px-2 py-1 rounded border border-zinc-200 hover:bg-zinc-100 text-zinc-600 text-[11px] font-medium"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center space-x-1">
                              <button
                                type="button"
                                onClick={() =>
                                  onAskAboutDocument?.(`Summarize the key policies in ${doc.doc_name}`)
                                }
                                className="inline-flex items-center space-x-1 px-2 py-1 rounded text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100 transition-colors"
                                title="Ask a question about this document"
                              >
                                <MessageSquare className="w-3.5 h-3.5" />
                                <span>Ask</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteDoc(doc.doc_name)}
                                className="p-1.5 rounded text-zinc-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                                title="Remove document"
                                aria-label={`Remove ${doc.doc_name}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
