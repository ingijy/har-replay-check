*** Settings ***
Library           Browser    jsextension=${CURDIR}/slice.cjs
Resource          ReplayCheck.resource

Suite Setup       New Browser    chromium    headless=True    channel=chrome
Suite Teardown    Close Browser

*** Test Cases ***
A Short Recording Can Isolate One State Of A Changing Cart
    New Context    recordHar={"path":"whole.har","content":"embed","mode":"minimal","urlFilter":"**/api/**"}
    New Page    ${ORIGIN}
    Start Tracing
    Read And Check    /api/cart    empty
    Start Har Slice    ${OUTPUT_DIR}/middle.har    **/api/**
    Read And Check    /health    ok
    Read And Check    /api/cart    full
    Stop Har Slice
    HAR Should Replay Recorded Responses    ${OUTPUT_DIR}/middle.har
    Read And Check    /api/cart    empty
    Stop Tracing    path=outer.zip
    Close Context
    Run Keyword And Expect Error    *1 changed*    HAR Should Replay Recorded Responses    ${OUTPUT_DIR}/whole.har

Closing The Context Saves A Running Slice And Its Context Trace
    New Context    tracing=context.zip
    New Page    ${ORIGIN}
    Start Har Slice    ${OUTPUT_DIR}/on-close.har    **/api/**
    Read And Check    /api/one    one
    Close Context
    HAR Should Replay Recorded Responses    ${OUTPUT_DIR}/on-close.har

A Slice Can Outlive A Trace And Be Restarted After Stop
    New Context
    New Page    ${ORIGIN}
    Start Har Slice    ${OUTPUT_DIR}/across.har    **/api/**
    Run Keyword And Expect Error    *already been started*    Start Har Slice    ${OUTPUT_DIR}/unused.har    **/api/**
    Start Tracing
    Read And Check    /api/one    one
    Stop Tracing    path=inner.zip
    Read And Check    /api/two    two
    Stop Har Slice
    Run Keyword And Expect Error    *has not been started*    Stop Har Slice
    Start Har Slice    ${OUTPUT_DIR}/again.har    **/api/**
    Read And Check    /api/two    two
    Stop Har Slice
    Close Context

*** Keywords ***
Read And Check
    [Arguments]    ${path}    ${expected}
    ${body}=    Evaluate JavaScript    ${None}    async () => (await fetch('${path}')).text()
    Should Be Equal    ${body}    ${expected}
