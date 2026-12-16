import { TextEncoder } from "node:util";
import * as AWSCrypto from "@aws-crypto/client-node";
import { AWSCryptoFactory, cryptoUtils } from "@client/AwsCryptoFactory";
import type { CryptoClient } from "@domain/types";

type AWSMockContext = {
  stage: string;
  purpose: string;
  origin: string;
};

type MockEncryptResult = {
  result: string;
  messageHeader: string;
};

type MockDecryptResult = {
  plaintext: Uint8Array;
  messageHeader: { encryptionContext: AWSMockContext };
};

type MockAWSCryptoClient = {
  encrypt: (cmm: string, plaintext: string, op?: AWSMockContext) => Promise<MockEncryptResult>;
  decrypt: (keyring: AWSCrypto.KeyringNode, value: string) => Promise<MockDecryptResult>;
};

type MockAWSCryptoType = {
  __esModule: true;
  encryptValueCalledWith: string;
  decryptValueCalledWith: string;
  encryptKeyringCalledWith: unknown;
  decryptKeyringCalledWith: unknown;
  decryptResult: {
    error?: Error;
    encryptionContext: AWSMockContext;
  };
  optionsCalledWith: string;
  contextCalledWith: Partial<AWSMockContext> | undefined;
  buildClient: (options: string) => MockAWSCryptoClient;
  KmsKeyringNode: jest.Mock;
  CommitmentPolicy: { REQUIRE_ENCRYPT_REQUIRE_DECRYPT: string };
};

type MockAWSBase64 = {
  fromBase64: (value: string) => string;
  toBase64: (value: string) => string;
};

const mockAWSCrypto = AWSCrypto as unknown as jest.Mocked<MockAWSCryptoType>;

