import React, { useState, useRef, useEffect } from 'react';
import { ArrowUp, Loader2, Mic } from 'lucide-react';

export default function ChatInput({ onSendMessage, isLoading }) {
  const [input, setInput] = useState('');
  const [isListening, setIsListening] = useState(false);
  const textareaRef = useRef(null);
  const recognitionRef = useRef(null);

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
      alert('Voice dictation is not supported in this browser. Please try Chrome or Edge.');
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
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 180)}px`;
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
    <div className="bg-[#FAF9F7] px-4 sm:px-6 pb-5 pt-2 flex-shrink-0">
      <div className="max-w-3xl mx-auto">
        <form
          onSubmit={handleSubmit}
          className={`relative bg-[#FFFFFF] border rounded-2xl shadow-[0_2px_10px_rgba(26,25,23,0.05)] transition-colors ${
            isListening
              ? 'border-rose-400 ring-2 ring-rose-100'
              : 'border-[#E2DFD7] focus-within:border-[#ABA69B]'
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
                : 'Ask a question about company policies, Jira tickets, Notion pages, or Gmail…'
            }
            rows={1}
            disabled={isLoading}
            className="w-full pl-4 pr-24 py-3.5 bg-transparent text-[14px] text-[#1A1917] placeholder-[#9B968B] focus:outline-none resize-none leading-relaxed"
          />

          <div className="absolute right-2.5 bottom-2 flex items-center space-x-1.5">
            <button
              type="button"
              onClick={toggleListening}
              className={`p-2 rounded-xl transition-colors ${
                isListening
                  ? 'bg-rose-600 text-white'
                  : 'text-[#7A756B] hover:text-[#1A1917] hover:bg-[#F3F1EC]'
              }`}
              title={isListening ? 'Stop voice input' : 'Dictate question'}
            >
              <Mic className="w-4 h-4" />
            </button>

            <button
              type="submit"
              disabled={!input.trim() || isLoading}
              className="p-2 rounded-xl bg-[#1A1917] hover:bg-[#2F2D29] disabled:bg-[#EBE8E0] text-[#FAF9F7] disabled:text-[#A39E93] transition-colors"
              title="Send message (Enter)"
            >
              {isLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ArrowUp className="w-4 h-4" />
              )}
            </button>
          </div>
        </form>

        <div className="mt-2 px-1 flex items-center justify-between text-[11px] text-[#8A857B]">
          <span>Press Enter to send · Shift + Enter for a new line</span>
          <span>EasyMark answers strictly from your verified sources</span>
        </div>
      </div>
    </div>
  );
}
