const PATHS = {
  search: <><circle cx="11" cy="11" r="7" /><path strokeLinecap="round" d="m16 16 4 4" /></>,
  user: <><circle cx="12" cy="8" r="3.5" /><path strokeLinecap="round" d="M5 20a7 7 0 0 1 14 0" /></>,
  inbox: <><path strokeLinejoin="round" d="M4 13h4l2 3h4l2-3h4" /><path strokeLinejoin="round" d="M5.5 5h13l1.5 8v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-5z" /></>,
  alert: <><path strokeLinejoin="round" d="M10.3 4.3 2.8 17a2 2 0 0 0 1.7 3h15a2 2 0 0 0 1.7-3L13.7 4.3a2 2 0 0 0-3.4 0Z" /><path strokeLinecap="round" d="M12 9v4m0 3h.01" /></>,
  check: <><circle cx="12" cy="12" r="9" /><path strokeLinecap="round" strokeLinejoin="round" d="m8 12 2.5 2.5L16 9" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path strokeLinecap="round" strokeLinejoin="round" d="M12 7v5l3 2" /></>,
  arrow: <><path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14m-5-5 5 5-5 5" /></>,
  filter: <><path strokeLinecap="round" d="M4 6h16M7 12h10m-7 6h4" /></>,
};

export default function Icon({ name, className = 'h-4 w-4' }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
      {PATHS[name]}
    </svg>
  );
}
