import { useEffect, useState } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { surveyApi } from '../../api/endpoints';
import { getApiErrorMessage } from '../../api/axios';
import Spinner from '../../components/common/Spinner';

const RATINGS = [
  { value: 1, label: 'Very dissatisfied' },
  { value: 2, label: 'Dissatisfied' },
  { value: 3, label: 'Neutral' },
  { value: 4, label: 'Satisfied' },
  { value: 5, label: 'Very satisfied' },
];
const FEEDBACK_LIMIT = 5000;

function Star({ filled }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-full w-full"
      fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.6"
      strokeLinecap="round" strokeLinejoin="round">
      <path d="m12 2.8 2.82 5.72 6.31.92-4.56 4.44 1.08 6.28L12 17.16l-5.65 2.98 1.08-6.28L2.87 9.44l6.31-.92z" />
    </svg>
  );
}

function StateCard({ eyebrow, title, children, tone = 'primary' }) {
  const accent = tone === 'warning' ? 'text-warning' : tone === 'success' ? 'text-success' : 'text-primary';
  return (
    <div className="card w-full max-w-xl p-7 text-center sm:p-10">
      <div className={`mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-primary-soft ${accent}`} aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-7 w-7">
          {tone === 'success' ? <path strokeLinecap="round" strokeLinejoin="round" d="m5 12.5 4.5 4.5L19 7.5" />
            : <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v5m0 3.5h.01M10.3 3.9 2.6 17.2A2 2 0 0 0 4.3 20h15.4a2 2 0 0 0 1.7-2.8L13.7 3.9a2 2 0 0 0-3.4 0Z" />}
        </svg>
      </div>
      <div className="section-eyebrow">{eyebrow}</div>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink">{title}</h1>
      <div className="mt-3 text-sm leading-6 text-ink-soft">{children}</div>
    </div>
  );
}

export default function SurveyPage() {
  const { token: pathToken } = useParams();
  const location = useLocation();
  const token = pathToken || new URLSearchParams(location.search).get('token') || '';

  const [phase, setPhase] = useState('loading');
  const [survey, setSurvey] = useState(null);
  const [rating, setRating] = useState(0);
  const [hovered, setHovered] = useState(0);
  const [feedback, setFeedback] = useState('');
  const [message, setMessage] = useState('');
  const [submitError, setSubmitError] = useState('');

  useEffect(() => {
    if (!token) {
      setPhase('invalid');
      return;
    }
    let cancelled = false;
    surveyApi.get(token)
      .then(({ data }) => {
        if (cancelled) return;
        setSurvey(data.survey);
        setPhase(data.survey?.status === 'submitted' ? 'already' : 'form');
      })
      .catch((error) => {
        if (cancelled) return;
        const status = error.response?.status;
        if (status === 410) setPhase('expired');
        else if (status === 404) setPhase('invalid');
        else {
          setMessage(getApiErrorMessage(error, 'We could not load this survey. Please try again.'));
          setPhase('error');
        }
      });
    return () => { cancelled = true; };
  }, [token]);

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitError('');
    if (!rating) {
      setSubmitError('Please choose a star rating before submitting.');
      return;
    }
    setPhase('submitting');
    try {
      const { data } = await surveyApi.submit(token, { rating, feedback });
      setSurvey((current) => ({ ...(current || {}), ...(data.survey || {}), rating }));
      setPhase('success');
    } catch (error) {
      const status = error.response?.status;
      if (status === 410) setPhase('expired');
      else if (status === 404) setPhase('invalid');
      else {
        setSubmitError(getApiErrorMessage(error, 'Your response could not be saved. Please try again.'));
        setPhase('form');
      }
    }
  }

  let content;
  if (phase === 'loading') {
    content = (
      <div className="card flex w-full max-w-xl items-center justify-center gap-3 p-10 text-sm text-ink-soft">
        <Spinner /> Loading your survey…
      </div>
    );
  } else if (phase === 'invalid') {
    content = <StateCard eyebrow="Survey" title="This link isn't valid" tone="warning">
      The survey link is incomplete or incorrect. Please use the link from your email, or contact support if you need a new one.
    </StateCard>;
  } else if (phase === 'expired') {
    content = <StateCard eyebrow="Survey" title="This link has expired" tone="warning">
      This survey is no longer accepting responses. Please contact support if you would still like to share your feedback.
    </StateCard>;
  } else if (phase === 'error') {
    content = <StateCard eyebrow="Survey" title="Something went wrong" tone="warning">{message}</StateCard>;
  } else if (phase === 'success') {
    content = <StateCard eyebrow="Thank you" title="Thanks for your feedback!" tone="success">
      Your response for ticket <span className="font-semibold text-ink">#{survey?.ticket_number}</span> has been saved.
      It helps us improve the support experience.
    </StateCard>;
  } else if (phase === 'already') {
    content = <StateCard eyebrow="Already received" title="Thank you for your feedback" tone="success">
      You have already submitted a response for ticket <span className="font-semibold text-ink">#{survey?.ticket_number}</span>.
      {survey?.rating ? ` Your rating was ${survey.rating} out of 5.` : ''} We appreciate your time.
    </StateCard>;
  } else {
    const active = hovered || rating;
    content = (
      <form onSubmit={handleSubmit} noValidate className="card w-full max-w-xl overflow-hidden">
        <div className="border-b border-line-soft bg-muted/40 px-6 py-5 sm:px-8">
          <div className="section-eyebrow">Customer satisfaction survey</div>
          <h1 className="mt-2 text-xl font-semibold tracking-tight text-ink sm:text-2xl">
            How did we do?
          </h1>
          <p className="mt-2 text-sm text-ink-soft">
            Your feedback for ticket <span className="font-semibold text-ink">#{survey?.ticket_number}</span> takes less than a minute.
          </p>
        </div>

        <div className="space-y-6 px-6 py-6 sm:px-8 sm:py-8">
          <fieldset disabled={phase === 'submitting'}>
            <legend className="text-sm font-semibold text-ink">{survey?.question || 'How satisfied were you with the support you received?'}</legend>
            <div role="radiogroup" aria-label="Rating from 1 to 5 stars"
              className="mt-4 flex items-center justify-between gap-1 sm:gap-2"
              onMouseLeave={() => setHovered(0)}>
              {RATINGS.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  role="radio"
                  aria-checked={rating === item.value}
                  aria-label={`${item.value} star${item.value > 1 ? 's' : ''} - ${item.label}`}
                  onMouseEnter={() => setHovered(item.value)}
                  onFocus={() => setHovered(item.value)}
                  onBlur={() => setHovered(0)}
                  onClick={() => { setRating(item.value); setSubmitError(''); }}
                  className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-xl transition-all sm:h-16 sm:w-16 ${
                    item.value <= active ? 'text-warning' : 'text-ink-muted/50'
                  } ${rating === item.value ? 'bg-warning-soft ring-2 ring-warning/50' : 'hover:bg-muted'}`}
                >
                  <span className="h-8 w-8 sm:h-9 sm:w-9"><Star filled={item.value <= active} /></span>
                </button>
              ))}
            </div>
            <div className="mt-3 flex items-center justify-between text-xs text-ink-muted">
              <span>1 star — Very dissatisfied</span>
              <span className="font-medium text-ink-soft" aria-live="polite">
                {active ? RATINGS[active - 1].label : 'Select a rating'}
              </span>
              <span>5 stars — Very satisfied</span>
            </div>
          </fieldset>

          <div>
            <label htmlFor="survey-feedback" className="label">
              Anything else you’d like us to know? <span className="font-normal text-ink-muted">(optional)</span>
            </label>
            <textarea
              id="survey-feedback"
              className="input resize-y"
              rows={4}
              maxLength={FEEDBACK_LIMIT}
              disabled={phase === 'submitting'}
              placeholder="Share a little more about your experience…"
              value={feedback}
              onChange={(event) => setFeedback(event.target.value)}
            />
            <p className="mt-1 text-right text-xs text-ink-muted">{feedback.length}/{FEEDBACK_LIMIT}</p>
          </div>

          {submitError && (
            <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{submitError}</p>
          )}

          <button type="submit" disabled={phase === 'submitting'} className="btn-primary w-full justify-center disabled:opacity-60">
            {phase === 'submitting' ? (
              <><Spinner /> Submitting…</>
            ) : 'Submit feedback'}
          </button>
          <p className="text-center text-xs text-ink-muted">
            Your response is saved securely and shared only with your support team.
          </p>
        </div>
      </form>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-4 py-10">
      <div className="w-full max-w-xl">
        <div className="mb-6 text-center">
          <div className="text-lg font-semibold tracking-tight text-ink">helpdesk<span className="text-primary">lite</span></div>
          <p className="mt-1 text-xs text-ink-muted">Customer experience</p>
        </div>
        {content}
      </div>
    </main>
  );
}
