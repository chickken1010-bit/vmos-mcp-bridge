# Setup notes

## Railway environment variables

Add the following variables to the service before deploying:

- VMOS_AK: VMOS AccessKeyID
- VMOS_SK: VMOS SecretAccessKey
- BRIDGE_TOKEN: a long random bearer token generated privately

Never put these values in GitHub, chat messages, or client-side code.

## Test

After deployment, check GET /health. Then call POST /devices with an empty JSON object and an Authorization bearer token.

The bridge forwards signed requests to VMOSCloud OpenAPI using the V2 SHA-256 signing scheme.

## Current scope and limitation

This repository currently provides an authenticated REST proxy prototype for device listing, screenshot, screenshot task lookup, click, swipe, and text input. It is not yet an MCP server and has not been registered as a ChatGPT tool. A separate supported MCP/connector integration is required before ChatGPT can directly invoke these endpoints.

Some VMOS operations are asynchronous. Use the returned task identifier with the corresponding result endpoint where required. Confirm request fields against the VMOS API docs for the specific account/device before automating actions.
