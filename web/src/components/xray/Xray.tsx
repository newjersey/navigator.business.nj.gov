import { getCurrentDateISOString } from "@businessnjgovnavigator/shared/dateHelpers";
import type { Task, XrayRenewalCalendarEventType } from "@businessnjgovnavigator/shared/types";
import type {
  FacilityDetails,
  XrayData,
  XrayRegistrationStatus,
  XrayRegistrationStatusResponse,
  XraySearchError,
} from "@businessnjgovnavigator/shared/xray";
import { Box, Tab, Tabs } from "@mui/material";
import type React from "react";
import { type ReactElement, type ReactNode, useEffect, useState } from "react";
import { getTabId, getTabPanelId, TabPanel } from "@/components/TabPanel";
import { TaskHeader } from "@/components/TaskHeader";
import { XrayTabOne } from "@/components/xray/XrayTabOne";
import { XrayTabZero } from "@/components/xray/XrayTabZero";
import * as api from "@/lib/api-client/apiClient";
import { useConfig } from "@/lib/data-hooks/useConfig";
import { useRoadmap } from "@/lib/data-hooks/useRoadmap";
import { useUserData } from "@/lib/data-hooks/useUserData";
import analytics from "@/lib/utils/analytics";
import { openInNewTab } from "@/lib/utils/helpers";
import { getModifiedTaskContent } from "@/lib/utils/roadmap-helpers";

interface Props {
  task?: Task;
  renewal?: XrayRenewalCalendarEventType;
}

