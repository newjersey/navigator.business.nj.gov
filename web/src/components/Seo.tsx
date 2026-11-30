import Head from "next/head";
import { generateDefaultSeo, generateNextSeo } from "next-seo/pages";
import type { ReactElement } from "react";

interface DefaultSeoProps {
  readonly title: string;
  readonly description: string;
}

interface PageSeoProps {
  readonly title: string;
  readonly description?: string;
  readonly noindex?: boolean;
}

export const DefaultSeo = (props: DefaultSeoProps): ReactElement => {
  return <Head>{generateDefaultSeo(props)}</Head>;
};

export const PageSeo = (props: PageSeoProps): ReactElement => {
  return <Head>{generateNextSeo(props)}</Head>;
};
