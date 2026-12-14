# Check a HAR from Robot Framework Browser

[Browser issue 4527](https://github.com/MarketSquare/robotframework-browser/issues/4527) describes a need to replay recorded APIs. This example checks a recording **before** replay. It uses Browser for recording and a separate Playwright process to verify the prediction. It requires no change to Browser.

## Use in your tests

Copy [ReplayCheck.resource](ReplayCheck.resource) into your suite. Set `${HAR_CHECK_CLI}` to the absolute path of a local checkout's `cli.mjs`. The keyword uses the built-in Process library and Node.js. It needs no internet access.

```robotframework
*** Settings ***
Library     Browser
Resource    ReplayCheck.resource

*** Variables ***
${HAR_CHECK_CLI}    ${EXECDIR}/tools/har-replay-check/cli.mjs

*** Test Cases ***
Record Cart
    New Browser    chromium
    New Context    recordHar={"path":"cart.har","content":"embed","mode":"minimal","urlFilter":"**/api/cart"}
    New Page    ${SHOP_URL}
    Wait For Elements State    id=complete    visible
    Close Context
    HAR Should Replay Recorded Responses    ${OUTPUT_DIR}/cart.har
```

Use your own test page and a condition that waits for the responses. Close the context to flush the HAR. Keep the file on the machine running the keyword. Review the report before sharing it and keep real recordings out of source control.

## Run the local example

On Linux with Python 3.12, Node 24 and Google Chrome, run these commands from the repository root in a clean virtual environment.

```sh
npm ci --ignore-scripts
python3 -m pip install 'robotframework-browser[bb]==21.1.0'
node integrations/robotframework/run.mjs
```

The script records two reads from a temporary loopback server. Both responses have HTTP 200. The server shuts down before the test replays anything. Native Playwright then runs offline with context routing installed before opening two pages and with page routing installed before navigation on a separate page.

| Recording | Live reads | Expected replay | Checker exit |
|---|---|---|---|
| Identical requests | empty, full | empty, empty | 1 |
| Distinct phase headers | empty, full | empty, full | 0 |

The test asserts the exact bodies and predicted row numbers. The phase is added to **both** the recording and the replay. The demo tests non-navigation requests. It makes no claims about timing in a production application or adoption by the upstream project.