const APPLICATION_TAB_INDEX = 0;
const STATUS_TAB_INDEX = 1;
export const Xray = (props: Props): ReactElement => {
  const { Config } = useConfig();
  const { roadmap } = useRoadmap();
  const { business, updateQueue } = useUserData();

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [tabIndex, setTabIndex] = useState(APPLICATION_TAB_INDEX);
  const [error, setError] = useState<XraySearchError | undefined>();
  const [xrayRegistrationData, setXrayRegistrationData] = useState<XrayData | undefined>(undefined);

  useEffect(() => {
    if (!business) return;

    const hasValidData = business?.xrayRegistrationData?.status;

    if (hasValidData) {
      setTabIndex(STATUS_TAB_INDEX);
      setXrayRegistrationData(business.xrayRegistrationData);
    }
  }, [business]);

  const goToRegistrationTab = (): void => {
    setTabIndex(APPLICATION_TAB_INDEX);
  };

  const onSelectTab = (_event: React.SyntheticEvent, newValue: number): void => {
    setTabIndex(newValue);
  };

  const allFieldsHaveValues = (facilityDetails: FacilityDetails): boolean => {
    return !!(
      facilityDetails.businessName &&
      facilityDetails.addressLine1 &&
      facilityDetails.addressZipCode
    );
  };

  const xrayStatusAnalytics = (status: XrayRegistrationStatus | undefined): void => {
    if (status === "EXPIRED") {
      analytics.event.xray_registration_check_status_results.appears.expired_registration_found();
    }
    if (status === "ACTIVE") {
      analytics.event.xray_registration_check_status_results.appears.active_registration_found();
    }
  };

  const onSubmit = (facilityDetails: FacilityDetails): void => {
    setError(undefined);
    if (!allFieldsHaveValues(facilityDetails)) {
      setError("FIELDS_REQUIRED");
      return;
    }

    setIsLoading(true);
    analytics.event.xray_registration_check_status_form.submit.status_lookup_initiated();
    api
      .checkXrayRegistrationStatus(facilityDetails)
      .then((registrationStatus: XrayRegistrationStatusResponse) => {
        if (!registrationStatus.status && registrationStatus.machines.length === 0) {
          setError("NOT_FOUND");
          setIsLoading(false);
          analytics.event.xray_registration_check_status_error.appears.record_not_found_error();
          return;
        }
        xrayStatusAnalytics(registrationStatus.status);
        const newRegistrationData: XrayData = {
          ...registrationStatus,
          // The response omits empty dates, and the update queue merges into the saved data.
          expirationDate: registrationStatus.expirationDate,
          deactivationDate: registrationStatus.deactivationDate,
          facilityDetails,
          lastUpdatedISO: getCurrentDateISOString(),
        };
        setXrayRegistrationData(newRegistrationData);
        if (business) {
          updateQueue
            ?.queueXrayRegistrationData(newRegistrationData)
            .queueTaskProgress({
              "xray-reg": registrationStatus.status ? "COMPLETED" : "TO_DO",
            })
            .updateInBackground();
        }
      })
      .catch(() => {
        setError("SEARCH_FAILED");
      })
      .finally(() => {
        setIsLoading(false);
      });
  };

  const onEdit = (): void => {
    setXrayRegistrationData(undefined);
  };

  const tabStyle = {
    border: 1,
    borderBottom: 0,
    borderColor: "divider",
    fontSize: "14px",
    fontWeight: "600",
    color: "#757575",
  };

  const getHeader = (): ReactNode => {
    if (props.task) {
      return <TaskHeader hideToDoCheckbox={!business} task={props.task} />;
    }
    if (props.renewal) {
      return (
        <div className="margin-bottom-2">
          <h1>{props.renewal.name}</h1>
        </div>
      );
    }
  };

  const xrayContentFromMarkdownAndConfig = (): {
    summaryMd: string;
    contentMd: string;
    callToActionPrimaryText: string;
    callToActionLink: string;
    callToActionSecondaryText: string;
    tab1Text: string;
    tab2Text: string;
    ariaLabel: string;
  } => {
    let summaryMd: string = "";
    let contentMd: string = "";
    let callToActionLink: string = "";

    if (props.task) {
      summaryMd = props.task.summaryDescriptionMd || "";
      contentMd = getModifiedTaskContent(roadmap, props.task, "contentMd");
      callToActionLink = getModifiedTaskContent(roadmap, props.task, "callToActionLink");
    }

    if (props.renewal) {
      summaryMd = props.renewal.summaryDescriptionMd || "";
      contentMd = props.renewal.contentMd;
      callToActionLink = props.renewal.callToActionLink || "";
    }

    const entriesFromConfig = props.task ? Config.xrayRegistrationTask : Config.xrayRenewal;

    return { summaryMd, contentMd, callToActionLink, ...entriesFromConfig };
  };

  const xrayContent = xrayContentFromMarkdownAndConfig();

  return (
    <div className="flex flex-column">
      {getHeader()}
      <Box sx={{ width: "100%" }}>
        <Box>
          <Tabs
            onChange={onSelectTab}
            aria-label={xrayContent.ariaLabel}
            value={tabIndex}
            sx={{
              borderBottom: 1,
              borderColor: "divider",
              marginTop: ".25rem",
              marginLeft: ".5rem",
            }}
          >
            <Tab
              aria-controls={getTabPanelId("xray", APPLICATION_TAB_INDEX)}
              data-testid={"start-application-tab"}
              id={getTabId("xray", APPLICATION_TAB_INDEX)}
              value={APPLICATION_TAB_INDEX}
              sx={tabStyle}
              label={xrayContent.tab1Text}
            />
            <Tab
              aria-controls={getTabPanelId("xray", STATUS_TAB_INDEX)}
              data-testid={"check-status-tab"}
              id={getTabId("xray", STATUS_TAB_INDEX)}
              value={STATUS_TAB_INDEX}
              sx={tabStyle}
              label={xrayContent.tab2Text}
            />
          </Tabs>
        </Box>
        <TabPanel activeValue={tabIndex} idPrefix="xray" value={APPLICATION_TAB_INDEX}>
          <XrayTabZero
            xrayContent={xrayContent}
            ctaPrimaryText={xrayContent.callToActionPrimaryText}
            ctaPrimaryOnClick={(callToActionLink: string): void => {
              analytics.event.xray_registration_expired_cta.click.xray_renewal_started_cta();
              openInNewTab(callToActionLink);
            }}
            ctaSecondaryText={xrayContent.callToActionSecondaryText}
            ctaSecondaryOnClick={(): void => {
              setTabIndex(STATUS_TAB_INDEX);
            }}
            issuingAgency={Config.xrayRegistrationTask.issuingAgency}
          />
        </TabPanel>
        <TabPanel activeValue={tabIndex} idPrefix="xray" value={STATUS_TAB_INDEX}>
          <XrayTabOne
            xrayRegistrationData={xrayRegistrationData}
            error={error}
            isLoading={isLoading}
            onEdit={onEdit}
            onSubmit={onSubmit}
            goToRegistrationTab={goToRegistrationTab}
          />
        </TabPanel>
      </Box>
    </div>
  );
};
