import React, { useState, useEffect } from 'react';
import {
  X,
  Upload,
  FileText,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { getDocuments, uploadDocument, deleteDocument } from '../services/api';

export default function UploadModal({ isOpen, onClose, onDocumentUpdated }) {
  const [documents, setDocuments] = useState([]);
  const [isUploading, setIsUploading] = useState(false);
  const [isLoadingList, setIsLoadingList] = useState(false);
  const [message, setMessage] = useState(null);
  const [dragActive, setDragActive] = useState(false);

  useEffect(() => {
    if (isOpen) {
      loadDocuments();
    }
  }, [isOpen]);

  const loadDocuments = async () => {
    setIsLoadingList(true);
    try {
      const res = await getDocuments();
      if (res && res.success && Array.isArray(res.data)) {
        setDocuments(res.data);
      }
    } catch (err) {
      console.warn('Failed to load documents', err);
    } finally {
      setIsLoadingList(false);
    }
  };

  if (!isOpen) return null;

  const handleFileUpload = async (file) => {
    if (!file) return;
    setIsUploading(true);
    setMessage(null);

    const isPdf = file.name.toLowerCase().endsWith('.pdf');
    const reader = new FileReader();

    reader.onload = async (e) => {
      try {
        let res;
        if (isPdf) {
          const dataUrl = e.target.result;
          const base64Content = dataUrl.split(',')[1];
          res = await uploadDocument(file.name, base64Content, null);
        } else {
          const textContent = e.target.result;
          res = await uploadDocument(file.name, null, textContent);
        }

        if (res && res.success) {
          setMessage({
            type: 'success',
            text: `Added "${file.name}" (${res.data?.total_chunks || 0} sections indexed).`,
          });
          loadDocuments();
          if (onDocumentUpdated) onDocumentUpdated();
        } else {
          throw new Error(res?.error || 'Upload failed');
        }
      } catch (err) {
        setMessage({
          type: 'error',
          text: err.response?.data?.error || err.message || 'Failed to upload document',
        });
      } finally {
        setIsUploading(false);
      }
    };

    if (isPdf) {
      reader.readAsDataURL(file);
    } else {
      reader.readAsText(file);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileUpload(e.dataTransfer.files[0]);
    }
  };

  const handleDelete = async (docName) => {
    try {
      await deleteDocument(docName);
      loadDocuments();
      if (onDocumentUpdated) onDocumentUpdated();
    } catch (err) {
      console.error('Delete document failed', err);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/25 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-[#FFFFFF] border border-[#E6E3DB] rounded-2xl w-full max-w-2xl max-h-[85vh] flex flex-col shadow-xl">
        <div className="px-6 py-4 border-b border-[#EFECE5] flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#1A1917]">Company Documents</h2>
            <p className="text-xs text-[#6E6A61]">
              Upload handbooks, policies, or guides to make them searchable
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#7A756B] hover:text-[#1A1917] hover:bg-[#F3F1EC] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5 text-xs flex-1">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            className={`border-2 border-dashed rounded-xl p-6 text-center transition-colors ${
              dragActive
                ? 'border-[#1A1917] bg-[#F3F1EC]'
                : 'border-[#E2DFD7] bg-[#FAF9F7] hover:border-[#C9C4B8]'
            }`}
          >
            <Upload className="w-7 h-7 text-[#5C5850] mx-auto mb-2" />
            <div className="text-sm font-medium text-[#1A1917]">
              Drop a file here, or browse your computer
            </div>
            <p className="text-[11px] text-[#7A756B] mt-1">
              Accepted formats: PDF, Markdown (.md), or plain text (.txt)
            </p>

            <label className="mt-4 inline-flex items-center px-4 py-2 rounded-lg bg-[#1A1917] hover:bg-[#2F2D29] text-[#FAF9F7] text-xs font-medium cursor-pointer transition-colors">
              <span>Select file</span>
              <input
                type="file"
                accept=".pdf,.txt,.md"
                className="hidden"
                disabled={isUploading}
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    handleFileUpload(e.target.files[0]);
                  }
                }}
              />
            </label>
          </div>

          {isUploading && (
            <div className="p-3 rounded-xl bg-[#F3F1EC] border border-[#E6E3DB] text-[#4A4740] flex items-center space-x-2.5">
              <Loader2 className="w-4 h-4 animate-spin text-[#1A1917]" />
              <span>Reading and indexing document…</span>
            </div>
          )}

          {message && (
            <div
              className={`p-3 rounded-xl border flex items-center space-x-2.5 ${
                message.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {message.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
              )}
              <span>{message.text}</span>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="text-xs font-semibold text-[#4A4740]">
                Library ({documents.length} {documents.length === 1 ? 'file' : 'files'})
              </h3>
              <button
                onClick={loadDocuments}
                className="text-[11px] text-[#6E6A61] hover:text-[#1A1917] flex items-center space-x-1"
              >
                <RefreshCw className={`w-3 h-3 ${isLoadingList ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>

            <div className="space-y-2">
              {documents.length === 0 ? (
                <div className="p-4 rounded-xl border border-dashed border-[#E2DFD7] text-center text-[#8A857B]">
                  No documents uploaded yet.
                </div>
              ) : (
                documents.map((doc, i) => (
                  <div
                    key={i}
                    className="p-3 rounded-xl border border-[#EAE7DF] bg-[#FAF9F7] flex items-center justify-between"
                  >
                    <div className="flex items-center space-x-3 min-w-0">
                      <FileText className="w-4 h-4 text-[#5C5850] flex-shrink-0" />
                      <div className="min-w-0">
                        <div className="font-medium text-[#1A1917] truncate">{doc.doc_name}</div>
                        <div className="text-[11px] text-[#7A756B] flex items-center space-x-2 mt-0.5">
                          <span>{doc.total_pages} page(s)</span>
                          <span>·</span>
                          <span>{doc.chunk_count} sections</span>
                          {doc.ingested_at && (
                            <>
                              <span>·</span>
                              <span>{new Date(doc.ingested_at).toLocaleDateString()}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      onClick={() => handleDelete(doc.doc_name)}
                      className="p-1.5 rounded-lg text-[#8A857B] hover:text-rose-700 hover:bg-rose-50 transition-colors flex-shrink-0"
                      title="Remove document"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        <div className="px-6 py-3 border-t border-[#EFECE5] bg-[#FAF9F7] flex justify-end rounded-b-2xl">
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-[#EFECE5] hover:bg-[#E4E0D6] text-[#1A1917] text-xs font-medium transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