describe("AWSCryptoFactory", () => {
  let client: CryptoClient;

  beforeEach(() => {
    jest.resetAllMocks();
    mockAWSCrypto.decryptResult.error = undefined;
    mockAWSCrypto.decryptResult.encryptionContext = {
      stage: "some-stage",
      purpose: "some-purpose",
      origin: "some-origin",
    };
    client = AWSCryptoFactory({
      generatorKeyId: "some-key",
      context: {
        stage: "some-stage",
        purpose: "some-purpose",
        origin: "some-origin",
      },
      encryptedHashingSalt: "some-application-salt",
    });
  });

  describe("keyrings", () => {
    it("encrypts with only the current generator key", async () => {
      await client.encryptValue("2323232");

      expect(mockAWSCrypto.KmsKeyringNode.mock.calls[0][0]).toEqual({
        generatorKeyId: "some-key",
      });
      expect(mockAWSCrypto.encryptKeyringCalledWith).toBe(
        mockAWSCrypto.KmsKeyringNode.mock.instances[0],
      );
    });

    it("decrypts with a strict current and legacy key allowlist", async () => {
      const clientWithLegacyKey = AWSCryptoFactory({
        generatorKeyId: "current-key",
        context: {
          stage: "some-stage",
          purpose: "some-purpose",
          origin: "some-origin",
        },
        decryptOnlyKeyIds: ["legacy-key"],
      });

      await clientWithLegacyKey.decryptValue("encrypted-value");

      expect(mockAWSCrypto.KmsKeyringNode.mock.calls[3][0]).toEqual({
        keyIds: ["current-key", "legacy-key"],
      });
      expect(mockAWSCrypto.decryptKeyringCalledWith).toBe(
        mockAWSCrypto.KmsKeyringNode.mock.instances[3],
      );
    });

    it("deduplicates configured decrypt keys", () => {
      AWSCryptoFactory({
        generatorKeyId: "current-key",
        context: {
          stage: "some-stage",
          purpose: "some-purpose",
          origin: "some-origin",
        },
        decryptOnlyKeyIds: ["", "current-key", "legacy-key", "legacy-key"],
      });

      expect(mockAWSCrypto.KmsKeyringNode.mock.calls[3][0]).toEqual({
        keyIds: ["current-key", "legacy-key"],
      });
    });
  });

  it("calls encrypt with the correct value", async () => {
    const result = await client.encryptValue("2323232");
    expect(result).toEqual("2323232");
    expect(mockAWSCrypto.encryptValueCalledWith).toEqual("2323232");
    expect(mockAWSCrypto.contextCalledWith).toEqual({
      encryptionContext: {
        stage: "some-stage",
        purpose: "some-purpose",
        origin: "some-origin",
      },
    });
    expect(mockAWSCrypto.optionsCalledWith).toEqual("REQUIRE_ENCRYPT_REQUIRE_DECRYPT");
  });

  it("calls decrypt with the correct value", async () => {
    const result = await client.decryptValue("encrypted-value");
    expect(result).toEqual("decrypted-value");
    expect(mockAWSCrypto.decryptValueCalledWith).toEqual("encrypted-value");
  });

  it.each([
    ["an unsupported wrapping key", "unencryptedDataKey has not been set"],
    ["malformed ciphertext", "Invalid ciphertext"],
    ["missing KMS permissions", "AccessDeniedException"],
    ["KMS throttling after SDK retries", "ThrottlingException"],
    ["a KMS timeout after SDK retries", "TimeoutError"],
  ])("propagates %s failures", async (_description, message) => {
    mockAWSCrypto.decryptResult.error = new Error(message);

    await expect(client.decryptValue("encrypted-value")).rejects.toThrow(message);
  });

  it("rejects ciphertext with an unexpected encryption context", async () => {
    mockAWSCrypto.decryptResult.encryptionContext = {
      stage: "another-stage",
      purpose: "some-purpose",
      origin: "some-origin",
    };

    await expect(client.decryptValue("encrypted-value")).rejects.toThrow(
      "Encryption Context does not match expected values",
    );
  });

  it("accepts an explicitly configured decrypt-only encryption context", async () => {
    const clientWithLegacyContext = AWSCryptoFactory({
      generatorKeyId: "some-key",
      context: {
        stage: "some-stage",
        purpose: "some-purpose",
        origin: "some-origin",
      },
      decryptOnlyKeyIds: [],
      decryptOnlyContexts: [
        {
          stage: "",
          purpose: "some-purpose",
          origin: "",
        },
      ],
    });
    mockAWSCrypto.decryptResult.encryptionContext = {
      stage: "",
      purpose: "some-purpose",
      origin: "",
    };

    await expect(clientWithLegacyContext.decryptValue("encrypted-value")).resolves.toBe(
      "decrypted-value",
    );
  });

  it("requires every value in a decrypt-only encryption context to match", async () => {
    const clientWithLegacyContext = AWSCryptoFactory({
      generatorKeyId: "some-key",
      context: {
        stage: "some-stage",
        purpose: "some-purpose",
        origin: "some-origin",
      },
      decryptOnlyKeyIds: [],
      decryptOnlyContexts: [
        {
          stage: "",
          purpose: "some-purpose",
          origin: "",
        },
      ],
    });
    mockAWSCrypto.decryptResult.encryptionContext = {
      stage: "",
      purpose: "another-purpose",
      origin: "",
    };

    await expect(clientWithLegacyContext.decryptValue("encrypted-value")).rejects.toThrow(
      "Encryption Context does not match expected values",
    );
  });

  describe("hashValue", () => {
    it("should generate a hash for a valid sensitive string", async () => {
      const hash = await client.hashValue("123-45-6789", 10);
      expect(hash).toBeDefined();
      expect(typeof hash).toBe("string");
      expect(hash.length).toBe(128); // SHA3-512 = 64 bytes = 128 hex chars
    });

    it("should generate the same hash for the same input (deterministic)", async () => {
      const hash1 = await client.hashValue("123-45-6789", 10);
      const hash2 = await client.hashValue("123-45-6789", 10);
      expect(hash1).toEqual(hash2);
    });

    it("should generate different hashes for different sensitive strings", async () => {
      const hash1 = await client.hashValue("123-45-6789", 10);
      const hash2 = await client.hashValue("987-65-4321", 10);
      expect(hash1).not.toEqual(hash2);
    });

    it("should normalize inputs by removing non-alphanumeric characters", async () => {
      const hash1 = await client.hashValue("123-45-6789", 10);
      const hash2 = await client.hashValue("123456789", 10);
      expect(hash1).toEqual(hash2);
    });

    it("throws an error for empty or non-string input", async () => {
      await expect(client.hashValue("", 10)).rejects.toThrow(
        "Sensitive data must be a non-empty string",
      );
      await expect(client.hashValue(null as unknown as string, 10)).rejects.toThrow(
        "Sensitive data must be a non-empty string",
      );
      await expect(client.hashValue(undefined as unknown as string, 10)).rejects.toThrow(
        "Sensitive data must be a non-empty string",
      );
      await expect(client.hashValue(123 as unknown as string, 10)).rejects.toThrow(
        "Sensitive data must be a non-empty string",
      );
    });

    it("should throw with proper error message when pbkdf2 throws an Error", async () => {
      // Mock the wrapper to throw an Error instance via the callback
      jest
        .spyOn(cryptoUtils, "pbkdf2")
        // biome-ignore lint/complexity/useMaxParams: mirrors node:crypto.pbkdf2's parameters
        .mockImplementationOnce((_password, _salt, _iterations, _keylen, _digest, callback) => {
          callback(new Error("Specific error message"), Buffer.alloc(0));
          return;
        });

      await expect(client.hashValue("123-45-6789", 10)).rejects.toThrow(
        "Hash generation failed: Specific error message",
      );
    });

    it("should iterate 100000 times by default", async () => {
      /*
       *  This test ensures that the default iteration count is 100000.
       *  We should ONLY be utilizing the iterations override to expedite testing run times.
       *
       *  Changing the iteration default from 100000 will disrupt production data.
       *  Be sure that this is an intentional change before modifying the anticipated output.
       */
      jest
        .spyOn(cryptoUtils, "pbkdf2")
        // biome-ignore lint/complexity/useMaxParams: mirrors node:crypto.pbkdf2's parameters
        .mockImplementationOnce((_password, _salt, _iterations, _keylen, _digest, callback) => {
          callback(null, Buffer.alloc(64));
          return;
        });

      await client.hashValue("123-45-6789");
      expect(cryptoUtils.pbkdf2).toHaveBeenCalledWith(
        "123456789",
        // "decrypted-value",
        "some-application-salt",
        100000,
        64,
        "sha3-512",
        expect.any(Function),
      );
    });
  });
});

