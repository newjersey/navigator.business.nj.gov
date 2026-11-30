import { getMergedConfig } from "@businessnjgovnavigator/shared/contexts";
import { render, waitFor } from "@testing-library/react";
import initHeadManager from "next/dist/client/head-manager";
import { HeadManagerContext } from "next/dist/shared/lib/head-manager-context.shared-runtime";
import { DefaultSeo, PageSeo } from "@/components/Seo";
import { getNextSeoTitle } from "@/lib/domain-logic/getNextSeoTitle";

const config = getMergedConfig();

describe("SEO metadata", () => {
  it("preserves defaults and page overrides when navigating between pages", async () => {
    const headManager = initHeadManager();
    const dashboardTitle = getNextSeoTitle(config.pagesMetadata.dashboardTitle);
    const loginTitle = config.loginSupportPage.pageTitle;
    const loginDescription = config.loginSupportPage.pageTitle;

    const { rerender } = render(
      <HeadManagerContext.Provider value={headManager}>
        <DefaultSeo
          title={config.pagesMetadata.titlePostfix}
          description={config.pagesMetadata.siteDescription}
        />
      </HeadManagerContext.Provider>,
    );

    await waitFor(() => expect(document.title).toBe(config.pagesMetadata.titlePostfix));
    expect(document.head.querySelector('meta[name="description"]')).toHaveAttribute(
      "content",
      config.pagesMetadata.siteDescription,
    );
    expect(document.head.querySelector('meta[name="robots"]')).toHaveAttribute(
      "content",
      "index,follow",
    );

    rerender(
      <HeadManagerContext.Provider value={headManager}>
        <DefaultSeo
          title={config.pagesMetadata.titlePostfix}
          description={config.pagesMetadata.siteDescription}
        />
        <PageSeo title={loginTitle} description={loginDescription} noindex />
      </HeadManagerContext.Provider>,
    );

    await waitFor(() => expect(document.title).toBe(loginTitle));
    expect(document.head.querySelectorAll('meta[name="description"]')).toHaveLength(1);
    expect(document.head.querySelector('meta[name="description"]')).toHaveAttribute(
      "content",
      loginDescription,
    );
    expect(document.head.querySelectorAll('meta[name="robots"]')).toHaveLength(1);
    expect(document.head.querySelector('meta[name="robots"]')).toHaveAttribute(
      "content",
      "noindex,follow",
    );

    rerender(
      <HeadManagerContext.Provider value={headManager}>
        <DefaultSeo
          title={config.pagesMetadata.titlePostfix}
          description={config.pagesMetadata.siteDescription}
        />
        <PageSeo title={dashboardTitle} />
      </HeadManagerContext.Provider>,
    );

    await waitFor(() => expect(document.title).toBe(dashboardTitle));
    expect(document.head.querySelector('meta[name="description"]')).toHaveAttribute(
      "content",
      config.pagesMetadata.siteDescription,
    );
    expect(document.head.querySelector('meta[name="robots"]')).toHaveAttribute(
      "content",
      "index,follow",
    );
  });
});
