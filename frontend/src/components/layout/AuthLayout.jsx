import { Link } from 'react-router-dom';

const HIGHLIGHTS = [
  ['One place for every request', 'Keep conversations, attachments, and status together.'],
  ['Built for support teams', 'Route work clearly and follow every next step.'],
  ['Ready on every screen', 'A calm, focused workspace on desktop and mobile.'],
];

export default function AuthLayout({ title, description, children }) {
  return (
    <main className="min-h-screen bg-canvas lg:grid lg:grid-cols-[1fr_1fr]">
      <section className="hidden min-h-screen flex-col justify-between border-r border-line bg-muted px-10 py-10 lg:flex xl:px-16">
        <Link to="/" className="flex w-fit items-center gap-3" aria-label="HelpDesk Lite home">
          <span className="flex h-10 w-10 items-center justify-center rounded-control bg-primary text-sm font-bold text-white shadow-sm shadow-primary/20">
            H
          </span>
          <span className="text-lg font-bold tracking-tight text-ink">HelpDesk Lite</span>
        </Link>

        <div className="max-w-lg py-12">
          <div className="page-eyebrow">Support workspace</div>
          <h2 className="mt-4 text-4xl font-semibold leading-tight tracking-tight text-ink xl:text-5xl">
            Clear conversations. Faster resolutions.
          </h2>
          <p className="mt-5 text-base leading-7 text-ink-soft">
            A focused helpdesk for customers and support teams—without the noise.
          </p>

          <ul className="mt-10 space-y-4">
            {HIGHLIGHTS.map(([heading, detail]) => (
              <li key={heading} className="flex gap-3">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary" aria-hidden="true">
                  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" className="h-3.5 w-3.5">
                    <path strokeLinecap="round" strokeLinejoin="round" d="m5 10 3 3 7-7" />
                  </svg>
                </span>
                <div>
                  <div className="text-sm font-semibold text-ink">{heading}</div>
                  <div className="mt-0.5 text-sm leading-6 text-ink-muted">{detail}</div>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex items-center justify-between text-xs text-ink-muted">
          <span>HelpDesk Lite</span>
          <span>Support, made human.</span>
        </div>
      </section>

      <section className="flex min-h-screen items-center justify-center px-5 py-10 sm:px-8">
        <div className="w-full max-w-md">
          <Link to="/" className="mb-10 flex w-fit items-center gap-2.5 lg:hidden" aria-label="HelpDesk Lite home">
            <span className="flex h-9 w-9 items-center justify-center rounded-control bg-primary text-sm font-bold text-white">H</span>
            <span className="font-bold tracking-tight text-ink">HelpDesk Lite</span>
          </Link>
          <div className="mb-8">
            <div className="page-eyebrow">Support workspace</div>
            <h1 className="page-title">{title}</h1>
            <p className="page-subtitle">{description}</p>
          </div>
          {children}
          <p className="mt-10 text-center text-xs text-ink-muted">
            Secure access to your support workspace
          </p>
        </div>
      </section>
    </main>
  );
}
