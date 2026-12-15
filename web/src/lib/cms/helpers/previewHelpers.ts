interface PreviewEntry {
  getIn: (keyPath: string[]) => unknown;
  toJS: () => Record<string, unknown>;
}

export type PreviewProps = {
  entry: PreviewEntry;
  window: Window;
  document: Document;
  fieldsMetaData: unknown;
  widgetsFor: (string: string) => unknown;
  widgetFor: (string: string) => unknown;
  getAsset: (string: string) => unknown;
};

export const getPreviewSlug = (entry: PreviewEntry): string => {
  const { slug } = entry.toJS();
  return typeof slug === "string" ? slug : "";
};
