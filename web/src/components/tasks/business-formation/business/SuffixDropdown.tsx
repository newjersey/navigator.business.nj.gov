import {
  type BusinessSuffix,
  BusinessSuffixMap,
  type CorpBusinessSuffix,
  type ForeignCorpBusinessSuffix,
  type ForeignCorpWillPracticeLawBusinessSuffix,
  foreignCorpWillPracticeLawBusinessSuffix,
  type LlcBusinessSuffix,
  type LlpBusinessSuffix,
  type LpBusinessSuffix,
  type NonprofitBusinessSuffix,
} from "@businessnjgovnavigator/shared/";
import {
  FormControl,
  FormHelperText,
  MenuItem,
  Select,
  type SelectChangeEvent,
} from "@mui/material";
import { type ReactElement, type ReactNode, useContext } from "react";
import { ContextualInfoButton } from "@/components/ContextualInfoButton";
import { BusinessFormationContext } from "@/contexts/businessFormationContext";
import { useConfig } from "@/lib/data-hooks/useConfig";
import { useFormationErrors } from "@/lib/data-hooks/useFormationErrors";
import { isForeignCorporationOrNonprofit } from "@/lib/utils/helpers";

interface MySelectDisplayProps extends React.HTMLAttributes<HTMLDivElement> {
  "data-testid"?: string;
}

export const SuffixDropdown = (): ReactElement => {
  const FIELD = "businessSuffix";
  const { Config } = useConfig();
  const { state, setFormationFormData, setFieldsInteracted } = useContext(BusinessFormationContext);
  const { doesFieldHaveError } = useFormationErrors();

  const handleChange = (event: SelectChangeEvent<string>): void => {
    setFormationFormData((previousFormationData) => {
      return {
        ...previousFormationData,
        businessSuffix: event.target.value as BusinessSuffix,
      };
    });
  };

  const getSuffixDropDownOptions = ():
    | LlpBusinessSuffix[]
    | LlcBusinessSuffix[]
    | CorpBusinessSuffix[]
    | LpBusinessSuffix[]
    | ForeignCorpWillPracticeLawBusinessSuffix[]
    | ForeignCorpBusinessSuffix[]
    | NonprofitBusinessSuffix[] => {
    if (state.formationFormData.willPracticeLaw === true) {
      return [...foreignCorpWillPracticeLawBusinessSuffix];
    }
    return BusinessSuffixMap[state.formationFormData.legalType];
  };

  return (
    <>
      <div>
        <div id="business-suffix-label">
          <strong>
            <ContextualInfoButton
              text={Config.formation.fields.businessSuffix.label}
              id={Config.formation.fields.businessSuffix.labelContextualInfo}
            />
          </strong>
        </div>
        {isForeignCorporationOrNonprofit(state.formationFormData.legalType) && (
          <div>{Config.formation.fields.businessSuffix.labelSecondaryTextForeignCorporation}</div>
        )}
      </div>
      <FormControl fullWidth error={doesFieldHaveError(FIELD)}>
        <Select
          autoComplete="no"
          aria-labelledby="business-suffix-label"
          id="business-suffix"
          SelectDisplayProps={
            {
              "data-testid": "business-suffix-main",
              "aria-required": "true",
            } as MySelectDisplayProps
          }
          displayEmpty
          value={state.formationFormData.businessSuffix || ""}
          onChange={handleChange}
          required
          onBlur={(): void => setFieldsInteracted([FIELD])}
          inputProps={{ "data-testid": "business-suffix" }}
          renderValue={(selected): ReactNode => {
            if (selected.length === 0) {
              // biome-ignore lint/complexity/noUselessFragments: an empty fragment keeps the empty Select display truly empty; null makes MUI insert a zero-width-space placeholder span
              return <></>;
            }

            return selected;
          }}
        >
          {getSuffixDropDownOptions().map((suffix) => {
            return (
              <MenuItem key={suffix} value={suffix} data-testid={suffix}>
                {suffix}
              </MenuItem>
            );
          })}
        </Select>
        {doesFieldHaveError(FIELD) && (
          <FormHelperText>{Config.formation.fields.businessSuffix.error}</FormHelperText>
        )}
      </FormControl>
    </>
  );
};
