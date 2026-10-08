export const URL_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Creates the stable, ASCII URL segment used by Guardian Law's public routes.
 * Unsupported characters become separators so words do not run together.
 */
export function createUrlSlug(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function isValidUrlSlug(value: string): boolean {
  return URL_SLUG_PATTERN.test(value);
}

export type AutoSlugState = {
  title: string;
  slug: string;
  hasManualOverride: boolean;
};

export function createAutoSlugState(title: string, slug?: string): AutoSlugState {
  const generated = createUrlSlug(title);
  const normalizedSlug = slug === undefined ? generated : createUrlSlug(slug);

  return {
    title,
    slug: normalizedSlug,
    hasManualOverride: slug !== undefined && normalizedSlug !== generated,
  };
}

export function changeAutoSlugTitle(
  state: AutoSlugState,
  title: string,
): AutoSlugState {
  return {
    ...state,
    title,
    slug: state.hasManualOverride ? state.slug : createUrlSlug(title),
  };
}

export function overrideAutoSlug(
  state: AutoSlugState,
  slug: string,
): AutoSlugState {
  return {
    ...state,
    slug: createUrlSlug(slug),
    hasManualOverride: true,
  };
}

export function resetAutoSlug(state: AutoSlugState): AutoSlugState {
  return {
    ...state,
    slug: createUrlSlug(state.title),
    hasManualOverride: false,
  };
}

export function assertSlugIsAvailable(
  available: boolean,
  resourceName: "legal family" | "legal instrument",
) {
  if (!available) {
    throw new Error(
      `A ${resourceName} with this URL slug already exists. Choose a different URL slug.`,
    );
  }
}

export function publishedSlugChangeNeedsConfirmation(
  isPublished: boolean,
  originalSlug: string,
  nextSlug: string,
): boolean {
  return isPublished && originalSlug !== nextSlug;
}
