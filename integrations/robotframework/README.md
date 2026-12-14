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

## Capture just one step in an existing context

The [on-demand recording discussion](https://github.com/MarketSquare/robotframework-browser/issues/5587) asks how a short HAR interacts with a full recording and a trace. [slice.cjs](slice.cjs) exposes two **example extension keywords** in Browser 21.1.0. They call Playwright on Browser's active context. They are local to this example and do not change Browser itself.

```robotframework
*** Settings ***
Library     Browser    jsextension=${CURDIR}/slice.cjs
Resource    ReplayCheck.resource

*** Keywords ***
Record Cart Refresh
    Start Har Slice    ${OUTPUT_DIR}/refresh.har    **/api/cart
    TRY
        Click    id=refresh
        Wait For Elements State    id=refreshed    visible
    FINALLY
        Stop Har Slice
    END
    HAR Should Replay Recorded Responses    ${OUTPUT_DIR}/refresh.har
```

Use the same active context for both calls. Choose a fresh absolute path for **each** output, including any full-context HAR. This example takes a URL glob and writes a minimal HAR with embedded bodies. Use synthetic data and keep recordings private. A filter still captures the matching requests and their contents.

To run [the three scenarios](slice.robot) on Linux with Chrome, Python 3.12 and Node 24, run the following in a clean virtual environment from the repository root.

```sh
python3 -m pip install 'robotframework-browser[bb]==21.1.0'
python3 integrations/robotframework/check_slices.py
```

The harness serves synthetic data on loopback and checks the actual response paths, status codes and body bytes in the HARs and in the trace ZIPs. It deletes the files on exit. The first test asks the checker to distinguish a repeated cart read from an isolated refresh. A short recording is useful if the test needs just that phase. It cannot reproduce the whole sequence on its own.
