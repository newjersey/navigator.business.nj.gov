import { app } from "@functions/githubOauth2/app";
import { StatusCodes } from "http-status-codes";
import { AuthorizationCode } from "simple-oauth2";
import request from "supertest";

jest.mock("simple-oauth2");

describe("CMS OAuth behind the custom API domain", () => {
  const authorizeURL = jest.fn();
  const getToken = jest.fn();
  const originalApiBaseUrl = process.env.API_BASE_URL;
  const callbackUrl = "https://configured-api.example.com/api/cms/callback";

  beforeEach(() => {
    process.env.API_BASE_URL = "https://configured-api.example.com/";
    jest.clearAllMocks();
    jest.mocked(AuthorizationCode).mockImplementation(() => {
      return { authorizeURL, getToken } as unknown as AuthorizationCode;
    });
  });

  afterEach(() => {
    if (originalApiBaseUrl === undefined) {
      delete process.env.API_BASE_URL;
    } else {
      process.env.API_BASE_URL = originalApiBaseUrl;
    }
  });

  it("redirects to GitHub with the canonical custom-domain callback, not a gateway stage path", async () => {
    authorizeURL.mockReturnValue("https://github.com/login/oauth/authorize?test=true");

    const response = await request(app)
      .get("/api/cms/auth")
      .set("Host", "unexpected-origin.example.com");

    expect(response.status).toBe(StatusCodes.MOVED_PERMANENTLY);
    expect(response.headers.location).toBe("https://github.com/login/oauth/authorize?test=true");
    expect(authorizeURL).toHaveBeenCalledWith({
      redirect_uri: callbackUrl,
      scope: "repo,user",
      state: expect.any(String),
    });
  });

  it("exchanges the authorization code with the same callback and completes the CMS response", async () => {
    getToken.mockResolvedValue({ token: { access_token: "synthetic-test-token" } });

    const response = await request(app)
      .get("/api/cms/callback?code=synthetic-code")
      .set("Host", "unexpected-origin.example.com");

    expect(getToken).toHaveBeenCalledWith({ code: "synthetic-code", redirect_uri: callbackUrl });
    expect(response.status).toBe(StatusCodes.OK);
    expect(response.text).toContain("authorization:github:success:");
    expect(response.text).toContain("synthetic-test-token");
  });

  it.each([undefined, "not-a-url", "http://configured-api.example.com"])(
    "does not authorize with an invalid API base URL: %s",
    async (apiBaseUrl) => {
      if (apiBaseUrl === undefined) {
        delete process.env.API_BASE_URL;
      } else {
        process.env.API_BASE_URL = apiBaseUrl;
      }

      const response = await request(app).get("/api/cms/auth");

      expect(response.status).toBe(StatusCodes.INTERNAL_SERVER_ERROR);
      expect(authorizeURL).not.toHaveBeenCalled();
    },
  );
});
