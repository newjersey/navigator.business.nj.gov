import { generateBusiness, generateProfileData } from "@businessnjgovnavigator/shared";
import { ConfigContext } from "@businessnjgovnavigator/shared/contexts";
import type { ReactElement } from "react";
import { Content } from "@/components/Content";
import { Heading } from "@/components/njwds-extended/Heading";
import { CannabisApplyForLicenseTask } from "@/components/tasks/cannabis/CannabisApplyForLicenseTask";
import { getPreviewSlug, type PreviewProps } from "@/lib/cms/helpers/previewHelpers";
import { usePreviewConfig } from "@/lib/cms/helpers/usePreviewConfig";
import { usePreviewRef } from "@/lib/cms/helpers/usePreviewRef";
import { generateTask } from "@/test/factories";

const CannabisLicensePreview = (props: PreviewProps): ReactElement => {
  const { config, setConfig } = usePreviewConfig(props);
  const ref = usePreviewRef(props);

  const slug = getPreviewSlug(props.entry);
  const [, tab] = slug.split("-");
  const isAnnual = slug.includes("Annual");
  const isConditional = slug.includes("Conditional");

  const eachUniquePriorityTypeSelected = generateBusiness({
    profileData: generateProfileData({ cannabisMicrobusiness: true }),
    taskItemChecklist: {
      "general-minority-owned": true,
      "general-dvob": true,
      "cannabis-business-in-impact-zone": true,
      "cannabis-economically-disadvantaged-social-equity": true,
    },
  });

  return (
    <ConfigContext.Provider value={{ config, setOverrides: setConfig }}>
      <div className="cms" ref={ref} style={{ margin: 40, pointerEvents: "none" }}>
        {tab === "1" && (
          <>
            <Heading level={2}>No Priority Status Selected</Heading>
            <Content>{config.cannabisApplyForLicense.priorityStatusNoneSelectedText}</Content>
            <hr className="margin-y-5" />
            <Heading level={2} className="margin-bottom-5">
              Priority Status Selected
            </Heading>
          </>
        )}
        <CannabisApplyForLicenseTask
          task={generateTask({ name: "Name is controlled by Task Metadata" })}
          CMS_ONLY_tab={tab}
          CMS_ONLY_fakeBusiness={eachUniquePriorityTypeSelected}
          CMS_ONLY_isAnnual={isAnnual}
          CMS_ONLY_isConditional={isConditional}
        />
      </div>
    </ConfigContext.Provider>
  );
};

export default CannabisLicensePreview;
