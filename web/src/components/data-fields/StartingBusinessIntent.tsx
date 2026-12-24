import type { FormContextFieldProps } from "@businessnjgovnavigator/shared/types";
import { FormControl, FormControlLabel, Radio, RadioGroup } from "@mui/material";
import type React from "react";
import { type ReactElement, useEffect, useState } from "react";
import { DataFormErrorMapContext } from "@/contexts/dataFormErrorMapContext";
import { useConfig } from "@/lib/data-hooks/useConfig";
import { useFormContextFieldHelpers } from "@/lib/data-hooks/useFormContextFieldHelpers";
import { useUserData } from "@/lib/data-hooks/useUserData";
import analytics from "@/lib/utils/analytics";

export const StartingBusinessIntent = <T,>(props: FormContextFieldProps<T>): ReactElement => {
  const { Config } = useConfig();
  const { userData, updateQueue } = useUserData();
  const [isLearningBusiness] = useState<boolean | undefined>(
    userData?.user.onboardedAsLearningUser ?? undefined,
  );

  const { RegisterForOnSubmit, setIsValid } = useFormContextFieldHelpers(
    "onboardedAsLearningUser",
    DataFormErrorMapContext,
    props.errorTypes,
  );

  RegisterForOnSubmit(() => {
    return userData?.user.onboardedAsLearningUser !== undefined;
  });

  const handleSelection = async (
    event: React.ChangeEvent<{ name?: string; value: unknown }>,
  ): Promise<void> => {
    setIsValid(true);
    const value = event.target.value === "true";
    analytics.event.onboarding.business_intent_radio_select(value ? "learning" : "ready");
    if (userData?.user.onboardedAsLearningUser === undefined) {
      await updateQueue
        ?.queueUser({
          onboardedAsLearningUser: value,
        })
        .update();
    }
  };

  useEffect(() => {
    analytics.event.onboarding.business_intent_page_view();
  }, []);

  return (
    <div className={"padding-y-5"}>
      <FormControl fullWidth>
        <RadioGroup
          name={"learning-business-question"}
          value={isLearningBusiness}
          onChange={handleSelection}
          row
        >
          <div className={"max-width-half"}>
            <FormControlLabel
              style={{ alignItems: "center" }}
              labelPlacement="end"
              data-testid="starting-learning-business"
              value={true}
              control={<Radio color="primary" />}
              label={
                <>
                  <div className={"text-bold"}>
                    {
                      Config.onboardingDefaults.startingBusinessIntent.default
                        .radioButtonLearningHeaderText
                    }
                  </div>
                  {Config.onboardingDefaults.startingBusinessIntent.default.radioButtonLearningText}
                </>
              }
            />
          </div>
          <div className={"max-width-half"}>
            <FormControlLabel
              style={{ alignItems: "center" }}
              labelPlacement="end"
              data-testid="starting-ready-business"
              value={false}
              control={<Radio color="primary" />}
              label={
                <>
                  <div className={"text-bold"}>
                    {
                      Config.onboardingDefaults.startingBusinessIntent.default
                        .radioButtonReadyHeaderText
                    }
                  </div>
                  {Config.onboardingDefaults.startingBusinessIntent.default.radioButtonReadyText}
                </>
              }
            />
          </div>
        </RadioGroup>
      </FormControl>
    </div>
  );
};
