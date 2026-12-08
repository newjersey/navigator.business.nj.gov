#!/bin/bash
set -e

echo "Starting Express Lambda..."
pnpm exec tsx watch -r dotenv/config src/functions/express/app.ts &

echo "Starting EncryptTaxId Lambda..."
pnpm exec tsx watch -r dotenv/config src/functions/encryptTaxId/app.ts &

echo "Starting KillSwitch Lambda with hot reload..."
pnpm exec tsx watch -r dotenv/config src/functions/updateKillSwitchParameter/app.ts &

echo "Starting HealthCheck Lambda..."
pnpm exec tsx watch -r dotenv/config src/functions/healthCheck/app.ts &

echo "Starting MigrateUsers Lambda..."
pnpm exec tsx watch -r dotenv/config src/functions/migrateUsersVersion/app.ts &

echo "Starting UpdateExternalStatus Lambda..."
pnpm exec tsx watch -r dotenv/config src/functions/updateExternalStatus/app.ts &

echo "Starting GitHubOAuth Lambda..."
pnpm exec tsx watch -r dotenv/config src/functions/githubOauth2/app.ts &

echo "All Lambdas started. Waiting for processes to exit..."
wait
