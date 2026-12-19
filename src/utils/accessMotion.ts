/** Shared settings dialogs keep their normal scrolling outside /access. */
export const accessScrollBehavior = (): ScrollBehavior =>
  typeof document !== 'undefined' && document.documentElement.dataset["accessMotion"] === 'instant'
    ? 'instant'
    : 'smooth';