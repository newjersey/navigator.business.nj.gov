import { randomBytes } from "node:crypto";
import { setupExpress } from "@libs/express";
import dedent from "dedent";
import { StatusCodes } from "http-status-codes";
import serverless from "serverless-http";
import { AuthorizationCode, type ModuleOptions } from "simple-oauth2";

const {
  CMS_OAUTH_CLIENT_ID = "",
  CMS_OAUTH_CLIENT_SECRET = "",
  CMS_OAUTH_HOST = "https://github.com",
  CMS_OAUTH_TOKEN_PATH = "/login/oauth/access_token",
  CMS_OAUTH_AUTHORIZE_PATH = "/login/oauth/authorize",
} = process.env;

export const oauthConfig: ModuleOptions = Object.freeze({
  client: Object.freeze({
    id: CMS_OAUTH_CLIENT_ID,
    secret: CMS_OAUTH_CLIENT_SECRET,
  }),
  auth: Object.freeze({
    tokenHost: CMS_OAUTH_HOST,
    tokenPath: CMS_OAUTH_TOKEN_PATH,
    authorizePath: CMS_OAUTH_AUTHORIZE_PATH,
  }),
});

export const app = setupExpress(true, false);

// Keep the canonical callback independent of gateway stage prefixes and proxy Host headers.
const getCallbackUrl = (): string => {
  const apiBaseUrl = new URL(process.env.API_BASE_URL ?? "");
  if (apiBaseUrl.protocol !== "https:") {
    throw new Error("CMS API base URL must use HTTPS");
  }
  return new URL("/api/cms/callback", apiBaseUrl).href;
};

app.get("/api/cms/auth", (_req, res) => {
  const authorizationCode = new AuthorizationCode(oauthConfig);

  const url = authorizationCode.authorizeURL({
    redirect_uri: getCallbackUrl(),
    scope: `repo,user`,
    state: randomState(),
  });

  res.writeHead(StatusCodes.MOVED_PERMANENTLY, { Location: url });
  res.end();
});

app.get("/api/cms/callback", async (req, res) => {
  try {
    const code = req.query.code as string;
    const authorizationCode = new AuthorizationCode(oauthConfig);

    const accessToken = await authorizationCode.getToken({
      code,
      redirect_uri: getCallbackUrl(),
    });

    res.setHeader("Content-Type", "text/html");

    res.status(StatusCodes.OK).send(
      renderResponse("success", {
        token: accessToken.token.access_token,
        provider: "github",
      }),
    );
  } catch (error) {
    // biome-ignore lint/suspicious/noConsole: no logger injected here yet
    console.error(JSON.stringify(error));
    res.status(StatusCodes.OK).send(renderResponse("error", error));
  }
});

export const handler = serverless(app);

function randomState(): string {
  return randomBytes(6).toString("hex");
}

/** Render a html response with a script to finish a client-side github authentication */
function renderResponse(status: "success" | "error", content: unknown): string {
  return dedent`
    <!DOCTYPE html>
    <html lang="en">
      <head>
        <meta charset="utf-8">
        <title>Authorizing ...</title>
      </head>
      <body>
        <p id="message"></p>
        <script>
          // Output a message to the user
          function sendMessage(message) {
            document.getElementById("message").innerText = message;
            document.title = message
          }
          // Handle a window message by sending the auth to the "opener"
          function receiveMessage(message) {
            console.debug("receiveMessage", message);
            window.opener.postMessage(
              'authorization:github:${status}:${JSON.stringify(content)}',
              message.origin
            );
            window.removeEventListener("message", receiveMessage, false);
            sendMessage("Authorized, closing ...");
          }
          sendMessage("Authorizing ...");
          window.addEventListener("message", receiveMessage, false);
          console.debug("postMessage", "authorizing:github", "*")
          window.opener.postMessage("authorizing:github", "*");
        </script>
      </body>
    </html>
  `;
}
