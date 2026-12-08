import React, { useState, useRef, useEffect } from 'react';
import { ArrowUp, Loader2, Mic } from 'lucide-react';

export default function ChatInput({ onSendMessage, isLoading, draftQuery, onClearDraft }) {
  const [input, setInput] = useState('');
  const [isListening, setIsListening] = useState(false);
  const textareaRef = useRef(null);
  const recognitionRef = useRef(null);

  useEffect(() => {
    if (draftQuery) {
      setInput(draftQuery);
      onClearDraft?.();
      setTimeout(() => textareaRef.current?.focus(), 20);
    }
  }, [draftQuery, onClearDraft]);

  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      const recognition = new SpeechRecognition();
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.lang = 'en-US';

      recognition.onresult = (event) => {
        const transcript = event.results[0][0].transcript;
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
        setIsListening(false);
      };

      recognition.onerror = () => setIsListening(false);
      recognition.onend = () => setIsListening(false);

      recognitionRef.current = recognition;
    }
  }, []);

  const toggleListening = () => {
    if (!recognitionRef.current) {
      alert('Voice dictation is not supported in this browser. Please use Chrome or Edge.');
      return;
    }
    if (isListening) {
      recognitionRef.current.stop();
      setIsListening(false);
    } else {
      try {
        recognitionRef.current.start();
        setIsListening(true);
      } catch {
        setIsListening(false);
      }
    }
  };

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 160)}px`;
    }
  }, [input]);

  const handleSubmit = (e) => {
    e?.preventDefault();
    if (!input.trim() || isLoading) return;
    onSendMessage(input.trim());
    setInput('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <div className="border-t border-zinc-200 bg-white px-4 sm:px-6 py-3 flex-shrink-0">
      <div className="max-w-3xl mx-auto">
        <form
          onSubmit={handleSubmit}
          className={`relative bg-[#FAFAFA] border rounded-xl transition-colors ${
            isListening
              ? 'border-rose-500 ring-2 ring-rose-500/15'
              : 'border-zinc-200 focus-within:border-[#2563EB] focus-within:bg-white'
          }`}
        >
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              isListening
                ? 'Listening… speak your question'
                : 'Ask across policy documents, Jira issues, Notion pages, or Gmail…'
            }
            rows={1}
            disabled={isLoading}
            className="w-full pl-3.5 pr-20 py-2.5 bg-transparent text-[13.5px] text-zinc-950 placeholder-zinc-400 focus:outline-none resize-none leading-relaxed"
          />

          <div className="absolute right-2 bottom-1.5 flex items-center space-x-1">
            <button
              type="button"
              onClick={toggleListening}
              className={`p-1.5 rounded-lg transition-colors ${
                isListening
                  ? 'bg-rose-600 text-white'
                  : 'text-zinc-400 hover:text-zinc-800 hover:bg-zinc-200/70'
              }`}
              title={isListening ? 'Stop voice input' : 'Voice dictation'}
              aria-label="Voice dictation"
            >
              <Mic className="w-4 h-4" />
            </button>

            <button
              type="submit"
              disabled={!input.trim() || isLoading}
              className="p-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-zinc-200 text-white disabled:text-zinc-400 transition-colors"
              title="Send message"
              aria-label="Send message"
            >
              {isLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ArrowUp className="w-4 h-4" />
              )}
            </button>
          </div>
        </form>

        <div className="mt-1.5 flex items-center justify-between text-[11px] text-zinc-400">
          <span>Enter to send · Shift + Enter for new line</span>
          <span>Follow-ups keep thread context</span>
        </div>
      </div>
    </div>
  );
}
