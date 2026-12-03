import type { OutageAlertType, OutageConfig } from "@businessnjgovnavigator/shared/types";
import axios from "axios";
import { type ReactElement, useContext, useState } from "react";
import { AuthContext } from "@/contexts/authContext";
import { IsAuthenticated } from "@/lib/auth/AuthContext";
import { useMountEffect } from "@/lib/utils/helpers";

export const OutageAlertBar = (): ReactElement | null => {
  const { state } = useContext(AuthContext);

  const [outageConfig, setOutageConfig] = useState<OutageConfig>({
    FEATURE_ENABLE_OUTAGE_ALERT_BAR: false,
    OUTAGE_ALERT_MESSAGE: "",
    OUTAGE_ALERT_TYPE: undefined,
  });

  const isEnabled = outageConfig.FEATURE_ENABLE_OUTAGE_ALERT_BAR;
  const message = outageConfig.OUTAGE_ALERT_MESSAGE;
  const alertType = outageConfig.OUTAGE_ALERT_TYPE as OutageAlertType;
  const urlToFetchFrom = process.env.OUTAGE_ALERT_CONFIG_URL || "";

  useMountEffect(() => {
    if (!urlToFetchFrom) return;
    axios
      .get(urlToFetchFrom)
      .then((response) => {
        setOutageConfig(response.data);
      })
      .catch(() => {});
  });

  if (!isEnabled || !alertType || !message) return null;
  if (alertType === "LOGGED_IN_ONLY" && state.isAuthenticated !== IsAuthenticated.TRUE) {
    return null;
  }
  if (alertType === "UNREGISTERED_ONLY" && state.isAuthenticated !== IsAuthenticated.FALSE) {
    return null;
  }

  return (
    <div
      className="bg-error-dark text-white font-sans-xs padding-y-1 "
      data-testid="outage-alert-bar"
      role="alert"
    >
      <div className="grid-container-widescreen desktop:padding-x-7 display-flex">
        <strong>Alert:</strong>
        <span className="margin-left-05">{message}</span>
      </div>
    </div>
  );
};
