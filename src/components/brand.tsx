export function Brand() {
  return (
    <span className="inline-flex items-center gap-2">
      <svg
        aria-hidden="true"
        viewBox="0 0 32 32"
        className="size-7 shrink-0 text-primary"
        fill="none"
      >
        <path
          d="M27 9A13 13 0 1 0 27 23"
          stroke="currentColor"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <path d="M12 10v12l11-6z" fill="currentColor" />
        <path d="M24 16h7" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      </svg>
      <span className="font-display text-[22px] font-bold leading-none">CineLog</span>
    </span>
  );
}
