import Link from "next/link";

type SectionLinkAction =
  | string
  | ((formData: FormData) => void | Promise<void>);

export type AppliedSectionLink = {
  link: {
    editorDescription: string | null;
    id: string;
    linkText: string;
  };
  target: {
    id: string;
    sectionNumber: string;
    title: string;
  };
  targetLaw: {
    provisionLabel: string;
    title: string;
  };
};

export type LinkTarget = {
  law: {
    title: string;
  };
  section: {
    id: string;
    sectionNumber: string;
    title: string;
  };
};

export function ApplyLinksPanel({
  createAction,
  editLinkId,
  lawId,
  links,
  removeAction,
  sectionId,
  targets,
  updateAction,
}: {
  createAction: SectionLinkAction;
  editLinkId?: string;
  lawId: string;
  links: AppliedSectionLink[];
  removeAction: SectionLinkAction;
  sectionId: string;
  targets: LinkTarget[];
  updateAction: SectionLinkAction;
}) {
  const sectionHref = `/admin/laws/${lawId}?section=${sectionId}`;

  return (
    <section aria-label="Apply links" className="text-sm">
      <p className="text-muted-foreground">
        Connect this provision with another Act, Regulation, Rule, Directive, or section.
      </p>
      <details className="mt-3 rounded border p-3">
        <summary className="cursor-pointer font-medium text-primary">
          + Apply link
        </summary>
        <form action={createAction} className="mt-3 grid gap-3">
          <input name="lawId" type="hidden" value={lawId} />
          <input name="sourceSectionId" type="hidden" value={sectionId} />
          <label className="grid gap-1" htmlFor="link-target-section">
            Target provision
            <select
              className="border p-2"
              defaultValue=""
              id="link-target-section"
              name="targetSectionId"
              required
            >
              <option disabled value="">
                Choose a provision
              </option>
              {targets.map(({ law, section }) => (
                <option key={section.id} value={section.id}>
                  {law.title} — {section.sectionNumber}: {section.title}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1" htmlFor="link-text">
            Link text (optional)
            <input className="border p-2" id="link-text" maxLength={300} name="linkText" />
          </label>
          <label className="grid gap-1" htmlFor="link-editor-description">
            Editor&apos;s description (optional)
            <textarea
              className="border p-2"
              id="link-editor-description"
              maxLength={1000}
              name="editorDescription"
            />
          </label>
          <button className="w-fit rounded border px-3 py-2 text-primary">
            Apply link
          </button>
        </form>
      </details>

      <div className="mt-5 border-t pt-4">
        <h3 className="font-medium">Applied links ({links.length})</h3>
        {links.length ? (
          <ul className="mt-3 space-y-2">
            {links.map(({ link, target, targetLaw }) => {
              const editing = link.id === editLinkId;

              return (
                <li className="rounded-lg border p-3" key={link.id}>
                  <p className="font-medium">{targetLaw.title}</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {targetLaw.provisionLabel} {target.sectionNumber} — {target.title}
                  </p>
                  <span className="mt-2 inline-flex rounded-full bg-primary/10 px-2 py-1 text-xs font-medium text-primary">
                    See also
                  </span>

                  {editing ? (
                    <>
                      <form action={updateAction} className="mt-3 grid gap-3">
                        <input name="lawId" type="hidden" value={lawId} />
                        <input name="sourceSectionId" type="hidden" value={sectionId} />
                        <input name="linkId" type="hidden" value={link.id} />
                        <label className="grid gap-1" htmlFor={`link-text-${link.id}`}>
                          Link text (optional)
                          <input
                            className="border p-2"
                            defaultValue={link.linkText}
                            id={`link-text-${link.id}`}
                            maxLength={300}
                            name="linkText"
                          />
                        </label>
                        <label className="grid gap-1" htmlFor={`link-description-${link.id}`}>
                          Editor&apos;s description (optional)
                          <textarea
                            className="border p-2"
                            defaultValue={link.editorDescription || ""}
                            id={`link-description-${link.id}`}
                            maxLength={1000}
                            name="editorDescription"
                          />
                        </label>
                        <div className="flex flex-wrap items-center gap-3">
                          <button className="text-primary">Save changes</button>
                          <Link className="text-muted-foreground" href={sectionHref}>
                            Cancel
                          </Link>
                        </div>
                      </form>
                      <form action={removeAction} className="mt-3 border-t pt-3">
                        <input name="lawId" type="hidden" value={lawId} />
                        <input name="sourceSectionId" type="hidden" value={sectionId} />
                        <input name="linkId" type="hidden" value={link.id} />
                        <button className="text-destructive">Remove</button>
                      </form>
                    </>
                  ) : (
                    <>
                      {link.linkText ? <p className="mt-2">{link.linkText}</p> : null}
                      {link.editorDescription ? (
                        <p className="mt-2 text-muted-foreground">
                          {link.editorDescription}
                        </p>
                      ) : null}
                      <div className="mt-3 flex flex-wrap gap-4">
                        <Link className="text-primary" href={`${sectionHref}&editLink=${link.id}`}>
                          Edit
                        </Link>
                        <form action={removeAction}>
                          <input name="lawId" type="hidden" value={lawId} />
                          <input name="sourceSectionId" type="hidden" value={sectionId} />
                          <input name="linkId" type="hidden" value={link.id} />
                          <button className="text-destructive">Remove</button>
                        </form>
                      </div>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-3 text-muted-foreground">No links applied yet.</p>
        )}
      </div>
    </section>
  );
}
