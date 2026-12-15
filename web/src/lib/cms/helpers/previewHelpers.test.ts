import { getPreviewSlug } from "@/lib/cms/helpers/previewHelpers";

describe("getPreviewSlug", () => {
  it("returns the entry slug", () => {
    expect(
      getPreviewSlug({ getIn: () => undefined, toJS: () => ({ slug: "preview-entry" }) }),
    ).toBe("preview-entry");
  });

  it.each([undefined, null, 42, {}])("returns an empty slug for %p", (slug) => {
    expect(getPreviewSlug({ getIn: () => undefined, toJS: () => ({ slug }) })).toBe("");
  });
});
