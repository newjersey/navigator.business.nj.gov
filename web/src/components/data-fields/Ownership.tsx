import {
  arrayOfOwnershipTypes,
  LookupOwnershipTypeById,
  type OwnershipType,
} from "@businessnjgovnavigator/shared";
import {
  Checkbox,
  FormControl,
  ListItemText,
  MenuItem,
  Select,
  type SelectChangeEvent,
} from "@mui/material";
import { type ReactElement, type ReactNode, useContext } from "react";
import { ProfileDataContext } from "@/contexts/profileDataContext";

export const Ownership = (): ReactElement => {
  const { state, setProfileData } = useContext(ProfileDataContext);
  const NONE_OF_THE_ABOVE = "none";

  const handleChange = (event: SelectChangeEvent<string[]>): void => {
    let values: string[] =
      typeof event.target.value === "string" ? event.target.value.split(",") : event.target.value;
    const justSelectedValue = values[values.length - 1];
    if (justSelectedValue === NONE_OF_THE_ABOVE) {
      values = [NONE_OF_THE_ABOVE];
    } else {
      values = values.filter((it) => it !== NONE_OF_THE_ABOVE);
    }

    setProfileData({
      ...state.profileData,
      ownershipTypeIds: values,
    });
  };

  return (
    <div className="text-field-width-default">
      <FormControl variant="outlined" fullWidth>
        <Select
          multiple
          displayEmpty
          value={state.profileData.ownershipTypeIds}
          onChange={handleChange}
          renderValue={(selected): ReactNode => {
            if (selected.length === 0) {
              // biome-ignore lint/complexity/noUselessFragments: an empty fragment keeps the empty Select display truly empty; null makes MUI insert a zero-width-space placeholder span
              return <></>;
            }

            return selected
              .map((it) => {
                return LookupOwnershipTypeById(it).name;
              })
              .join(", ");
          }}
          inputProps={{
            "aria-label": "Ownership",
            "data-testid": "ownership",
          }}
        >
          {arrayOfOwnershipTypes.map((ownership: OwnershipType) => {
            return (
              <MenuItem key={ownership.id} value={ownership.id} data-testid={ownership.id}>
                <Checkbox checked={state.profileData.ownershipTypeIds.includes(ownership.id)} />
                <ListItemText className="text-wrap padding-y-1" primary={ownership.name} />
              </MenuItem>
            );
          })}
        </Select>
      </FormControl>
    </div>
  );
};
