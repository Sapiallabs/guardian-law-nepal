export const sectionDraftActionBase =
  "inline-flex h-10 items-center justify-center rounded-md px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed";

export const saveDraftActionClassName =
  `${sectionDraftActionBase} bg-primary text-primary-foreground hover:bg-primary/90 focus-visible:ring-ring disabled:opacity-60`;

export const deleteDraftActionClassName =
  `${sectionDraftActionBase} border border-destructive/30 bg-destructive/10 text-destructive hover:bg-destructive/20 focus-visible:ring-destructive disabled:border-border disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100`;

export const publishDraftActionClassName =
  `${sectionDraftActionBase} border border-emerald-300 bg-emerald-100 text-emerald-950 enabled:hover:bg-emerald-700 enabled:hover:text-white focus-visible:ring-emerald-700 disabled:border-border disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100`;
