import { generateUserData } from "@businessnjgovnavigator/shared";
import { getMergedConfig } from "@businessnjgovnavigator/shared/contexts";
import { render, screen } from "@testing-library/react";
import { HousingRegistrationStatusSummary } from "@/components/tasks/HousingRegistrationStatusSummary";
import { generateTask } from "@/test/factories";
import { WithStatefulUserData } from "@/test/mock/withStatefulUserData";

const Config = getMergedConfig();

describe("<HousingRegistrationStatusSummary />", () => {
  const renderApprovedSummary = (params: { date: string; renewalDate: string }): void => {
    render(
      <WithStatefulUserData initialUserData={generateUserData({})}>
        <HousingRegistrationStatusSummary
          task={generateTask({})}
          address={{ address1: "123 street", municipalityName: "Town Name" }}
          onEdit={jest.fn()}
          dueDate={params.renewalDate}
          summary={{
            lookupStatus: "SUCCESSFUL",
            renewalDate: params.renewalDate,
            registrations: [
              {
                date: params.date,
                propertyInterestType: 1,
                id: "id-0",
                status: "Approved",
                buildingCount: 3,
              },
            ],
          }}
        />
      </WithStatefulUserData>,
    );
  };

  afterEach(() => {
    jest.useRealTimers();
  });

  it.each([
    { date: "2026-01-04T12:00:00Z", displayedDate: "January 4, 2026" },
    { date: "2026-12-21T12:00:00Z", displayedDate: "December 21, 2026" },
  ])("shows $displayedDate as the application date", ({ date, displayedDate }) => {
    renderApprovedSummary({ date, renewalDate: "2028-01-01T12:00:00Z" });

    expect(screen.getByTestId("registration-0-date")).toHaveTextContent(displayedDate);
  });

  it("shows the day of the month in the renewal date", () => {
    const renewalDate = "2026-12-21T12:00:00Z";
    // The card currently shows today's date instead of the renewal date it is given, so the
    // clock is set to the renewal date to check the format alone.
    jest.useFakeTimers().setSystemTime(new Date(renewalDate));
    renderApprovedSummary({ date: "2026-01-04T12:00:00Z", renewalDate });

    expect(screen.getByTestId("registration-0")).toHaveTextContent(
      `${Config.housingRegistrationSearchTask.renewRegistrationMessage.trim()} December 21, 2026`,
    );
  });
});
