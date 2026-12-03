import {
  createEmptyLicenseSearchNameAndAddress,
  type LicenseSearchNameAndAddress,
  type LicenseTaskId,
  taskIdLicenseNameMapping,
} from "@businessnjgovnavigator/shared/";
import type { LicenseSearchError } from "@businessnjgovnavigator/shared/types";
import { TextField } from "@mui/material";
import { type ChangeEvent, type FormEvent, type ReactElement, useState } from "react";
import { Alert } from "@/components/njwds-extended/Alert";
import { SecondaryButton } from "@/components/njwds-extended/SecondaryButton";
import { useConfig } from "@/lib/data-hooks/useConfig";
import { useUserData } from "@/lib/data-hooks/useUserData";
import analytics from "@/lib/utils/analytics";
import { useMountEffectWhenDefined } from "@/lib/utils/helpers";

const numberTextFieldSx = {
  "& input::-webkit-clear-button, & input::-webkit-outer-spin-button, & input::-webkit-inner-spin-button":
    {
      display: "none",
    },
};

interface Props {
  onSubmit: (nameAndAddress: LicenseSearchNameAndAddress) => void;
  error: LicenseSearchError | undefined;
  isLoading: boolean;
  licenseTaskId: LicenseTaskId;
}

export const CheckLicenseStatus = (props: Props): ReactElement => {
  const { Config } = useConfig();
  const licenseSearchErrorLookup: Record<LicenseSearchError, string> = {
    NOT_FOUND: Config.licenseSearchTask.errorTextNotFound,
    FIELDS_REQUIRED: Config.licenseSearchTask.errorTextFieldsRequired,
    SEARCH_FAILED: Config.searchBusinessNameTask.errorTextSearchFailed,
  };
  const [formValues, setFormValues] = useState<LicenseSearchNameAndAddress>(
    createEmptyLicenseSearchNameAndAddress(),
  );
  const { business } = useUserData();

  useMountEffectWhenDefined(() => {
    if (!business) return;

    const licenseNameForTask = taskIdLicenseNameMapping[props.licenseTaskId];
    const licenseDetails = business.licenseData?.licenses?.[licenseNameForTask];
    const nameAndAddress = licenseDetails?.nameAndAddress;

    const hasNameAndAddress =
      nameAndAddress?.name && nameAndAddress?.addressLine1 && nameAndAddress?.zipCode;

    if (nameAndAddress && hasNameAndAddress) {
      setFormValues(licenseDetails.nameAndAddress);
    } else if (business.formationData.formationResponse?.success) {
      setFormValues((prevValues) => {
        return {
          ...prevValues,
          name: business.formationData.formationFormData.businessName,
          addressLine1: business.formationData.formationFormData.addressLine1,
          addressLine2: business.formationData.formationFormData.addressLine2 || "",
          zipCode: business.formationData.formationFormData.addressZipCode,
        };
      });
    } else {
      setFormValues((prevValues) => {
        return {
          ...prevValues,
          name: business.profileData.businessName,
          addressLine1: business.formationData.formationFormData.addressLine1,
          addressLine2: business.formationData.formationFormData.addressLine2 || "",
          zipCode: business.formationData.formationFormData.addressZipCode,
        };
      });
    }
  }, business);

  const onSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    analytics.event.task_address_form.submit.submitted_address_form();
    props.onSubmit(formValues);
  };

  const handleChangeForKey = (
    key: keyof LicenseSearchNameAndAddress,
  ): ((event: ChangeEvent<HTMLInputElement>) => void) => {
    return (event: ChangeEvent<HTMLInputElement>): void => {
      setFormValues((prevValues) => {
        return {
          ...prevValues,
          [key]: event.target.value,
        };
      });
    };
  };

  const getErrorAlert = (): ReactElement | null => {
    if (!props.error) {
      return null;
    } else if (props.error === "NOT_FOUND") {
      return (
        <Alert dataTestid={`error-alert-${props.error}`} variant="warning">
          {licenseSearchErrorLookup[props.error]}
        </Alert>
      );
    } else {
      return (
        <Alert dataTestid={`error-alert-${props.error}`} variant="error">
          {licenseSearchErrorLookup[props.error]}
        </Alert>
      );
    }
  };

  return (
    <>
      {getErrorAlert()}
      <p className="margin-bottom-4 margin-top-3">{Config.licenseSearchTask.checkStatusText}</p>
      <form onSubmit={onSubmit}>
        <div className="margin-bottom-2">
          <label className="text-bold" htmlFor="business-name">
            {Config.licenseSearchTask.businessNameLabel}
          </label>
          <TextField
            value={formValues.name}
            onChange={handleChangeForKey("name")}
            variant="outlined"
            slotProps={{
              htmlInput: {
                id: "business-name",
                "data-testid": "business-name",
              },
            }}
          />
        </div>
        <div className="margin-bottom-2">
          <label className="text-bold" htmlFor="address-1">
            {Config.licenseSearchTask.address1Label}
          </label>
          <TextField
            value={formValues.addressLine1}
            onChange={handleChangeForKey("addressLine1")}
            variant="outlined"
            slotProps={{
              htmlInput: {
                id: "address-1",
                "data-testid": "address-1",
              },
            }}
          />
        </div>
        <div className="margin-bottom-2">
          <label className="text-bold" htmlFor="address-2">
            {Config.licenseSearchTask.address2Label}
          </label>
          <TextField
            value={formValues.addressLine2}
            onChange={handleChangeForKey("addressLine2")}
            variant="outlined"
            slotProps={{
              htmlInput: {
                id: "address-2",
                "data-testid": "address-2",
              },
            }}
          />
        </div>
        <div className="fdr flex-half">
          <div className="flex-half padding-right-1">
            <label className="text-bold" htmlFor="city">
              {Config.licenseSearchTask.zipCodeLabel}
            </label>
            <TextField
              value={formValues.zipCode}
              onChange={handleChangeForKey("zipCode")}
              variant="outlined"
              sx={numberTextFieldSx}
              slotProps={{
                htmlInput: {
                  id: "zipcode",
                  "data-testid": "zipcode",
                  type: "number",
                },
              }}
            />
          </div>
          <div className="flex-half padding-left-1">
            <label className="text-bold" htmlFor="state">
              {Config.licenseSearchTask.stateLabel}
            </label>
            <TextField
              value={"New Jersey"}
              onChange={(): void => {}}
              variant="outlined"
              disabled
              slotProps={{
                htmlInput: {
                  id: "state",
                  "data-testid": "state",
                  style: {
                    color: "#1b1b1b",
                  },
                },
              }}
            />
          </div>
        </div>
        <div className="flex flex-row">
          <div className="mla margin-top-4">
            <SecondaryButton
              isColor="primary"
              isSubmitButton={true}
              isRightMarginRemoved={true}
              onClick={(): void => {}}
              isLoading={props.isLoading}
              dataTestId="check-status-submit"
            >
              {Config.licenseSearchTask.submitText}
            </SecondaryButton>
          </div>
        </div>
      </form>
    </>
  );
};
