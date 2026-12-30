import { useState, type FormEvent } from 'react';
import { BarChart2, Plus, Trash2, X } from 'lucide-react';
import type { PollOption } from '../../types';

interface CreatePollModalProps {
  open: boolean;
  onClose: () => void;
  onCreatePoll: (params: {
    question: string;
    options: PollOption[];
    allowMultiple: boolean;
  }) => Promise<void> | void;
}

export function CreatePollModal({
  open,
  onClose,
  onCreatePoll,
}: CreatePollModalProps) {
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState<string[]>(['', '']);
  const [allowMultiple, setAllowMultiple] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleAddOption = () => {
    if (options.length >= 6) return;
    setOptions((prev) => [...prev, '']);
  };

  const handleRemoveOption = (index: number) => {
    if (options.length <= 2) return;
    setOptions((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleOptionChange = (index: number, value: string) => {
    setOptions((prev) => prev.map((opt, idx) => (idx === index ? value : opt)));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedQuestion = question.trim();
    const cleanedOptions = options
      .map((text, idx) => ({
        id: `opt-${idx + 1}-${Date.now().toString(36).slice(-4)}`,
        text: text.trim(),
      }))
      .filter((opt) => opt.text.length > 0);

    if (!trimmedQuestion) {
      setError('Please enter a poll question.');
      return;
    }
    if (cleanedOptions.length < 2) {
      setError('Please enter at least 2 poll options.');
      return;
    }

    setSubmitting(true);
    try {
      await onCreatePoll({
        question: trimmedQuestion,
        options: cleanedOptions,
        allowMultiple,
      });
      setQuestion('');
      setOptions(['', '']);
      setAllowMultiple(false);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create poll.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-violet-500/25 bg-[#13101d] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/20 text-violet-300">
              <BarChart2 className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Create a Poll</h3>
              <p className="text-[11px] text-zinc-400">
                Ask the chat and watch votes update live
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-violet-500/15 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="mb-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Question
            </label>
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              maxLength={200}
              placeholder="What should we play or do next?"
              className="w-full rounded-xl border border-violet-500/25 bg-[#0d0b14] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-violet-400 focus:outline-none"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Options ({options.length}/6)
              </label>
              {options.length < 6 && (
                <button
                  type="button"
                  onClick={handleAddOption}
                  className="inline-flex items-center gap-1 rounded-lg bg-violet-600/20 px-2.5 py-1 text-[11px] font-semibold text-violet-200 transition hover:bg-violet-600/35"
                >
                  <Plus className="h-3 w-3" /> Add Option
                </button>
              )}
            </div>

            <div className="space-y-2">
              {options.map((opt, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={opt}
                    onChange={(e) => handleOptionChange(idx, e.target.value)}
                    maxLength={100}
                    placeholder={`Option ${idx + 1}`}
                    className="flex-1 rounded-xl border border-violet-500/20 bg-[#0d0b14] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-violet-400 focus:outline-none"
                  />
                  {options.length > 2 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveOption(idx)}
                      title="Remove option"
                      className="rounded-lg p-2 text-zinc-400 hover:bg-rose-500/15 hover:text-rose-300"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-violet-500/20 bg-[#191528] px-3.5 py-2.5">
            <div>
              <p className="text-xs font-semibold text-white">Allow Multiple Answers</p>
              <p className="text-[11px] text-zinc-400">
                Let voters pick more than one option
              </p>
            </div>
            <input
              type="checkbox"
              checked={allowMultiple}
              onChange={(e) => setAllowMultiple(e.target.checked)}
              className="h-4 w-4 accent-violet-500"
            />
          </label>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-zinc-700 px-4 py-2 text-xs font-semibold text-zinc-300 hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-5 py-2 text-xs font-semibold text-white shadow-md shadow-violet-700/30 transition hover:brightness-110 disabled:opacity-60"
            >
              {submitting ? 'Posting...' : 'Post Poll'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
