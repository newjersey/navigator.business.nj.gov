import type { ConfigType } from "@businessnjgovnavigator/shared/contexts";
import type { CheckoffStatus } from "@businessnjgovnavigator/shared/license";
import type { ReactElement } from "react";
import { Icon } from "@/components/njwds/Icon";
import type { IconName } from "@/components/njwds/iconNames";
import { useConfig } from "@/lib/data-hooks/useConfig";

interface Props {
  status: CheckoffStatus;
}

interface LicenseStatusMetadata {
  iconName: IconName;
  iconColor: string;
  statusText: string;
  backgroundColor: string;
}

const getStatusLookup = (Config: ConfigType): Record<CheckoffStatus, LicenseStatusMetadata> => {
  return {
    ACTIVE: {
      iconName: "check",
      iconColor: "text-success",
      statusText: Config.licenseSearchTask.completedStatusText,
      backgroundColor: "bg-base-lightest",
    },
    PENDING: {
      iconName: "schedule",
      iconColor: "text-base",
      statusText: Config.licenseSearchTask.pendingPermitStatusText,
      backgroundColor: "bg-base-lightest",
    },
    SCHEDULED: {
      iconName: "event",
      iconColor: "text-base",
      statusText: Config.licenseSearchTask.scheduledStatusText,
      backgroundColor: "bg-base-lightest",
    },
    INCOMPLETE: {
      iconName: "close",
      iconColor: "text-base",
      statusText: Config.licenseSearchTask.incompleteStatusText,
      backgroundColor: "bg-base-lightest",
    },
    NOT_APPLICABLE: {
      iconName: "do_not_disturb",
      iconColor: "text-base",
      statusText: Config.licenseSearchTask.notApplicableStatusText,
      backgroundColor: "bg-base-lightest",
    },
  };
};

export const ChecklistTag = (props: Props): ReactElement => {
  const { Config } = useConfig();
  const { iconName, iconColor, statusText, backgroundColor } =
    getStatusLookup(Config)[props.status];

  return (
    <div
      className={`${backgroundColor} flex flex-align-items-center padding-y-05 padding-left-1 padding-right-2 radius-md width-full tablet:width-auto`}
    >
      <Icon
        className={`${iconColor} usa-icon--size-3`}
        data-testid={`${iconName}-checklist-tag-icon`}
        iconName={iconName}
      />
      <div className="text-base-darkest margin-left-1">{statusText}</div>
    </div>
  );
};
