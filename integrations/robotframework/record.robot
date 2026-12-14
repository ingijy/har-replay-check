*** Settings ***
Library          Browser
Resource         ReplayCheck.resource
Suite Setup      New Browser    chromium    headless=True    channel=chrome
Suite Teardown   Close Browser

*** Test Cases ***
A Second Read Can Return A Stale Cart
    Record Two Reads    stale
    Run Keyword And Expect Error    *1 changed*    HAR Should Replay Recorded Responses    ${OUTPUT_DIR}/stale.har

A Phase Header Distinguishes The Reads
    Record Two Reads    phased
    HAR Should Replay Recorded Responses    ${OUTPUT_DIR}/phased.har

*** Keywords ***
Record Two Reads
    [Arguments]    ${name}
    New Context    recordHar={"path":"${name}.har","content":"embed","mode":"minimal","urlFilter":"**/api/cart"}
    TRY
        New Page    ${ORIGIN}/${name}
        Wait For Elements State    id=complete    visible
        Get Text    id=complete    ==    empty,full
    FINALLY
        Close Context
    END
