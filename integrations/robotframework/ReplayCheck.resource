*** Settings ***
Library    Process

*** Variables ***
${HAR_CHECK_CLI}    ${CURDIR}/../../cli.mjs

*** Keywords ***
HAR Should Replay Recorded Responses
    [Documentation]    Check a closed, embedded HAR with the local Node CLI. Use an absolute path.
    [Arguments]    ${path}
    ${result}=    Run Process    node    ${HAR_CHECK_CLI}    --    ${path}    timeout=30s    on_timeout=kill
    IF    $result.rc == 2
        Fail    HAR input or recorded data is incomplete. ${result.stderr} ${result.stdout}
    END
    Should Be Equal As Integers    ${result.rc}    0    msg=HAR check failed. ${result.stdout} ${result.stderr}
