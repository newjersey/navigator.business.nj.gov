import { once } from "node:events";
import type { IncomingMessage, ServerResponse } from "node:http";
import { createServer, type Server } from "node:https";
import {
  getCACertificates,
  type SecureVersion,
  setDefaultCACertificates,
  type TLSSocket,
} from "node:tls";
import { promisify } from "node:util";
import { uploadFile } from "@domain/s3Writer";
import { localhostCertificate, localhostPrivateKey } from "@test/fixtures/localhostTls";

interface UploadEndpointOptions {
  readonly version: SecureVersion;
  readonly group?: string;
}

describe("document upload transport", () => {
  const originalEnvironment = { ...process.env };
  const originalCertificates = getCACertificates("default");
  let server: Server;
  let negotiatedProtocols: (string | null)[];
  let receivedUploads: number;

  const recordProtocol = (socket: TLSSocket): void => {
    negotiatedProtocols.push(socket.getProtocol());
  };

  const acknowledgeUpload = (request: IncomingMessage, response: ServerResponse): void => {
    receivedUploads += 1;
    response.setHeader("ETag", '"local-upload"');
    request.resume();
    request.on("end", () => response.end());
  };

  const startUploadEndpoint = async ({ version, group }: UploadEndpointOptions): Promise<void> => {
    server = createServer(
      {
        key: localhostPrivateKey,
        cert: localhostCertificate,
        minVersion: version,
        maxVersion: version,
        ecdhCurve: group,
      },
      acknowledgeUpload,
    );
    server.on("secureConnection", recordProtocol);
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string") {
      throw new Error("Expected a loopback TCP address");
    }

    process.env.AWS_ENDPOINT_URL_S3 = `https://127.0.0.1:${address.port}`;
  };

  beforeEach(() => {
    negotiatedProtocols = [];
    receivedUploads = 0;
    setDefaultCACertificates([...originalCertificates, localhostCertificate]);
    process.env.AWS_IGNORE_CONFIGURED_ENDPOINT_URLS = "false";
    process.env.AWS_ACCESS_KEY_ID = "test-access-key";
    process.env.AWS_SECRET_ACCESS_KEY = "test-secret-key";
    process.env.AWS_SESSION_TOKEN = "test-session-token";
    process.env.AWS_MAX_ATTEMPTS = "1";
  });

  afterEach(async () => {
    process.env = { ...originalEnvironment };
    setDefaultCACertificates(originalCertificates);
    if (server?.listening) {
      server.closeAllConnections();
      await promisify(server.close.bind(server))();
    }
  });

  it("uploads a document to an endpoint requiring TLS 1.3 hybrid key exchange", async () => {
    await startUploadEndpoint({ version: "TLSv1.3", group: "X25519MLKEM768" });
    const response = await uploadFile(
      "us-east-1:synthetic/formationDoc.pdf",
      Buffer.from("synthetic document"),
      "application/pdf",
      "test-documents",
    );

    expect(response.$metadata.httpStatusCode).toBe(200);
    expect(negotiatedProtocols).toEqual(["TLSv1.3"]);
  });

  it("still uploads a document when the endpoint only supports TLS 1.2", async () => {
    await startUploadEndpoint({ version: "TLSv1.2" });
    const response = await uploadFile(
      "us-east-1:synthetic/formationDoc.pdf",
      Buffer.from("synthetic document"),
      "application/pdf",
      "test-documents",
    );

    expect(response.$metadata.httpStatusCode).toBe(200);
    expect(negotiatedProtocols).toEqual(["TLSv1.2"]);
  });

  it("rejects an endpoint whose certificate is not trusted", async () => {
    await startUploadEndpoint({ version: "TLSv1.2" });
    setDefaultCACertificates(originalCertificates);

    await expect(
      uploadFile(
        "us-east-1:synthetic/formationDoc.pdf",
        Buffer.from("synthetic document"),
        "application/pdf",
        "test-documents",
      ),
    ).rejects.toThrow("self-signed certificate");
    expect(receivedUploads).toBe(0);
  });
});
