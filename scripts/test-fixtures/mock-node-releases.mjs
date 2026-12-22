globalThis.fetch = async (url) => {
  if (url === "https://nodejs.org/dist/index.json") {
    return new Response(
      JSON.stringify(
        process.env.MOCK_INVALID_NODE
          ? [{ version: "invalid", lts: "Jod" }]
          : [{ version: "v22.9.0", lts: "Jod" }],
      ),
    );
  }
  if (url === "https://registry.npmjs.org/pnpm/latest") {
    return new Response(JSON.stringify({ version: process.env.MOCK_PNPM_VERSION ?? "12.30.1" }));
  }
  throw new Error(`Unexpected URL: ${url}`);
};
