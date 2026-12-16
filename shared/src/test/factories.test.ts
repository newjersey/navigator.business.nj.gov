import { generateCigaretteLicenseData, generateTaxClearanceCertificateData } from "./factories";
import { generateFormationUSAddress } from "./formationFactories";

describe("factories", () => {
  const highestValidUsZipCode = 99950;

  it.each([
    ["tax clearance certificate", generateTaxClearanceCertificateData],
    ["cigarette license", generateCigaretteLicenseData],
    ["US formation address", generateFormationUSAddress],
  ])("keeps the %s zip code within the valid US range", (_name, generate) => {
    Math.random = (): number => 0.99999;

    const { addressState, addressZipCode } = generate({});

    expect(addressState?.shortCode).not.toBe("NJ");
    expect(addressZipCode).toHaveLength(5);
    expect(Number(addressZipCode)).toBeLessThanOrEqual(highestValidUsZipCode);
  });
});