jest.mock("@aws-crypto/client-node", (): MockAWSCryptoType => {
  const mockModule: MockAWSCryptoType = {
    // swc copies a namespace import's values unless the module is flagged as ESM, hiding later writes
    __esModule: true,
    encryptValueCalledWith: "",
    decryptValueCalledWith: "",
    encryptKeyringCalledWith: undefined,
    decryptKeyringCalledWith: undefined,
    decryptResult: {
      error: undefined,
      encryptionContext: {
        stage: "some-stage",
        purpose: "some-purpose",
        origin: "some-origin",
      },
    },
    optionsCalledWith: "",
    contextCalledWith: undefined,
    CommitmentPolicy: { REQUIRE_ENCRYPT_REQUIRE_DECRYPT: "REQUIRE_ENCRYPT_REQUIRE_DECRYPT" },
    buildClient: function MockBuildClient(options: string): MockAWSCryptoClient {
      mockModule.optionsCalledWith = options;
      const encrypt = (
        cmm: string,
        plaintext: string,
        op?: AWSMockContext,
      ): Promise<MockEncryptResult> => {
        mockModule.encryptKeyringCalledWith = cmm;
        mockModule.encryptValueCalledWith = plaintext;
        mockModule.contextCalledWith = { ...op };
        return Promise.resolve(plaintext).then((): MockEncryptResult => {
          return { result: plaintext, messageHeader: "message-header" };
        });
      };
      const decrypt = (
        keyring: AWSCrypto.KeyringNode,
        value: string,
      ): Promise<MockDecryptResult> => {
        const encoder = new TextEncoder();
        mockModule.decryptKeyringCalledWith = keyring;
        mockModule.decryptValueCalledWith = value;
        if (mockModule.decryptResult.error) {
          return Promise.reject(mockModule.decryptResult.error);
        }
        return Promise.resolve(value).then((): MockDecryptResult => {
          return {
            plaintext: encoder.encode("decrypted-value"),
            messageHeader: {
              encryptionContext: mockModule.decryptResult.encryptionContext,
            },
          };
        });
      };
      return { encrypt, decrypt };
    },
    KmsKeyringNode: jest.fn(function MockKeyRingNode(): void {}),
  };
  return mockModule;
});

jest.mock("@smithy/util-base64", (): MockAWSBase64 => {
  return {
    fromBase64: function mockFromBase64(value: string): string {
      return value;
    },
    toBase64: function mockToBase64(value: string): string {
      return value;
    },
  };
});
